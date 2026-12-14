// Run from server with node --require tsx/cjs tests/battle-link.test.cjs
// Fault injection in memory only. No accounts, files outside this directory, HTTP or WS listeners.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {mock}=require('node:test'),Module=require('node:module');
const root=path.resolve(__dirname,'../..');
const client=n=>require(path.join(root,'Project/assets/scripts',n));
const server=n=>require(path.join(root,'server/src/ws',n));
const {originalData,economyConfig,loadJson}=server('fieldModel');
const {wsHub}=server('wsHub');
const {Battle}=client('core/Battle');
const {EconomyStore}=client('core/EconomyStore');
const {decodeV2,decodeServerFrames,encodeV2,RULESET}=client('core/ProtocolV2');
const {decodeClientMoveBinary,encodeFieldTickBinary}=client('core/PresenceBinaryCodec');
const {PauseController}=client('core/ProjectUIState');
const uid=921225,mapId='squareForest';
const stats={maxHp:500,hpRegenMilli:0,attackRange:[2,2],defenseRange:[0,0],attackIntervalMs:1386,
  criticalRateBps:0,criticalDamageBps:15000,attackLuck:0,monsterDamageBonusBps:0,
  skills:{gongsha:0,cisha:0,kaitian:0,liehuo:0,zhuri:0}};
