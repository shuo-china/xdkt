const test=require('node:test');
const assert=require('node:assert/strict');
const {wsHub}=require('../src/ws/wsHub');
const {fieldPresence}=require('../src/ws/fieldPresence');
const {focusOpponent,clearDuel,isOpponent,forgetOpponent}=require('../src/ws/PkSync');
const core='../../Project/assets/scripts/';
const {decodeServerFrames}=require(core+'core/ProtocolV2');
const {RoomStream,decodeTownMovesBinary}=require(core+'core/PresenceBinaryCodec');
const {RemoteMotion,MotionTrack}=require(core+'network/Motion');
const {ActorPacing}=require(core+'network/ActorPacing');
const {OutboundQueue}=require('../src/ws/OutboundQueue');
const profile={level:40,moveSpeed:4.6,stats:{
    maxHp:500,hpRegenMilli:0,attackRange:[30,30],defenseRange:[0,0],attackIntervalMs:500,
    attackLuck:0,criticalRateBps:0,criticalDamageBps:15000,monsterDamageBonusBps:0,
    skills:{cisha:4,gongsha:0,liehuo:0,kaitian:0,zhuri:0}
}};

function scene(t,n){
    let now=Date.now();
    t.mock.method(Date,'now',()=>now);
    const room=fieldPresence.getOrCreateRoom('pvp-'+n,'squareForest',true);
    const streams=new Map(),players=room.players;
    for(let id=1;id<=n;id++){
        const frames=[],stream=new RoomStream();
        const ws={readyState:1,OPEN:1,bufferedAmount:0,send(b){
            for(const {message:m,time}of decodeServerFrames(b)){
                if(m instanceof Uint8Array){
                    if(m[0]===1)frames.push({tick:{town:decodeTownMovesBinary(m,stream.ids,stream.history)},time});
                    if(m[0]===2){const tick=stream.decode(m);assert.ok(tick);frames.push({tick,time});}
                }else{stream.observe(m);frames.push({msg:m,time});}
            }
        },close(){}};
        streams.set(id,{ws,frames});
        wsHub.register({ws,userId:id,nickname:'test-'+id,sessionId:'',platform:'dev',clientVersion:'2.0.0',connectedAt:now,lastSeenAt:now,supportsBinary:true});
        room.enterWithProfile(id,'test-'+id,{pkMode:'all'},profile);
    }
    function drain(){for(const {ws}of streams.values())wsHub.flush(ws);}
    function clear(){drain();for(const {frames}of streams.values())frames.length=0;}
    function events(id,tag){return streams.get(id).frames.flatMap(r=>r.tick?.[tag]??[]);}
    function messages(id){return streams.get(id).frames.map(r=>r.msg).filter(x=>x);}
    const monster=room.monsters.get(1);
    room.monsters.clear();
    t.after(()=>{for(const [id,{ws}]of streams)wsHub.unregister(id,ws);fieldPresence.clear();});
    const a=players.get(1),b=players.get(2),{x,y}=room.meta.config.heroSpawn;
    for (const p of players.values()){
        const id=p.userId;
        Object.assign(p,{x:id===1?x:id===2?x+1.5:x+6,y:id<=2?y:y+(id%3)*1.4,pkMode:'all',moveAllowance:5});
        room.playerIndex.update(p);
    }
    clear();
    assert.ok(a.visiblePeers.has(2)&&b.visiblePeers.has(1));
    return {room,monster,a,b,x,y,drain,clear,events,messages,advance:s=>now+=s};
}

for(const n of [2,5,40])test(n+' players: movement, windup, release and hit bypass the room batch exactly once',t=>{
    const {room,a,b,x,y,drain,clear,events,advance}=scene(t,n);
    const swing={targetKind:'player',targetId:2,facing:1,ability:'cisha'};
    focusOpponent(room,1,2);
    assert.ok(isOpponent(a,b,Date.now()));
    advance(60);
    room.move(2,{x:x+1.51,y:y+.14,facing:-1,moving:true,cseq:1});
    assert.equal(events(1,'mv').length,1);
    if(n>4)assert.equal(events(3,'mv').length,0);
    advance(55);
    room.move(2,{x:x+1.51,y:y+.14,facing:-1,moving:false,cseq:2});
    assert.equal(events(1,'mv').length,2);
    assert.equal(events(1,'mv').at(-1)[4],0);
    room.publishTick(Date.now());drain();
    assert.equal(events(1,'mv').length,2);
    if(n>4)assert.deepEqual(events(3,'mv').map(m=>m[4]),[1,0]);
    clear();
    advance(1500);room.handleAttackStart(1,swing);
    assert.equal(events(2,'as').length,1);
    assert.equal(events(1,'as').length,0);
    room.publishTick(Date.now());drain();
    assert.equal(events(2,'as').length,1);
    advance(300);room.handleAttack(1,swing);
    assert.equal(b.hp,470);
    assert.equal(events(2,'at').length,1);
    assert.equal(events(2,'ht').length,1);
    assert.equal(events(1,'ht').length,1);
    if(n===5)room.leave(5);
    room.publishTick(Date.now());drain();
    assert.equal(events(2,'at').length,1);
    assert.equal(events(2,'ht').length,1);
    assert.equal(events(1,'ht').length,1);
    assert.equal(events(2,'at')[0][12],events(2,'as')[0][9]);
    if(n>4)assert.equal(events(3,'at').length,1);
});

