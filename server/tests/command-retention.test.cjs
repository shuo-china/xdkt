// Local synthetic schema only. Exercised with real MySQL commits, cleanup and a fresh process.
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {setTimeout: sleep} = require('node:timers/promises');
const fs = require('node:fs');
const mysql = require('mysql2/promise');
const {serverConfig} = require('../src/config');
const {getPool, withTransaction, closePool} = require('../src/db');
const {createServerApp} = require('../src/app');
const {resolveServerPath} = require('../src/utils/paths');
const {runMigrations, installV2Tables} = require('../src/migrate');
const {scanRoleStorage} = require('../src/roleStorageMaintenance');
const {scanHistory} = require('../src/historyStorageMaintenance');
const {commandId} = require('../src/services/commandReceipt');
const {lockReceiptWindow,cleanCommandReceipts,RECEIPT_WINDOW_SECONDS:ttl,RECEIPT_BATCH_SIZE:batch} = require('../src/services/commandRetention');
const {recordMonsterKill,deliverMonsterKill} = require('../src/services/killSettlement');
const {getSpawnRule} = require('../../Project/assets/scripts/core/MapMonsterSpawns');
const {getOrCreateRoleInTx,executeAuthoritativeRoleAction:action} = require('../src/services/roleService');

const schema = /^receipt_qa_[a-f0-9]{32}$/;
const key = input => commandId('action', JSON.stringify([input.userId,input.action,input.reqId]));
const expired = e => e.errorCode === 'COMMAND_EXPIRED';
const now = async () => (await getPool().query('SELECT UNIX_TIMESTAMP() t'))[0][0].t;
const fence = async () => (await getPool().query('SELECT closed_through t FROM game_v2_command_window WHERE id=1'))[0][0].t;
const count = async () => (await getPool().query('SELECT COUNT(*) n FROM game_v2_command'))[0][0].n;
const legacyState = async () => (await getPool().query('SELECT legacy_since,legacy_archived FROM game_v2_command_window WHERE id=1'))[0][0];
const legacyKeys = async () => (await getPool().query('SELECT command_id FROM game_v2_command_legacy_key ORDER BY command_id'))[0].map(r=>r.command_id);
const lookup = async id => (await getPool().execute('SELECT * FROM game_v2_command WHERE command_id=?',[id]))[0][0];
const assets = async () => ({
    roles:await scanRoleStorage('verify'), history:await scanHistory('verify'),
    money:(await getPool().query('SELECT gold,yuanbao,experience_milli,save_revision FROM game_role'))[0],
    redeemed:(await getPool().query('SELECT * FROM game_gift_redemption'))[0],
    gifts:(await getPool().query('SELECT * FROM game_gift_code'))[0],
});

async function replayAfterRestart() {
    const {gift,purchase,kill,oldGift,oldBuy,oldKill,legacy} = JSON.parse(process.env.RECEIPT_REPLAY);
    const before=await assets();
    await assert.rejects(action(purchase),expired);
    await assert.rejects(action(gift),expired);
    await assert.rejects(deliverMonsterKill(kill),/Expired settlement/);
    await assert.rejects(deliverMonsterKill({...kill,killedAt:Date.now()+1}),/Expired settlement/);
    // These IDs would pass the time check even after rollback. Only the old key
    // prevents a second charge or reward. Also cover a pre-timestamp kill ID.
    assert.ok(Math.floor(oldKill.killedAt/1000)>await fence());
    await assert.rejects(action(oldBuy),expired);
    await assert.rejects(action(oldGift),expired);
    await assert.rejects(action(legacy),expired);
    assert.equal(await deliverMonsterKill(oldKill),null);
    assert.equal(await deliverMonsterKill({...oldKill,killId:'old'}),null);
    assert.deepEqual(await assets(),before);
    console.log('PASS after restart and clock rollback: no duplicate purchase, gift, kill or retimed kill');
}

