const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const mysql=require('mysql2/promise');
const {randomUUID}=require('node:crypto');
const {serverConfig}=require('../src/config');
const {getPool,withTransaction,closePool}=require('../src/db');
const {runMigrations,installV2Tables}=require('../src/migrate');
const {claimKillReceipt,commandId}=require('../src/services/commandReceipt');
const {scanRoleStorage,restoreHistory}=require('../src/roleStorageMaintenance');
const {getOrCreateRoleInTx,loadAuthoritativeEconomySync}=require('../src/services/roleService');
const {deliverMonsterKill,recordMonsterKill}=require('../src/services/killSettlement');
const {getSpawnRule}=require('../../Project/assets/scripts/core/MapMonsterSpawns');
const {buildEconomyDeltaPatch}=require('../../Project/assets/scripts/core/EconomyStore');
const schema=/^v2_batch_[0-9a-f]{32}$/;
async function verifyReceiptUpgrade(pool, travel, trip, kill) {
    const {executeAuthoritativeRoleAction}=require('../src/services/roleService');
    const key = reqId => commandId('action',JSON.stringify([travel.userId,travel.action,reqId]));
    const indexes = async () => (await pool.query('SHOW INDEX FROM game_v2_command'))[0].map(r=>r.Key_name);
    const receipts = async () => (await pool.query('SELECT * FROM game_v2_command ORDER BY command_id'))[0];
    assert.deepEqual(await indexes(),['PRIMARY','idx_command_issued']);
    const [[current]] = await pool.execute('SELECT result FROM game_v2_command WHERE command_id=?',[key(travel.reqId)]);
    const compact = {action:trip.action,result:trip.result,savedAt:trip.savedAt};
    assert.deepEqual(JSON.parse(current.result.toString()),compact);
    const legacy = {...compact,mapId:'multi:squareForest',posX:99,posY:-88};
    const reqId = 'legacy-travel';
    await pool.query('ALTER TABLE game_v2_command ADD INDEX idx_expiry (expires_at)');
    await pool.execute('INSERT INTO game_v2_command(command_id,expires_at,result) VALUES (?,?,?)',[key(reqId),12345,Buffer.from(JSON.stringify(legacy))]);
    const before = await receipts();
    await installV2Tables();
    await installV2Tables();
    assert.deepEqual(await indexes(),['PRIMARY','idx_command_issued']);
    assert.deepEqual(await receipts(),before);
    // A custom multi-column index with the same name must survive.
    await pool.query('ALTER TABLE game_v2_command ADD INDEX idx_expiry (expires_at,command_id)');
    await installV2Tables();
    assert.equal((await indexes()).filter(k=>k==='idx_expiry').length,2);
    await pool.execute('UPDATE game_role SET pos_x=3.25,pos_y=4.5 WHERE user_id=?',[travel.userId]);
    for (const id of [reqId,travel.reqId]) {
        const replay = await executeAuthoritativeRoleAction({...travel,reqId:id,sessionId:'new'});
        assert.equal(replay.replayed,true);
        assert.deepEqual(replay.result,trip.result);
        assert.deepEqual([replay.action,replay.savedAt,replay.saveRevision,replay.gold,replay.yuanbao],
            [trip.action,trip.savedAt,trip.saveRevision,trip.gold,trip.yuanbao]);
        assert.deepEqual([replay.mapId,+replay.posX,+replay.posY],['mengzhong',3.25,4.5]);
    }
    assert.equal(await deliverMonsterKill({...kill,killedAt:1}),null);
    const win={closedThrough:0,now:Math.floor(Date.now()/1000)};
    await assert.rejects(withTransaction(c=>claimKillReceipt(c,randomUUID(),1,win)),/Expired settlement/);
    assert.deepEqual(await receipts(),before);
    // Even a different unique constraint must not turn a failed write into an acknowledgment.
    const conflict=Object.assign(new Error('unrelated unique constraint'),{code:'ER_DUP_ENTRY'});
    const other={execute:async sql=>{if(sql.startsWith('INSERT')) throw conflict; return [[]];}};
    await assert.rejects(claimKillReceipt(other,kill.killId,kill.killedAt,win),e=>e===conflict);
    const seen=[];
    const fresh={execute:async (sql,params)=>{seen.push({sql,params});return [{affectedRows:1}];}};
    assert.ok(await claimKillReceipt(fresh,kill.killId,kill.killedAt,win));
    assert.equal(seen.length,1);
    assert.match(seen[0].sql,/^INSERT INTO game_v2_command/);
    assert.match(seen[0].sql,/NOT EXISTS.*game_v2_command_legacy_key/);
    assert.deepEqual(seen[0].params,[commandId('kill',kill.killId),null,Math.floor(kill.killedAt/1000),commandId('kill',kill.killId)]);
    console.log('PASS receipt schema migration, byte-identical legacy rows, replay across storage formats, expired and unrelated key conflicts');
}

