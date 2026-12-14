// Run in server with node --require tsx/cjs tests/monster-visibility.test.cjs
// Use only in-memory sockets and profiles. No listeners, credentials, database or saves.
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '../..');
const server = name => require(path.join(root,'server/src/ws',name));
const client = name => require(path.join(root,'Project/assets/scripts',name));
const {fieldMaps,originalData,economyConfig,loadJson,NETWORK_REACH_TOLERANCE} = server('fieldModel');
const {wsHub} = server('wsHub');
const {Battle,distance} = client('core/Battle');
const {EconomyStore} = client('core/EconomyStore');
const {WorldEvents} = client('network/WorldEvents');
const {decodeClientMoveBinary} = client('core/PresenceBinaryCodec');
const {decodeV2,decodeServerFrames,RELEASE,RULESET} = client('core/ProtocolV2');
const commands = client('network/Commands');
// Replace only the renderer, remote asset construction and the database receipt.
let receipt, failSettlement;
const origLoad = Module._load;
Module._load = function(id, ...rest) {
  if(id==='../services/killSettlement')return {...origLoad.call(this,id,...rest),
    deliverMonsterKill(kill){
      assert(!receipt,'only one settlement per kill');
      receipt=kill;
      if(failSettlement)return Promise.reject(new Error('simulated settlement failure'));
      return Promise.resolve({reward:{items:[]},saveRevision:1});
    }};
  if(id==='cc')return {Color:class {}};
  if(id==='../OutfitBackAccessory'||id==='../HeroAppearance'||id==='./multiplayer/RemotePlayers')return {};
  return origLoad.call(this,id,...rest);
};
let FieldRoom, FieldMultiplayerController;
try {
  ({FieldRoom} = server('fieldRoom'));
  ({FieldMultiplayerController} = client('FieldMultiplayerController'));
} finally { Module._load = origLoad; }
const start = 1800000000000;
let now = start;
const {mock}=require('node:test');
mock.timers.enable({apis:['Date','setTimeout'],now:start});
function advance(ms){
  for(let i=0;i<ms;i++)mock.timers.tick(1);
  now=Date.now();
}
const round = n => Math.round(n*1000)/1000;
const coords = p => [round(p.x),round(p.y)];
const mapId = 'squareForest';
const A=100001, B=100002, C=100003;
const noop = ()=>{};
async function run({players, lure=true, duration=15000, inspect=false, scenario='hunt'}){
  receipt=undefined;
  failSettlement=scenario==='rollback';
  mock.timers.tick(60000);now=Date.now();
  const t0=now;
  const meta=fieldMaps.get(mapId);
  const room=new FieldRoom('test:old-position',meta,true);
  room.ensureRunning=noop; // Drive the room at exactly 20 Hz, including the actual async attack queue between ticks.
  // Isolate a single moving monster and fix only the initial location, on real playable terrain.
  const deer=room.monsters.get(1);
  assert.equal(deer.kind,'deer');
  room.monsters.clear();room.monsterIndex.clear();
  room.monsters.set(1,deer);
  const pos={x:-2.5,y:-3};
  room.respawnMonsterAt(deer,pos,now);
  deer.searchTimerMs=0;
  const stats={maxHp:500,hpRegenMilli:0,attackRange:[2,2],defenseRange:[10,10],attackIntervalMs:1386,
    attackLuck:0,criticalRateBps:0,criticalDamageBps:15000,monsterDamageBonusBps:0,
    skills:{gongsha:0,cisha:0,kaitian:0,liehuo:0,zhuri:0}};
  const profile={level:1,outfitId:'hero_01',weaponId:'',moveSpeed:3.5,stats};
  deer.defenseRange=scenario==='miss'?[100,100]:[0,0];
  const clients=[], errors=[], frames=[];
  const log={players,lure,scenario,attackPhaseSeconds:duration/1000,inspect,original:coords(deer),
    starts:0,releases:0,serverHits:0,damage:0,observerStarts:0,observerReleases:0,observerAnimationCalls:0,
    lifeChecks:0,lifeRepairs:0,updates:0,markers:0,observerDeaths:0,rewards:0,attackSamples:[]};
  function add(uid,where) {
    room.enterWithProfile(uid,'QA'+uid,{},profile,{authoritativeSpawn:where});
    if(uid<=C)assert.deepEqual(coords(room.players.get(uid)),coords(where));
  }
  function createClient(uid,where){
    const b=new Battle(originalData,meta.config);
    b.units=b.units.slice(0,2);
    const eco=new EconomyStore(economyConfig,loadJson('backpack-catalog.json').items,loadJson('recovery-stones.json').items,
      {getItem:()=>null,setItem:noop});
    b.attachEconomy(eco,b.map,false);
    b.multiplayerAuthoritative=true;
    b.applyAttributes({...b.characterAttributes,attackRange:[2,2],maxHp:500,defenseRange:[10,10]});
    Object.assign(b.hero,where);
    assert.equal(b.stepMs,50);
    assert.equal(b.characterAttributes.attackIntervalMs,stats.attackIntervalMs);
    const session=Object.assign(new WorldEvents(),commands,{
      userId:uid,wsReady:true,wsBinaryEnabled:true,
      fieldLink:{ready:true,acceptsTicks:true,canPredict:()=>true,setPendingAttack:noop},
      setFieldPresenceProvider(_provider,onReady){onReady?.(true);},
      subscribeFieldEvents(fn){this.dispatch=fn;return noop;},
      emitFieldEvent(e){
        if(uid===C && e.userId===B && e.targetId===1){
          if(e.type==='player.attack_start')log.observerStarts++;
          if(e.type==='player.attack')log.observerReleases++;
        }
        if(uid===B){
          if(e.type==='combat.hit')for(const h of e.hits){
            if(h.attackerId===B && h.targetKind==='monster'){log.serverHits++;log.damage+=h.amount;}
          }
          if(e.type==='monsters.reconcile')log.lifeRepairs++;
          if(e.type==='monsters.sync'&&e.monsters.some(m=>m.id===1&&m.snap))log.markers++;
          if(e.type==='monsters.sync')log.updates+=e.monsters.filter(m=>m.id===1).length;
        }
        this.dispatch(e);
      },
      ws:{readyState:1,send(raw){
        try{
          const {message:m}=decodeV2(new Uint8Array(raw));
          if(m instanceof Uint8Array)room.move(uid,decodeClientMoveBinary(m));
          else if(m.type==='field.attack_start'){
            log.starts++;
            const hero=room.players.get(uid);
            log.attackSamples.push({atMs:now-t0,serverHero:coords(hero),localHero:coords(b.hero),
              serverMob:coords(deer),localMob:coords(b.units[1]),observerMob:coords(clients[1].battle.units[1]),
              serverDistance:round(distance(hero,deer)),localDistance:round(distance(b.hero,b.units[1])),
              hp:deer.hp,localHp:b.units[1].hp});
            room.handleAttackStart(uid,m);
          }else if(m.type==='field.attack'){log.releases++;room.handleAttack(uid,m);}
          else if(m.type==='field.monsters.check'){
            log.lifeChecks++;
            throw Error('obsolete periodic monster check');
          }else if(m.type==='field.minimap_sync')room.syncMinimapMonsters(uid);
          else throw Error('Unhandled command '+m.type);
        }catch(e){errors.push(e);}
      }}
    });
    const host={battle:b,mapId,isMultiplayer:true,playSound:noop,onMonsterAttack:noop,onMonsterSpawn:noop,onMonsterDeath(id,spawnId,kind,x,y,ms,owner,killId,reward){
        if(uid===C){
          log.observerDeaths++;
          assert(!owner&&!reward,'no reward on a distant death');
        }
        if(owner&&reward)log.rewards++;
      },
      onMonsterHit:noop,onLocalHeroHit:noop,onLocalHeroHpSync(hp,maxHp){Object.assign(b.hero,{hp,maxHp});},
      resolveSafeLocalPosition:p=>b.resolveNonOverlappingHeroPosition(p),relocateLocalHero(x,y){b.relocateHero({x,y});},
      spawnRemotePlayerDamage:noop,spawnRemotePlayerHitSpark:noop};
    const mc=new FieldMultiplayerController(session,host);
    mc.upsertRemote=(p)=>mc.remotes.set(p.userId,{...p,renderX:p.x,renderY:p.y,culled:false,health:{active:true},label:{node:{active:true}},skeleton:{
      setAnimation(){if(uid===C && p.userId===B)log.observerAnimationCalls++;return {};},addAnimation:noop}});
    mc.removeRemote=id=>mc.remotes.delete(id);
    mc.applyInitialNonOverlappingPlacement=p=>host.relocateLocalHero(p.x,p.y);
    mc.stepRemotePlayers=dt=>{for(const p of mc.remotes.values())mc.playback.render(p,now,dt,4.6);};
    b.setRemotePlayerBodiesProvider(()=>mc.getCollisionBodies());
    const socket={readyState:1,OPEN:1,bufferedAmount:0,send(bytes){
      frames.push({session,bytes,deliverAt:Date.now()+(scenario==='lag'?350:0)});
    }};
    wsHub.register({ws:socket,userId:uid,sessionId:'',supportsBinary:true});
    clients.push({uid,battle:b,mc,socket,session});
    add(uid,where);
    flush(true);
    return b;
  }
  function flush(force=false){
    if(force||scenario!=='lag')for (const v of clients)wsHub.flush(v.socket);
    while(frames.length&&(force||frames[0].deliverAt<=now)){
      const {session,bytes}=frames.shift();
      for(const f of decodeServerFrames(bytes)){
        session.frameTime=f.time;session.serverClock=now;
        if(f.message instanceof Uint8Array)session.handleBinaryWsMessage(f.message);
        else session.receiveWorldEvent(f.message);
      }
    }
    if(errors.length)throw errors[0];
  }
  function step(walk){
    advance(50);
    if(walk){
      const {battle:b,mc}=clients[0];
      b.step();
      for(const e of b.events.splice(0)){
        if(e.type==='attack'&&e.unit===0)mc.notifyLocalAttackStart(e);
        if(e.type==='attack-release'&&e.unit===0)mc.notifyLocalAttackRelease(e);
      }
    }
    for(const {mc,session} of clients){
      session.serverClock=now;
      mc.update(.05);
    }
    room.tick();
    flush();
  }
  try {
    const battle=createClient(B,{x:-24.5,y:pos.y});
    assert.deepEqual(coords(battle.units[1]),log.original);
    if(players>3){add(100004,{x:-12,y:10});add(100005,{x:11,y:10});}
    add(A,{x:lure ? .5 : 21.5,y:pos.y});
    for(let i=1;i<=310;i++){
      if(lure && i>=10 && (i-10)%3===0) {
        const n=(i-10)/3;
        room.move(A,{x:.5+n*.24,y:pos.y,moving:n<100,cseq:n+1,facing:1});
      }
      step(false);
    }
    if(lure)assert(deer.x>18, 'Lure failed: '+deer.x);
    const observer=createClient(C,scenario==='rejected'?{x:-25.45,y:.5}:{x:-3,y:.5});
    log.afterLure={serverMob:coords(deer),localMob:coords(battle.units[1]),observerMob:coords(observer.units[1])};
    log.maxServerMelee=round(battle.hero.radius+deer.radius+.6+NETWORK_REACH_TOLERANCE);
    log.startingHp=deer.hp;
    if(lure)assert.deepEqual(log.afterLure.localMob,log.original,'the viewer starts outside the update area');
    battle.setAutoBattle(true);
    if(scenario==='rejected'){
      // Inject one corrupt point inside melee reach, with another client able to see the attacker.
      const target=battle.units[1];
      target.x=battle.hero.x+1.45;
      battle.lockTarget(target);
      for(let i=0;i<8&&log.starts===0;i++)step(true);
      assert.equal(log.starts,1);
      assert.equal(log.lifeRepairs,1);
      assert.equal(log.serverHits,0);
      assert.equal(battle.hero.castPhase,'none');
      assert.equal(battle.lockedTarget,target,'manual lock follows the live target');
      assert(distance(deer,target)<.1);
      assert.equal(log.observerStarts,0);
      assert.equal(log.observerAnimationCalls,0);
      assert.equal(deer.hp,log.startingHp);
      log.rejected=log.attackSamples.shift();
      log.starts=0;
    }
    for(let i=0; i<450 && log.starts===0;i++)step(true);
    assert(log.starts>0);
    for(let i=1;i<=duration/50;i++){
      if(inspect && i===100)clients[0].session.sendFieldMinimapSync();
      step(true);
      if(!deer.hp)break;
    }
    if(scenario==='lag')flush(true);
    log.endingHp=deer.hp;
    log.endingLocalHp=battle.units[1].hp;
    log.endingTarget=battle.hero.target;
    log.finalServerMob=coords(deer);log.finalLocalMob=coords(battle.units[1]);
    log.observerDistanceToAttacker=round(distance(observer.hero,room.players.get(B)));
    assert.equal(log.startingHp-log.endingHp,log.damage);
    if(scenario==='death'||scenario==='rollback'){
      assert.equal(deer.hp,0);
      assert.equal(receipt?.userId,B);
      assert.equal(observer.units[1].hp,0,'the far marker must die immediately');
      assert.equal(log.observerDeaths,1);
      // An old motion sample alone must never revive the target.
      clients[1].session.receiveWorldEvent({type:'field.monsters.sync',mapId,
        monsters:[{id:1,x:pos.x,y:pos.y,state:'idle',hp:deer.maxHp,facing:1}]});
      assert.equal(observer.units[1].hp,0);
      await Promise.resolve();
      await Promise.resolve();
      flush();
      assert(!deer.pendingSettlement);
      if(scenario==='rollback'){
        assert.equal(log.rewards,0);
        assert.equal(deer.hp,1);
        for(const b of [battle,observer]){
          assert.equal(b.units[1].hp,1);
          assert.equal(b.units[1].serverRespawnAt,undefined);
          assert(distance(b.units[1],deer)<.01);
        }
        log.rollbackHp=deer.hp;
        return log;
      }
      assert.equal(log.rewards,1);
      assert.equal(battle.units[1].hp,0);
      room.respawnMonsterAt(deer,pos,now);
      flush();
      for(const b of [battle,observer]){
        assert.equal(b.units[1].hp,deer.maxHp);
        assert.deepEqual(coords(b.units[1]),coords(pos));
      }
      log.respawnHp=deer.hp;
      return log;
    }
    return log;
  }finally{
    room.destroy();
    for(const v of clients)wsHub.unregister(v.uid,v.socket);
  }
}
function verifyDistantCrowns(room,profile,boss,deer,packets){
  // C receives binary updates, D receives the JSON fallback. Both are far from the monsters.
  const D=100004, E=100005;
  room.enterWithProfile(D,'QA'+D,{},profile,{authoritativeSpawn:{x:-20,y:1}});
  room.monsters.set(deer.id,deer);
  room.respawnMonsterAt(deer,{x:17,y:-5},now);
  room.respawnMonsterAt(boss,{x:20,y:-3},now);
  const types=mock.method(wsHub,'supportsBinary',id=>id===C);
  const binary=mock.method(wsHub,'sendTick',(userId,packet)=>packets.push({userId,packet}));
  try{
    for(const players of [4,5]){
      if(players===5)room.enterWithProfile(E,'QA'+E,{},profile,{authoritativeSpawn:{x:8,y:7}});
      assert.equal(room.players.size,players);
      for(const state of ['run','run','attack']){
        packets.length=0;
        for(const m of [boss,deer]){
          m.x-=.5;
          m.state=state;
          m.dirty=true;
          room.monsterIndex.update(m);
        }
        advance(350);
        room.publishTick(now);
        for(const uid of [C,D]){
          const updates=packets.filter(e=>e.userId===uid).flatMap(({packet})=>
            packet.ms??packet.monsters?.map(m=>[m.id,m.x,m.y,m.facing,m.state,m.hp,m.ownerUserId,m.ownerName,m.snap])??[]);
          assert.deepEqual(updates.map(m=>m[0]),[boss.id],players+' players: only the distant boss reaches the map');
          const [t]=updates;
          assert.deepEqual([t[1],t[2],t[4],t[8]],[boss.x,boss.y,state,true]);
          assert(!room.players.get(uid).visibleMonsters.has(boss.id),'a distant crown is not a nearby combatant');
        }
      }
    }
    console.log('PASS distant moving and stopped boss positions, binary and JSON, 4 and 5 players, ordinary monster stays local');
  }finally{
    types.mock.restore();
    binary.mock.restore();
  }
}
async function verifyBossBroadcast(){
  receipt=undefined;
  failSettlement=false;
  const room=new FieldRoom('test:boss-broadcast',fieldMaps.get(mapId),true);
  room.ensureRunning=noop;
  const boss=Array.from(room.monsters.values()).find(monster=>room.isBossMonster(monster.id));
  const deer=room.monsters.get(1);
  const packets=[];
  const broadcast=mock.method(wsHub,'broadcastToUsers',(ids,packet,except)=>{
    for(const userId of ids)if(userId!==except)packets.push({userId,packet});
  });
  const direct=mock.method(wsHub,'sendToUser',(userId,packet)=>{packets.push({userId,packet});});
  try{
    const position={x:20,y:-3};
    room.monsters.clear();
    room.monsterIndex.clear();
    room.monsters.set(boss.id,boss);
    room.respawnMonsterAt(boss,position,Date.now());
    boss.hp=1;
    boss.defenseRange=[0,0];
    const profile={level:20,outfitId:'hero_01',weaponId:'',moveSpeed:4.6,
      stats:{maxHp:500,hpRegenMilli:0,attackRange:[20,20],defenseRange:[0,0],attackIntervalMs:500,
        attackLuck:0,criticalRateBps:0,criticalDamageBps:15000,monsterDamageBonusBps:0,
        skills:{gongsha:0,cisha:0,kaitian:0,liehuo:0,zhuri:0}}};
    for(const [userId,spawnX] of [[A,21.4],[B,15],[C,-24.5]]){
      room.enterWithProfile(userId,'QA'+userId,{},profile,{authoritativeSpawn:{x:spawnX,y:position.y}});
    }
    assert(!room.nearbyPlayerIds(boss.x,boss.y,[]).includes(C));
    packets.length=0;
    room.handleAttack(A,{targetKind:'monster',targetId:boss.id,ability:'cisha',gongshaEnabled:false,
      cishaEnabled:false,origin:{x:21.4,y:position.y},direction:{x:-1,y:0}});
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(boss.hp,0);
    const deaths=packets.filter(({packet})=>packet.type==='field.monster.death');
    assert.deepEqual(deaths.map(entry=>entry.userId).sort(),[A,B,C]);
    assert.deepEqual(deaths.filter(({packet})=>packet.reward).map(entry=>entry.userId),[A]);
    assert(deaths.every(({packet})=>packet.respawnRemainingMs===boss.respawnMs&&packet.spawnId===boss.spawnId));
    room.fastForwardRespawns(boss.respawnAt);
    const spawns=packets.filter(({packet})=>packet.type==='field.monster.spawn');
    assert.deepEqual(spawns.map(entry=>entry.userId).sort(),[A,B,C]);
    assert(distance(boss,position)>=room.meta.config.fieldSpawnGround.bossGap/2);
    assert(spawns.every(({packet})=>packet.monster.hp===boss.maxHp&&distance(packet.monster,boss)<.01));
    console.log('PASS boss death and relocated spawn reach nearby and distant observers, only the owner receives rewards');
    verifyDistantCrowns(room,profile,boss,deer,packets);
  }finally{
    room.destroy();
    broadcast.mock.restore();
    direct.mock.restore();
  }
}
async function verify(){
  const cases=[];
  try{
    await verifyBossBroadcast();
    for(const players of [3,5]){
      const local=await run({players,lure:false,duration:10000});
      assert(local.observerAnimationCalls>0&&local.observerReleases>0,'valid local attacks remain visible');
      const miss=await run({players,lure:false,scenario:'miss',duration:5000});
      assert(miss.serverHits>0&&miss.damage===0&&miss.lifeRepairs===0,'legitimate MISS');
      const lure=await run({players});
      const minimap=await run({players,inspect:true});
      const rejected=await run({players,scenario:'rejected'});
      const pressure=mock.method(wsHub,'getBandwidthLoadLevel',()=>2);
      let lag;
      try { lag=await run({players,scenario:'lag'}); }
      finally { pressure.mock.restore(); }
      const death=await run({players,scenario:'death',duration:30000});
      const report=mock.method(console,'error',()=>{});
      let rollback;
      try {
        rollback=await run({players,scenario:'rollback',duration:30000});
        assert.equal(report.mock.callCount(),1);
        assert.equal(report.mock.calls[0].arguments.at(-1),'simulated settlement failure');
      } finally { report.mock.restore(); }
      const batch=[local,miss,lure,minimap,rejected,lag,death,rollback];
      cases.push(...batch);
      for(const c of batch){
        assert.equal(c.lifeChecks,0);
        assert.equal(c.lifeRepairs,c===rejected||c===rollback?1:0);
        assert.equal(c.releases,c.serverHits);
        assert(c.serverHits>0);
        assert.equal(c.endingLocalHp,c.endingHp);
        if(c!==miss)assert(c.damage>0);
        if(c.lure){
          assert(c.markers>0);
          assert.equal(c.observerAnimationCalls,0);
          assert.equal(c.observerStarts,0);
          assert.equal(c.observerReleases,0);
        }
        for(const sample of c.attackSamples)assert(sample.serverDistance<=c.maxServerMelee);
      }
      console.log('PASS',players,'players,',lure.serverHits,'hits,',lure.observerAnimationCalls,
        'phantom attacks, normal attacks, MISS, rejection, 350 ms delay, death, respawn and rollback');
    }
    return {RELEASE,RULESET,cases};
  } finally { mock.timers.reset(); }
}
module.exports=verify();