const profile={level:1,outfitId:'hero_01',weaponId:'',moveSpeed:3.5,stats};
const role={profile,mapId:'multi:'+mapId,posX:-4,posY:-3};
let readRole;
const original=Module._load;
Module._load=function(id,...args){
  if(id==='cc')return {Color:class{}};
  if(id==='../OutfitBackAccessory'||id==='../HeroAppearance')return {};
  if(id==='../SwordEffectRenderer'||id==='./network/LoginSession')return {};
  if(id==='../services/roleService'&&args[0].filename.endsWith('fieldPresence.ts'))
    return {...original.call(this,id,...args),loadAuthoritativeRoleProfile:async()=>readRole()};
  if(id==='../services/killSettlement')return {...original.call(this,id,...args),deliverMonsterKill(){throw Error('unexpected death')}};
  return original.call(this,id,...args);
};
const {fieldPresence:service}=server('fieldPresence');
const {FieldMultiplayerController}=client('FieldMultiplayerController');
const {OnlineSaveSession}=client('OnlineSaveSession');
const {WorldEvents}=client('network/WorldEvents');
Module._load=original;
const noop=()=>{},origWs=globalThis.WebSocket;
mock.timers.enable({apis:['Date','setInterval','setTimeout'],now:1800000000000});
const dbFree=wsHub.onDisconnect(id=>service.leave(id));
const originalStrict=process.env.STRICT_FIELD_ENTRY;
process.env.STRICT_FIELD_ENTRY='true';
async function run(fault,players=3,seconds=60,duel=false,shortGapMs=0) {
  const kind=fault.replace(/ThenOk$/,'');
  const temporary=kind!==fault;
  const outageMs=shortGapMs||(seconds>=180&&['silent','closed','noAuth'].includes(kind)?45000:12000);
  const targetKind=duel?'player':'monster',targetId=duel?uid+1:1;
  const downlinkMs=kind==='delay'?350:kind==='slow'?1250:0;
  const initial=Date.now();
  const multi=players!==1;
  const room=service.getOrCreateRoom(multi?'multi:'+mapId:'solo:'+uid+':'+mapId,mapId,multi);
  room.ensureRunning=noop;
  const deer=room.monsters.get(1);
  const far=room.monsters.get(2);
  assert.equal(deer.kind,'deer');
  room.monsters.clear();room.monsterIndex.clear();room.monsters.set(1,deer);
  deer.maxHp=500;
  room.respawnMonsterAt(deer,{x:-2.5,y:-3},Date.now());
  deer.defenseRange=[0,0];deer.attackRange=[3,3];deer.searchTimerMs=0;
  if(kind==='missingSummary'){
    room.monsters.set(2,far);
    room.respawnMonsterAt(far,{x:36,y:39},Date.now());
  }
  const observed={starts:0,releases:0,hits:0};
  const viewer=Object.assign(new WorldEvents(),{emitFieldEvent(e){
    if(!disturbed)return;
    if(e.userId===uid&&e.targetKind===targetKind&&e.targetId===targetId){
      if(e.type==='player.attack_start')observed.starts++;
      if(e.type==='player.attack')observed.releases++;
    }
    if(e.type==='combat.hit')for(const h of e.hits){
      if(h.attackerId===uid&&h.targetKind===targetKind&&h.targetId===targetId)observed.hits++;
    }
  }});
  const viewerSocket={readyState:1,OPEN:1,bufferedAmount:0,send(bytes){
    for(const f of decodeServerFrames(bytes)){
      if(f.message instanceof Uint8Array)viewer.handleBinaryWsMessage(f.message);
      else viewer.receiveWorldEvent(f.message);
    }
  }};
  const battle=new Battle(originalData,room.meta.config);
  battle.units=battle.units.slice(0,2);
  const eco=new EconomyStore(economyConfig,loadJson('backpack-catalog.json').items,
     loadJson('recovery-stones.json').items,{getItem:()=>null,setItem:noop});
  battle.attachEconomy(eco,battle.map,false);
  battle.multiplayerAuthoritative=true;
  battle.applyAttributes({...battle.characterAttributes,maxHp:500,attackRange:[2,2],defenseRange:[0,0]});
  battle.hero.x=role.posX;battle.hero.y=role.posY;
  const log={fault,players,seconds,duel,pings:0,pongs:0,connects:0,enters:0,snapshots:0,attacks:0,shown:0,rejections:0,
    injected:0,decoded:0,firstFailedMs:null,lastFailedMs:null,
    sentStarts:0,sentReleases:0,hits:0,counters:0,offlineAt:[],disconnects:[],dropped:0,errors:[],decodeFailures:0,
    resumes:[],firstHit:null,firstCounter:null,death:0,far:0};
  let disturbed=false,started=0,paused=false;
  if(multi)wsHub.register({ws:viewerSocket,userId:uid+1,sessionId:'viewer',supportsBinary:true});
  for(let i=1;i<players;i++) room.enterWithProfile(uid+i,'actor'+i,{},profile,
    {authoritativeSpawn:i===1?{x:-4,y:duel?-1.5:10}:{x:25+i*2,y:4}});
  const wire=[],jobs=[],peers=[],failures=[];
  const elapsed=()=>Date.now()-started;
  const failing=()=>disturbed&&(!temporary||elapsed()<outageMs);
  const session=new OnlineSaveSession({});
  Object.assign(session,{userId:uid,active:true,syncedRaw:'memory',store:{currentRaw:'memory',getItem:()=>null},
    serverOrigin:'http://127.0.0.1:1',probeServer:async()=>false});
  const fakeScene={keys:new Set(),actors:new Map(),resetPointer:noop,battle,paused:false};
  const pauses=new PauseController(fakeScene);
  session.setOfflineHook(value=>{
    pauses.set('online-offline',value);paused=fakeScene.paused;
    if(disturbed)log.offlineAt.push({ms:elapsed(),value});
  });
  const originalDecode=session.fieldStream.decode.bind(session.fieldStream);
  session.fieldStream.decode=bytes=>{
    if(disturbed&&fault==='oneBadTick'&&!log.injected){
      // At the client's internal decoder only. All other messages remain exactly as encoded.
      bytes=bytes.slice(0,bytes.length-1);
      log.injected++;
    }
    const tick=originalDecode(bytes);
    if(!tick){
      log.decodeFailures++;
      log.firstFailedMs??=elapsed();log.lastFailedMs=elapsed();
    }else if(disturbed)log.decoded++;
    return tick;
  };
  readRole=()=>{
    if(disturbed&&['entryError','shortResume'].includes(fault)&&log.enters===2)throw Error('transient profile load failure');
    if(failing()&&kind==='entryMissing')return null;
    if(failing()&&kind==='denied')return {...role,mapId:'mengzhong'};
    if(failing()&&(kind==='defeat'||kind==='revive'&&log.enters===2))
      return {...role,profile:{...profile,pendingDefeat:true}};
    return multi?role:{...role,mapId};
  };
  globalThis.WebSocket=class {
    constructor(){
      this.readyState=0;
      this.peer={readyState:1,OPEN:1,bufferedAmount:0,send:bytes=>{
        if(failing()&&['silent','noWorld'].includes(kind)){log.dropped++;return;}
        if(failing()&&downlinkMs){
          setTimeout(()=>wire.push({ws:this,bytes}),downlinkMs);return;
        }
        if(failing()&&['noTicks','missingSummary','wrongMode','missingReady'].includes(kind)){
          for(const {message:m,time} of decodeServerFrames(bytes)){
            if((kind==='noTicks'&&m instanceof Uint8Array)||
               (kind==='missingSummary'&&m.type==='field.summary')||
               (kind==='missingReady'&&m.type==='field.ready')){log.dropped++;continue;}
            if(kind==='wrongMode'&&m.type==='field.snapshot'){m.mode='solo';log.injected++;}
            wire.push({ws:this,bytes:encodeV2(m,time)});
          }
          return;
        }
        wire.push({ws:this,bytes});
      }};
      peers.push(this.peer);log.connects++;
      if(!(failing()&&['silent','closed'].includes(kind)))setTimeout(()=>{
        this.readyState=1;this.onopen?.({});
      },1);
    }
    emit(msg){wire.push({ws:this,bytes:encodeV2(msg,Date.now())});}
    close(){
      if(this.readyState===3)return;
      this.readyState=this.peer.readyState=3;
      wsHub.unregister(uid,this.peer);
      this.onclose?.({});
    }
    send(raw){
      const {message:m}=decodeV2(new Uint8Array(raw));
      if(m.type==='ping'&&disturbed)log.pings++;
      if(['silent','uplink'].includes(kind)&&failing())return;
      if(m.type==='auth'){
        if(failing()&&kind==='noAuth')return;
        wsHub.register({ws:this.peer,userId:uid,sessionId:'mock',supportsBinary:true});
        this.emit({type:'connected',binary:true});return;
      }
      if(m.type==='ping'){
        if(failing()&&kind==='noWorld'){
          // A responsive gateway and even the correct timestamp cannot replace a room acknowledgement.
          this.emit({type:'pong',ts:m.ts});log.pongs++;return;
        }
        if(failing()&&kind==='wrongPong'){
          this.emit({type:'field.pong',mapId,joinId:m.joinId,ts:m.ts-1});log.pongs++;return;
        }
        if(m.joinId)service.probe(uid,m.joinId,m.ts);
        else this.emit({type:'pong',ts:m.ts,serverTime:Date.now()});
        return;
      }
      if(m.type==='role.pull'){this.emit({type:'role.sync',saveRevision:1});return;}
      if(m.type==='field.enter'){
        log.enters++;
        if(failing()&&kind==='noEnterReply')return;
        if(disturbed&&kind==='oldJoin'){
          this.emit({type:'field.snapshot',joinId:m.joinId-1,mapId,mode:'multi',farCount:0,
            self:{userId:uid,hp:1,maxHp:500},players:[],monsters:[]});
          this.emit({type:'field.ready',joinId:m.joinId-1,mapId});
          this.emit({type:'error',joinId:m.joinId-1,code:'PENDING_DEFEAT'});
          this.emit({type:'field.unavailable',joinId:m.joinId-1});
        }
        jobs.push(service.enter(uid,'hero',m,()=>wsHub.isCurrent(uid,this.peer)).catch(e=>{
          if(e.message!=='transient profile load failure')throw e;
          log.errors.push(e.message);this.emit({type:'field.unavailable',joinId:m.joinId});
        }));return;
      }
      if(m instanceof Uint8Array){service.move(uid,decodeClientMoveBinary(m));return;}
      if(m.type==='field.leave'){service.leave(uid);return;}
      if(m.type==='field.focus'){service.focus(uid,m.targetId);return;}
      if(m.type==='field.attack'&&failing()&&kind==='sendError'){log.injected++;throw Error('send failed');}
      if(failing()&&((m.type==='field.attack_start'&&kind==='loseStart')||
         (m.type==='field.attack'&&kind==='loseRelease'))){log.dropped++;return;}
      if(m.type==='field.attack_start'){
        if(disturbed&&!m.checkOnly){
          log.sentStarts++;
          if(kind==='stalePk'){
            const ack={type:'field.pk.windup',mapId,reqId:m.reqId,joinId:m.joinId,targetId};
            const previous=log.shown;
            for(const change of [{reqId:m.reqId-1},{joinId:m.joinId-1},{targetId:targetId+1}]){
              this.onmessage({data:encodeV2({...ack,...change},Date.now())});
              assert.equal(log.shown,previous,'stale PK receipt played the swing');
            }
          }
        }
        service.attackStart(uid,m);
        return;
      }
      if(m.type==='field.attack'){if(disturbed&&!m.checkOnly)log.sentReleases++;service.attack(uid,m);return;}
      failures.push(m.type);
    }
  };
  const host={battle,mapId,isMultiplayer:multi,playSound:noop,onMonsterAttack:noop,onMonsterDeath:noop,onMonsterSpawn:noop,
    onLocalHeroKilled(){log.death++;battle.hero.hp=0;battle.result='defeat';battle.setAutoBattle(false);},
    onMonsterHit:noop,onLocalHeroHit:noop,onLocalHeroHpSync:(hp,maxHp)=>Object.assign(battle.hero,{hp,maxHp}),
    resolveSafeLocalPosition:p=>battle.resolveNonOverlappingHeroPosition(p),relocateLocalHero:(x,y)=>battle.relocateHero({x,y}),
    getLocalAppearance:()=>({}),getPkMode:()=>duel?'all':'peace',getSkillToggles:()=>({}),
    spawnRemotePlayerDamage:noop,spawnRemotePlayerHitSpark:noop};
  const mc=new FieldMultiplayerController(session,host);
  if(duel)mc.canAttackRemote=id=>id===targetId;
  mc.upsertRemote=noop;
  mc.applyInitialNonOverlappingPlacement=p=>host.relocateLocalHero(p.x,p.y);
  mc.stepRemotePlayers=noop;
  session.subscribeFieldEvents(e=>{
    if(e.type==='snapshot')log.snapshots++;
    if(e.type==='summary')log.far+=e.data.length/5;
    if(!disturbed)return;
    if(e.type==='disconnected')log.disconnects.push(elapsed());
    if(e.type==='pk.rejected')log.rejections++;
    if(e.type==='combat.hit')for(const h of e.hits){
      if(h.attackerId===uid&&h.targetKind===targetKind&&h.targetId===targetId){
        log.hits++;log.firstHit??=elapsed();log.targetHp=h.targetHp;
      }
      if(h.targetId===uid&&h.attackerKind==='monster'){log.counters++;log.firstCounter??=elapsed();}
    }
  });
  async function drain(){
    do{
      await Promise.all(jobs.splice(0));
      for(const p of peers)wsHub.flush(p);
      if(multi)wsHub.flush(viewerSocket);
      for(const {ws,bytes} of wire.splice(0))ws.onmessage?.({data:bytes});
    }while(wire.length||jobs.length);
  }
  async function step(){
    const synced=battle.fieldSynchronized;
    for(let i=0;i<50;i++)mock.timers.tick(1);
    await drain();
    if(!paused&&!(disturbed&&kind==='idleLostRoom'&&elapsed()<23000)){
      battle.step();
      for(const e of battle.events.splice(0)){
        if(e.type==='attack'&&e.unit===0){
          assert(battle.fieldSynchronized && session.fieldLink.ready,'started before admission');
          if(disturbed){
            log.attacks++;
            if(temporary&&!failing())log.resumedAttackMs??=elapsed()-outageMs;
          }
          mc.notifyLocalAttackStart(e,()=>{if(disturbed)log.shown++;});
        }
        if(e.type==='attack-release'&&e.unit===0)mc.notifyLocalAttackRelease(e);
      }
      mc.update(.05);
    }
    if(!failing()||kind!=='stopRoom')room.tick();
    await drain();
    if(failing()&&kind==='stopRoom'){
      assert.equal(deer.hp,log.before.serverMonster);
      if(room.players.has(uid))assert.equal(room.players.get(uid).hp,log.before.serverHero);
    }
    if(disturbed&&!synced&&battle.fieldSynchronized)log.resumes.push(elapsed());
    assert.deepEqual(failures,[]);
  }
  const hp=()=>({hero:battle.hero.hp,monster:battle.units[1].hp,serverHero:room.players.get(uid)?.hp??null,serverMonster:deer.hp});
  try{
    session.connectWebSocket();
    if(kind==='startup'){
      battle.setAutoBattle(true);
      for(let i=0;i<40;i++){mock.timers.tick(50);battle.step();}
      assert.equal(battle.events.some(e=>e.type==='attack'),false,'loading timeout must not start fighting');
    }
    for(let i=0;i<40&&!mc.initialSnapshotReceived;i++)await step();
    assert.equal(mc.initialSnapshotReceived,true);
    if(duel){
      const p=room.players.get(targetId);
      battle.lockRemotePlayer({userId:targetId,x:p.x,y:p.y,hp:p.hp,maxHp:500,dead:false,
        radius:.54,hurtRadius:.54,engageEnabled:true});
    }else battle.setAutoBattle(true);
    while(Date.now()-initial<4000)await step();
    assert((duel?room.players.get(targetId).hp:battle.units[1].hp)<500,'healthy attack warmup');
    if(!duel)assert(battle.hero.hp<500,'healthy counterattack warmup');
    log.before=hp();started=Date.now();disturbed=true;
    if(duel)log.before.targetHp=room.players.get(targetId).hp;
    if(['closed','entryMissing','entryError','shortResume','recovered','noAuth','noEnterReply',
        'oldJoin','wrongMode','missingReady','missingSummary','defeat','revive','denied','repeat'].includes(kind))session.ws.close();
    if(kind==='closed')assert.equal(session.warning,'正在重新同步战斗…','disconnect should warn immediately');
    if(kind==='closingResume'){
      session.ws.readyState=2;
      session.resumeFromForeground(true);
      assert.equal(battle.fieldSynchronized,false);
    }
    if(kind==='badPacket')session.ws.onmessage({data:new Uint8Array([0,1,2])});
    if(kind==='midWindup'){
      for(let i=0;i<40&&battle.hero.castPhase!=='windup';i++)await step();
      assert.equal(battle.hero.castPhase,'windup');
      const old=session.ws;
      old.onerror({});
      assert.equal(battle.hero.castPhase,'none');
      assert.equal(battle.hero.state,'idle');
      assert.equal(battle.fieldSynchronized,false);
    }
    if(kind==='background')session.fieldLink.hide();
    if(kind==='miss'||kind==='bothMiss'){
      if(duel){
        const p=room.players.get(targetId);
        p.stats={...p.stats,defenseRange:[200,200]};
      }else deer.defenseRange=[200,200];
    }
    if(kind==='range')room.players.get(targetId).y=5;
    if(kind==='bothMiss'){
      const actor=room.players.get(uid);
      actor.stats={...actor.stats,defenseRange:[200,200]};
    }
    if(kind==='idleLostRoom'){battle.setAutoBattle(false);service.leave(uid);}
    if(kind==='wrongPong')session.probeWebSocketHealth(2500);
    if(kind==='leave'){service.leave(uid);session.fieldLink.recover();mc.destroy();}
    if(fault==='lostRoom')service.leave(uid);
    if(fault==='missingHistory')session.fieldStream.history.clear();
    if(fault==='staleResume'){
      // Simulate sleeping timers, then resume when the last server activity is >45s old.
      mock.timers.setTime(Date.now()+47000);
      session.resumeFromForeground(true);
    }
    for(let t=0;t<seconds*20;t++){
      if(temporary&&t===outageMs/50-1)log.outage={...hp(),ms:outageMs,attacks:log.attacks,
        synced:battle.fieldSynchronized,warning:session.warning,observed:{...observed},shown:log.shown};
      if(kind==='range'&&t===60)room.players.get(targetId).y=-1.5;
      if(kind==='background'&&t===40){assert.equal(log.attacks,0);session.resumeFromForeground(true);}
      if(kind==='repeat'&&[45,90,135].includes(t))session.ws.close();
      if(kind==='revive'&&t===60){
        assert.equal(log.death,1);assert.equal(log.enters,2);assert(!battle.fieldSynchronized);
        session.sendActionViaWebSocket=async()=>({result:{x:role.posX,y:role.posY,hp:494,maxHp:500}});
        session.applyAuthoritativeEconomy=noop;
        const revived=await session.executeRoleAction('revive');
        battle.applyServerRevive(revived.x,revived.y,revived.hp,revived.maxHp);
        battle.setAutoBattle(true);
      }
      if(kind==='idleLostRoom'&&t===460){assert(service.roomOf(uid));battle.setAutoBattle(true);}
      if(fault==='shortResume'&&t===120)session.resumeFromForeground(true);
      await step();
    }
    if(downlinkMs){for(let i=0;i<downlinkMs;i++)mock.timers.tick(1);await drain();}
    log.after=hp();log.synced=battle.fieldSynchronized;log.warning=session.warning;log.open=session.ws?.readyState===1;log.ready=session.wsReady;log.joined=!!service.roomOf(uid);
    log.auto=battle.autoBattleEnabled;log.observed=observed;
    if(duel)log.serverTargetHp=room.players.get(targetId).hp;
    log.offline=session.offline;log.lastDataAgoMs=Date.now()-session.lastWsActivityMs;
    return log;
  }finally{
    disturbed=false;
    session.stop();
    if(multi)wsHub.unregister(uid+1,viewerSocket);
    for(const p of peers)wsHub.unregister(uid,p);
    service.clear();
  }
}
function checkCombatWarningDelay(){
  const session=new OnlineSaveSession({}),link=session.fieldLink;
  const start=Date.now(),pings=[],warnings=[];
  let joinId;
  Object.assign(session,{active:true,userId:uid,wsReady:true,ws:{readyState:1,close:noop},sendCommand(m){
    if(m.type==='field.enter')joinId=m.joinId;
    if(m.type==='ping')pings.push(Date.now()-start);
    return true;
  }});
  session.subscribe(()=>warnings.push(session.warning));
  session.setFieldPresenceProvider(()=>({mapId,mode:'solo'}));
  const self={userId:uid,hp:100};
  link.accept({type:'field.snapshot',mapId,joinId,mode:'solo',self,players:[],monsters:[],farCount:0});
  link.observe({type:'players.hp',mapId,players:[self]});
  link.accept({type:'field.ready',mapId,joinId});
  assert(link.ready);
  const wait=()=>{link.setPendingAttack('monster',1);assert.equal(link.canPredict(),false);};
  const hit=()=>link.observe({type:'combat.hit',mapId,hits:[
    {attackerKind:'player',attackerId:uid,targetKind:'monster',targetId:1}
  ]});
  try{
    wait();
    mock.timers.tick(400);mock.timers.tick(399);
    assert.deepEqual(pings,[0,400]);
    assert.deepEqual(warnings,[],'a slow reply must not flash the combat warning');
    hit();mock.timers.tick(1);
    assert.deepEqual(warnings,[]);
    assert.deepEqual(pings,[0,400],'settlement should stop retries');
    wait();
    mock.timers.tick(400);mock.timers.tick(399);
    assert.equal(session.warning,'');
    mock.timers.tick(1);
    assert.deepEqual(warnings,['正在重新同步战斗…']);
    assert.deepEqual(pings,[0,400,800,1200,1600],'warning should not interrupt retries');
    hit();
    assert.equal(session.warning,'');
    wait();
    link.confirmed();
    assert.equal(session.warning,'正在重新同步战斗…','confirmed missing hit should warn immediately');
  }finally{session.stop();}
}

