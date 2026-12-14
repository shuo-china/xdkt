const assert=require('node:assert/strict');
const test=require('node:test');
const core='../../Project/assets/scripts/';
const {RoomStream,encodeFieldTickBinary,decodeFieldTickBinary}=require(core+'core/PresenceBinaryCodec');
const {encodeV2,decodeServerFrames,bundleFrames}=require(core+'core/ProtocolV2');
const {OutboundQueue}=require('../src/ws/OutboundQueue');
const {RemoteActorManager}=require(core+'render/RemoteActorManager');
const {RequestQueue}=require(core+'network/RequestQueue');
const {newerAction,MotionTrack,InputHistory}=require(core+'network/Motion');
const {RoomSlots}=require('../src/ws/worldIndex');
const {BehaviorRisk}=require('../src/ws/BehaviorRisk');
const {moveBuffer,acceptMovement}=require('../src/ws/playerPacing');

test('ordered coalescing, absolute interleave, membership, death and slot recycling',()=>{
 const written=[],view=new RoomStream();
 const q=new OutboundQueue(bytes=>written.push(bytes),()=>{},()=>2);
 const emit=msg=>q.send(encodeV2(msg,Date.now()),msg.type,msg,9988);
 const mv=(id,x,seq)=>q.tick({mv:[[id,x,1,1,1,seq]]},2);
 const hp=(id,value)=>emit({type:'field.players.hp',players:[{userId:id,hp:value,maxHp:100}]});
 const a=90211,b=202307,c=201123;
 const slots=new RoomSlots(),first=slots.allocate();
 emit({type:'field.snapshot',players:[{userId:a,slot:first},{userId:c,slot:285}]});
 mv(a,1,1);mv(a,2,2);hp(a,98);hp(a,95);q.flush();
 assert.equal(written.length,1);
 q.send(encodeV2(encodeFieldTickBinary({mv:[[a,5,1,1,1,3]]}),Date.now()),'field.tick.bin');
 mv(a,2.4,4);mv(c,8,2);
 q.tick({ht:[[1,a,1,c,10,1,90,100,'cisha',-1,'',9]]},0);
 emit({type:'field.player.death',userId:a});
 emit({type:'field.player.leave',userId:a});
 slots.release(first);const next=slots.allocate();assert.equal(next,first);
 emit({type:'field.peer.in',u:b,slot:next});
 mv(b,2.5,1);hp(b,50);
 emit({type:'field.snapshot',players:[]});mv(a,3,1);q.flush();q.dispose();
 const timeline=written.flatMap(w=>decodeServerFrames(w)).map(({message:m})=>{
    if(m instanceof Uint8Array){const t=view.decode(m);assert.ok(t);return t;}
    view.observe(m);return m.type;
 });
 assert.deepEqual(timeline[1],{mv:[[a,2,1,1,1,2]],hp:[[a,95,100]]});
 assert.equal(timeline[3].mv[0][1],2.4);
 assert.equal(timeline[3].mv[1][0],c);
 assert.equal(timeline[4].ht[0][11],9);
 assert.deepEqual(timeline.slice(5,8),['field.player.death','field.player.leave','field.peer.in']);
 assert.deepEqual(timeline[8],{mv:[[b,2.5,1,1,1,1]],hp:[[b,50,100]]});
 assert.equal(timeline[10].mv[0][0],a);assert.equal(view.ids.size,0);
});
test('timeline wrap, duplicate attacks, stale movement and reconnect reset',()=>{
 const t=2**32-2;
 const stamps=[t,t+10,t-10];
 assert.deepEqual(decodeServerFrames(bundleFrames(stamps.map(x=>encodeV2({type:'a'},x))),t).map(v=>v.time),stamps);
 assert.equal(newerAction(1,65535),true);assert.equal(newerAction(3,4),false);assert.equal(newerAction(9,9),false);
 const buf=moveBuffer();
 assert.ok(acceptMovement(buf,1,33,t));assert.equal(acceptMovement(buf,1,32,t+1),false);
 const history=new InputHistory();history.remember(5,1,2);history.clear(5);
 assert.equal(history.reconcile(5,{x:1,y:0},{x:2,y:2},p=>p),null);
 const m=new MotionTrack();
 m.record(1,1,true,100,100);m.record(1.5,1,true,200,200);m.record(10,0,true,150,250);
 m.sample(3000,4.6);assert.ok(m.x<=2.2&&m.y===1);
 m.record(1.6,1,false,3010,3100);m.sample(4000,4.6);assert.equal(m.x,1.6);
});
test('40 nearby actors retain their actual depth independent of update order',()=>{
 const manager=new RemoteActorManager();
 let writes=0;
 const roots=Array.from({length:40},()=>({position:{x:0,y:0},setPosition(x,y){this.position={x,y};writes++;}}));
 for(const r of roots)manager.position(r,0,0);
 assert.equal(writes,40);
 manager.depthChanged=false;
 for(const r of [...roots].reverse())manager.position(r,0,0);
 assert.equal(writes,40);
 assert.equal(manager.depthChanged,false);
 manager.position(roots[0],10,0);
 assert.equal(manager.depthChanged,false);
 manager.position(roots[0],10,-8);
 assert.equal(manager.depthChanged,true);
 assert.equal(roots[0].depth,-8);
 assert.ok(roots.slice(1).every(r=>r.depth===0));
});
test('one report does not limit play, delayed or wrong ACK cannot consume a request',async()=>{
 const risk=new BehaviorRisk();assert.equal(risk.observe(1,'rateLimit',100),false);
 const q=new RequestQueue();const sock={readyState:1,send(){}};
 const ack=q.send(sock,'role.action','req1',{});q.complete({type:'save.ack',reqId:'req1'});
 q.complete({type:'role.action.ack',reqId:'req1',result:9});assert.equal((await ack).result,9);
 const p=q.send(sock,'save.push','x',{});q.close('disconnect');await assert.rejects(p,/disconnect/);
});

