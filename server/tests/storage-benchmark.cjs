// Run against a fresh, local QA schema with ROW/FULL Binlog enabled.
const assert=require('node:assert/strict');
const {serverConfig}=require('../src/config');
const {getPool,withTransaction,closePool}=require('../src/db');
const {getOrCreateRoleInTx}=require('../src/services/roleService');
const {mutateAuthoritativeRoleSave}=require('../src/services/roleValidator');
const {recordMonsterKill,deliverMonsterKill}=require('../src/services/killSettlement');
const {getSpawnRule}=require('../../Project/assets/scripts/MapMonsterSpawns');
const {scanRoleStorage}=require('../src/roleStorageMaintenance');
const crypto=require('node:crypto');
async function run() {
  assert.equal(serverConfig.db.host,'127.0.0.1');
  assert.match(serverConfig.db.database,/^v2_(perf|bench)\w*$/);
  await require('../src/migrate').runMigrations();
  const pool=getPool();
  const roles=Number(process.argv[3]||1);
  const users=[];
  const mode=process.argv[4]||'normal';
  const size=mode==='large'?2500:100;
  const rewardMetrics=require('../src/services/rewardState').rewardMetrics;
  const {RECYCLE_TIERS}=require('../../Project/assets/scripts/core/EquipmentRecycleModel');
  for(let j=0;j<roles;j++){
    const [u]=await pool.execute("INSERT INTO game_user(nickname) VALUES ('bench')");
    const userId=u.insertId;
    users.push(userId);
    const {role}=await withTransaction(conn=>getOrCreateRoleInTx(conn,userId,'','2.0.0','127.0.0.1'));
    const {extracted}=mutateAuthoritativeRoleSave(role.savePayload,eco=>{
      const first=eco.snapshot.instances[0];
      for(let i=0;i<size;i+=100)eco.receiveTransferredItems(Array.from({length:100},()=>first));
      if(mode==='auto')eco.saveAutoRecycle({enabled:true,tiers:[...RECYCLE_TIERS]});
    });
    await pool.execute('UPDATE game_role SET save_payload=?, save_checksum=? WHERE user_id=?',[extracted.normalizedRaw,extracted.saveChecksum,userId]);
  }
  await scanRoleStorage('upgrade');
  const [settings]=await pool.query('SELECT @@version v,@@innodb_flush_log_at_trx_commit f,@@sync_binlog b,@@binlog_format fmt,@@binlog_row_image img');
  assert.equal(settings[0].f,1);assert.equal(settings[0].b,1);
  const status=async()=>{
      const s=(await pool.query('SHOW MASTER STATUS'))[0][0];
      const [counters]=await pool.query("SHOW GLOBAL STATUS WHERE Variable_name IN ('Innodb_data_written','Innodb_os_log_written','Innodb_data_fsyncs')");
      for(const v of counters)s[v.Variable_name]=Number(v.Value);
      return s;
  };
  const initial=await status();
  const rule=getSpawnRule('squareForest','sheep');
  const count=Number(process.argv[2]||500), ts=performance.now(), times=[];
  let k=0,result;
  const rnd=crypto.randomInt;
  crypto.randomInt=(a,b)=>{const max=b??a,min=b==null?0:a; k=(1664525*k+1013904223)>>>0;return (mode==='auto'||mode==='loot')&&k%5===0?min:min+(k%(max-min));};
  for(let i=0;i<count;i++) {
    result=await Promise.all(users.map(async userId=>{
        const start=performance.now(),now=Date.now();
        const kill=recordMonsterKill({mapId:'squareForest',kind:'sheep',spawnId:rule.spawnId,userId,isMultiplayer:mode!=='solo',killedAt:now,respawnAt:now+10000,deathPosition:{x:0,y:0}});
        const v=await deliverMonsterKill(kill);
        assert(v?.reward);
        times.push(performance.now()-start);
        return v;
    }));
  }
  crypto.randomInt=rnd;
  times.sort((a,b)=>a-b);
  const final=await status();
  assert.equal(final.File,initial.File);
  const bytes=final.Position-initial.Position;
  const sum=f=>result.reduce((n,v)=>n+f(v),0);
  const io={};
  for(const k of Object.keys(initial))if(k.startsWith('Innodb_'))io[k]=final[k]-initial[k];
  console.log(JSON.stringify({mode,rewardMetrics,settings:settings[0],roles,count:count*roles,bytes,bytesPerKill:bytes/(count*roles),ms:performance.now()-ts,p95:times[Math.floor(times.length*.95)],
    items:sum(v=>v.economySnapshot.instances.length),gold:sum(v=>v.gold),rev:result[0].saveRevision,level:result[0].level,io}));
  const snapshot=await scanRoleStorage('verify');
  console.log('Readback',snapshot.sha256);
  if(rewardMetrics&&mode==='solo'){
      const [[r]]=await pool.query('SELECT role_id,ordinal FROM game_role_v2_state WHERE domain_id=1 LIMIT 1');
      await pool.query('UPDATE game_role_v2_state SET state_revision=state_revision+1 WHERE domain_id=1 AND role_id=?',[r.role_id]);
      await assert.rejects(scanRoleStorage('verify'));
      await pool.query('UPDATE game_role_v2_state SET state_revision=state_revision-1 WHERE domain_id=1 AND role_id=?',[r.role_id]);
      await scanRoleStorage('restore');
      assert.equal((await scanRoleStorage('verify')).sha256,snapshot.sha256);
      await scanRoleStorage('upgrade');
      assert.equal((await scanRoleStorage('verify')).sha256,snapshot.sha256);
      console.log('Ledger tamper, rollback and re-upgrade OK');
  }
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(closePool);