// The fourth acknowledgement arrived during the fifth input's attack windup.
// Use the measured offsets from the two-player melee trace on an open part of the map.
function checkMeleeCorrection(){
  const room=service.getOrCreateRoom(role.mapId,mapId,true);
  const battle=new Battle(originalData,room.meta.config);
  const hero=battle.hero;
  const session={userId:uid,subscribeFieldEvents:()=>noop,setFieldPresenceProvider:noop};
  const controller=new FieldMultiplayerController(session,{
    battle,mapId,resolveSafeLocalPosition:p=>battle.resolveNonOverlappingHeroPosition(p),
    relocateLocalHero:(x,y)=>battle.relocateHero({x,y})
  });
  const peer={userId:uid+1,renderX:-4.0105,renderY:-2.0695,hp:500};
  controller.remotes.set(peer.userId,peer);
  battle.setRemotePlayerBodiesProvider(()=>controller.getCollisionBodies());
  const anchor={x:-3.9495,y:-2.9413};
  Object.assign(hero,anchor,{state:'attack',castPhase:'windup'});
  Object.assign(controller,{localMoveSeq:5,lastSentX:hero.x,lastSentY:hero.y});
  controller.inputs.remember(4,-3.7771,-2.9711);
  controller.inputs.remember(5,hero.x,hero.y);
  controller.handleServerEvent({type:'position',mapId,cseq:4,x:-3.8,y:-3.1});
  assert(Math.hypot(hero.x-anchor.x,hero.y-anchor.y)<.01,'small correction moved the attacking hero to a spawn ring');
  controller.handleServerEvent({type:'position',mapId,cseq:4,x:9,y:9});
  assert.equal(hero.x,anchor.x,'stale correction');
  const target=battle.units[1];
  hero.target=target.id;
  target.x=hero.x;
  target.y=hero.y+battle.attackDistance(hero,target)-.01;
  assert(battle.inRange(hero,target));
  assert.equal(battle.resolveAttackContact({x:-3.9,y:-3.1}),hero,'contact would interrupt the swing');
  target.y=hero.y+1.3;
  controller.handleServerEvent({type:'position',mapId,cseq:5,x:-3.9,y:-3.1});
  for(let i=0;i<12;i++){
    const {x,y}=hero;
    controller.applyPendingLocalNudge(1/60);
    assert(Math.hypot(x-hero.x,y-hero.y)<=hero.speed/60+1e-6,'contact adjustment exceeded walking speed');
  }
  assert(Math.abs(Math.hypot(hero.x-peer.renderX,hero.y-peer.renderY)-1.08)<.001,'separate at combat contact');
  assert.deepEqual([controller.lastSentX,controller.lastSentY],[hero.x,hero.y]);
  controller.handleServerEvent({type:'position',mapId,cseq:6,x:0,y:-3});
  assert(hero.x<-3,'large correction must not snap during combat');
  for(let i=0;i<30;i++)controller.applyPendingLocalNudge(.05);
  assert(Math.hypot(hero.x,hero.y+3)<.001,'large authoritative correction was lost');
  service.clear();
}