for(const load of [0,2])test('a prior area hit cannot rewind the health bar after a direct strike at pressure '+load,t=>{
    // Keep the previous 40-player test's bandwidth counters out of this fixture.
    t.mock.method(wsHub,'getBandwidthLoadLevel',()=>load);
    const {room,b,events,advance,drain}=scene(t,5);
    const swing={targetKind:'player',targetId:2,facing:1,ability:'cisha'};
    advance(1500);
    room.handleAttackStart(1,swing);
    advance(300);
    const observer=room.players.get(3);
    observer.x=b.x;observer.y=b.y+1.8;
    room.playerIndex.update(observer);
    b.hp=486;
    room.pendingTickHits.push({attackerKind:'player',attackerId:3,targetKind:'player',targetId:2,
        amount:14,critical:false,targetHp:486,targetMaxHp:500});
    room.handleAttack(1,swing);
    const bars=id=>events(id,'ht').filter(h=>h[2]===1&&h[3]===2).map(h=>h[6]);
    assert.deepEqual(bars(1),[486,456]);
    assert.deepEqual(bars(2),[486,456]);
    room.publishTick(Date.now());drain();
    for(const id of [1,2])assert.deepEqual(bars(id),[486,456]);
    if(load===0)assert.deepEqual(bars(3),[486,456]);
    else {
        // The unrelated follow-up may be folded into a health sample only.
        assert.deepEqual(bars(3),[486]);
        room.tick();drain();
        assert.deepEqual(events(3,'hp').filter(h=>h[0]===2).map(h=>h[1]),[456]);
    }
});

test('locked targets receive a quick perpendicular turn even when facing is unchanged',t=>{
    const {room,x,y,events,advance}=scene(t,40);
    focusOpponent(room,1,2);
    advance(52);
    room.move(2,{x:x+1.64,y,facing:1,moving:true,cseq:1});
    advance(25);
    room.move(2,{x:x+1.64,y:y+.10,facing:1,moving:true,cseq:2});
    assert.equal(events(1,'mv').length,2);
    assert.ok(events(1,'mv')[1][2]>events(1,'mv')[0][2]);
    assert.equal(events(3,'mv').length,0);
});

test('focus is bounded by the current view, PK mode, life and expiry',t=>{
    const {room,a,b,advance}=scene(t,5);
    const paired=()=>isOpponent(a,b,Date.now());
    const select=()=>{advance(201);focusOpponent(room,1,2);};
    a.pkMode='peace';select();assert.ok(!paired());
    a.pkMode='all';b.dead=true;select();assert.ok(!paired());
    b.dead=false;a.visiblePeers.delete(2);select();assert.ok(!paired());
    a.visiblePeers.add(2);select();assert.ok(paired());
    advance(4501);assert.ok(!paired());
    select();forgetOpponent(a,2);assert.ok(!paired());
    select();clearDuel(room,b);assert.ok(!paired());
    select();focusOpponent(room,1,0);assert.ok(!paired());
});

test('explicit teleport remains a snap and follows older queued positions',()=>{
    const frames=[],out=new OutboundQueue(w=>frames.push(w),()=>{},()=>2);
    out.tick({mv:[[2,1,2,1,1,3]]},2);
    const snap={type:'field.player.move',mapId:'squareForest',userId:2,x:19,y:3,seq:4,moving:false,snap:true};
    const {encodeV2}=require(core+'core/ProtocolV2');
    out.send(encodeV2(snap,Date.now()),snap.type,snap,1);
    assert.equal(frames.length,1);
    const list=decodeServerFrames(frames[0]);
    assert.equal(list.length,2);
    assert.deepEqual(list[1].message,snap);
    out.dispose();
});

