// Drive the real HTTP handler on an isolated instance. Inject accounting samples only,
// so the admission test does not flood the local or public network.
const assert=require('node:assert/strict');
const {setTimeout:sleep}=require('node:timers/promises');
const {randomUUID}=require('node:crypto');
const env=process.env;
if(env.NODE_ENV!=='test'||env.DB_HOST!=='127.0.0.1'||!/^v2_bench_admission\w*$/.test(env.DB_NAME)||env.GAME_EGRESS_INTERFACE)
    throw Error('Expected isolated admission test schema');
const {createServerApp}=require('../src/app');
const {recordWire,systemMetrics}=require('../src/ws/gateway');
const {closePool}=require('../src/db');
const {RELEASE,encodeV2,decodeServerFrames,RULESET,PROTOCOL}=require('../../Project/assets/scripts/core/ProtocolV2');
async function waitFor(predicate,timeout){
    const end=Date.now()+timeout;
    while(!predicate()&&Date.now()<end)await sleep(80);
    assert.ok(predicate(),JSON.stringify(systemMetrics));
}
(async()=>{
    const app=await createServerApp({logger:false});
    const id=randomUUID().replaceAll('-','').slice(0,10);
    const request=async data=>(await app.inject({method:'POST',url:'/api/v1/auth/login',payload:{clientVersion:RELEASE,platform:'taptap_mini',...data}})).json();
    const apply=(i,ticket)=>request({code:'mock_tap_v2_'+id+'_'+i,ticket});
    let fill;
    try{
        await app.listen({host:'127.0.0.1',port:0});
        const old=await apply(0);assert.ok(old.ok);
        fill=setInterval(()=>recordWire(80000),200);
        await waitFor(()=>systemMetrics.overloaded,11000);
        const group=Array.from({length:24},(_,i)=>i+1);
        const tickets=await Promise.all(group.map(i=>apply(i)));
        assert.equal(new Set(tickets.map(t=>t.ticket)).size,group.length);
        assert.ok(tickets.every(t=>t.errorCode==='WAIT'&&t.retryMs>0));
        const next=await request({token:old.token});
        // TapTap requires a fresh platform login for account selection. A transient network
        // outage uses the existing session via the first frame, not HTTP account selection.
        assert.equal(next.errorCode,'PLATFORM_LOGIN_REQUIRED');
        const WS=require('ws');
        await new Promise((resolve,reject)=>{
            const peer=new WS('ws://127.0.0.1:'+app.server.address().port+'/ws');
            const timer=setTimeout(()=>{peer.terminate();reject(Error('Resume timeout'));},3500);
            peer.on('error',reject);
            peer.on('open',()=>peer.send(encodeV2({type:'auth',token:old.token,platform:'taptap_mini',clientVersion:RELEASE,protocol:PROTOCOL,rules:RULESET})));
            peer.on('message',raw=>{
                for(const {message} of decodeServerFrames(raw))if(message.type==='connected'){
                    clearTimeout(timer);peer.close();resolve();
                }
            });
        });
        assert.equal(systemMetrics.overloaded,true);
        clearInterval(fill);
        await waitFor(()=>!systemMetrics.overloaded,9500);
        let pending=group,counts=[];
        for(let j=0;j<9&&pending.length;j++){
            const results=await Promise.all(pending.map(i=>apply(i,tickets[i-1].ticket)));
            const rest=[];
            for(const [idx,m] of results.entries()){
                if(m.ok)continue;
                assert.equal(m.errorCode,'WAIT');
                assert.equal(m.ticket,tickets[pending[idx]-1].ticket);
                rest.push(pending[idx]);
            }
            counts.push(pending.length-rest.length);pending=rest;
            if(pending.length)await sleep(1050);
        }
        assert.equal(pending.length,0);assert.ok(counts[0]>0&&counts[0]<24);
        console.log('PASS 24 queued logins, authenticated resume, release groups',counts);
    }finally{clearInterval(fill);await app.close();await closePool();}
})().catch(err=>{console.error(err);process.exitCode=1;});