function checkCrowdedMelee(){
  const {InputHistory}=client('network/Motion');
  const history=new InputHistory();
  history.remember(1,0,0);history.remember(2,.35,0);history.remember(3,.7,0);
  const raw={x:.7,y:0};
  history.reconcile(1,{x:-1,y:0},raw,p=>p);
  history.rebase(-.4,.1);
  const replay=history.reconcile(2,{x:-.65,y:0},{x:.3,y:.1},p=>p);
  assert(Math.hypot(replay.x+.3,replay.y)<1e-6,'applied correction was replayed as movement');
  history.remember(4,.475,.1);
  const next=history.reconcile(3,{x:-.3,y:0},{x:.475,y:.1},p=>p);
  assert(Math.abs(next.x+.125)<1e-6,'real movement after the correction must survive');

  // Three-player 420 ms trace, translated onto clear ground.
  const room=service.getOrCreateRoom(role.mapId,mapId,true);
  const battle=new Battle(originalData,room.meta.config),h=battle.hero;
  const controller=new FieldMultiplayerController({userId:uid,subscribeFieldEvents:()=>noop,
    setFieldPresenceProvider:noop},{battle,mapId,relocateLocalHero:(x,y)=>battle.relocateHero({x,y})});
  const peers=[{x:-3.2466,y:-3.9566},{x:-3.2466,y:-2.0434}];
  battle.setRemotePlayerBodiesProvider(()=>peers);
  Object.assign(h,{x:-4,y:-3,state:'attack',castPhase:'windup'});
  Object.assign(controller,{localMoveSeq:7,lastSentX:h.x,lastSentY:h.y});
  [-2.775,-3.125,-3.475,-3.825,-4].forEach((x,i)=>controller.inputs.remember(i+3,x,-3));
  const receive=(cseq,x,y)=>controller.handleServerEvent({type:'position',mapId,cseq,x,y});
  const walk=frames=>{
    for(let i=0;i<frames;i++){
      const {x,y}=h;
      controller.applyPendingLocalNudge(1/60);
      assert(Math.hypot(h.x-x,h.y-y)<=h.speed/60+1e-6,'exceeded movement speed');
    }
  };
  for(const [seq,y,frames] of [[3,-3,7],[4,-3.1,6],[5,-3.1,6],[6,-3.1,4],[7,-3.3,40]]){
    const {x,y:prevY}=h;
    receive(seq,-2.4,y);
    assert.deepEqual([h.x,h.y],[x,prevY],'a delayed acknowledgement snapped the hero');
    walk(frames);
    assert(h.x<=-2.399,'multiple corrections pushed the hero past the authoritative stop');
  }
  assert(Math.hypot(h.x+2.4,h.y+3.3)<.001,'confirmed stop not reached');
  receive(5,1,1);
  walk(10);
  assert(Math.hypot(h.x+2.4,h.y+3.3)<.001,'stale acknowledgement moved the hero');
  receive(8,-5,-3);
  walk(2);
  battle.relocateHero({x:-2,y:-3});
  controller.notifyLocalTeleport(h.x,h.y,1);
  walk(30);
  assert.deepEqual([h.x,h.y],[-2,-3],'pre-teleport correction survived');

  // A rejected swing may carry a separate position in monsters.reconcile.
  // The correction must finish before auto chase, but must not cancel the lock.
  const target=battle.units[1];
  Object.assign(target,{x:3,y:-3});
  battle.multiplayerAuthoritative=true;
  battle.setRemotePlayerBodiesProvider(null);
  battle.lockTarget(target);
  Object.assign(h,{state:'attack',castPhase:'reload',moveReadyAt:battle.time+battle.stepMs*2});
  controller.applyMonsterSnapshots=noop;
  const reject=cseq=>controller.handleServerEvent({type:'monsters.reconcile',mapId,mode:'solo',
    rejectedAttack:{x:-4,y:-3,cseq},monsters:[{id:target.id}]});
  reject(6);
  assert.equal(controller.hasPendingCorrection,false,'stale rejection queued a correction');
  reject(7);
  assert.equal(h.target,-1);
  assert.equal(controller.hasPendingCorrection,true);
  walk(1);
  assert.equal(h.x,-2,'moved during the active swing');
  for(let i=0;i<20&&controller.hasPendingCorrection;i++){
    const x=h.x;
    battle.step();
    assert.equal(h.x,x,'auto chase compounded the correction');
    controller.applyPendingLocalNudge(.05);
  }
  assert(Math.abs(h.x+4)<.001,'rejected swing correction lost');
  assert.equal(battle.lockedTarget,target);
  battle.step();
  assert(h.x>-4,'auto chase failed to resume');
  controller.queueLocalCorrection({x:-1,y:-3});
  controller.host.onLocalHeroRevived=(x,y)=>battle.relocateHero({x,y});
  controller.handleServerEvent({type:'player.revive',mapId,userId:uid,x:-3,y:-2,hp:h.maxHp,maxHp:h.maxHp});
  walk(30);
  assert.deepEqual([h.x,h.y],[-3,-2],'pre-revive correction survived');

  // A 240 ms three-player stop left a 0.90-unit discrepancy until reconnect.
  const stop={x:-2.12,y:-2.203};
  Object.assign(h,{state:'attack',castPhase:'reload'});
  controller.localMoveSeq=8;
  controller.inputs.remember(8,h.x,h.y);
  receive(8,stop.x,stop.y);
  assert.equal(controller.hasPendingCorrection,true,'crowded stop ignored until reconnect');
  walk(25);
  assert(Math.hypot(h.x-stop.x,h.y-stop.y)<.001);
  controller.host.onLocalHeroHpSync=noop;
  const snapshot=p=>controller.handleServerEvent({type:'snapshot',mapId,players:[],monsters:[],
    self:{...p,hp:h.hp,maxHp:h.maxHp,adjusted:true}});
  snapshot({x:-3,y:-2});
  assert.deepEqual([h.x,h.y],[-3,-2],'first spawn must still place the hero immediately');
  snapshot(stop);
  assert.deepEqual([h.x,h.y],[-3,-2],'nearby reconnect teleported the hero');
  walk(25);
  assert(Math.hypot(h.x-stop.x,h.y-stop.y)<.001,'resume missed the server position');

  // A long frame delivered the stop in reload, then ran two combat steps
  // before the first render. The next swing used to erase the pending stop.
  battle.attachEconomy(new EconomyStore(economyConfig,loadJson('backpack-catalog.json').items,
    loadJson('recovery-stones.json').items,{getItem:()=>null,setItem:noop}),battle.map,false);
  Object.assign(target,{x:h.x-1.3,y:h.y});
  battle.lockTarget(target);
  Object.assign(h,{state:'attack',castPhase:'reload',nextAttackAt:battle.time+2*battle.stepMs});
  controller.session.fieldLink={canPredict:()=>true};
  const delayed={x:h.x+1.2,y:h.y-.3};
  controller.localMoveSeq=9;
  controller.inputs.remember(9,h.x,h.y);
  receive(9,delayed.x,delayed.y);
  battle.step();
  battle.step();
  assert.notEqual(h.castPhase,'windup','new swing overtook the acknowledged stop');
  walk(30);
  assert(Math.hypot(h.x-delayed.x,h.y-delayed.y)<.001,'late correction lost');
  service.clear();
}

