// Run in a separate process against an isolated benchmark schema. Online checks take a
// consistent read-only snapshot, never reuse the game process's state or lock active roles.
const {strict:assert}=require('node:assert');
const {createHash}=require('node:crypto');
const env=process.env, n=Number(process.argv[2]);
if(env.NODE_ENV!=='test'||env.DB_HOST!=='127.0.0.1'||!/^v2_bench_[a-z0-9_]+$/.test(env.DB_NAME)||!Number.isSafeInteger(n)||n<1)
    throw Error('Expected isolated QA connection and role count');
const {getPool,closePool,withTransaction}=require('../src/db');
const {hydrateRole,ROLE_PARTS_PREFIX}=require('../src/services/roleSaveParts');
const {ECONOMY_KEY}=require('../../Project/assets/scripts/core/EconomyStore');
const {scanRoleStorage}=require('../src/roleStorageMaintenance');
const {unpackPlayerSave}=require('../../Project/assets/scripts/core/PlayerSaveStorage');
async function verify(){
    const [config]=await getPool().query('SELECT @@innodb_flush_log_at_trx_commit AS durable,@@sync_binlog AS syncLog,@@log_bin AS binlog');
    for(const v of Object.values(config[0]))assert.equal(Number(v),1);
    const hash=createHash('sha256');
    let revisions=0,dbRevisions=0,instances=0;
    await withTransaction(async conn=>{
        const [rows]=await conn.query('SELECT * FROM game_role ORDER BY id');
        assert.equal(rows.length,n);
        for(const row of rows){
            const save=await hydrateRole(conn,row,true);
            const decoded=unpackPlayerSave(save.save_payload);
            // DB version counts committed operations. The envelope counts local mutations.
            // A position-only write advances the former, a multi-kill batch can advance the
            // latter several times. Neither counter is an upper bound for the other.
            const role='Role '+row.id;
            assert.ok(decoded&&JSON.parse(save.save_payload).checksum===save.save_checksum,role+' checksum');
            assert.ok(Number.isSafeInteger(Number(row.save_revision))&&Number(row.save_revision)>0,role+' row version');
            if(row.save_payload.startsWith(ROLE_PARTS_PREFIX)){
                const marker=row.save_payload.slice(ROLE_PARTS_PREFIX.length).split('~',1)[0];
                assert.equal(marker,String(decoded.revision),role+' envelope version');
            }
            const economy=JSON.parse(decoded.records[ECONOMY_KEY]);
            for(const [key,col] of [['gold','gold'],['yuanbao','yuanbao'],['experienceMilli','experience_milli'],['vip','vip']]){
                assert.equal(economy[key],Number(row[col]),role+' '+key);
                assert.ok(Number.isSafeInteger(economy[key])&&economy[key]>=0,role+' invalid '+key);
            }
            const gear=new Map(economy.instances.map(v=>[v.instanceId,v]));
            assert.equal(gear.size,economy.instances.length,role+' duplicate item');
            const worn=Object.values(economy.equipped).filter(Boolean);
            assert.equal(new Set(worn).size,worn.length,role+' multiple slots');
            for(const id of worn)assert.ok(gear.has(id)&&!gear.get(id).stored,role+' equipment location');
            revisions+=decoded.revision;dbRevisions+=Number(row.save_revision);instances+=gear.size;
            hash.update(JSON.stringify([row.id,row.save_revision,save.save_payload])+'\n');
        }
    });
    const result={n,revisions,dbRevisions,instances,sha256:hash.digest('hex')};
    if(process.argv[3]==='roundtrip'){
        assert.equal(env.LOAD_FIXTURE_CLOSED,'yes');
        const [[counts]]=await getPool().query('SELECT COUNT(*) AS total, COUNT(result) AS actions, COALESCE(SUM(LENGTH(result)),0) AS resultBytes FROM game_v2_command');
        result.receipts={actions:Number(counts.actions),kills:Number(counts.total)-Number(counts.actions),resultBytes:Number(counts.resultBytes)};
        result.scans=[];
        for(const mode of ['verify','restore','verify','upgrade','verify','upgrade']){
            const scan=await scanRoleStorage(mode);
            assert.equal(scan.roles,n);
            assert.equal(scan.sha256,result.sha256);
            result.scans.push({mode,...scan});
        }
        assert.equal(result.scans.at(-1).changed,0);
    }
    console.log(JSON.stringify(result));
}
verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(closePool);
