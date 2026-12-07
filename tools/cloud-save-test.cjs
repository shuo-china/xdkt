const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
}).outputText, file);
const {CloudSaveSession} = require('../assets/scripts/CloudSaveSession.ts');
const {TapArchive, TapArchiveError, ACCOUNT_SLOT} = require('../assets/scripts/TapArchive.ts');
const {lineage, heads, stampRole, sameVersion} = require('../assets/scripts/CloudRole.ts');
const {PLAYER_SAVE_KEY, PlayerSaveStorage, packPlayerSave, unpackPlayerSave} = require('../assets/scripts/PlayerSaveStorage.ts');
const {EconomyStore, ECONOMY_KEY} = require('../assets/scripts/EconomyStore.ts');
const {InventoryStore} = require('../assets/scripts/InventoryStore.ts');
const fixtures = require('./fixtures/player-save-v1.json');
const config = require('../assets/resources/data/economy-config.json');
const items = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const inventory = require('../assets/resources/data/inventory-catalog.json').items;
global.window = new EventTarget();
global.document = new EventTarget();
if (!global.crypto) global.crypto = require('node:crypto').webcrypto;

function device() {
    const values = new Map();
    return {values, listKeys:()=>[...values.keys()],getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v)};
}
const economy = store => {const e=new EconomyStore(config, items, stones, store);store.finishMigration();return e;};
function validate(raw) {
    assert.ok(unpackPlayerSave(raw)?.records[ECONOMY_KEY]);
    const d = device(); d.setItem(PLAYER_SAVE_KEY, raw);
    const s = new PlayerSaveStorage(d);
    economy(s).destroy(); new InventoryStore(inventory, new Set(), 'project.inventory.v1', s).destroy();
}