function checkFieldCorrectionLimits(){
  const room=service.getOrCreateRoom(role.mapId,mapId,true);
  const obstacle={x:0,y:-3,radius:.6};
  const battle=new Battle(originalData,{...room.meta.config,obstacles:[...room.meta.config.obstacles,obstacle]});
  const hero=battle.hero;
  battle.multiplayerAuthoritative=true;
  const controller=new FieldMultiplayerController({userId:uid,subscribeFieldEvents:()=>noop,
    setFieldPresenceProvider:noop},{battle,mapId});
  Object.assign(hero,{x:-2,y:-3,state:'idle'});
  controller.queueLocalCorrection({x:2,y:-3});
  for(let i=0;i<40;i++){
    const x=hero.x;
    controller.applyPendingLocalNudge(.75);
    assert(Math.abs(hero.x-x)<=hero.speed*.05+1e-6,'long frame skipped the speed cap');
    assert(hero.x<=-obstacle.radius-hero.radius+1e-6,'crossed a fixed obstacle');
  }
  assert(!controller.hasPendingCorrection,'blocked correction stalled combat');
  controller.queueLocalCorrection({x:-3,y:-3});
  battle.input={x:0,y:-1};
  battle.step();
  assert(hero.y<-3,'manual movement lost priority');
  controller.notifyLocalTeleport(hero.x,hero.y,1);

  const peer={userId:uid+1,x:hero.x,y:hero.y};
  controller.upsertRemote=()=>battle.setRemotePlayerBodiesProvider(()=>[peer]);
  controller.handleServerEvent({type:'player.join',mapId,player:peer});
  assert.equal(Math.hypot(hero.x-peer.x,hero.y-peer.y),0,'peer join moved the hero instantly');
  battle.step();
  const step=Math.hypot(hero.x-peer.x,hero.y-peer.y);
  assert(step>0&&step<=hero.speed*battle.stepMs/1000+1e-6,'peer overlap caused an oversized step');
  service.clear();
}