async function fixture() {
    const db=getPool();
    // Build the actual old three-column schema, with both a finite and an indefinite legacy receipt.
    await db.query(fs.readFileSync(resolveServerPath('sql','001_init_game_tables.sql'),'utf8').split(/;\s*\n/)
        .find(s=>s.includes('CREATE TABLE IF NOT EXISTS '+String.fromCharCode(96)+'game_role'+String.fromCharCode(96))));
    for(const stmt of fs.readFileSync(resolveServerPath('sql','003_v2_state.sql'),'utf8').split(';')) {
        if(stmt.trim())await db.query(stmt);
    }
    const legacyId=commandId('kill','old');
    await db.execute('INSERT INTO game_v2_command VALUES (?,3,NULL)',[legacyId]);
    await runMigrations();
    const [u]=await db.query("INSERT INTO game_user(nickname,active_session_id) VALUES('QA','active')");
    const userId=u.insertId;
    await withTransaction(c=>getOrCreateRoleInTx(c,userId,'','2.0.0','127.0.0.1'));
    await scanRoleStorage('upgrade');
    const common={userId,sessionId:'active',ip:'127.0.0.1',clientVersion:'2.0.0'};
    const legacy={...common,action:'travel',reqId:'legacy-travel',params:{targetMapId:'mengzhong'}};
    const raw=Buffer.from(JSON.stringify({action:'travel',savedAt:123,result:{old:true}}));
    await db.execute('INSERT INTO game_v2_command(command_id,expires_at,result) VALUES (?,4294967295,?)',[key(legacy),raw]);
    const oldRows=async()=> (await getPool().query('SELECT * FROM game_v2_command WHERE gc_issued_at IS NULL ORDER BY command_id'))[0];
    const initial=await oldRows(),start=await legacyState();
    assert.equal(initial.length,2);assert.equal((await lookup(legacyId)).expires_at,3);
    await installV2Tables();
    assert.deepEqual(await oldRows(),initial);
    assert.deepEqual(await legacyState(),start);
    await assert.rejects(action({...legacy,reqId:'unbounded'}),e=>e.errorCode==='INVALID_REQUEST_ID');
    await assert.rejects(action({...legacy,reqId:'a_1_'+(Date.now()+3600000)+'_future'}),expired);
    assert.equal((await action(legacy)).result.old,true);
    await db.query("INSERT INTO game_gift_code(code,gold,yuanbao) VALUES ('gc2026',200000,200), ('oldgc',10000,30)");

    const seed=await now();
    const req=(serial,sec=seed)=>'a_'+serial+'_'+(sec*1000)+'_fixture';
    const spawn=getSpawnRule('squareForest','sheep');
    const oldGift={...common,reqId:req(10,seed+240),action:'redeem_gift_code',params:{code:'oldgc'}};
    const oldBuy={...common,reqId:req(11,seed+240),action:'buy_random_scrolls',params:{quantity:1}};
    const oldKill=recordMonsterKill({userId,mapId:'squareForest',kind:'sheep',spawnId:spawn.spawnId,
        killedAt:(seed+240)*1000,respawnAt:(seed+270)*1000,deathPosition:{x:0,y:0},isMultiplayer:true});
    assert.ok(!(await action(oldGift)).replayed);
    assert.ok(!(await action(oldBuy)).replayed);
    assert.ok((await deliverMonsterKill(oldKill)).reward);
    // Recreate pre-upgrade storage for these real commits in this disposable DB.
    await db.query('UPDATE game_v2_command SET gc_issued_at=NULL');
    const unmodified=await oldRows();
    assert.equal(unmodified.length,5);
    const gift={...common,reqId:req(1),action:'redeem_gift_code',params:{code:'gc2026'}};
    const purchase={...common,reqId:req(2),action:'buy_random_scrolls',params:{quantity:1}};
    const grants=await Promise.all(Array.from({length:5},()=>action(gift)));
    assert.equal(grants.filter(r=>!r.replayed).length,1);
    const buys=await Promise.all(Array.from({length:7},()=>action(purchase)));
    assert.equal(buys.filter(r=>!r.replayed).length,1);assert.ok(buys[0].gold<grants[0].gold);
    assert.ok(buys.every(r=>r.gold===buys[0].gold));
    const kill=recordMonsterKill({userId,mapId:'squareForest',kind:'sheep',spawnId:spawn.spawnId,
        killedAt:Date.now(),respawnAt:Date.now()+30000,deathPosition:{x:0,y:0},isMultiplayer:true});
    const [paid,again]=await Promise.all([deliverMonsterKill(kill),deliverMonsterKill(kill)]);
    assert.ok(paid.reward);assert.equal(again,null);
    const snapshot=await assets();assert.equal(snapshot.redeemed.length,2);
    console.log('PASS old schema, opaque replay, malformed/future IDs, concurrent gift and purchase, batched kills');

    // A real startup timer must delete a due ID while leaving live and untagged rows alone.
    const due=commandId('kill','timer');
    await db.execute('INSERT INTO game_v2_command(command_id,expires_at,result,gc_issued_at) VALUES (?,4294967295,NULL,?)',[due,seed-ttl-5]);
    const app=await createServerApp({logger:false});
    try {
        const deadline=Date.now()+17000;
        while(Date.now()<deadline && await lookup(due))await sleep(100);
        assert.equal(await lookup(due),undefined);
        assert.ok(await lookup(key(purchase)));
        assert.deepEqual(await oldRows(),unmodified);
        assert.deepEqual(await assets(),snapshot);
    } finally { await app.close(); }
    console.log('PASS startup timer removed only a due receipt, no player changes');

    // Cutoff cannot advance while an admitted writer in another transaction holds a shared lock.
    const writer=await db.getConnection();
    await writer.beginTransaction();
    let done=false;
    try {
        await lockReceiptWindow(writer);
        const run=cleanCommandReceipts().then(r=>{done=true;return r});
        await sleep(100);assert.equal(done,false);
        await writer.commit();await run;
    }finally{await writer.rollback();writer.release()}

    // Advance only a disposable MySQL session, never the host clock. A failed delete
    // must leave a durable barrier. Closing the pool also resets the simulated clock.
    const end=await now()+2;
    const n=await count();
    await closePool();
    await getPool().query('SET SESSION timestamp='+Number(start.legacy_since+ttl-1));
    assert.equal((await cleanCommandReceipts()).archived,0);
    assert.deepEqual(await oldRows(),unmodified);
    assert.equal((await action(oldBuy)).replayed,true);
    assert.deepEqual(await assets(),snapshot);
    assert.deepEqual(await legacyState(),start);
    const previousCutoff=await fence();
    await getPool().query('CREATE TRIGGER skip_cutoff BEFORE UPDATE ON game_v2_command_window FOR EACH ROW SET NEW.closed_through=OLD.closed_through');
    await closePool();
    await getPool().query('SET SESSION timestamp='+Number(end+ttl));
    await assert.rejects(cleanCommandReceipts(),/cutoff/);
    assert.equal(await fence(),previousCutoff);
    assert.equal(await count(),n);
    await getPool().query('DROP TRIGGER skip_cutoff');
    await getPool().query("CREATE TRIGGER block_gc BEFORE DELETE ON game_v2_command FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='injected cleanup interruption'");
    await assert.rejects(cleanCommandReceipts(),/injected cleanup interruption/);
    await closePool();
    assert.equal(await fence(),end);
    assert.equal(await count(),n);
    await getPool().query('DROP TRIGGER block_gc');
    // Check the exact key, not just whether an INSERT affected a row.
    await getPool().query('CREATE TRIGGER corrupt_key BEFORE INSERT ON game_v2_command_legacy_key FOR EACH ROW '+
        "SET NEW.command_id=IF(NEW.command_id=0x"+legacyId.toString('hex')+",UNHEX(REPEAT('01',16)),NEW.command_id)");
    await assert.rejects(cleanCommandReceipts(),/Legacy key verification failed/);
    assert.equal(await count(),5); // three managed entries expired independently
    await getPool().query('DROP TRIGGER corrupt_key');
    await getPool().query('CREATE TRIGGER skip_count BEFORE UPDATE ON game_v2_command_window FOR EACH ROW SET NEW.legacy_archived=OLD.legacy_archived');
    await assert.rejects(cleanCommandReceipts(),/progress verification failed/);
    await getPool().query('DROP TRIGGER skip_count');
    assert.deepEqual(await oldRows(),unmodified);
    assert.deepEqual(await legacyKeys(),[]);
    assert.deepEqual(await legacyState(),start);
    assert.deepEqual(await assets(),snapshot);
    const r=await cleanCommandReceipts();
    assert.equal(r.archived,5);assert.equal(r.cutoff,end);
    assert.equal(await count(),0);
    assert.deepEqual(await legacyKeys(),unmodified.map(row=>row.command_id));
    assert.deepEqual(await legacyState(),{...start,legacy_archived:5});
    console.log('PASS legacy grace period, corrupt key and progress rollback, exact legacy keys retained');
    assert.deepEqual(await assets(),snapshot);
    await runMigrations();
    assert.equal(await fence(),end);
    const result=spawnSync(process.execPath,['--require',require.resolve('tsx/cjs'),__filename,'replay'],{
        env:{...process.env,RECEIPT_REPLAY:JSON.stringify({gift,purchase,kill,oldGift,oldBuy,oldKill,legacy})},stdio:'inherit',timeout:30000});
    assert.equal(result.status,0);
    await assert.rejects(action(legacy),expired);
    assert.deepEqual(await assets(),snapshot);
    await assert.rejects(action({...purchase,reqId:req(3,end)}),expired);
    const recent={...purchase,reqId:req(4,end+1)};
    assert.ok(!(await action(recent)).replayed);
    const after=await assets();
    const rows=Array.from({length:batch*9+17},(_,i)=>[commandId('kill','old_'+i),4294967295,null,end]);
    await getPool().query('INSERT INTO game_v2_command VALUES ?',[rows]);
    assert.deepEqual(await cleanCommandReceipts(),{cutoff:end,removed:4*batch,archived:0,more:true});
    const rounds=await Promise.all([cleanCommandReceipts(),cleanCommandReceipts()]);
    assert.equal(rounds[0].removed+rounds[1].removed,rows.length-4*batch);
    assert.equal(await count(),1);assert.deepEqual(await oldRows(),[]);
    assert.equal((await legacyKeys()).length,5);
    assert.equal((await action(recent)).replayed,true);
    assert.deepEqual(await assets(),after);
    assert.equal((await cleanCommandReceipts()).removed,0);
    console.log('PASS durable cutoff before deletion, boundary second, bounded batches and parallel cleanup');

    // Simulate a backlog that spans multiple rounds and a process restart.
    // A reader must always see the full result or the permanent key.
    const legacyBacklog=Array.from({length:batch*3+17},(_,i)=>[
        commandId('kill','legacy-backlog-'+i), i%2?4294967295:1, null, null
    ]);
    await getPool().query('INSERT INTO game_v2_command VALUES ?',[legacyBacklog]);
    const full=await cleanCommandReceipts();
    assert.equal(full.archived,batch);assert.equal(full.more,true);
    assert.equal((await legacyState()).legacy_archived,5+batch);
    await closePool();
    await runMigrations();
    const resumed=await Promise.all([cleanCommandReceipts(),cleanCommandReceipts(),cleanCommandReceipts()]);
    assert.equal(resumed.reduce((sum,v)=>sum+v.archived,0),legacyBacklog.length-batch);
    assert.equal(await count(),1);
    const expectedKeys=[...unmodified.map(row=>row.command_id),...legacyBacklog.map(row=>row[0])].sort(Buffer.compare);
    assert.deepEqual(await legacyKeys(),expectedKeys);
    assert.equal((await legacyState()).legacy_archived,expectedKeys.length);
    assert.equal((await cleanCommandReceipts()).archived,0);
    assert.equal((await action(recent)).replayed,true);
    assert.deepEqual(await assets(),after);
    console.log('PASS concurrent legacy batches, restart, every original key retained, active result unaffected');

    await getPool().query('RENAME TABLE game_v2_command_legacy_key TO saved_keys');
    await assert.rejects(runMigrations(),e=>e.code==='ER_NO_SUCH_TABLE');
    await assert.rejects(action(oldBuy),e=>e.code==='ER_NO_SUCH_TABLE');
    await getPool().query('CREATE TABLE game_v2_command_legacy_key LIKE saved_keys');
    await assert.rejects(runMigrations(),/Legacy command keys do not match/);
    await getPool().query('RENAME TABLE game_v2_command_legacy_key TO empty_keys, saved_keys TO game_v2_command_legacy_key');
    await runMigrations();
    assert.deepEqual(await legacyKeys(),expectedKeys);
    await assert.rejects(action(oldBuy),expired);
    assert.deepEqual(await assets(),after);
    console.log('PASS missing or empty legacy key table blocks startup, restored keys prevent repeat charge');

    // Simulate a partial backup restore. Do not create a replacement ledger, even
    // if an older three-column table is supplied with a newer cleanup state.
    await getPool().query('RENAME TABLE game_v2_command TO saved_ledger');
    await assert.rejects(runMigrations(),/Missing game_v2_command/);
    const commands=fs.readFileSync(resolveServerPath('sql','003_v2_state.sql'),'utf8').split(';')
        .find(s=>s.includes('CREATE TABLE IF NOT EXISTS game_v2_command'));
    await getPool().query(commands);
    await assert.rejects(runMigrations(),/retention state does not match ledger/);
    await getPool().query('RENAME TABLE game_v2_command TO incomplete_ledger, saved_ledger TO game_v2_command');
    await runMigrations();
    assert.equal(await fence(),end);assert.equal(await count(),1);
    assert.equal((await action(recent)).replayed,true);
    assert.deepEqual(await assets(),after);
    console.log('PASS partial restore blocked, matched ledger retained current replay protection');

    await getPool().query('DELETE FROM game_v2_command_window WHERE id=1');
    await assert.rejects(runMigrations(),/Missing command retention state/);
    await assert.rejects(cleanCommandReceipts(),/retention state unavailable/);
    await assert.rejects(action({...purchase,reqId:req(5,end+10)}),/retention state unavailable/);
    assert.deepEqual(await assets(),after);
    console.log('PASS missing cutoff blocks fresh writes and cleanup');
}

async function run(){
    const {database,...opts}=serverConfig.db;
    assert.equal(opts.host,'127.0.0.1');
    if(process.argv[2]==='replay'){assert.match(database,schema);return replayAfterRestart()}
    const admin=await mysql.createConnection(opts);
    const name='receipt_qa_'+randomUUID().replaceAll('-','');
    try{
        await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4',[name]);
        serverConfig.db.database=process.env.DB_NAME=name;
        try{await fixture()}finally{await closePool();assert.match(name,schema);await admin.query('DROP DATABASE ??',[name]);}
    }finally{await admin.end()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(closePool);