test('live playback consumes the newest turn and stop immediately with bounded extrapolation',()=>{
    const track=new MotionTrack();
    track.record(0,0,true,1000,1010);track.record(.23,0,true,1050,1060);
    track.sample(1050,4.6,true);assert.equal(track.x,.23);
    track.record(.23,.23,true,1100,1110);
    track.sample(1120,4.6,true);
    assert.equal(track.x,.23);assert.ok(track.y>.23);
    track.sample(2100,4.6,true);assert.ok(track.y<=.63);
    track.record(.23,.25,false,1110,1115);track.record(999,999,true,1100,1116);
    track.sample(2101,4.6,true);assert.ok(track.stopped);assert.equal(track.y,.25);
    const v={renderX:0,renderY:0,targetX:8,targetY:0},motion=new RemoteMotion();
    motion.record(v,8,0,false,2010);
    for(let i=0;i<60;i++){
        const prev=v.renderX;motion.render(v,2010+16*i,1/60,4.6,true);
        assert.ok(v.renderX-prev<=16/60+1e-6&&v.renderX>=prev);
    }
    assert.equal(v.renderX,8);
    motion.record(v,-26,0,false,3300,true);
    v.targetX=-26;motion.render(v,3300,1/60,4.6,true);assert.equal(v.renderX,-26);
});

test('short turn detection, focus renewal and clearing',()=>{
    const p=new ActorPacing(), ids=[],send=id=>!!ids.push(id);
    p.track(7,5000,send);p.track(7,5050,send);p.track(7,8000,send);p.track(0,8010,send);
    assert.deepEqual(ids,[7,7,0]);
    p.sent(.2,0,true);
    assert.ok(!p.turn(.1,0)&&p.turn(0,-.1)&&p.turn(-.2,0));
    p.reset();assert.ok(!p.turn(-.2,0));
});

const {actorPriority,newerMovement}=require(core+'core/ActorSync');
const {publishMovement,visibleMoves,collectMovement}=require('../src/ws/ActorMovement');

for(const load of [0,2])test('a nearby peaceful observer sees a hunt, then a duel on the same timeline at pressure '+load,t=>{
    t.mock.method(wsHub,'getBandwidthLoadLevel',()=>load);
    const {room,monster,a,b,x,y,drain,clear,events,advance}=scene(t,40);
    a.pkMode=b.pkMode='peace';
    room.monsterIndex.clear();
    monster.maxHp=1500;
    room.monsters.set(monster.id,monster);
    room.respawnMonsterAt(monster,{x,y:y+1.35},Date.now());
    clear();advance(2000);
    room.move(1,{x:x-.13,y,cseq:1,moving:true,facing:-1});
    drain();
    assert.equal(events(2,'mv').length,1);
    assert.deepEqual(events(3,'mv').map(m=>m[4]),[1]);
    advance(50);
    room.move(1,{x:x-.13,y,cseq:2,moving:false,facing:-1});
    drain();
    assert.equal(events(2,'mv').length,2);
    room.publishTick(Date.now());drain();
    assert.equal(events(2,'mv').length,2);
    const hunt={targetKind:'monster',targetId:monster.id,ability:'cisha',facing:1};
    advance(1000);room.handleAttackStart(1,hunt);
    drain();assert.equal(events(2,'as').length,1);
    assert.equal(events(2,'as')[0][1],0);
    assert.equal(events(3,'as').length,1);
    advance(310);room.handleAttack(1,hunt);
    assert.equal(events(1,'ht').filter(h=>h[2]===0&&h[3]===monster.id).length,1);
    drain();assert.equal(events(2,'at').length,1);
    assert.equal(events(3,'at')[0][12],events(3,'as')[0][9]);
    room.publishTick(Date.now());drain();
    assert.equal(events(2,'at').length,1);
    assert.equal(events(2,'as').length,1);
    assert.ok(monster.hp<1500);
    assert.equal(events(1,'ht').filter(h=>h[2]===0&&h[3]===monster.id).length,1);
    assert.equal(events(3,'at').length,1);
    assert.equal(events(3,'as').length,1);
    a.pkMode='all';
    const duel={targetKind:'player',targetId:2,ability:'cisha',facing:1};
    advance(1100);room.handleAttackStart(1,duel);
    assert.equal(events(2,'as').length,2);
    advance(310);room.handleAttack(1,duel);
    assert.equal(events(2,'at').length,2);
    room.publishTick(Date.now());drain();
    for(const id of [2,3]){
        assert.equal(events(id,'as').length,2);
        assert.deepEqual(events(id,'as').map(r=>r[9]),events(id,'at').map(r=>r[12]));
    }
    assert.equal(events(2,'ht').filter(h=>h[2]===1&&h[3]===2).length,1);
});