async function verifyFieldSettlementFaults(pool,userId) {
    const {fieldPresence}=require('../src/ws/fieldPresence');
    const {wsHub}=require('../src/ws/wsHub');
    const {drainSettlements}=require('../src/services/killSettlement');
    const send=wsHub.sendToUser, broadcast=wsHub.broadcastToUsers;
    const results=[];
    for (const fault of ['receipt','observer','hit','database']) {
        const before=await loadAuthoritativeEconomySync(userId);
        const room=fieldPresence.getOrCreateRoom('fault:squareForest','squareForest',true);
        const monster=[...room.monsters.values()].find(m=>m.kind==='sheep' && m.hp>0);
        monster.hp=10;monster.defenseRange=[0,0];
        const origin={x:monster.x+0.4,y:monster.y};
        room.enterWithProfile(userId,'Tester',origin,{
            level:20,outfitId:'hero_01',weaponId:'',moveSpeed:4.6,pendingDefeat:false,spawns:{},
            stats:{maxHp:500,hpRegenMilli:0,attackRange:[20,20],defenseRange:[0,0],attackIntervalMs:500,
                attackLuck:0,criticalRateBps:0,criticalDamageBps:15000,monsterDamageBonusBps:0,
                skills:{gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0}}
        });
        const player=room.players.get(userId);
        Object.assign(player,origin);room.playerIndex.update(player);
        let injected=false, resync=false, escaped=false;
        const fail=()=>{ injected=true; throw Error('Injected '+fault+' notification failure'); };
        wsHub.sendToUser=(uid,msg)=>{
            if (uid!==userId) return;
            if (msg.type==='field.monster.death' && msg.reward && fault==='receipt') fail();
            if (msg.type==='role.resync') resync=true;
        };
        wsHub.broadcastToUsers=(_ids,msg)=>{
            if (msg.type==='field.monster.death' && fault==='observer') fail();
        };
        if(fault==='hit') room.flushHits=fail;
        if(fault==='database'){
            await pool.query("CREATE TRIGGER fail_reward BEFORE INSERT ON game_v2_command FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected DB failure'");
        }
        try {
            try {
                room.handleAttack(userId,{targetKind:'monster',targetId:monster.id,ability:'cisha',
                    gongshaEnabled:false,cishaEnabled:false,origin,direction:{x:-1,y:0}});
            } catch(error) {
                if(!injected) throw error;
                escaped=true;
            }
            await drainSettlements();
            const after=await loadAuthoritativeEconomySync(userId);
            const [[{receipts}]]=await pool.execute('SELECT COUNT(*) receipts FROM game_v2_command WHERE command_id=?',
                [commandId('kill',monster.lastKillId??'none')]);
            results.push({fault,injected,escaped,hp:monster.hp,pending:!!monster.pendingSettlement,resync,
                revision:after.saveRevision-before.saveRevision,receipts:+receipts});
        } finally {
            if(fault==='database')await pool.query('DROP TRIGGER fail_reward');
            wsHub.sendToUser=send;wsHub.broadcastToUsers=broadcast;fieldPresence.clear();
        }
    }
    console.log('Field settlement fault results',JSON.stringify(results));
    for (const r of results) {
        const dbError=r.fault==='database';
        assert.equal(r.injected,!dbError);assert.equal(r.escaped,false);
        assert.equal(r.hp,dbError?1:0);
        assert.equal(r.pending,false);
        assert.equal(r.receipts,dbError?0:1);assert.equal(r.revision,r.receipts);
        if(r.fault==='receipt')assert.equal(r.resync,true);
    }
}

