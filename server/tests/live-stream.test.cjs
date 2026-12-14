const test=require('node:test');
const assert=require('node:assert/strict');
const core='../../Project/assets/scripts/';
const {RoomStream,encodeTownMovesBinary,decodeTownMovesBinary,encodeFieldTickBinary}=require(core+'core/PresenceBinaryCodec');
const {encodeV2,decodeV2,decodeServerFrames,packServerFrames}=require(core+'core/ProtocolV2');
const {OutboundQueue}=require('../src/ws/OutboundQueue');
const {MotionTrack}=require(core+'network/Motion');
const {remoteNameY,REMOTE_NAME_GAP}=require(core+'render/RemoteActorManager');

test('one timestamp per ordered frame across wraps, including an immediate control reply',()=>{
    const t=2**32-3;
    const msg={type:'role.action.ack',reqId:'req01',gold:100};
    const left=encodeFieldTickBinary({mv:[[12,2.55,-2,1,1,55]]});
    const right=encodeTownMovesBinary([[25,17.12,65.44,-1,1,332]]);
    const values=[left,encodeV2(msg,t+7),right];
    const data=packServerFrames(values,[t,undefined,t-2]);
    assert.deepEqual(decodeServerFrames(data,t),[
        {message:left,time:t},{message:msg,time:t+7},{message:right,time:t-2}]);
    assert.throws(()=>decodeV2(data));
    assert.throws(()=>decodeServerFrames(data.subarray(0,8)));
    assert.throws(()=>packServerFrames([left],[]));
    const writes=[];
    const q=new OutboundQueue(b=>writes.push(b),()=>{},()=>2);
    q.tick({mv:[[12,1,1,1,1,1]]},2,t);
    q.send(encodeV2(msg,t+1),msg.type,msg);
    assert.equal(writes.length,1);
    assert.equal(decodeServerFrames(writes[0],t)[1].message.gold,100);
    q.dispose();
});

test('motion deltas preserve cm, wrap, full IDs and slot reuse in both scenes',()=>{
    for(const town of [true,false]){
        const a=new RoomStream(),b=new RoomStream();
        const observe=m=>{a.observe(m);b.observe(m);};
        const type=town?'town':'field';
        const base={type:type+'.snapshot',self:{userId:123456,slot:1},players:[{userId:987654,slot:2}]};
        observe(base);
        let uid=987654,seq=65532;
        for(let i=0;i<600;i++){
            if(i===200){
                observe({type:type+'.player.leave',userId:uid});
                assert.equal(b.history.sequences.has(uid),false);
                uid=142344;
                observe({type:type+'.player.join',player:{userId:uid,slot:2}});
            }
            if(i===400)observe({...base,players:[{userId:uid,slot:2}]});
            seq=i===37?0:(seq+(i%19===0?77:1))%65535+1;
            const mv=[[uid,i%11===0?-300:i/100,-i/100,i%2?1:-1,i%3?1:0,seq]];
            if(i%4===0)mv.push([123456,1.9,-1,1,0,6000+i],[232232,12.85,0,-1,1,40]);
            const buf=town?encodeTownMovesBinary(mv,a.players,a.history):encodeFieldTickBinary({mv},a.players,a.history);
            const actual=town?decodeTownMovesBinary(buf,b.ids,b.history):b.decode(buf).mv;
            if(!i)mv[0][2]=0;
            assert.deepEqual(actual,mv);
        }
    }
});

test('repeated attack poses preserve all skills, proc flags and changing maximum HP',()=>{
    const a=new RoomStream(),b=new RoomStream();
    const snapshot={type:'field.snapshot',self:{userId:203411,slot:1},players:[{userId:125235,slot:257}]};
    a.observe(snapshot);b.observe(snapshot);
    for(const ability of ['normal','gongsha','cisha','liehuo','kaitian','zhuri']){
        for(let j=0;j<4;j++){
            const t={as:[[125235,1,203411,-1,14286,1.5,3,1,0,99]],
              at:[[125235,1,203411,-1,ability,j&1,j>>>1,14286,1.5,3,1,0,99,292]],
              hp:[[125235,300-j,400+j],[203411,100,215],[9745,2,4]]};
            assert.deepEqual(b.decode(encodeFieldTickBinary(t,a.players,a.history)),t);
        }
    }
});

test('snapshot rows, fallback fields and out-of-order radar IDs round trip exactly',()=>{
    const peer={userId:12343,slot:2,nickname:'测试角色',level:4,x:-5.0514,y:8.3,facing:1,
        moving:false,outfitId:'布衣',weaponId:'',pkPoints:1,nameColor:'gray',paralysisRemainingMs:100,
        hp:115,maxHp:400,dead:false,pkMode:'peace'};
    const msg={type:'field.snapshot',mapId:'squareForest',players:[peer,{...peer,slot:3,userId:12344},
        {...peer,nickname:'',hp:0,dead:true},{...peer,extra:1}]};
    const radar={type:'mini.update',mapId:'squareForest',full:false,
        updates:[403001,-38,215,100011,32,-1,100012,3,5],remove:[121,49]};
    for(const obj of [msg,radar,{...radar,full:true,remove:[]},{...radar,updates:[1,2,3.1]},{...radar,extra:8}]){
        const b=encodeV2(obj,17);
        assert.deepEqual(decodeV2(b,17).message,obj);
        for(let i=0;i<b.length;i++)assert.throws(()=>decodeV2(b.subarray(0,i)));
    }
});

test('standing still after lost packets cannot restart motion on a distance change',()=>{
    const track=new MotionTrack();
    track.record(0,0,true,100,100);
    track.record(.46,0,true,200,350);
    track.record(.92,0,true,300,360);
    track.sample(5000,4.6,true);
    const x=track.x;
    assert.ok(x>.92+.4 && x<=.92+.52);
    track.sample(6000,4.6,false);assert.equal(track.x,x);
    track.record(.92,.46,true,400,510);
    track.sample(6000,4.6,true);
    assert.equal(track.x,.92);assert.ok(track.y<=.46+.4);
    track.record(.93,.47,false,500,550);
    track.sample(6500,4.6,true);
    assert.ok(track.stopped);assert.equal(track.y,.47);
});

test('an outfit change re-anchors a name without changing its distance from the HP bar',()=>{
    assert.equal(REMOTE_NAME_GAP,18);
    for(const anchor of [60,75,80.5])for(const scale of [.75,1,1.25]){
        assert.equal(remoteNameY(anchor,scale,false),anchor+10*scale);
        assert.equal(remoteNameY(anchor,scale,true)-REMOTE_NAME_GAP,anchor+8*scale);
    }
});