test('town and field use the same movement policy, without a repeat in the room sample',t=>{
    const {room,a,b,events,clear,drain}=scene(t,40);
    const now=Date.now();
    a.pkMode=b.pkMode='peace';
    for(const town of [true,false]) {
        clear();
        a.seq++;a.moving=true;
        publishMovement(room.players,a,now,true,.1,0,town);
        drain();
        const tag=town?'town':'mv';
        assert.equal(events(2,tag).length,1);
        assert.equal(events(2,tag)[0][0],a.userId);
        assert.equal(events(3,tag).length,1);
        const pending=collectMovement(room.players,now+50,true);
        assert.equal(visibleMoves(room.players,b,pending).length,0);
        assert.equal(visibleMoves(room.players,room.players.get(3),pending).length,0);
        a.seq++;a.moving=false;
        publishMovement(room.players,a,now+100,true,0,0,town);
        drain();
        for(const id of [2,3])assert.deepEqual(events(id,tag).map(m=>m[4]),[1,0]);
    }
});

test('outside AOI stays private and expired samples never replace a new pose',t=>{
    const {room,a,b,events,drain}=scene(t,5);
    b.visiblePeers.delete(1);
    publishMovement(room.players,a,Date.now(),true,.2,0,false);drain();
    assert.equal(events(2,'mv').length,0);
    assert.equal(actorPriority(1,40,true,false),3);
    assert.equal(actorPriority(64,40,true),0);
    assert.equal(actorPriority(15,40),1);
    assert.equal(actorPriority(25,40),2);
    assert.ok(newerMovement(1,65535));
    assert.ok(!newerMovement(65535,1));
    assert.ok(!newerMovement(65536,65536));
    const p=new ActorPacing();
    p.nearUntil=500;
    assert.equal(p.period(200,false,true,0,0,false),.09);
    assert.equal(p.period(200,true,true,0,0,false),.05);
    assert.equal(p.period(200,false,true,.1,0,true),.025);
    assert.equal(p.period(600,false,true,0,0,false),.15);
    p.reset(); assert.equal(p.nearUntil,0);
});

test('a brief turn beyond the live radius keeps its cadence, then expires or leaves',t=>{
    const {room,a,b,events,drain,clear}=scene(t,40);
    const {forgetMovement}=require('../src/ws/ActorMovement');
    const start=Date.now(), priorities=[];
    const send=wsHub.sendTownMoves.bind(wsHub);
    t.mock.method(wsHub,'sendTownMoves',(uid,moves,peers,priority,turn)=>{
        if(uid===2)priorities.push(priority);
        send(uid,moves,peers,priority,turn);
    });
    const move=(d,ms)=>{
        a.x=b.x-d;a.seq++;a.moving=true;
        publishMovement(room.players,a,start+ms,false,.1,0,true);
        drain();
    };
    move(3.9,0);move(4.2,120);move(4.1,330);move(4.1,460);
    assert.equal(events(2,'town').length,4);
    assert.deepEqual(priorities,[1,1,1,2]);
    clear();move(3.9,600);forgetMovement(a,2);move(4.2,730);
    assert.equal(events(2,'town').length,2);
    assert.deepEqual(priorities.slice(-2),[1,2]);
});

test('town batches share a frame and preserve direction, stop and scene boundaries',()=>{
    const packets=[];
    const q=new OutboundQueue(b=>packets.push(decodeServerFrames(b)),()=>{},()=>2);
    const peers=new Map([[1,{slot:1}],[2,{slot:2}]]);
    const ids=new Map([[1,1],[2,2]]), receiver=new RoomStream();
    q.townMoves([[1,1,1,1,1,1]],peers,2);
    q.townMoves([[1,2,1,1,1,2],[2,3,1,1,1,3]],peers,2);
    q.townMoves([[1,1,1,-1,1,4]],peers,1);
    q.townMoves([[1,1,1,-1,0,5]],peers,1);
    q.tick({mv:[[2,1,1,-1,1,6]]},0);
    assert.equal(packets.length,1);
    assert.equal(packets[0].length,4);
    assert.deepEqual(packets[0].slice(0,-1).map(({message})=>decodeTownMovesBinary(message,ids,receiver.history).map(m=>m[5])),[[2,3],[4],[5]]);
    assert.equal(packets[0][3].message[0],2);
    q.dispose();
});

