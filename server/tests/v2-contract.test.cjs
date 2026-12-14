const {test}=require('node:test');
const assert=require('node:assert/strict');
const {encodeV2,decodeV2,bundleFrames,decodeServerFrames}=require('../../Project/assets/scripts/core/ProtocolV2');
const {encodeTownMovesBinary,decodeTownMovesBinary,encodeFieldTickBinary,decodeFieldTickBinary}=require('../../Project/assets/scripts/core/PresenceBinaryCodec');
const {WorldIndex,RoomSlots}=require('../src/ws/worldIndex');
const {Radar}=require('../src/ws/radar');
const {WorldEvents}=require('../../Project/assets/scripts/network/WorldEvents');
const {MotionTrack,InputHistory,RemoteMotion}=require('../../Project/assets/scripts/network/Motion');
const {ViewPool,FrameBudget}=require('../../Project/assets/scripts/render/FrameBudget');
const {platformAdapter}=require('../../Project/assets/scripts/platform/PlatformAdapter');

test('death reports retain BOSS classification across the field event decoder',()=>{
    const events=[];
    class Client extends WorldEvents { emitFieldEvent(event){events.push(event);} }
    const client=new Client();
    for(const [killerKind,killerName,boss] of [['monster','火龙神',true],['monster','黄泉教主',true],
        ['monster','羊',false],['player','玩家',false]]){
        const message={type:'field.player.death',mapId:boss?'bossHomeTomb':'squareForest',
            userId:11,killerId:7,killerKind,killerName,...(boss?{killerIsBoss:true}:{})};
        client.receiveWorldEvent(decodeV2(encodeV2(message)).message);
        const event=events.at(-1);
        assert.equal(event.type,'player.death');
        assert.equal(event.killerName,killerName);
        assert.equal(event.killerKind,killerKind);
        assert.equal(!!event.killerIsBoss,boss);
    }
});