async function checkMeleeResume(){
  const room=service.getOrCreateRoom(role.mapId,mapId,true);
  room.ensureRunning=noop;
  const deer=room.monsters.get(1);
  room.monsters.clear();room.monsterIndex.clear();
  readRole=()=>role;
  const enter=async()=>{
    assert(await service.enter(uid,'hero',{mapId,mode:'multi',x:12,y:9}));
    return room.players.get(uid);
  };
  const point=p=>[p.x,p.y];
  const first=await enter();
  first.hp=317;
  room.enterWithProfile(uid+1,'peer',{},profile,{authoritativeSpawn:{x:-4,y:10}});
  const peer=room.players.get(uid+1);
  peer.y=-1.84; // 1.16 apart, legal during combat but too close for a fresh arrival.
  const resumed=await enter();
  assert.deepEqual(point(resumed),[-4,-3],'refresh of active field');
  service.leave(uid);
  const restored=await enter();
  assert.deepEqual(point(restored),[-4,-3],'same-room reconnect');
  assert.equal(restored.hp,317);
  restored.x=-4.004;
  service.leave(uid);
  assert.deepEqual(point(await enter()),[-4.004,-3],'recover precise stop from rounded checkpoint');
  service.leave(uid);
  service.clearPlayerHpCache(uid);
  assert.notDeepEqual(point(await enter()),[-4,-3],'fresh entry must keep its clearance');
  service.leave(uid);
  peer.y=10;
  await enter();
  service.leave(uid);
  peer.y=-3;
  const displaced=await enter();
  assert(Math.hypot(displaced.x-peer.x,displaced.y-peer.y)>=1.35,'occupied position');
  service.leave(uid);
  peer.y=10;
  await enter();
  service.leave(uid);
  readRole=()=>({...role,posX:-2.5});
  assert.deepEqual(point(await enter()),[-2.5,-3],'new authoritative destination replaces the old checkpoint');
  service.leave(uid);
  readRole=()=>role;
  await enter();
  service.leave(uid);
  room.monsters.set(1,deer);
  room.respawnMonsterAt(deer,{x:-2.84,y:-3},Date.now());
  assert.deepEqual(point(await enter()),[-4,-3],'legal melee contact near a monster');
  service.leave(uid);
  room.respawnMonsterAt(deer,{x:-4,y:-3},Date.now());
  assert.notDeepEqual(point(await enter()),[-4,-3],'monster occupied the old position');
  service.clear();
}