test('busy spectator deadlines never slide, and a direct update flushes them immediately',t=>{
    const writes=[];
    let now=5000;
    t.mock.method(Date,'now',()=>now);
    const q=new OutboundQueue(b=>writes.push(decodeServerFrames(b)),()=>{},()=>2);
    t.after(()=>q.dispose());
    const sample=(id,seq)=>({mv:[[id,1,1,1,1,seq]]});
    q.tick(sample(1,1),1);assert.ok(q.due>now && q.due<=5018);
    q.flush();
    now+=1;q.tick(sample(1,2),1);
    const deadline=q.due;
    assert.ok(deadline<=5062);
    now+=62;q.tick(sample(1,3),1);
    assert.ok(q.due<=deadline);
    assert.equal(writes.length,1);
    q.tick(sample(2,1),0);
    assert.equal(writes.length,2);
    const stream=new RoomStream();
    assert.ok(stream.decode(writes[0][0].message));
    assert.deepEqual(stream.decode(writes[1][0].message).mv.map(t=>[t[0],t[5]]),[[1,3],[2,1]]);
    q.flush();assert.equal(writes.length,2);
});

test('nearby runs under pressure coalesce to the most recent 100 ms sample',t=>{
    t.mock.method(wsHub,'getBandwidthLoadLevel',()=>2);
    const {room,a,events,drain,clear}=scene(t,40);
    const now=Date.now();
    for(const town of [false,true]){
        clear();
        a.moving=true;
        for(const i of [0,1]){
            a.x+=.1;a.seq++;
            publishMovement(room.players,a,now+i*100,i===0,.1,0,town);
        }
        drain();
        const list=events(2,town?'town':'mv');
        assert.equal(list.length,1);
        assert.equal(list[0][5],a.seq);
    }
});

for(const pending of [false,true])test('secondary hits keep HP order across a room shrink, prior damage '+pending,t=>{
    const {room,a,events,drain}=scene(t,5);
    const {sendStrike}=require('../src/ws/PkSync');
    const strike=[1,1,2,1,'cisha',0,1,Date.now(),a.x,a.y,1,0,20,320];
    const hit=(id,hp)=>({attackerKind:'player',attackerId:1,targetKind:'player',targetId:id,amount:10,
        critical:false,targetHp:hp,targetMaxHp:500,ability:'cisha',swingId:20});
    const hits=[hit(2,490),hit(3,470)];
    if(pending)room.pendingTickHits.push({...hit(3,480),attackerId:4,swingId:19});
    sendStrike(room,a,strike,hits);
    assert.deepEqual(events(1,'ht').map(v=>v[3]),pending?[2]:[2,3]);
    assert.equal(events(2,'at').length,1);
    room.leave(5);
    room.flushHits([...room.pendingTickHits,...hits]);drain();
    for(const id of [1,2,3]) {
        const records=events(id,'ht');
        assert.equal(records.filter(v=>v[3]===2).length,1);
        assert.deepEqual(records.filter(v=>v[3]===3).map(v=>v[6]),pending?[480,470]:[470]);
    }
});

test('a hidden or one-sided peer receives neither the fast action nor the room fallback',t=>{
    const {room,a,b,events,drain,advance}=scene(t,5);
    const {sendWindup}=require('../src/ws/PkSync');
    const action=[1,1,3,1,10000,a.x,a.y,1,0,45];
    room.pendingPlayerAttackStarts.push(action);
    a.visiblePeers.delete(2);
    assert.ok(b.visiblePeers.has(1));
    sendWindup(room,a,action);
    a.seq++;
    a.moving=true;
    publishMovement(room.players,a,Date.now(),true,.1,0,false);
    room.publishTick(advance(200));drain();
    for(const key of ['mv','as']){
        assert.equal(events(2,key).length,0);
        assert.equal(events(3,key).length,1);
    }
});