test('repeated poses retain current ability and timeline and refresh on turn',()=>{
 const a=new RoomStream(),b=new RoomStream();
 const to=t=>encodeFieldTickBinary(t,a.players,a.history);
 const messages=[1,2,3].map(i=>({at:[[25,1,500,i===3?-1:1,i===1?'normal':'liehuo',0,0,10000,1,3,1,0,i,260]],
     ht:[[1,25,0,42,3,0,100-i,120,'normal',25,'短名',i]]}));
 const data=messages.map(to);
 assert.ok(data[1].length<data[0].length);
 for(let n=0;n<data.length;n++)assert.deepEqual(b.decode(data[n]),messages[n]);
});

test('movement diagnostics see external jumps, total glide and correction changes',()=>{
    const {MotionTrack,trajectory}=require('../../Project/assets/scripts/network/Motion');
    const t=new MotionTrack();
    const jumps=trajectory.jumps,spikes=trajectory.accelerations;
    t.measure(0,0,.016,4);
    t.measure(2,0,.016,4);
    assert.equal(trajectory.jumps,jumps+1);
    assert.equal(trajectory.accelerations,spikes+1);
    t.stopped=true;t.measure(2.03,0,.016,4);t.measure(2.07,0,.016,4);
    assert.ok(trajectory.peakAfterStop>=.069);
    const after=new MotionTrack();
    after.measure(200,100,.016,4);
    assert.equal(trajectory.jumps,jumps+1);
});

test('packed full-map summary, large gaps, HP run and corrections survive batch and malformed tails',()=>{
    const data=[];
    for(let i=0;i<450;i++)data.push(1000+i*2,-32768+i,32767-i,30+(i>>4),i%2);
    const mapId='womaTemple',summary={type:'field.summary',mapId,data};
    const correction={type:'field.position',mapId,x:-12.69,y:32.98,seq:47701,cseq:999999};
    const packed=encodeV2(summary,100);
    assert.ok(packed.length<2500);
    const sequence=[summary,correction,{...correction,type:'town.position',mapId:'mengzhong'},
        {...correction,reason:'wall'},{...summary,data:[9,1,2,4,0,7,3,4,5,1]}];
    const wire=bundleFrames(sequence.map((v,i)=>encodeV2(v,100+i)));
    assert.deepEqual(decodeServerFrames(wire,101).map(f=>f.message),sequence);
    assert.throws(()=>decodeServerFrames(packed.subarray(0,-1),101));
    const invalid=packed.slice();invalid[invalid.length-5]=0;
    assert.throws(()=>decodeServerFrames(invalid,101));
});
test('PK and damage updates preserve names, gear and level, including an explicit unequip',()=>{
    const {WorldEvents}=require(core+'network/WorldEvents');
    const events=[];
    class Model extends WorldEvents{emitFieldEvent(e){events.push(e);}}
    const client=new Model(),mapId='womaTemple';
    client.activeFieldMapId=mapId;
    const peer={userId:120,level:55,nickname:'小侠',outfitId:'gear',weaponId:'blade'};
    const compact={type:'field.player.update',mapId,userId:peer.userId,hp:20,maxHp:90,dead:false,pkMode:'all',nameColor:'gray'};
    client.receiveWorldEvent(compact);
    assert.equal(events.length,0);
    client.receiveWorldEvent({...compact,...peer});
    client.receiveWorldEvent({...compact,hp:17});
    assert.equal(events.at(-1).nickname,peer.nickname);
    assert.equal(events.at(-1).weaponId,'blade');
    assert.equal(events.at(-1).hp,17);
    client.receiveWorldEvent({...compact,...peer,weaponId:''});
    client.receiveWorldEvent(compact);
    assert.equal(events.at(-1).weaponId,'');
    assert.equal(events.at(-1).level,55);
    client.receiveWorldEvent({...compact,mapId:'squareForest',hp:2});
    assert.equal(events.at(-1).hp,20);
});
