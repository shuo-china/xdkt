// Read-only post-run check for the isolated 'rc2qa' endurance driver. Verify every
// confirmed operation has a unique, contiguous per-player request key in the ledger.
const assert=require('node:assert/strict');
const {getPool,withTransaction,closePool}=require('../src/db');
const {commandId}=require('../src/services/commandReceipt');
const env=process.env, n=Number(process.argv[2]);
if(env.NODE_ENV!=='test'||env.DB_HOST!=='127.0.0.1'||!/^v2_bench_burn[a-z0-9]+_0$/.test(env.DB_NAME)||!(Number.isSafeInteger(n)&&n>0))
    throw Error('Expected a disposable local endurance schema and role count.');
const kinds=['travel','revive','save_auto_recycle'];
const audit=async conn=>{
    const [players]=await conn.query("SELECT user_id,openid FROM game_user_auth WHERE platform='taptap_mini'");
    assert.equal(players.length,n);
    // Run before the first commands expire. Legacy fixtures used opaque load IDs.
    const [columns]=await conn.query("SHOW COLUMNS FROM game_v2_command WHERE Field='gc_issued_at'");
    const issued=columns.length?'gc_issued_at':'NULL AS gc_issued_at';
    const receipts=new Map(),ids=new Set(),epochs=new Set();
    const totals={travel:0,revive:0,save_auto_recycle:0};
    let after=Buffer.alloc(0),kills=0,processed=0,resultsBytes=0;
    for(;;){
        const [rows]=await conn.execute('SELECT command_id,expires_at,result,'+issued+' FROM game_v2_command WHERE command_id>? ORDER BY command_id LIMIT 4096',[after]);
        for(const row of rows){
            assert.equal(row.expires_at,4294967295);
            after=row.command_id;
            if(!row.result){kills++;continue;}
            epochs.add(row.gc_issued_at);
            resultsBytes+=row.result.length;
            const r=JSON.parse(row.result.toString());
            assert.ok(kinds.includes(r.action));assert.ok(r.result);
            const key=after.toString('hex');
            assert.ok(!receipts.has(key));
            receipts.set(key,r.action);
        }
        if(rows.length<4096)break;
    }
    const total=receipts.size;
    const [[summary]]=await conn.query('SELECT COUNT(*) AS n FROM game_v2_command');
    assert.equal(total+kills,Number(summary.n));
    let maxSerial=0;
    for(const actor of players){
        const tag='tap_openid_v2_rc2qa_'+n+'_';
        assert.ok(actor.openid.startsWith(tag));
        const i=Number(actor.openid.slice(tag.length));
        assert.ok(Number.isInteger(i)&&i>=0&&i<n&&!ids.has(i));
        ids.add(i);
        for(let serial=1;serial<=total+1;serial++){
            let found=false;
            for(const epoch of epochs)for(const action of kinds){
                const reqId=epoch===null?'load_'+i+'_'+serial:'a_'+serial+'_'+(epoch*1000)+'_load'+i;
                const k=commandId('action',JSON.stringify([Number(actor.user_id),action,reqId])).toString('hex');
                if(!receipts.has(k))continue;
                assert.ok(!found,'More than one action used the same client sequence');
                assert.equal(receipts.get(k),action);
                receipts.delete(k);
                found=true;totals[action]++;processed++;
                maxSerial=Math.max(maxSerial,serial);
            }
            if(!found)break;
        }
    }
    assert.equal(receipts.size,0,'Unknown or non-contiguous command sequence');
    assert.equal(processed,total);
    return {n,processed,kills,maxSerial,resultsBytes,totals,unmatched:receipts.size};
};
withTransaction(audit).then(r=>console.log(JSON.stringify(r))).catch(e=>{
    console.error(e);process.exitCode=1;
}).finally(closePool);