test('a waiting run takes a newer pose without extending its deadline or flattening a corner',t=>{
    for(const town of [true,false]){
        const frames=[],q=new OutboundQueue(b=>frames.push(...decodeServerFrames(b)),()=>{},()=>2);
        t.after(()=>q.dispose());
        const peers=new Map([[1,{slot:1}]]),ids=new Map([[1,1]]),stream=new RoomStream();
        const send=(m,turn=false)=>town?q.townMoves([m],peers,1,Date.now(),turn):q.tick({mv:[m]},1,Date.now(),turn);
        send([1,0,.1,1,1,1]);
        const due=q.due;
        assert.equal(q.replaceRun([1,0,.2,1,1,2],!town,Date.now()),false);
        assert.equal(q.replaceRun([1,0,.2,1,1,2],town,Date.now()),true);
        assert.equal(q.due,due);
        send([1,.1,.2,1,1,3],true);
        assert.equal(q.replaceRun([1,.2,.2,1,1,4],town,Date.now()),false);
        send([1,.2,.2,1,1,4]);
        send([1,.2,.2,1,0,5]);
        q.flush();
        const rows=frames.flatMap(({message})=>town?decodeTownMovesBinary(message,ids,stream.history):stream.decode(message).mv);
        assert.deepEqual(rows.map(r=>r[5]),[2,3,4,5]);
        assert.equal(rows.at(-1)[4],0);
    }
});

test('far players report actual turns early without raising idle or straight-line input rates',()=>{
    const pace=new ActorPacing();
    pace.sent(.3,0,true);
    assert.equal(pace.period(1000,false,true,0,.15,false,true),.025);
    assert.equal(pace.period(1000,false,true,.15,0,false,true),.15);
    assert.equal(pace.period(1000,false,true,0,.15,false,false),.15);
    assert.equal(pace.period(1000,false,true,.15,0,true,true),.025);
});

test('spectator playback does not replay the old segment on a turn, stop or fresh start',()=>{
    const player=new MotionTrack(true),monster=new MotionTrack();
    for(const track of [player,monster]){
        track.record(0,0,false,1000,1005);track.record(.15,0,true,1100,1105);
        track.record(.45,0,true,1200,1205);track.record(.45,.23,true,1300,1305);
        track.sample(1300,4.6);
    }
    assert.ok(monster.y<.23);
    assert.equal(player.y,.23);
    player.record(.45,.28,false,1340,1345);
    player.sample(1340,4.6);
    assert.equal(player.stopped,true);assert.equal(player.y,.28);
    player.sample(2500,4.6);assert.equal(player.y,.28);
    player.record(.3,.28,true,2800,2805);
    player.sample(2800,4.6);assert.equal(player.x,.3);
    player.sample(4800,4.6);assert.equal(player.x,.3);
    player.record(-4,20,true,2700,4900);player.sample(4900,4.6);assert.equal(player.x,.3);
});

test('wire estimate defers a spectator burst only once and urgent traffic still flushes in order',t=>{
    const {EgressBudget}=require('../src/ws/egressBudget');
    const link=new EgressBudget(250);
    assert.equal(link.spectatorWait(1000),0);
    link.spend(1500,1000);
    assert.equal(link.spectatorWait(1000),0);
    link.spend(6000,1000);
    assert.equal(link.spectatorWait(1000),18);
    assert.equal(link.spectatorWait(1023),1);
    assert.equal(link.spectatorWait(1024),0);

    let now=2000;
    const writes=[],pending=new Set();
    t.mock.method(Date,'now',()=>now);
    t.mock.method(global,'setTimeout',(fn,ms)=>{
        const timer={fn,ms};
        pending.add(timer);
        return timer;
    });
    t.mock.method(global,'clearTimeout',timer=>pending.delete(timer));
    const advance=ms=>{
        assert.equal(pending.size,1);
        const [timer]=pending;
        assert.equal(timer.ms,ms);
        pending.delete(timer);
        now+=ms;
        timer.fn();
    };
    const stream=new RoomStream();
    const q=new OutboundQueue(b=>writes.push(decodeServerFrames(b).map(f=>stream.decode(f.message).mv)),
        ()=>{},()=>0,()=>{},at=>link.spectatorWait(at));
    const sample=(id,seq)=>({mv:[[id,1,1,1,1,seq]]});
    link.spend(25000,now);
    q.tick(sample(1,1),1);
    advance(12);
    assert.equal(writes.length,0);
    advance(18);
    assert.equal(writes.length,1);
    assert.equal(pending.size,0);
    q.tick(sample(1,2),1);
    advance(12);
    assert.equal(pending.size,1);
    q.tick(sample(2,1),0);
    assert.equal(pending.size,0);
    assert.deepEqual(writes[1][0].map(m=>[m[0],m[5]]),[[1,2],[2,1]]);
    q.dispose();
});