async function run() {
    let now = 1750000000000, account = 'A', offline = false, next=0, failAfterUpload=false;
    const accounts = new Map([['A',new Map()],['B',new Map()]]);
    const uploaded = [];
    const cloud = {
        available:true,
        async list() { if (offline) throw Error('offline'); return [...accounts.get(account).values()].map(x=>({...x})); },
        async read(slot) { return accounts.get(account).get(slot.uuid).raw; },
        async remove(slot) { assert.ok(accounts.get(account).delete(slot.uuid)); },
        async write(writer, slot, raw, summary) {
            const space=accounts.get(account), uuid=slot?.uuid||'archive-'+String(++next).padStart(8,'0');
            if(slot)assert.ok(space.has(uuid),'a role can only update the account-owned UUID');
            else assert.equal(raw,null,'reservation never carries another player into an empty account');
            space.set(uuid,{uuid,writer,fileId:'f'+(++next),filled:raw!==null,raw,
                name:'xdkt_backup_v2_'+writer,aliases:slot?.aliases||[],created:slot?.created||now,updated:now});
            uploaded.push({account,uuid,now,raw});
            if(raw&&failAfterUpload){failAfterUpload=false;throw Error('confirmation lost');}
            return uuid;
        },
    };
    function session(d, answers=[], overrides={}) {
        const s=new CloudSaveSession({disk:d,browser:d,cloud,durable:true,validate,offerLegacy:true,now:()=>now,
            choose:async(title,body,options)=>{
                assert.ok(answers.length,'unexpected prompt '+title);const answer=answers.shift();
                const index=options.findIndex(v=>v.includes(answer));assert.ok(index>=0,options.join('/'));return index;},
            restart:()=>s.stop(),...overrides});
        return s;
    }
    const getGold=raw=>JSON.parse(unpackPlayerSave(raw).records[ECONOMY_KEY]).gold;
    const gold=s=>economy(s.store).wallet.gold;
    const gain=(s,n)=>economy(s.store).transaction(v=>{v.gold+=n;});
    const clock=()=>{now+=61000;};
    const publish=async s=>{
        for(let tries=0;tries<4;tries++){
            clock();await s.manual();
            if(s.status==='已备份')return;
        }
        assert.fail(s.status);
    };
    const filled=()=>[...accounts.get(account).values()].filter(s=>s.filled);
    const a=device(),b=device();
    for(const [key,value] of Object.entries(fixtures.records))a.setItem(key,value);
    const first=session(a);await first.open();first.activate();
    const initial=gold(first);
    await publish(first);
    const firstSlot=filled()[0],firstBytes=firstSlot.raw;
    const selectGold=n=>async(title,message,options,view)=>{
        const index=view.choices.findIndex(c=>getGold(c.raw)===n);assert.ok(index>=0,title);return index;
    };
    const second=session(b,[],{choose:selectGold(initial)});await second.open();second.activate();
    assert.equal(gold(second),initial);
    gain(first,20);gain(second,80);
    clock();await Promise.all([first.manual(),second.manual()]);
    clock();await Promise.all([first.manual(),second.manual()]);
    await publish(first);await publish(second);
    assert.ok(filled().some(s=>getGold(s.raw)===initial+20));
    assert.ok(filled().some(s=>getGold(s.raw)===initial+80));
    const otherHead=filled().find(s=>getGold(s.raw)===initial+80);
    assert.equal(accounts.get('A').get(firstSlot.uuid).raw,firstBytes);
    for(let i=0;i<5;i++){gain(first,1);await publish(first);}
    assert.equal(accounts.get('A').get(otherHead.uuid).raw,otherHead.raw);
    assert.equal(filled().filter(s=>s.writer===first.writer).length,2);
    const canceled=session(device(),['开始新角色','返回']);await canceled.open();assert.equal(gold(canceled),0);
    await canceled.restoreCloud();assert.equal(gold(canceled),0);
    for(const amount of [initial+25,initial+80]){
        const fresh=session(device(),[],{choose:selectGold(amount)});await fresh.open();assert.equal(gold(fresh),amount);
    }
    const cancelOnSwitch=session(device(),[],{choose:async()=>{account='B';return 0;}});
    await assert.rejects(cancelOnSwitch.open(),/云档已更新/);account='A';
    const failRead=session(device(),[],{cloud:{...cloud,read:async()=>{throw Error('offline');}}});
    await assert.rejects(failRead.open(),/暂时无法读取/);assert.equal(failRead.store.currentRaw,null);
    const restoring=session(a,[],{choose:selectGold(initial+80)});
    await restoring.open();await restoring.restoreCloud();gain(restoring,135);await restoring.restoreCloud();
    const history=[...a.values.entries()].filter(([key])=>key.includes('.before-restore')).map(([,raw])=>getGold(raw));
    assert.ok(history.includes(initial+25)&&history.includes(initial+215));
    const root='project.taptap.v1.'+restoring.localOwner+'.'+PLAYER_SAVE_KEY;
    const cp=a.getItem(root+'.before-restore');
    a.setItem(root,'broken');a.setItem(root+'.backup','broken');
    a.values.delete(root+'.history');
    const recovered=session(a);await recovered.open();assert.equal(gold(recovered),getGold(cp));
    assert.ok([...a.values.keys()].some(k=>k.includes('.damaged.')));
    first.stop();second.stop();

    const space=accounts.get('A');
    const previousOwner=recovered.localOwner,previousGold=gold(recovered);
    space.clear();clock();
    const orphan=session(a,[],{choose:async(title,body,options,view,code)=>{
        if(code)code.value=previousOwner;
        return 0;
    }});
    await orphan.open();assert.equal(gold(orphan),0);assert.ok(orphan.hasOldRole());
    await orphan.recoverOldRole();assert.equal(gold(orphan),previousGold);
    offline=true;await assert.rejects(session(a).open(),/联网确认/);
    const platform=device();const unbound=session(platform,[],{browser:device()});
    await unbound.open();gain(unbound,35);
    const offlineReload=session(platform,[],{browser:device()});await offlineReload.open();assert.equal(gold(offlineReload),35);
    offline=false;const rebound=session(platform,[],{browser:device()});await rebound.open();assert.equal(gold(rebound),35);
    account='B';const switched=session(a);await switched.open();assert.equal(gold(switched),0);
    account='A';const returned=session(a);await returned.open();assert.equal(gold(returned),previousGold);

    account='ack';accounts.set(account,new Map());
    const faultyDisk=device();let corrupt=true,held=false,release,started;
    const entered=new Promise(resolve=>{started=resolve;});
    const gate=new Promise(resolve=>{release=resolve;});
    const delayed={...cloud,write:async(writer,slot,raw,label)=>{
        if(raw&&held){started();await gate;}
        return cloud.write(writer,slot,raw&&corrupt?raw.slice(0,-2):raw,label);
    }};
    const transmitting=session(faultyDisk,[],{cloud:delayed});await transmitting.open();transmitting.activate();gain(transmitting,270);
    clock();await transmitting.manual();
    assert.match(transmitting.status,/回读校验失败/);assert.equal(gold(transmitting),270);
    corrupt=false;await publish(transmitting);
    gain(transmitting,10);held=true;clock();
    let inflight=transmitting.manual();
    // An empty reservation may be needed before the pending data-bearing write.
    if(![...accounts.get(account).values()].some(row=>!row.filled)){await inflight;clock();inflight=transmitting.manual();}
    await entered;gain(transmitting,5);release();await inflight;
    assert.notEqual(transmitting.status,'已备份');await publish(transmitting);
    assert.ok(filled().some(row=>unpackPlayerSave(row.raw)&&getGold(row.raw)===285));
    transmitting.stop();

    account='legacy';clock();
    const anchor={...firstSlot,name:ACCOUNT_SLOT,aliases:[],uuid:'legacy-anchor'};
    const old={...otherHead,name:'xdkt_device_v1_old',uuid:'old-device'};
    accounts.set(account,new Map([[anchor.uuid,anchor],[old.uuid,old]]));
    const migrator=session(device(),[],{choose:selectGold(initial+80)});
    await migrator.open();migrator.activate();gain(migrator,3);await publish(migrator);
    assert.equal(accounts.get(account).get(anchor.uuid).raw,anchor.raw);
    assert.equal(accounts.get(account).get(old.uuid).raw,old.raw);
    migrator.stop();

    // A legitimate old cloud file can have valid game records yet lack role-lineage metadata.
    account='old-without-lineage';clock();
    const noLineage=packPlayerSave({...fixtures.records},10);
    const legacyOnly={...firstSlot,uuid:'old-without-lineage',fileId:'old-no-lineage',raw:noLineage};
    accounts.set(account,new Map([[legacyOnly.uuid,legacyOnly]]));
    const beforeCloudWrites=uploaded.length;
    const approvedOld=session(device(),[],{choose:selectGold(getGold(noLineage))});
    await approvedOld.open();
    assert.equal(gold(approvedOld),getGold(noLineage));
    assert.ok(lineage(approvedOld.store.currentRaw));
    assert.equal(uploaded.length,beforeCloudWrites);
    assert.equal(filled()[0].raw,noLineage);

    // An explicit invalid history is never interpreted as a legacy record.
    account='invalid-lineage';clock();
    const invalidHistory=packPlayerSave({...fixtures.records,'project.cloud.role.v1':'{\"role\":\"wrong\"}'},10);
    const invalidOnly={...legacyOnly,uuid:'invalid-history',fileId:'bad-meta',raw:invalidHistory};
    accounts.set(account,new Map([[invalidOnly.uuid,invalidOnly]]));
    const refused=session(device(),[],{choose:async()=>assert.fail('invalid lineage must not be offered')});
    await assert.rejects(refused.open(),/没有通过校验/);
    assert.equal(refused.store.currentRaw,null);
    assert.equal(accounts.get(account).get(invalidOnly.uuid).raw,invalidHistory);
    assert.equal(uploaded.length,beforeCloudWrites);

    // A missing file in the list must not hide a separately readable generation.
    account='partial-cloud-list';clock();
    const missingEarlier={...legacyOnly,uuid:'lost-file',fileId:'not-found'};
    const readableLater={...firstSlot,uuid:'valid-later',fileId:'exists'};
    accounts.set(account,new Map([[missingEarlier.uuid,missingEarlier],[readableLater.uuid,readableLater]]));
    const partialCloud={...cloud,read:async slot=>{
        if(slot.uuid===missingEarlier.uuid)throw new TapArchiveError('getArchiveData',400002,'missing');
        return cloud.read(slot);
    }};
    const recoverAvailable=session(device(),[],{cloud:partialCloud,choose:selectGold(initial)});
    await recoverAvailable.open();
    assert.equal(gold(recoverAvailable),initial);
    assert.equal(filled().length,2);

    account='backup-faults';clock();
    const missing={...anchor,uuid:'missing-legacy'};
    accounts.set(account,new Map([[missing.uuid,missing]]));
    let missingData=false,writeError,laggedList;
    const flaky={...cloud,
        list:async()=>{
            if(!laggedList)return cloud.list();
            const slots=laggedList;laggedList=null;return slots;
        },
        read:async slot=>{
            if(missingData&&slot.uuid===missing.uuid)throw new TapArchiveError('getArchiveData',400002,'archive file missing');
            return cloud.read(slot);
        },
        write:async(...args)=>{
            if(writeError)throw writeError;
            if(args[2]!==null)laggedList=await cloud.list();
            return cloud.write(...args);
        },
    };
    const retryDisk=device();
    const writeLocal=retryDisk.setItem;
    retryDisk.setItem=(key,value)=>{
        if(key.endsWith('.confirmed'))throw Error('no space for a duplicate of the entire save');
        writeLocal(key,value);
    };
    const retrying=session(retryDisk,[],{cloud:flaky,choose:selectGold(initial)});
    await retrying.open();retrying.activate();gain(retrying,73);
    missing.fileId='missing-new-file';missingData=true;
    const localBefore=retrying.store.currentRaw;
    await assert.rejects(retrying.restoreCloud(),/暂时无法读取/);
    const feedback=[];
    const backup=async()=>{clock();return retrying.manual(reason=>feedback.push(reason));};
    writeError=new TapArchiveError('writeFile',1300202,'disk quota');
    assert.equal(await backup(),false);assert.match(feedback.pop(),/设备存储空间.*1300202/);
    assert.equal(retrying.store.currentRaw,localBefore);
    writeError=new TapArchiveError('createArchive',400003,'cloud archive count');
    assert.equal(await backup(),false);assert.match(feedback.pop(),/云档数量.*400003/);
    for(const code of [400001,400007]){
        writeError=new TapArchiveError('createArchive',code,'platform upload limit');
        assert.equal(await backup(),true);assert.equal(feedback.length,0);
    }
    writeError=null;
    assert.equal(await backup(),true); // Reserve an empty slot.
    assert.equal(await backup(),true); // The first list after uploading still shows the reservation.
    assert.equal(retrying.status,'云备份等待确认');assert.equal(feedback.length,0);
    const uploadsBeforeConfirm=uploaded.length;
    await retrying.manual();
    assert.deepEqual(feedback,[undefined]);assert.equal(retrying.status,'已备份');
    assert.equal(uploaded.length,uploadsBeforeConfirm);
    assert.equal(accounts.get(account).get(missing.uuid).raw,missing.raw);
    assert.ok(filled().some(row=>row.raw===localBefore));
    retrying.stop();
    console.log('PASS legacy migration, concurrent devices, two generations, selectable branches, stale decisions, recovery, account isolation, read-back corruption and in-flight writes');
    console.log('PASS missing legacy cloud file, device storage and cloud quota, concurrent platform requests, delayed confirmation without duplicate upload');
}