async function run(){
    assert.equal(serverConfig.db.host,'127.0.0.1');
    if(!process.argv[2]){
        const {database,...options}=serverConfig.db;
        const admin=await mysql.createConnection(options);
        const name='v2_batch_'+randomUUID().replaceAll('-','');
        try{
            await admin.query('CREATE DATABASE '+name+' CHARACTER SET utf8mb4');
            const result=spawnSync(process.execPath,['--require','tsx/cjs',__filename,'fixture'],{env:{...process.env,DB_NAME:name},stdio:'inherit',timeout:45000});
            assert.equal(result.status,0);
        }finally{
            assert.match(name,schema);
            await admin.query('DROP DATABASE '+name);await admin.end();
        }
        return;
    }
    assert.match(serverConfig.db.database,schema);
    if(process.argv[2]==='restart'){
        assert.equal(await deliverMonsterKill(JSON.parse(process.env.REPLAY)),null);
        return;
    }
    await runMigrations();
    const pool=getPool();
    const [u]=await pool.execute("INSERT INTO game_user(nickname) VALUES ('qa')");const userId=u.insertId;
    await withTransaction(conn=>getOrCreateRoleInTx(conn,userId,'','2.0.0','127.0.0.1'));
    await scanRoleStorage('upgrade');
    const original=await loadAuthoritativeEconomySync(userId);
    function newKill(){const now=Date.now();return recordMonsterKill({userId,killedAt:now,respawnAt:now+10000,deathPosition:{x:0,y:0},
        mapId:'squareForest',kind:'sheep',isMultiplayer:true,spawnId:getSpawnRule('squareForest','sheep').spawnId});}
    const a=newKill(),b=newKill();
    const [first,second,duplicate]=await Promise.all([a,b,a].map(deliverMonsterKill));
    assert.ok(first.reward&&second.reward);assert.equal(duplicate,null);
    assert.equal(first.saveRevision,original.saveRevision+1);assert.equal(first.saveRevision,second.saveRevision);
    assert.deepEqual(first.economyDelta,buildEconomyDeltaPatch(original.economySnapshot,first.economySnapshot));
    const restart=spawnSync(process.execPath,['--require','tsx/cjs',__filename,'restart'],{env:{...process.env,REPLAY:JSON.stringify(a)},stdio:'inherit',timeout:12000});
    assert.equal(restart.status,0);
    const before=await scanRoleStorage('verify');
    // Lose our own uncommitted database session, not the shared database process.
    let published=false;
    await assert.rejects(withTransaction(async conn=>{
        const [write]=await conn.execute('UPDATE game_role SET save_revision=save_revision+1 WHERE user_id=?',[userId]);
        assert.equal(write.affectedRows,1);
        require('../src/db').afterCommit(conn,()=>{published=true;});
        conn.destroy();
        await conn.query('SELECT 1');
    }),/closed state|connection.*closed|connection.*lost/i);
    assert.equal(published,false);
    assert.equal((await scanRoleStorage('verify')).sha256,before.sha256);
    const c=newKill();
    await pool.query("CREATE TRIGGER qa_write_fault BEFORE UPDATE ON game_role FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='abort for rollback check'");
    await assert.rejects(deliverMonsterKill(c),/abort for rollback check/);
    await pool.query('DROP TRIGGER qa_write_fault');
    assert.equal((await scanRoleStorage('verify')).sha256,before.sha256);
    const confirmed=await deliverMonsterKill(c);assert.ok(confirmed.reward);
    assert.equal(confirmed.saveRevision,first.saveRevision+1);
    let prev=confirmed;
    for(let i=0;i<20;i++){
        const next=await deliverMonsterKill(newKill());
        assert.deepEqual(next.economyDelta,buildEconomyDeltaPatch(prev.economySnapshot,next.economySnapshot));prev=next;
    }
    const {withUserRoleLock}=require('../src/services/roleLock');
    const {rememberPosition,flushPosition,cancelPosition}=require('../src/services/positionWriter');
    const early=deliverMonsterKill(newKill());
    const barrier=withUserRoleLock(userId,async()=>{});
    const late=deliverMonsterKill(newKill());
    const [left,,right]=await Promise.all([early,barrier,late]);
    assert.equal(right.saveRevision,left.saveRevision+1);
    await pool.execute("UPDATE game_user SET active_session_id='local' WHERE id=?",[userId]);
    const remember=(sid,map,x)=>rememberPosition(userId,sid,map,x,2.532);
    remember('local','mengzhong',1); remember('local','mengzhong',2);
    assert.equal(await flushPosition(userId),true);
    remember('local','mengzhong',2);assert.equal(await flushPosition(userId),false);
    remember('other','mengzhong',3);assert.equal(await flushPosition(userId),false);
    remember('local','squareForest',3);assert.equal(await flushPosition(userId),false);
    remember('local','mengzhong',4);
    const skip=flushPosition(userId);cancelPosition(userId);assert.equal(await skip,false);
    const [[row]]=await pool.execute('SELECT pos_x,pos_y,save_revision FROM game_role WHERE user_id=?',[userId]);
    assert.deepEqual([+row.pos_x,+row.pos_y,+row.save_revision],[2,2.53,right.saveRevision]);
    const {executeAuthoritativeRoleAction}=require('../src/services/roleService');
    const travel={userId,sessionId:'local',reqId:'a_1_'+Date.now()+'_travel',clientVersion:'2.0.0',ip:'127.0.0.1',
        action:'travel',params:{targetMapId:'mengzhong',mode:'solo'}};
    await assert.rejects(executeAuthoritativeRoleAction({...travel,reqId:''}),e=>e.errorCode==='INVALID_REQUEST_ID'||e.code==='INVALID_REQUEST_ID');
    const trip=await executeAuthoritativeRoleAction(travel);
    await pool.execute("UPDATE game_user SET active_session_id='new' WHERE id=?",[userId]);
    await assert.rejects(executeAuthoritativeRoleAction(travel));
    const nextTrip=await executeAuthoritativeRoleAction({...travel,sessionId:'new'});
    assert.equal(nextTrip.replayed,true);assert.equal(nextTrip.saveRevision,trip.saveRevision);
    assert.deepEqual(nextTrip.result,trip.result);
    const [[proof]]=await pool.query('SELECT COUNT(*) AS total, MIN(expires_at) AS expiry FROM game_v2_command');
    assert.ok(proof.total>=24);assert.equal(Number(proof.expiry),4294967295);
    assert.equal(await deliverMonsterKill(c),null);
    await verifyReceiptUpgrade(pool,travel,trip,c);
    const [existing,fresh]=await Promise.all([c,newKill()].map(deliverMonsterKill));
    assert.equal(existing,null);
    assert.ok(fresh.reward);
    assert.equal(fresh.saveRevision,trip.saveRevision+1);
    await verifyFieldSettlementFaults(pool,userId);
    const expected=await scanRoleStorage('verify');
    await scanRoleStorage('restore');await restoreHistory();
    const raw=await scanRoleStorage('verify');assert.equal(raw.sha256,expected.sha256);assert.equal(raw.split,0);
    await scanRoleStorage('upgrade');assert.deepEqual(await scanRoleStorage('verify'),expected);
    console.log('PASS two kills one revision, duplicate in batch and after process restart, SQL abort, retry, 20 incremental deltas, queue ordering, position coalescing/session/teleport, replay across session change, restore and upgrade',expected.sha256);
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(closePool);