test('frame dictionary, timestamp wrap, ordered batch, bounded malformed input',()=>{
    const t=2**32*415+12;
    const record={type:'field.snapshot',players:[{nickname:'行者🐯',x:-45.23,level:31}],ts:Date.now(),wallet:Math.PI,flag:true};
    const raw=encodeV2(record,t-20);
    assert.deepEqual(decodeV2(raw,t),{time:t-20,message:record});
    const batch=bundleFrames([raw,encodeV2(Uint8Array.of(1,2,3),t+56)]);
    assert.deepEqual(decodeServerFrames(batch,t).map(v=>v.message),[record,Uint8Array.of(1,2,3)]);
    for(let i=0;i<batch.length;i++)assert.throws(()=>decodeServerFrames(batch.subarray(0,i)));
    assert.throws(()=>decodeV2(batch));
    assert.throws(()=>encodeV2({x:Infinity}));
    assert.throws(()=>decodeV2(encodeV2(JSON.parse('{"__proto__":true}'))));
    let tree=0;for(let i=0;i<25;i++)tree=[tree];assert.throws(()=>encodeV2(tree));
});
test('room ID recycling, compact and full IDs, 1cm movement, AOI move and leave',()=>{
    const slots=new RoomSlots(),a=slots.allocate(),b=slots.allocate();slots.release(a);assert.equal(slots.allocate(),a);assert.notEqual(a,b);
    const dict=new Map([[100504,{slot:a}],[204699,{slot:120}]]),ids=new Map([[a,100504],[120,204699]]);
    const moves=[[100504,12.34,-2.02,1,1,37],[204699,-107.12,-18.24,-1,1,65535],[391,12.04,2.81,1,0,1]];
    const compact=encodeTownMovesBinary(moves,dict);assert.ok(compact.length<encodeTownMovesBinary(moves).length);
    assert.deepEqual(decodeTownMovesBinary(compact,ids),moves);
    assert.deepEqual(decodeFieldTickBinary(encodeFieldTickBinary({mv:moves},dict),ids).mv,moves);
    const grid=new WorldIndex(8),hero={userId:7,x:-4,y:-8,hp:2,dead:false},radar=new Radar();
    grid.update(hero);assert.equal([...grid.near(0,0,12)].length,1);
    assert.deepEqual(radar.sample([hero],1).updates,[7,-8,-16]);
    assert.equal(radar.sample([hero],3000),null);
    hero.x=90;grid.update(hero);assert.equal([...grid.near(0,0,12)].length,0);
    assert.deepEqual(radar.sample([hero],6000).updates,[7,180,-16]);
    grid.remove(hero);assert.deepEqual(radar.sample([],9000).remove,[7]);
});
test('motion interpolation, bounded extrapolation and convergence with jitter and missing frames',()=>{
    for(const latency of [30,80,180,300]){
        const t=new MotionTrack();let i=0,worst=0,last=0;
        for(let ms=1000;ms<6500;ms+=16){
            while(i<=30&&1000+i*100+latency+((i*997)%65)<=ms){
                if(i===30||i%9!==5)t.record(i*.4,0,i!==30,1000+i*100,ms);
                i++;
            }
            if(!t.sample(ms-latency,4))continue;
            assert.ok(t.delay>=80&&t.delay<=180);
            worst=Math.max(worst,Math.abs(t.x-last));last=t.x;
            assert.ok(t.x<=12.6);
        }
        assert.equal(t.x,12);assert.ok(worst<.45);
    }
    const t=new MotionTrack();t.record(0,0,true,1000,1000);t.record(.4,0,true,1100,1100);t.sample(8000,4);
    assert.equal(t.x,1);
    const motion=new RemoteMotion(),p={renderX:0,renderY:0,targetX:15,targetY:4};
    motion.record(p,15,4,false,1000,true);assert.equal(p.renderX,15);
    const history=new InputHistory();
    history.remember(1,1,0);history.remember(2,2,0);
    const result=history.reconcile(1,{x:.8,y:0},{x:2.5,y:0},v=>({...v,x:Math.min(2.1,v.x)}));
    assert.deepEqual(result,{x:2.1,y:0});assert.equal(history.reconcile(1,result,result,v=>v),null);
});
test('bounded pool, sustained frame-time downgrade and recovery',()=>{
    const pool=new ViewPool(2,1);
    assert.ok(pool.keep(1,1));assert.equal(pool.keep(1,2),false);
    assert.ok(pool.keep(2,2));assert.equal(pool.keep(3,3),false);assert.equal(pool.take(2),2);
    let n=0;pool.drain(()=>n++);assert.equal(n,1);
    const perf=new FrameBudget();
    for(let i=0;i<240;i++)perf.sample(.034);
    assert.equal(perf.showEffect(9,1),false);assert.equal(perf.showEffect(3,1),true);
    for(let i=0;i<360;i++)perf.sample(.016);
    assert.equal(perf.reduced,false);
});
test('WeChat and Douyin SocketTask lifetimes, binary buffers, storage, one close callback',()=>{
    for(const name of ['wx','tt']){
        const events={},store=new Map();
        let sent,closed=0;
        globalThis[name]={login(){},setStorageSync:(k,v)=>store.set(k,v),getStorageSync:k=>store.get(k),
            onShow:cb=>events.show=cb,onHide:cb=>events.hide=cb,onNetworkStatusChange:cb=>events.network=cb,
            onMemoryWarning:cb=>events.low=cb,
            getUpdateManager:()=>({onUpdateReady:f=>events.updated=f,applyUpdate:()=>events.applied=true}),
            connectSocket({url,complete}){
                assert.equal(typeof complete,'function');
                assert.ok(!url.includes('?'));
                return {onOpen:f=>events.open=f,onError:f=>events.error=f,onClose:f=>events.close=f,onMessage:f=>events.msg=f,
                    send:({data,fail})=>{sent=data;events.fail=fail;},close:()=>events.close({})};
            }};
        try{
            const p=platformAdapter(),s=p.connect('wss://example.invalid/ws');
            assert.equal(p.id,name==='tt'?'douyin_mini':'wechat_mini');
            const received=[];
            const off=p.subscribe({memoryWarning:()=>received.push('low'),show:host=>received.push(host),hide:()=>received.push('hide'),online:()=>received.push('online'),offline:()=>received.push('offline')});
            events.hide();events.show();events.network({isConnected:false});events.network({isConnected:true});
            events.low();off();off();events.low();events.show();events.hide();events.network({isConnected:true});
            assert.deepEqual(received,['hide',true,'offline','online','low']);
            const moduleId=require.resolve('../../Project/assets/scripts/OnlinePlatform');
            delete require.cache[moduleId];
            const host=require(moduleId);
            host.watchContainerUpdate();
            events.updated();host.applyUpdateOrReload();
            assert.equal(events.applied,true);delete require.cache[moduleId];
            p.write('v','ok');assert.equal(p.read('v'),'ok');
            s.onclose=()=>closed++;
            events.open();s.send(encodeV2({type:'ping'}).buffer);
            assert.equal(decodeV2(new Uint8Array(sent)).message.type,'ping');
            events.error({});events.close({});assert.equal(closed,1);assert.equal(s.readyState,3);
            const retry=p.connect('wss://example.invalid/ws');
            retry.onclose=()=>closed++;
            events.open();retry.send(encodeV2({type:'ping'}).buffer);
            events.fail({});events.close({});assert.equal(closed,2);assert.equal(retry.readyState,3);
        }finally{delete globalThis[name];}
    }
});

test('global budget uses delayed recovery and responds to measured NIC overhead',()=>{
    const {EgressBudget}=require('../src/ws/egressBudget');
    const b=new EgressBudget(), level=t=>b.level(t,0,false,false);
    b.spend(42000,10);assert.equal(level(10),0);
    b.spend(50000,11);assert.equal(level(11),2);
    assert.equal(level(2600),1);
    assert.equal(level(5200),0);
    assert.equal(b.level(6000,1700000,false,false),2);
    assert.equal(level(6450),2);
});