async function adapter() {
    const files=new Map(),calls=[];
    const fs={writeFile:o=>{files.set(o.filePath,o.data);o.success({});}, readFile:o=>Promise.resolve({data:files.get(o.filePath)}),
        unlink:o=>files.delete(o.filePath)};
    const store={getArchiveList:o=>o.success({saves:[]}),createArchive:o=>{calls.push(o);return Promise.resolve({uuid:'slot',fileId:'1'});},
        updateArchive:o=>{assert.equal(files.get(o.archiveFilePath),'role');o.success({uuid:'slot',fileId:'2'});},
        getArchiveData:o=>{files.set('tmp','role');o.success({filePath:'tmp'});}};
    store.deleteArchive=o=>{assert.equal(o.archiveUUID,'slot');o.success({});};
    const port=new TapArchive({env:{USER_DATA_PATH:'tapfile://usr'},getFileSystemManager:()=>fs,getCloudSaveManager:()=>store});
    assert.equal(port.available,true);
    for(const runtime of [{},{getCloudSaveManager:()=>store},{getFileSystemManager:()=>fs,getCloudSaveManager:()=>({})},
        {getCloudSaveManager(){throw Error('Cloud save is unavailable');}}]){
        assert.equal(new TapArchive(runtime).available,false);
    }
    assert.deepEqual(await port.list(),[]);const writer='a'.repeat(24);
    assert.equal(await port.write(writer,null,null,'prepare'),'slot');
    const meta=calls[0].archiveMetaData;store.getArchiveList=o=>o.success({saves:[{...meta,uuid:'slot',fileId:'1',createdTime:20,modifiedTime:30}]});
    const [slot]=await port.list();assert.equal(slot.updated,30000);
    assert.equal(await port.write(writer,slot,'role','level'),'slot');assert.equal(await port.read(slot),'role');await port.remove(slot);
    assert.equal(files.size,0);
    // Some bridges add a UTF-8 BOM or return bytes even when UTF-8 was requested.
    const getData=store.getArchiveData;
    const chinese='旧版角色记录';
    store.getArchiveData=o=>{files.set('tmp','\ufeff'+chinese);o.success({filePath:'tmp'});};
    assert.equal(await port.read(slot),chinese);
    store.getArchiveData=o=>{files.set('tmp',new TextEncoder().encode(chinese).buffer);o.success({filePath:'tmp'});};
    assert.equal(await port.read(slot),chinese);
    store.getArchiveData=o=>{files.set('tmp',new Uint8Array([0xf0,0x28,0x8c,0xbc]));o.success({filePath:'tmp'});};
    await assert.rejects(port.read(slot),/encoded data/);
    store.getArchiveData=getData;
    store.updateArchive=()=>Promise.reject(Object.assign(new Error('upload file missing'),{errno:'400101'}));
    await assert.rejects(port.write(writer,slot,'role','level'),e=>e instanceof TapArchiveError&&e.method==='updateArchive'&&e.code===400101);
    assert.equal(files.size,0);
    store.getArchiveList=o=>o.success({});await assert.rejects(port.list(),/清单/);
    store.getArchiveList=o=>o.success({saves:[{name:'previously_unknown_format'}]});await assert.rejects(port.list(),/无法识别/);
    assert.equal(port.localFiles(),null);
    let full=false;
    fs.readdirSync=base=>[...files.keys()].map(name=>name.slice(base.length+1));
    fs.readFileSync=p=>{if(!files.has(p))throw Error('missing');return files.get(p);};
    fs.writeFileSync=(p,data)=>{if(full)throw Error('quota');files.set(p,data);};
    fs.renameSync=(a,b)=>{files.set(b,fs.readFileSync(a));files.delete(a);};fs.unlinkSync=p=>files.delete(p);
    const disk=port.localFiles();assert.ok(disk);assert.equal(disk.getItem('role'),null);
    disk.setItem('role','saved');assert.equal(port.localFiles().getItem('role'),'saved');
    full=true;assert.throws(()=>disk.setItem('role','future'),/quota/);assert.equal(disk.getItem('role'),'saved');
    const denied={getItem:k=>k==='project.taptap.v1.last-account'?'owned-slot':null,setItem(){throw Error('quota');}};
    Object.defineProperty(window,'localStorage',{value:denied});Object.defineProperty(window,'sessionStorage',{value:device()});
    const {projectStorage}=require('../assets/scripts/ProjectUIState.ts');
    assert.equal(projectStorage(true),denied,'A full storage area must keep serving its existing account progress');
    console.log('PASS TapTap callbacks and promises, owned archive UUIDs, file payloads and cleanup, malformed or unknown lists, persistent file fallback and quota');
}
async function desktopFileCompatibility(){
    const writer='b'.repeat(24),raw='{"role":"命运之刃","gold":93177}',url='tapfile://usr/';
    const remote={uuid:'desktop-slot',fileId:'desktop-v1',name:'xdkt_backup_v2_'+writer,writer,filled:false,created:0,updated:0};
    for(const mode of ['sync-fallback','sync-only','binary','unwritable','quota','upload-failed']){
        const files=new Map(),attempted=[],uploads=[];
        const reject=o=>o.fail({errno:1300201,errMsg:'desktop write failed'});
        const fs={readFile:o=>o.success({data:files.get(o.filePath)}),unlinkSync:p=>files.delete(p)};
        function record(p){assert.match(p,/^tapfile:\/\/usr\/xdkt_upload_[0-9a-f]{24}\.json$/);attempted.push(p);}
        if(mode!=='sync-only')fs.writeFile=o=>{
            record(o.filePath);
            if(mode==='quota'){o.fail({errno:1300202});return;}
            if(typeof o.data==='string'){files.set(o.filePath,'partial attempt');reject(o);return;}
            if(mode!=='binary'&&mode!=='upload-failed'){reject(o);return;}
            assert.ok(o.data instanceof ArrayBuffer);assert.equal(o.encoding,undefined);
            files.set(o.filePath,new TextDecoder().decode(o.data));o.success({});
        };
        if(['sync-fallback','sync-only','quota'].includes(mode))fs.writeFileSync=(p,v,encoding)=>{
            record(p);assert.equal(encoding,'utf8');files.set(p,v);
        };
        const cloud={getArchiveList(){},getArchiveData(){},createArchive(){assert.fail('must not create a new slot');},
            updateArchive:o=>{uploads.push(o.archiveUUID);assert.equal(o.archiveUUID,remote.uuid);assert.equal(files.get(o.archiveFilePath),raw);
                if(mode==='upload-failed'){o.fail({errno:400101});return;}
                o.success({uuid:remote.uuid,fileId:'desktop-v2'});}};
        const port=new TapArchive({env:{USER_DATA_PATH:url},getFileSystemManager:()=>fs,getCloudSaveManager:()=>cloud});
        assert.ok(port.available);
        if(['unwritable','quota','upload-failed'].includes(mode))await assert.rejects(port.write(writer,remote,raw,'QA'),e=>e instanceof TapArchiveError&&
            (mode==='upload-failed'?e.method==='updateArchive'&&e.code===400101:e.method==='writeFile'&&e.code===(mode==='quota'?1300202:1300201)));
        else assert.equal(await port.write(writer,remote,raw,'QA'),remote.uuid);
        assert.equal(uploads.length,['unwritable','quota'].includes(mode)?0:1);
        assert.equal(attempted.length,['sync-only','quota'].includes(mode)?1:2);
        assert.equal(new Set(attempted).size,attempted.length);
        assert.equal(files.size,0);
    }
    console.log('PASS desktop staging: normalized path, sync and binary fallback, quota, cleanup and no duplicate upload');
}
run().then(adapter).then(desktopFileCompatibility).catch(e=>{console.error(e);process.exitCode=1;});
