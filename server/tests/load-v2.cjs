// Run via node --require tsx/cjs tests/load-v2.cjs. Only provision mock accounts on an isolated test database.
const WS=require('ws');
const {setTimeout:sleep}=require('node:timers/promises');
const {fork}=require('node:child_process');
const {encodeV2,decodeServerFrames,RULESET,PROTOCOL,RELEASE}=require('../../Project/assets/scripts/core/ProtocolV2');
const {BIN_OP_TOWN_MOVES,decodeTownMovesBinary,RoomStream,encodeClientMoveBinary,decodeFieldTickBinary,BIN_OP_FIELD_TICK}=require('../../Project/assets/scripts/core/PresenceBinaryCodec');
const platform='taptap_mini', port=Number(process.env.PORT);
// Keep each worker's sequence reconstructable by audit-load-receipts.
let requestEpoch = Math.floor(Date.now()/1000)*1000;
const remote=process.env.LOAD_TEST_ORIGIN;
let proxy;
let host=remote||'http://127.0.0.1:'+port;
if(remote && (!/^https:\/\/[a-z0-9.-]+(:[0-9]+)?$/i.test(remote)||process.env.LOAD_TEST_STAGING!=='yes'))throw Error('Use an isolated HTTPS staging endpoint only');
if(!remote && (!/^v2_bench\w*$/.test(process.env.DB_NAME)||process.env.NODE_ENV!=='test'||process.env.DB_HOST!=='127.0.0.1'||!port))throw Error('Set local test DB_NAME=v2_bench..., DB_HOST=127.0.0.1, NODE_ENV=test and PORT');
// For remote staging use an operator-provisioned session list, never enable mock login
// on a public IP. The fixture pins the destination and defines the authoritative spawn map.
let staging;
if(remote){
    const file=process.env.LOAD_TEST_SESSIONS;
    if(!file)throw Error('Missing staging session fixture');
    staging=JSON.parse(require('node:fs').readFileSync(file,'utf8'));
    if(staging.origin!==remote||!Array.isArray(staging.players))throw Error('Staging fixture origin mismatch');
}
async function serve(){
    const {createServerApp}=require('../src/app'),{closePool}=require('../src/db');
    // Only fresh, isolated fixture databases. Real actions still deduct gold and diamonds.
    require('../src/services/roleValidator').economyConfig.initialGrant={gold:100000000,yuanbao:100000000};
    let seed=Number(process.env.QA_SEED||711);
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    // Local process only. Seed only combat draws; leave account IDs and receipts unique.
    const crypto=require('node:crypto'),draw=crypto.randomInt;
    crypto.randomInt=(...args)=>args.length===2&&args[0]===0&&args[1]===4294967296?Math.floor(Math.random()*4294967296):draw(...args);
    const app=await createServerApp({logger:false});
    app.addHook('onRequest',async req=>{
        req.log.error=error=>{if(error?.stack)console.error(String(error.stack).slice(0,600));};
    });
    if (composite || scenario==='mix') {
        // Simulate durable field characters solely in the spawned loopback QA server. Keep
        // normal geometry, hit tests, ownership, attacks and rewards. No production switch.
        const {FieldRoom}=require('../src/ws/fieldRoom');
        const enter=FieldRoom.prototype.enterWithProfile;
        FieldRoom.prototype.enterWithProfile=function(id,nick,input,profile,options){
            const durable={...profile,stats:{...profile.stats,maxHp:composite&&!endurance?100000:Math.max(160,profile.stats.maxHp*5)}};
            return enter.call(this,id,nick,input,durable,options);
        };
    }
    if(duel||siege){
        // Fixed test-only HP prevents the sample from turning into an idle room of defeated level ones.
        const f=require('../src/ws/fieldPresence').fieldPresence;
        const room=f.getOrCreateRoom('multi:squareForest','squareForest',true);
        for(const m of room.monsters.values())if(m.kind==='evilCentipede')m.hp=m.maxHp=1000000;
        const enter=room.enterWithProfile.bind(room);
        room.enterWithProfile=(id,nick,input,profile,options)=>enter(id,nick,input,
            {...profile,stats:{...profile.stats,maxHp:100000,attackRange:[14,14],attackIntervalMs:700,skills:{...profile.stats.skills,cisha:4,liehuo:4}}},options);
    }
    await app.listen({host:'127.0.0.1',port});
    process.send('ready');
    process.once('disconnect',async()=>{await app.close();await closePool();process.exit(0);});
}
const maps=['squareForest','centipedeCave','womaTemple','lostDesert','womaForestTemple','demonDragonWasteland','scorchingCanyon'];
const scenario=process.env.SCENE||'mix', epoch=process.env.QA_RUN||Date.now().toString(36);
const endurance=scenario==='endurance';
// Optional loopback drill. Rotate melee pairs through a sidestep, stop and chase
// without increasing the background population's real input cadence.
const chase=!remote&&process.env.QA_PK_CHASE==='1';
// Compare the original 150 ms control with a dense run using the actual
// client cadence rounded to a 30 Hz renderer. Keep stride per second fixed.
const dense=!remote&&process.env.QA_NEAR_ACTORS==='1';
const {actorInputPeriod}=require('../../Project/assets/scripts/core/ActorSync');
const nearMs=Math.round(Math.ceil(actorInputPeriod(1,false)*30)*1000/30);
const composite=scenario==='hotpk'||scenario==='hotboss'||endurance;
const duel=scenario==='pk'||scenario==='hotpk'||endurance,siege=scenario==='boss'||scenario==='hotboss';
const mixed=scenario==='mix'||composite;
let t0=0,revives=0,deaths=0,returns=0,rejoins=0,actionErrors=0,travelled=0,confirmed=0,corrections=0;
const linkRate=Number(process.env.QA_MBPS||0);
const stress=process.env.QA_EVENTS==='1';
let bots=[],waiting=0,disconnects=0,attempts=0,bytes=0,packets=0,hits=0,rewards=0,inputs=0,errors=0,ready=0,mx=0;
const health=()=>fetch((remote||'http://127.0.0.1:'+port)+'/api/v1/health').then(r=>r.json());
const timeout=ms=>AbortSignal.timeout(ms);
// Only loopback peers share the server clock. Keep bounded latency histograms
// instead of logging each packet (including in long endurance runs).
const delays=new Map(), lateDelays=new Map();
let sampleSteady=false;
function countDelay(tag,ms){
    observeDelay(delays,tag,ms);
    if(sampleSteady)observeDelay(lateDelays,tag,ms);
}
function observeDelay(histogram,tag,ms){
    let entry=histogram.get(tag);
    if(!entry)histogram.set(tag,entry={bins:new Uint32Array(30001),total:0,max:0});
    entry.bins[Math.min(30000,Math.max(0,ms))]++;
    entry.total++;
    entry.max=Math.max(entry.max,ms);
}
function latencyReport(histogram=delays){
    if(remote)return undefined;
    return Object.fromEntries(Array.from(histogram,([tag,{bins,total,max}])=>{
        const rank=f=>{let n=0;for(let i=0;i<bins.length;i++)if((n+=bins[i])>=Math.ceil(total*f))return i;};
        return [tag,{total,p50:rank(.5),p95:rank(.95),p99:rank(.99),max}];
    }));
}
const q=(a,p)=>a.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(a.length*p)-1)];
async function enter(i,n){
    const arena=composite?i>=n-40:duel||siege;
    const pk=arena&&duel,boss=arena&&siege;
    const town=mixed&&i<Math.round(n*.15);
    const solo=mixed&&i>=Math.round(n*.15)&&i<Math.round(n*.4);
    const mapId=town?'mengzhong':arena?'squareForest':scenario==='zuma'?'womaTemple':composite&&!solo?maps[1+(i%6)]:maps[i%7];
    let data,ticket;
    const started=Date.now();
    if (remote) {
        const p=staging.players[i];
        if(!p||p.mapId!==(town||solo?mapId:'multi:'+mapId)||!Number.isSafeInteger(p.userId)||!p.token)
            throw Error('Staging player mismatch at '+i);
        data={ok:true,user:{userId:p.userId},token:p.token,platform:p.platform};
    }else do{
        const r=await fetch(host+'/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({platform,clientVersion:RELEASE,code:'mock_tap_v2_'+epoch+'_'+n+'_'+i,ticket}),signal:timeout(10000)});
        data=await r.json();
        if(data.errorCode!=='WAIT')break;
        ticket=data.ticket;waiting++;await sleep(data.retryMs);
    }while(Date.now()-started<90000);
    if(!data.ok)throw Error('Admission '+data.errorCode);
    const slot=composite&&arena?i-(n-40):i;
    const a=slot*2.399963, spread=1+Math.sqrt(slot)*.7;
    let x=arena?(boss?-2.625:4.5)+Math.cos(a)*spread:Math.sin(a)*22;
    let y=arena?(boss?6.375:-5.5)+Math.sin(a)*spread:Math.cos(a)*22;
    // Provision a legal saved destination on the loopback fixture database only.
    if(!remote&&!town){
        const [r]=await require('../src/db').getPool().execute(
            'UPDATE game_role SET map_id=?,pos_x=?,pos_y=? WHERE user_id=? AND server_id=1',
            [solo?mapId:'multi:'+mapId,x,y,data.user.userId]);
        if(r.affectedRows!==1)throw Error('Missing test role');
    }
    let socket;
    const send=payload=>{if(socket.readyState===1)socket.send(encodeV2(payload));};
    let live=false,seq=0,atk=0,ping=Date.now(),lastMove=false,closing=false;
    const monsters=new Map(),stream=new RoomStream();
    let lastWork=0,recoveryAt=0;
    let inTown=town,rejoin=false,serial=0,first=true,dead=false,pending=null,due=0,failedRevive=false,previousEvent=-1,nextEvent=0;
    let lastInput=0,joined=false;
    const uid=data.user.userId;
    const scene=()=>inTown?'mengzhong':mapId;
    function join(){joined=false;send({type:inTown?'town.enter':'field.enter',mode:solo?'solo':'multi',mapId:scene(),x,y,facing:1,moving:false,pkMode:pk?'all':'peace'});}
    function action(name,params={}){
        if(Date.now()-requestEpoch>=3600000)requestEpoch=Math.floor(Date.now()/1000)*1000;
        pending={type:'role.action',action:name,reqId:'a_'+(++serial)+'_'+requestEpoch+'_load'+i,params,acceptDelta:2};
        send(pending);due=Date.now()+6500;
    }
    function open(){
        socket=new WS(host.replace(/^http/,'ws')+'/ws',{perMessageDeflate:false});
        listen(socket);
    }
    let focus=0,refresh=0,lastFocus=0;
    bots.push({duel:pk,near:dense&&!solo,active:()=>live,pending:()=>!!pending,recent:now=>now-lastInput<2500,close(){closing=true;socket.close();},step(now){
        if(socket.readyState!==1||!joined)return;
        if(pending){if(now>=due){send(pending);due=now+6500;}return;}
        if(!live){
            if(dead&&now>=due) action(failedRevive||serial%5===4?'travel':'revive',{targetMapId:'mengzhong',mode:'solo'});
            return;
        }
        if(inTown&&!town){if(now>=due)action('travel',{targetMapId:mapId,mode:solo?'solo':'multi'});return;}
        if(stress&&t0&&now>=nextEvent){
            // The burst test aligns events. In a long run, distribute each group over its minute.
            const period=Number(process.env.QA_EVENT_PERIOD||60000);
            const round=Math.floor((now-t0-(endurance?period*((i*71)%n)/n:0))/period);
            if(round!==previousEvent){
                previousEvent=round;
                const group=(i+round)%20;
                if(endurance&&group===5){
                    action('save_auto_recycle',{settings:{enabled:Math.floor(round/20)%2===0,tiers:['入门','成长']}});return;
                }
                if(endurance&&arena){
                    if((i+round)%5===0)recoveryAt=now+1200;
                    // Rotate the engagement within the hotspot by position, without changing server damage.
                    atk=now+(i%4)*110;
                }
                if(group===2||group===4){rejoin=true;live=false;socket.close();return;}
                if(group===3&&!town&&!arena){action('travel',{targetMapId:'mengzhong',mode:'solo'});return;}
            }
            nextEvent=now+1000;
        }
        if(now-ping>17000){send({type:'ping'});ping=now;}
        if(town&&i%3!==0)return;
        lastInput=now;
        let goal,d=Infinity;
        // A sustained campaign must keep moving, even when the current auto-target lies behind a wall.
        const stuck=endurance&&now<recoveryAt;
        for(const m of monsters.values())if(m.hp>0&&!stuck){
            const dist=Math.hypot(x-m.x,y-m.y);
            if(dist<d){goal=m;d=dist;}
            if(boss&&m.kind==='evilCentipede'){goal=m;d=dist;break;}
        }
        if(endurance&&now-lastWork>30000){
            lastWork=now;recoveryAt=now+900;
        }
        const fast=chase&&pk;
        if(fast&&goal&&now-lastFocus>=200&&(goal.id!==focus||now>=refresh)){
            send({type:'field.focus',targetId:goal.id});
            focus=goal.id;lastFocus=now;refresh=now+3000;
        }
        const sidestep=fast&&goal&&((now-t0+slot*113)%4600)<600&&now+280>=atk;
        if(goal&&d<1.65&&!sidestep){
            if(lastMove){send(encodeClientMoveBinary(4,x,y,goal.x>=x?1:-1,false,++seq));lastMove=false;}
            if(now>=atk){
                const swing={targetKind:pk?'player':'monster',targetId:goal.id,ability:arena?'liehuo':'cisha',direction:{x:goal.x>=x?1:-1,y:0},origin:{x,y}};
                send({...swing,type:'field.attack_start'});
                const owner=socket;setTimeout(()=>{if(live&&!pending&&socket===owner)send({...swing,type:'field.attack'});},360);
                const concentrated=endurance&&arena&&(now-t0)%120000<40000;
                atk=now+(arena?endurance&&!concentrated?1750:700:1100);attempts++;
            }
        }else{
            const angle=goal?Math.atan2(goal.y-y,goal.x-x):a+(now-t0)/2100;
            const dir=angle+(sidestep?(slot%2?-1:1)*Math.PI/2:0);
            const stride=fast ? .16 : dense&&!solo ? .38*nearMs/150 : .38;
            const dx=stride*Math.cos(dir),dy=stride*Math.sin(dir);
            x+=dx;y+=dy;lastMove=true;
            send(encodeClientMoveBinary(town?3:4,x,y,dx>=0?1:-1,true,++seq));inputs++;
        }
    }});
    function listen(socket){
    socket.on('open',()=>send({type:'auth',platform:data.platform||platform,protocol:PROTOCOL,rules:RULESET,clientVersion:RELEASE,token:data.token}));
    socket.on('close',(code,reason)=>{
        live=false;
        if(closing)return;
        joined=false;dead=false;
        if(!rejoin&&++disconnects<3)console.error('disconnected',code,String(reason));
        rejoin=false;
        setTimeout(()=>{if(!closing)open();},320);
    });
    socket.on('error',()=>{errors++;});
    socket.on('message',raw=>{
        if(closing||rejoin)return;
        bytes+=raw.length;packets++;
        const receipt=Date.now();
        for(const {message:m,time} of decodeServerFrames(raw,receipt)){
            if(m instanceof Uint8Array){
                if(m[0]===BIN_OP_TOWN_MOVES){
                    const list=decodeTownMovesBinary(m,stream.ids,stream.history);
                    if(!list.length)errors++;
                    if(!remote)countDelay('townMove',receipt-time);
                }
                if(m[0]===BIN_OP_FIELD_TICK){
                    const tick=stream.decode(m);
                    if(!tick){
                        if(errors++<3)console.error('tick',i,scene(),live,stream.ids.size,Buffer.from(m.subarray(0,26)).toString('hex'));
                        continue;
                    }
                    if(!remote){
                        const age=receipt-time;
                        for(const t of tick.as??[]){
                            countDelay(t[1]===1&&t[2]===uid?'incomingSwing':t[1]?'watchPk':'watchHunt',age);
                            if(!t[1]){
                                const near=(x-t[5])**2+(y-t[6])**2<=16;
                                countDelay((boss?'boss':'other')+(near?'Near':'Far'),age);
                            }
                        }
                        for(const t of tick.at??[])if(t[1]===1&&t[2]===uid)countDelay('incomingRelease',age);
                        for(const h of tick.ht??[])if(h[0]&&h[1]===uid)countDelay(h[2]?'ownPkHit':'ownHuntHit',age);
                        if(tick.mv?.length)countDelay('movementBatch',age);
                    }
                    if(pk){
                        for(const [id,x,y] of tick.mv||[])monsters.set(id,{id,x,y,hp:1});
                    }else for(const [id,x,y,,,hp] of tick.ms||[])monsters.set(id,{...monsters.get(id),id,x,y,hp});
                    for(const h of tick.ht||[])if(h[0]===1&&h[1]===data.user.userId)hits++;
                }
                continue;
            }
            if(m.type==='connected'){if(pending)send(pending);else join();}
            if(m.type==='role.action.ack'&&m.reqId===pending?.reqId){
                const kind=pending.action;pending=null;confirmed++;
                if(kind==='revive'){dead=false;live=true;revives++;x=m.result.x;y=m.result.y;}
                if(kind==='travel'){
                    if(!inTown)returns++;else travelled++;
                    send({type:inTown?'town.leave':'field.leave'});live=false;dead=false;inTown=!inTown;failedRevive=false;
                    x=m.posX;y=m.posY;monsters.clear();due=Date.now()+600;join();
                }
            }
            if(m.type==='role.action.error'&&pending?.reqId===m.reqId){
                if(actionErrors++<4)console.error('action',i,pending.action,m.errorCode,m.message,{inTown,joined,dead,failedRevive});
                pending=null;due=Date.now()+1300;
                if(dead)failedRevive=true;
            }
            if(m.type==='field.player.revive'&&m.userId===uid){dead=false;live=true;x=m.x;y=m.y;}
            if(m.type==='field.player.leave')monsters.delete(pk?m.userId:-1);
            stream.observe(m);
            if(m.type==='field.snapshot'||m.type==='town.snapshot'){
                joined=true;({x,y}=m.self);if(first){ready++;first=false;}else rejoins++;live=true;dead=false;
                monsters.clear();
                if(mapId==='womaTemple')mx=Math.max(mx,raw.length);
                if(pk){
                    for(const v of m.players)monsters.set(v.userId,{...v,id:v.userId});
                }else for(const v of m.monsters||[])monsters.set(v.id,v);
            }
            if(pk&&m.type==='field.player.join')monsters.set(m.player.userId,{...m.player,id:m.player.userId});
            if(pk&&m.type.startsWith('field.monster'))continue;
            if(m.type==='field.summary'&&!pk){
                if(mapId==='womaTemple')mx=Math.max(mx,raw.length);
                for(let j=0;j<m.data.length;j+=5){
                    const [id,sx,sy,hp]=m.data.slice(j,j+4);monsters.set(id,{id,x:sx/100,y:sy/100,hp});
                }
            }
            if(joined&&!inTown&&m.type==='field.player.death'&&m.userId===uid){live=false;dead=true;deaths++;due=Date.now()+900;}
            if(m.type==='error'&&m.code==='PENDING_DEFEAT'){joined=true;live=false;dead=true;failedRevive=true;due=Date.now();continue;}
            if(m.type==='field.monster.death'){if(m.reward)rewards++;monsters.delete(m.monsterId);}
            if(m.type==='field.monster.spawn'&&m.monster)monsters.set(m.monster.id,m.monster);
            if(m.type==='field.combat.hit')for(const h of m.hits)if(h.attackerKind==='player'&&h.attackerId===data.user.userId)hits++;
            if((m.type==='field.position'||m.type==='town.position')&&Number.isFinite(m.x)){x=m.x;y=m.y;corrections++;}
            if(m.type==='error'&&errors++<4)console.error('world',m.code);
        }
    });
    }
    open();
}
async function run(){
    const seconds=Number(process.env.SECONDS_PER_STAGE||12);
    const stages=(process.env.STAGES||'50,100,200,300,400,500,600').split(',').map(Number);
    if(remote&&stages.length!==1)throw Error('Use a distinct staging session fixture per stage');
    for(const n of stages){
        if(composite&&n<70)throw Error('Use at least 70 players for a 40-player hotspot');
        deaths=returns=travelled=confirmed=revives=rejoins=actionErrors=corrections=0;
        const loginAt=Date.now();
        bots=[];waiting=disconnects=errors=ready=mx=0;
        for(let i=0;i<n;i+=10){
            await Promise.all(Array.from({length:Math.min(10,n-i)},(_,j)=>enter(i+j,n)));
            await sleep(40);
        }
        const deadline=Date.now()+45000;
        while(ready<n&&Date.now()<deadline)await sleep(100);
        if(ready!==n)throw Error('Only '+ready+'/'+n+' players joined');
        const entryMs=Date.now()-loginAt;
        t0=Date.now();
        let phase=0;
        const ticker=setInterval(()=>{
            const t=Date.now();
            for(const b of bots){
                if(chase&&b.duel || b.near&&phase%nearMs===0 || !b.near&&phase%150===0)b.step(t);
            }
            phase+=chase||dense?50:150;
        },chase||dense?50:150);
        await sleep(3500);
        sampleSteady=false;lateDelays.clear();delays.clear();bytes=packets=hits=attempts=inputs=rewards=0;
        const start=Date.now(),mono=performance.now(),samples=[];
        let latest=0,peakDelay=0,maxBacklog=0,windows=0,wire=0;
        proxy?.stats();
        const sample=()=>({live:bots.filter(b=>b.active()).length,acting:bots.filter(b=>b.recent(Date.now())).length,revives,deaths,returns,travelled,confirmed,rejoins,actionErrors,corrections,errors,disconnects});
        let lastReport=0,bad=0,minutePeak=0,minuteWire=0,minuteSteps=0;
        let lastCheck=performance.now(),lastWall=Date.now();
        while(performance.now()-mono<seconds*1000){
            await sleep(1000);
            if(endurance&&(performance.now()-lastCheck>30000||Date.now()-lastWall>30000))throw Error('Interrupted continuous campaign');
            lastCheck=performance.now();lastWall=Date.now();
            const h=await health();
            const link=proxy?.stats();peakDelay=Math.max(peakDelay,link?.peakDelayMs||0);maxBacklog=Math.max(maxBacklog,link?.backlogMs||0);
            wire+=h.performance.wireBps;windows++;
            minutePeak=Math.max(minutePeak,link?.backlogMs||0);
            minuteWire+=h.performance.wireBps;minuteSteps++;
            if(endurance&&h.world.failures>0)throw Error('Failed simulation tick');
            if(samples.length>=600)samples.shift();
            samples.push({...h.performance,...h.world,online:h.onlineCount,top:h.bandwidth.topTypes});
            if(!remote&&process.env.QA_WINDOWS==='1'&&process.env.QA_STOP){
                require('node:fs').appendFileSync(process.env.QA_STOP+'.timing',
                    JSON.stringify({sec:windows,bps:h.performance.wireBps,top:h.bandwidth.topTypes,...link})+'\n');
            }
            const elapsed=Math.floor((performance.now()-mono)/1000);
            // Report the tail separately, without dropping the simultaneous-start
            // burst from the main latency statistics.
            if(elapsed>=8)sampleSteady=true;
            if(elapsed-lastReport>=60){
                const status=sample();lastReport=elapsed;
                const minuteSamples=samples.slice(-minuteSteps);
                const minute={maxBacklog:minutePeak,wireBps:Math.round(minuteWire/minuteSteps),p95Ms:q(minuteSamples.map(s=>s.p95Ms),.95),minHz:q(minuteSamples.map(s=>s.hz),0)};
                console.log(JSON.stringify({scenario,n,elapsed,...status,hits,attempts,inputs,rewards,link,minute,sample:samples.at(-1)}));
                minutePeak=minuteWire=minuteSteps=0;
                if(endurance){
                    bad=(status.acting<n*.7||minute.maxBacklog>2000||h.world.hz<18||h.performance.rssMiB>3200||h.performance.freeMiB<800||
                        h.performance.dbWaitMs>500||link?.backlogMs>2000)?bad+1:0;
                    if(bad>=3||h.world.failures>0||errors||disconnects||actionErrors)throw Error('Soak check failed at '+elapsed);
                }
            }
            if(process.env.QA_STOP&&require('node:fs').existsSync(process.env.QA_STOP))throw Error('Supervisor stop');
        }
        const dt=(performance.now()-mono)/1000;
        clearInterval(ticker);
        const final=sample();
        const endBytes=bytes,endPackets=packets;
        if(endurance){
            const until=Date.now()+12000;
            while(bots.some(b=>b.pending())&&Date.now()<until)await sleep(40);
            if(bots.some(b=>b.pending()))throw Error('Unconfirmed action during drain');
            Object.assign(final,{confirmed,actionErrors,errors,disconnects});
        }
        const stat=(name,p=1)=>q(samples.map(s=>s[name]),p);
        console.log(JSON.stringify({scenario,chase,ageMs:latencyReport(),after8sMs:latencyReport(lateDelays),nearMs:dense?nearMs:undefined,n,dt,entryMs,linkRate,peakDelay,maxBacklog,...final,entered:ready,activeAtEnd:bots.filter(b=>b.active()).length,onlineMin:stat('online',0),disconnects,errors,waiting,inputs,attempts,hits,rewards,maxZumaPacket:mx,
            wsBytesSec:Math.round(endBytes/dt),wsPacketsSec:Math.round(endPackets/dt),
            meanBitsSec:Math.round(wire/windows),wireP95:stat('wireBps',.95),
            minHz:stat('hz',0),failedTicks:stat('failures'),max1sP95:stat('p95Ms'),peakRSS:stat('rssMiB'),peakHostCPU:stat('cpuPercent'),top:samples.at(-1).top}));
        for(const b of bots)b.close();
        await sleep(9000);
    }
}
async function load(){
    const child=remote?null:fork(__filename,['server'],{env:{...process.env,ALLOW_MOCK_TAP_AUTH:'true',STRICT_FIELD_ENTRY:'true'}});
    try{
        if(child)await new Promise((resolve,reject)=>{child.once('message',resolve);child.once('exit',()=>reject(Error('Server exit')));});
        if(!remote&&(linkRate||process.env.QA_LATENCY)){
            proxy=await require('./loopback-link.cjs').link({port,rate:linkRate,latency:+process.env.QA_LATENCY||0,jitter:+process.env.QA_JITTER||0,stall:+process.env.QA_STALL||0});
            host='http://127.0.0.1:'+proxy.port;
        }
        await run();
    }finally{for(const b of bots)b.close();proxy?.close();if(child?.connected){
            const stopped=new Promise((resolve,reject)=>child.once('exit',code=>code===0?resolve():reject(Error('QA server exit '+code))));
            child.disconnect();await stopped;
        }
        if(!remote)await require('../src/db').closePool();}
}
(process.argv[2]==='server'?serve():load()).catch(e=>{console.error(e);process.exit(1);});