// Crowded rooms can send spectators only HP batches, with no individual combat.hit.
function checkSpectatorHealth(){
  const changes=[],self=[];
  const session=Object.assign(new WorldEvents(),{
    userId:uid,activeFieldMapId:mapId,setFieldPresenceProvider:noop,
    subscribeFieldEvents(listener){this.emitFieldEvent=listener;return noop;}
  });
  const controller=new FieldMultiplayerController(session,{
    battle:{},mapId,onLocalHeroHpSync:hp=>self.push(hp),
    onRemotePlayerStateChanged:(id,state)=>changes.push([id,state.hp])
  });
  const peer={userId:uid+1,hp:100,maxHp:100,health:{active:true},label:{node:{active:true}}};
  controller.remotes.set(peer.userId,peer);
  const players=[{userId:peer.userId,hp:82,maxHp:100},{userId:uid,hp:95,maxHp:100}];
  session.receiveWorldEvent({type:'field.players.hp',mapId:'anotherMap',players});
  assert.equal(peer.hp,100,'ignored other map');
  session.receiveWorldEvent({type:'field.players.hp',mapId,players});
  assert.equal(peer.hp,82,'spectator did not receive batched damage');
  session.handleBinaryWsMessage(encodeFieldTickBinary({hp:[[peer.userId,89,100],[uid,97,100]]}));
  assert.equal(peer.hp,89,'spectator did not receive batched recovery');
  session.receiveWorldEvent({type:'field.player.hp',mapId,userId:peer.userId,hp:90,maxHp:100});
  assert.deepEqual(changes,[[peer.userId,82],[peer.userId,89],[peer.userId,90]]);
  assert.deepEqual(self,[95,97]);
}
(async()=>{
  checkCombatWarningDelay();
  checkCrowdedMelee();
  checkFieldCorrectionLimits();
  checkMeleeCorrection();
  await checkMeleeResume();
  console.log('PASS melee replay, delayed stop, wall and peer limits, bounded separation, same-room reconnect and blocked arrivals');
  checkSpectatorHealth();
  const cases=[];
  for(const players of [3,5])for(const fault of ['uplinkThenOk','noWorldThenOk']){
    const c=await run(fault,players,15,true,5500);
    const label='PK '+players+' players '+fault;
    assert.equal(c.outage.shown,0,label+' played without a room receipt');
    assert(c.outage.attacks<=1 && c.outage.observed.starts<=1,label+' repeated remote swings');
    assert(c.outage.warning && !c.warning && c.synced && c.resumedAttackMs<=1200,label+' failed to resume');
    assert.equal(c.observed.releases,c.observed.hits,label+' missing settlement');
    assert.equal(c.targetHp,c.serverTargetHp,label+' target HP');
    console.log(label,'remote starts in gap',c.outage.observed.starts,'resume',c.resumedAttackMs);
    cases.push(c);
  }
  for(const players of [3,5])for(const duel of [false,true])for(const gap of [3100,5500]){
    const c=await run('silentThenOk',players,15,duel,gap);
    const label=(duel?'PK':'PvE')+' '+players+' players '+gap+'ms';
    assert.equal(c.connects,1,label+' replaced the socket');
    assert(c.outage.attacks<=1 && c.outage.observed.starts===0,label+' repeated unconfirmed swings');
    if(duel){
      assert.equal(c.outage.shown,0,label+' played a phantom swing');
      assert.equal(c.shown,c.observed.starts,label+' windup presentation count');
    }
    assert(c.outage.warning && !c.warning,label+' waiting indication');
    assert(c.resumedAttackMs<=1200 && c.hits>2 && c.synced,label+' recovery was too slow');
    assert.equal(c.observed.hits,c.hits,label+' observer hits');
    assert.equal(c.observed.releases,c.hits,label+' observer releases');
    assert.equal(c.after.hero,c.after.serverHero,label+' self HP');
    assert.equal(c.targetHp,duel?c.serverTargetHp:c.after.serverMonster,label+' target HP');
    console.log(label,'resume',c.resumedAttackMs,'ms, hits',c.hits);
    cases.push(c);
  }
  for(const players of [3,5])for(const fault of ['control','delay','miss','range','stalePk','stopRoom']){
    const c=await run(fault,players,15,true);
    const label='PK '+players+' players '+fault;
    if(fault==='stopRoom'){
      assert(c.attacks<=1 && c.hits===0 && !c.synced,label+' damage during stalled room');
    }else{
      assert(c.synced && !c.warning && c.hits>=8,label+' stalled');
      assert.equal(c.enters,1,label+' unnecessary recovery');
      assert.equal(c.shown,c.observed.starts,label+' missing or extra windup');
      assert.equal(c.hits,c.observed.hits,label+' divergent results');
      assert.equal(c.targetHp,c.serverTargetHp,label+' target HP');
      if(fault==='miss')assert.equal(c.targetHp,c.before.targetHp);
      if(fault==='range')assert(c.rejections>=1,label+' no range rejection');
    }
    console.log(label,'shown',c.shown,'hits',c.hits);
    cases.push(c);
  }
  const extended=process.argv.includes('--long');
  const lasting=['closed','silent','entryMissing','noWorld','stopRoom','uplink','noAuth','noEnterReply','noTicks',
    'wrongMode','missingReady','missingSummary','sendError','loseStart','loseRelease'];
  const faults=['control','miss','bothMiss','startup','recovered','entryError','lostRoom','shortResume','staleResume','missingHistory',
    'oneBadTick','oldJoin','repeat','idleLostRoom','background','defeat','revive','denied','leave','delay',
    'closingResume','badPacket','midWindup','slow',...lasting,
    ...[...lasting,'wrongPong'].map(name=>name+'ThenOk')];
  for(const fault of faults){
    for(const players of (['control','miss','bothMiss','oneBadTick','background','delay','startup'].includes(fault)?[1,3,5]:[3,5])){
      const c=await run(fault,players,extended?180:60);cases.push(c);
      const label=fault+' '+players;
      console.log(label,'local',c.attacks,'hits',c.hits,c.counters,'decode',c.decodeFailures,'entries',c.enters,c.snapshots,c.synced,'ends',JSON.stringify(c.after));
      if(players>1){
        assert.equal(c.observed.releases,c.observed.hits,label+' observer saw a release without a hit or MISS');
        if(fault==='control')assert.equal(c.observed.hits,c.hits);
      }
      if(lasting.includes(fault)||['defeat','denied','leave'].includes(fault)){
        assert.equal(c.synced,false,label);
        assert(c.attacks<=1,label+' repeated prediction');
        assert(c.observed.starts<=1,label+' repeated remote swings');
        if(fault==='defeat'){assert.equal(c.death,1);assert.equal(c.enters,2);}
        if(fault==='denied'){assert.equal(c.death,0);assert.equal(c.enters,2);assert(c.warning);}
        if(fault==='leave')assert.equal(c.enters,1);
        if(fault==='stopRoom'){
          assert.equal(c.after.hero,c.before.hero);assert.equal(c.after.monster,c.before.monster);
          assert.equal(c.hits+c.counters,0);
        }
        if(fault==='noWorld')assert(c.pongs>0);
        if(fault==='entryMissing')assert(c.enters<=15+c.seconds/10);
        if(['sendError','loseStart','loseRelease'].includes(fault))assert(c.enters<=8+c.seconds/10);
        continue;
      }
      assert(c.synced&&c.ready&&c.joined&&c.auto&&c.hits>0&&c.counters>0,label+' failed to resume');
      assert.equal(c.after.hero,c.after.serverHero,label+' local hp');
      assert.equal(c.after.monster,c.after.serverMonster,label+' monster hp');
      assert.equal(c.death,fault==='revive'?1:0);
      if(['control','delay','slow'].includes(fault))assert.equal(c.enters,1);
      if(fault==='miss'||fault==='bothMiss'){
        assert.equal(c.enters,1);assert.equal(c.after.monster,c.before.monster);assert(c.hits>=40);
        if(fault==='bothMiss'){
          assert.equal(c.after.hero,c.before.hero);assert(c.counters>=20);
        }
      }
      if(fault==='missingHistory'||fault==='oneBadTick'){
        assert.equal(c.decodeFailures,1);assert.equal(c.enters,2);
      }
      if(fault==='oldJoin')assert.equal(c.snapshots,2);
      if(fault==='repeat')assert.equal(c.snapshots,5);
      if(fault==='noTicksThenOk')assert(c.dropped>0);
      if(fault==='missingSummaryThenOk')assert(c.dropped>0&&c.far>=2);
      if(fault==='wrongModeThenOk')assert(c.injected>0);
      if(fault==='wrongPongThenOk')assert(c.disconnects.length>0);
      if(c.outage&&fault!=='wrongPongThenOk'){
        assert.equal(c.outage.synced,false,label);
        assert(c.outage.attacks<=1,label+' repeated prediction during outage');
        if(c.outage.ms===45000)assert.deepEqual(c.offlineAt.map(e=>e.value),[true,false],label+' global pause');
      }
    }
  }
  if(process.env.LINK_RESULTS)fs.writeFileSync(process.env.LINK_RESULTS,JSON.stringify({RULESET,cases},null,2));
})().finally(()=>{
  mock.timers.reset();dbFree();globalThis.WebSocket=origWs;
  if(originalStrict===undefined)delete process.env.STRICT_FIELD_ENTRY;
  else process.env.STRICT_FIELD_ENTRY=originalStrict;
});
