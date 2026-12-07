import { CorruptPlayerSave, exportPlayerSave, packPlayerSave, peekPlayerSave, PLAYER_SAVE_BACKUP, PLAYER_SAVE_BEFORE_UPGRADE, PLAYER_SAVE_KEY, PLAYER_SAVE_RESTORE, PlayerSaveError, PlayerSaveStorage, saveKeys, SaveStorage, unpackPlayerSave } from './PlayerSaveStorage';
import { ACCOUNT_SLOT, DEVICE_SLOT, checkedWrite, saveId, TapArchive, TapArchiveError, TapSlot, UPLOAD_INTERVAL } from './TapArchive';
import { ChooseRole, chooseRole, contains, heads, lacksCloudLineage, legacyRole, lineage, prettyTime, RoleChoice, sameVersion, stampRole, summary } from './CloudRole';

const ROOT='project.taptap.v1.';
const CHECKPOINT=PLAYER_SAVE_RESTORE;
const CONFLICT_COPIES=PLAYER_SAVE_KEY+'.conflict-copies';
const RESTORED='restore-feedback';
export const CLOUD_RESTORE_SUCCESS='从云端恢复成功';
const CLAIM='project.player.cloud-owner.v1';
const SELECTED='selected-local-copy';
const COPY='role-copy.';
type ArchivePort=Pick<TapArchive,'list'|'read'|'write'|'remove'|'available'>;
type BackupPhase='lookup'|'upload'|'verify';
interface Inputs {
    disk:SaveStorage; browser:SaveStorage; cloud:ArchivePort|null; durable:boolean;
    validate:(raw:string)=>void; restart:()=>void; choose?:ChooseRole; now?:()=>number;
    offerLegacy:boolean;
}
function scoped(disk:SaveStorage,owner:string):SaveStorage{
    const prefix=ROOT+encodeURIComponent(owner)+'.';
    return {listKeys:()=>saveKeys(disk).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),getItem:k=>disk.getItem(prefix+k),setItem:(k,v)=>disk.setItem(prefix+k,v)};
}
function accountOf(slots:TapSlot[]):string {
    const anchor=slots.find(s=>s.name===ACCOUNT_SLOT);
    if(anchor)return anchor.uuid;
    const device=slots.find(s=>s.name.startsWith(DEVICE_SLOT)&&s.aliases?.length);
    return device?.aliases[0]||slots[0]?.uuid||'';
}
export class AccountVerificationError extends PlayerSaveError {}
function errorText(e:unknown){return e instanceof Error?e.message:'暂时读不到云存档';}
function backupFailure(error:unknown,phase:BackupPhase):string {
    if(error instanceof PlayerSaveError)return error.message;
    const archive=error instanceof TapArchiveError?error:null;
    const code=archive?.code;
    let reason:string;
    if(code===400003)reason='TapTap 云档数量已达上限。';
    else if(code===400005)reason='TapTap 云存档空间已满。';
    else if(code===400000)reason='备份文件大小不符合 TapTap 要求。';
    else if(code===1300202)reason='设备存储空间不足或备份文件过大。';
    else if(archive?.method==='writeFile')reason='TapTap 无法在设备上生成备份文件。';
    else if(code===400101||code===400200)reason='TapTap 无法读取本次上传所需的本机文件。';
    else if(code===400100)reason='TapTap 云存档服务初始化失败，请重新进入游戏。';
    else if(code===400008)reason='TapTap 云存档服务暂不可用，请稍后重试。';
    else if(phase==='verify')reason='暂时无法确认云备份，将继续核对。';
    else if(phase==='upload')reason='TapTap 暂时无法上传云备份，请稍后重试。';
    else reason='暂时无法读取 TapTap 云存档，请稍后重试。';
    return code?reason+'（'+code+'）':reason;
}

export class CloudSaveSession {
    store:PlayerSaveStorage;
    private account='';
    private writer='';
    private readonly clockWriter=saveId();
    private local:SaveStorage;
    private ownerStorage:SaveStorage;
    private branch='';
    private readonly choose:ChooseRole;
    private readonly now:()=>number;
    private readonly cache=new Map<string,{id:string;raw:string;legacyCloud?:true}>();
    private rejectedCloud:{slot:string;reason:'read'|'payload'|'lineage';raw?:string}[]=[];
    private readonly listeners=new Set<()=>void>();
    private localOwner='';
    private protectedRemote=false;
    private damaged:Record<string,string|null>|null=null;
    private confirmed:string|null=null;
    private confirmedTime=0;
    private cloudTime:number|null=null;
    private notice='';
    private active=false;
    private busy=false;
    private selecting=false;
    private timer:ReturnType<typeof setTimeout>;
    private nextWake=Infinity;
    private due=0;
    private backupFeedback:((reason?:string)=>void)|undefined;

    private dialogVisible=false;
    get showingDialog(){return this.dialogVisible;}
    restoredMessage='';

    constructor(private readonly p:Inputs){
        this.now=p.now||Date.now;this.local=p.browser;
        const present=p.choose||chooseRole;
        this.choose=async(...args)=>{
            this.dialogVisible=true;this.notify();
            try{return await present(...args);}
            finally{this.dialogVisible=false;this.notify();}
        };
    }
    get cloudId(){return this.account.slice(-6);}
    get lastBackup(){return prettyTime(this.cloudTime??this.confirmedTime);}
    get hasConflict(){return this.protectedRemote;}
    get working(){return this.busy||this.selecting;}
    get canRepair(){return !!this.damaged;}
    get supportsCloud(){return this.p.cloud?.available??false;}
    get durable(){return this.p.durable;}
    get localOnlyCopy(){return !!this.branch&&this.local.getItem('copy-local-only')==='1';}
    get status():string{
        if(this.localOnlyCopy)return '找回的角色仅保存在本机';
        if(this.notice)return this.notice;
        if(!this.supportsCloud)return this.durable?'进度仅保存在此设备':'退出后，本次进度可能丢失';
        if(this.busy)return '正在同步云存档…';
        if(this.confirmed&&sameVersion(this.store?.currentRaw,this.confirmed))return '已备份';
        if(this.hasConflict)return '本机与云端进度不同';
        if(!this.durable)return '退出后，本次进度可能丢失';
        return '本机有新进度 · 等待备份';
    }
    get warning(){
        if(!this.durable&&this.status!=='已备份')return '退出后，本次进度可能丢失';
        return '';
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
    exportCopies():boolean{
        const extra:Record<string,string>={};
        for(const [key,raw] of this.restoreCheckpoints())extra[key]=raw;
        for(const key of [CHECKPOINT,CONFLICT_COPIES]){
            const value=this.local.getItem(key);if(value)extra[key]=value;
        }
        if(this.canClaim()){
            for(const key of ['project.economy.v1','project.inventory.v1','project.combat']){
                const value=this.p.browser.getItem(key);if(value!==null)extra[key]=value;
            }
            if(this.account)for(const key of [PLAYER_SAVE_KEY,PLAYER_SAVE_BACKUP,PLAYER_SAVE_BEFORE_UPGRADE]){
                const value=this.p.browser.getItem(key);if(value!==null)extra['unclaimed.'+key]=value;
            }
        }
        // These bytes came from the active account, never from a different local profile.
        let budget=1024*1024;
        this.rejectedCloud.forEach(({slot,reason,raw},i)=>{
            const data=raw&&raw.length<=budget?raw:null;
            if(data)budget-=data.length;
            extra['cloud-unreadable.'+(i+1)]=JSON.stringify({slot,reason,raw:data});
        });
        exportPlayerSave(this.local,extra);return true;
    }
    private notify(){for(const fn of this.listeners)fn();}
    private async waitForBackup(){
        if(this.busy)await new Promise<void>(resolve=>{
            const off=this.subscribe(()=>{if(!this.busy){off();resolve();}});
        });
    }
    private oldRole():string|null{
        if(!this.p.offerLegacy||!this.canClaim())return null;
        const raw=legacyRole(this.p.browser,this.p.validate);
        return raw&&this.local.getItem('legacy-imported')!==raw?raw:null;
    }
    private canClaim(){
        const owner=this.p.browser.getItem(CLAIM)||this.p.disk.getItem(CLAIM);
        return !owner||owner===this.account||owner===this.localOwner;
    }
    private unclaimedFormal():string|null{
        if(!this.canClaim()||this.local.getItem('formal-imported'))return null;
        try{
            let raw:string|null=null;
            for(const disk of new Set([this.p.disk,this.p.browser])){
                if(disk===this.ownerStorage)continue;
                const id=disk.getItem(SELECTED);
                const copy=id?this.copyStorage(disk,id):null;
                const source=copy&&copy.getItem('copy-local-only')!=='1'?copy:disk;
                raw=peekPlayerSave(source,this.p.validate);
                if(raw)break;
            }
            if(raw)this.p.validate(raw);
            return raw;
        }catch(e){
            if(this.store?.currentRaw)return null;
            throw e;
        }
    }
    private copyStorage(owner:SaveStorage,id:string):SaveStorage{
        if(!/^[a-f0-9]{24}$/.test(id))throw new PlayerSaveError('角色副本编号无效，请保留本机数据。');
        const prefix=COPY+id+'.';
        return {listKeys:()=>saveKeys(owner).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),getItem:key=>owner.getItem(prefix+key),setItem:(key,value)=>owner.setItem(prefix+key,value)};
    }
    private useStorage(owner:SaveStorage){
        this.ownerStorage=owner;
        const selected=owner.getItem(SELECTED)||'';
        const copy=selected?this.copyStorage(owner,selected):null;
        // Keep unverifiable old imports and their selector intact. Only load the account's own role.
        this.branch=copy&&copy.getItem('copy-local-only')!=='1'?selected:'';
        const data=this.branch?copy:owner;
        const route=(key:string)=>{
            if((owner.getItem(SELECTED)||'')!==selected)throw new PlayerSaveError('角色已切换，请刷新后继续。');
            return key.startsWith(PLAYER_SAVE_KEY)||key==='copy-local-only'?data:owner;
        };
        this.local={listKeys:()=>saveKeys(data),getItem:key=>route(key).getItem(key),setItem:(key,value)=>route(key).setItem(key,value)};
        this.store=new PlayerSaveStorage(this.local,undefined,this.account?records=>stampRole(records,this.clockWriter):undefined,()=>this.changed(),raw=>{
            this.p.validate(raw);
            if(this.account)lineage(raw);
        });
        if(this.store.recoveredFromHistory)this.restoredMessage='已从本机历史副本恢复角色';
        if(this.branch&&!this.store.currentRaw)throw new CorruptPlayerSave('角色副本无法读取。');
    }
    private bind(owner:string,localOwner=owner){
        this.account=owner;this.localOwner=localOwner;
        this.useStorage(scoped(this.p.disk,localOwner));
        this.due=Number(this.local.getItem('next-upload'))||0;
        checkedWrite(this.p.disk,ROOT+'last-account',localOwner);
    }
    private changed(){this.notice='';this.notify();this.wake(Math.max(250,this.due-this.now()));}
    async open():Promise<void>{
        if(!this.p.cloud){
            try{this.useStorage(this.p.disk);}catch(e){
                if(e instanceof CorruptPlayerSave)this.damaged=this.localCopies();
                throw e;
            }
            this.useExistingLocal();
            if(!this.store.currentRaw&&!this.durable)throw new PlayerSaveError('当前无法永久保存角色，请启用本机存储后重试。');
            return;
        }
        this.writer=this.p.disk.getItem(ROOT+'device')||saveId();
        checkedWrite(this.p.disk,ROOT+'device',this.writer);
        let slots:TapSlot[];
        try{slots=await this.p.cloud.list();}catch(e){
            const last=this.p.disk.getItem(ROOT+'last-account');
            if(last)throw new AccountVerificationError('请联网确认当前 TapTap 账号后重试。');
            if(this.openUnboundLocal())return;
            throw new PlayerSaveError('暂时读不到云存档，请重试。'+errorText(e));
        }
        if(!slots.length){
            try{slots=await this.reserveAccount(slots);}
            catch(e){
                if(this.openUnboundLocal(!slots.some(s=>s.filled)))return;
                throw new PlayerSaveError('正在准备当前账号的云档，请重试。'+errorText(e));
            }
        }
        const account=accountOf(slots);
        try{
            const ids=[account,...slots.flatMap(a=>[a.uuid,...(a.aliases||[])])];
            const previous=this.p.disk.getItem(ROOT+'last-account');
            const localOwner=ids.includes(previous)?previous:ids.find(id=>scoped(this.p.disk,id).getItem(PLAYER_SAVE_KEY));
            this.bind(account,localOwner||account);
            if(this.store.currentRaw){try{this.p.validate(this.store.currentRaw);lineage(this.store.currentRaw);}
                catch{throw new CorruptPlayerSave('本机角色记录无法校验');}}
        }catch(e){
            if(!(e instanceof CorruptPlayerSave))throw e;
            this.damaged=this.localCopies();
            throw new CorruptPlayerSave('本机存档无法读取。可打开存档管理从云端恢复，或导出原始副本。');
        }
        this.useExistingLocal();
        if(!this.store.currentRaw&&slots.some(s=>s.filled))await this.offerCloudRestore(slots);
    }
    private openUnboundLocal(allowNew=true){
        if(this.p.disk.getItem(ROOT+'last-account')||!this.canClaim())return false;
        this.useStorage(this.p.disk);
        this.useExistingLocal();
        if(this.store.currentRaw)this.p.validate(this.store.currentRaw);
        else if(!allowNew)return false;
        else if(!this.durable)throw new PlayerSaveError('当前无法永久保存角色，请联网或启用本机存储后重试。');
        this.notice=this.durable?'已存本机 · 联网后备份':'退出后，本次进度可能丢失';
        return true;
    }
    private async reserveAccount(slots:TapSlot[]):Promise<TapSlot[]>{
        if(slots.length)throw new PlayerSaveError('云存档账号标记缺失，请重新读取。');
        const wait=Number(this.p.disk.getItem(ROOT+'pending-slot'))-this.now();
        if(wait>0)throw new Error('约 '+Math.ceil(wait/1000)+' 秒后可以重试');
        checkedWrite(this.p.disk,ROOT+'pending-slot',String(this.now()+UPLOAD_INTERVAL));
        const uuid=await this.p.cloud.write(this.writer,null,null,'云档准备中');
        const verified=await this.p.cloud.list(),anchor=accountOf(verified);
        if(!anchor||!verified.some(s=>s.uuid===uuid))throw new Error('暂时无法确认云档归属');
        checkedWrite(scoped(this.p.disk,anchor),'next-upload',String(this.now()+UPLOAD_INTERVAL));
        checkedWrite(this.p.disk,ROOT+'pending-slot','0');
        return verified;
    }
    private localCopies(){
        return Object.fromEntries([PLAYER_SAVE_KEY,PLAYER_SAVE_BACKUP,PLAYER_SAVE_BEFORE_UPGRADE].map(k=>[k,this.local.getItem(k)]));
    }
    private useExistingLocal(){
        if(!this.store.currentRaw){
            const formal=this.unclaimedFormal(),old=formal?null:this.oldRole(),raw=formal||old;
            if(raw){
                this.protectClaim();this.installChoice(raw);
                checkedWrite(this.local,formal?'formal-imported':'legacy-imported',formal?'1':old);
            }
        }
        const message=this.local.getItem(RESTORED);
        if(message){this.restoredMessage=message;checkedWrite(this.local,RESTORED,'');}
    }

    private restoreCheckpoints():Map<string,string>{
        const entries=new Map<string,string>();
        for(const key of saveKeys(this.local)){
            if(key===CHECKPOINT || key.startsWith(CHECKPOINT+'.')){
                const raw=this.local.getItem(key);
                if(raw)entries.set(key,raw);
            }
        }
        return entries;
    }
    hasRestoreHistory():boolean{return this.restoreCheckpoints().size>0;}
    async undoCloudRestore(){
        await this.waitForBackup();
        if(this.selecting)return;
        this.selecting=true;this.notify();
        try{
            const slots=this.account?await this.p.cloud.list():[];
            if(this.account && accountOf(slots)!==this.account)
                throw new AccountVerificationError('当前账号已变化，请重新进入。');
            const current=this.store.currentRaw,choices:RoleChoice[]=[];
            for(const raw of this.restoreCheckpoints().values()){
                if(sameVersion(current,raw)||choices.some(c=>sameVersion(c.raw,raw)))continue;
                try{
                    const meta=this.account?lineage(raw):null;
                    this.p.validate(raw);
                    choices.push({raw,label:'恢复前记录 '+(choices.length+1),savedAt:meta?.time});
                }catch{/* Preserve incompatible checkpoints for export. */}
            }
            if(!choices.length)throw new PlayerSaveError('没有其他可用的恢复前进度。');
            const index=await this.choose('撤销云恢复','选择一次恢复前的进度。当前进度也会保留。',
                [...choices.map(c=>c.label),'返回'],{choices,confirm:'使用这份进度',tableLabel:'云恢复前的角色进度'});
            const picked=choices[index];
            if(!picked)return;
            if(this.account)await this.requireCloudVersions(slots);
            if(current!==this.store.currentRaw || !Array.from(this.restoreCheckpoints().values()).includes(picked.raw))
                throw new PlayerSaveError('本机记录已更新，请重新选择。');
            // Start a distinct branch so automatic backup cannot replace the cloud head after an undo.
            const records={...unpackPlayerSave(picked.raw).records};
            delete records['project.cloud.role.v1'];
            if(this.account)stampRole(records,this.clockWriter);
            this.store.install(packPlayerSave(records));
            this.p.restart();
        }finally{this.selecting=false;this.notify();}
    }

    private otherOwners(){
        const owners=new Map<string,SaveStorage>();
        for(const disk of new Set([this.p.disk,this.p.browser])){
            for(const key of saveKeys(disk)){
                if(!key.startsWith(ROOT))continue;
                const parts=key.slice(ROOT.length).split('.');
                const owner=parts.shift();
                if(owner===this.localOwner||owner===this.account||!owner||!parts.join('.').startsWith(PLAYER_SAVE_KEY))continue;
                owners.set(owner,scoped(disk,owner));
            }
        }
        return owners;
    }
    private archivedLocalCopy(){
        const id=this.ownerStorage?.getItem(SELECTED);
        if(!id)return null;
        const copy=this.copyStorage(this.ownerStorage,id);
        return copy.getItem('copy-local-only')==='1'?peekPlayerSave(copy,this.p.validate):null;
    }
    private localLegacyChoices():RoleChoice[]{
        const raw=this.p.offerLegacy&&this.canClaim()?legacyRole(this.p.browser,this.p.validate):null;
        const archived=this.archivedLocalCopy();
        const choices:RoleChoice[]=[];
        if(raw)choices.push({raw,label:'旧版角色'});
        if(archived&&!sameVersion(raw,archived))choices.push({raw:archived,label:'旧版本机副本'});
        return choices;
    }
    hasOldRole(){return !!this.localLegacyChoices().length || (!!this.account && this.otherOwners().size>0);}
    async recoverOldRole(){
        await this.waitForBackup();
        if(this.selecting)return;
        this.selecting=true;this.notify();
        try{
            const current=this.damaged?null:this.store.currentRaw;
            const legacy=this.localLegacyChoices();
            const old=legacy[0]?.raw;
            const owners=this.account?this.otherOwners():new Map<string,SaveStorage>();
            let chosen=old, owner:SaveStorage;
            if(old && owners.size){
                const method=await this.choose('找回旧档','选择旧进度的来源。',['本机旧版角色','按原云档编号找回','返回']);
                if(method===2)return;
                if(method===1)chosen=null;
            }
            if(chosen&&legacy.length>1){
                const i=await this.choose('本机旧档','选择要找回的角色。',[...legacy.map(c=>c.label),'返回'],{choices:legacy,confirm:'选择角色'});
                if(!legacy[i])return;
                chosen=legacy[i].raw;
            }
            if(!chosen && owners.size){
                const code={value:''};
                if(await this.choose('找回旧档','输入原账号在存档管理中显示的云档编号末六位。',['查找','返回'],undefined,code)!==0)return;
                const matches=Array.from(owners.entries()).filter(([id])=>code.value.length>=6&&id.toLowerCase().endsWith(code.value.toLowerCase()));
                if(matches.length!==1)throw new PlayerSaveError('未找到唯一匹配的本机旧档。');
                owner=matches[0][1];
                const selected=owner.getItem(SELECTED);
                if(selected)owner=this.copyStorage(owner,selected);
                chosen=peekPlayerSave(owner,this.p.validate);
            }
            if(!chosen)throw new PlayerSaveError('未找到可校验的旧角色。');
            const choices=[{raw:chosen,label:'旧角色'}];
            if(await this.choose('恢复旧角色','当前角色和旧档原件都会保留。确认后使用这份角色进度。',['恢复旧角色','返回'],{choices,confirm:'恢复旧角色'})!==0)return;
            if(this.account && accountOf(await this.p.cloud.list())!==this.account)throw new AccountVerificationError('账号已变化，请重新进入。');
            if(owner?peekPlayerSave(owner,this.p.validate)!==chosen:!this.localLegacyChoices().some(c=>c.raw===chosen))throw new PlayerSaveError('旧档已变化，请重新选择。');
            if(this.damaged){
                const records={...unpackPlayerSave(chosen).records};
                if(this.account)stampRole(records,this.clockWriter);
                this.repairCopies(packPlayerSave(records));
            }else{
                if(this.store.currentRaw!==current)throw new PlayerSaveError('本机进度已变化，请重新选择。');
                if(!owner)this.protectClaim();
                this.installChoice(chosen);
            }
            this.p.restart();
        }finally{this.selecting=false;this.notify();}
    }
    private repairCopies(raw:string){
        this.p.validate(raw);
        if(JSON.stringify(this.localCopies())!==JSON.stringify(this.damaged))throw new PlayerSaveError('本机记录已更新，请重新加载。');
        checkedWrite(this.local,PLAYER_SAVE_KEY+'.damaged.'+saveId(),JSON.stringify(this.damaged));
        checkedWrite(this.local,PLAYER_SAVE_BACKUP,raw);
        checkedWrite(this.local,PLAYER_SAVE_KEY,raw);
        this.useStorage(this.ownerStorage);this.damaged=null;
    }
    private protectClaim(){
        if(!this.account)return;
        if(!this.canClaim())throw new PlayerSaveError('此本机角色已经归属其他账号');
        checkedWrite(this.p.disk,CLAIM,this.account);
        if(this.p.browser!==this.p.disk)checkedWrite(this.p.browser,CLAIM,this.account);
    }
    private installChoice(raw:string){
        this.p.validate(raw);
        if(this.account){
            const records={...unpackPlayerSave(raw).records};
            stampRole(records,this.clockWriter);
            raw=packPlayerSave(records);
        }
        this.store.install(raw);
    }
    private async candidates(slots:TapSlot[],allowDamaged=false):Promise<RoleChoice[]>{
        if(!this.account||accountOf(slots)!==this.account)
            throw new PlayerSaveError('当前账号已变化，请重新进入。');
        this.rejectedCloud=[];
        const choices:RoleChoice[]=[];
        let readFailure:unknown;
        for(const slot of slots.filter(s=>s.filled)){
            let entry=this.cache.get(slot.uuid);
            if(!entry||entry.id!==slot.fileId){
                let raw:string;
                try{raw=await this.p.cloud.read(slot);}
                catch(e){
                    const missing=e instanceof TapArchiveError&&e.method==='getArchiveData'&&e.code===400002;
                    // Background backups still stop on a transient read failure. A manual restore
                    // can offer a different readable slot without touching the unavailable file.
                    if(allowDamaged&&!missing)throw e;
                    readFailure??=e;this.cache.delete(slot.uuid);
                    this.rejectedCloud.push({slot:slot.uuid.slice(-6),reason:'read'});
                    continue;
                }
                try{this.p.validate(raw);}catch{
                    this.rejectedCloud.push({slot:slot.uuid.slice(-6),reason:'payload',raw});
                    this.cache.delete(slot.uuid);continue;
                }
                const legacyCloud=lacksCloudLineage(raw)?true:undefined;
                if(!legacyCloud)try{lineage(raw);}catch{
                    this.rejectedCloud.push({slot:slot.uuid.slice(-6),reason:'lineage',raw});
                    this.cache.delete(slot.uuid);continue;
                }
                this.cache.set(slot.uuid,entry={id:slot.fileId,raw,legacyCloud});
            }
            choices.push({raw:entry.raw,label:(entry.legacyCloud?'旧格式云档 ':'云档 ')+slot.uuid.slice(-4),
                savedAt:slot.updated,legacyCloud:entry.legacyCloud});
        }
        if(!choices.length&&!allowDamaged){
            if(this.rejectedCloud.some(copy=>copy.reason!=='read'))
                throw new PlayerSaveError('找到云备份，但没有通过校验的版本。原档未改动，请先导出存档。');
            if(readFailure)throw readFailure;
        }
        return choices;
    }

    private cloudRestoreRaw(choice:RoleChoice):string{
        if(!choice.legacyCloud)return choice.raw;
        // A player explicitly chose a readable save from their current account.
        // Give the local copy a fresh identity; never infer a clock or rewrite the source slot.
        const records={...unpackPlayerSave(choice.raw).records};
        stampRole(records,this.clockWriter);
        return packPlayerSave(records);
    }

    private async inspectCloud(slots:TapSlot[]){
        if(!this.account||accountOf(slots)!==this.account)
            throw new PlayerSaveError('TapTap 账号已变化，请重新进入游戏。');
        for(const slot of slots)if(slot.updated>0&&slot.updated<=this.now())this.due=Math.max(this.due,slot.updated+UPLOAD_INTERVAL);
        const remote=await this.candidates(slots,true);
        const current=this.damaged?null:this.store.currentRaw;
        const match=remote.filter(c=>sameVersion(c.raw,current)).sort((a,b)=>b.savedAt-a.savedAt)[0];
        if(match)this.recordConfirmation(match.raw,match.savedAt);
        else if(this.confirmed&&!remote.some(c=>sameVersion(c.raw,this.confirmed))){
            this.confirmed=null;this.confirmedTime=0;
        }
        this.cloudTime=Math.max(0,...remote.map(c=>c.savedAt||0));
        // Protect a newer or independent cloud branch from automatic uploads.
        this.protectedRemote=remote.some(c=>{
            if(!current)return true;
            if(sameVersion(current,c.raw))return false;
            if(c.legacyCloud)return true;
            const localMeta=lineage(current),cloudMeta=lineage(c.raw);
            return !contains(localMeta,cloudMeta)||contains(cloudMeta,localMeta);
        });
        return remote;
    }
    private async requireCloudVersions(expected:TapSlot[]){
        const live=await this.p.cloud.list();
        if(live.length!==expected.length||!expected.every(slot=>live.some(s=>s.uuid===slot.uuid&&s.fileId===slot.fileId)))
            throw new PlayerSaveError('云档已更新，请重新查看。');
        return live;
    }

    private async offerCloudRestore(slots:TapSlot[]){
        try{
            const choices=heads(await this.candidates(slots)).sort((a,b)=>b.savedAt-a.savedAt);
            const message=choices.length===1?'恢复后可继续原来的进度。也可以选择开始新角色。':'选一份云备份继续原来的进度，或开始新角色。';
            const pick=await this.choose('发现云备份',message,[...choices.map(c=>c.label),'开始新角色'],
                {choices,confirm:'恢复到本机'});
            await this.requireCloudVersions(slots);
            const chosen=choices[pick];
            if(!chosen)return;
            this.store.install(this.cloudRestoreRaw(chosen));
            this.restoredMessage=CLOUD_RESTORE_SUCCESS;
        }catch(e){
            if(e instanceof PlayerSaveError)throw e;
            throw new PlayerSaveError('暂时无法读取云备份，请重新加载。');
        }
    }

    async restoreCloud(onUnchanged?:()=>void){
        await this.waitForBackup();
        if(!this.p.cloud||this.selecting)return;
        this.selecting=true;this.notify();
        try{
            const slots=await this.p.cloud.list();
            if(accountOf(slots)!==this.account)throw new AccountVerificationError('当前账号已变化，请重新进入。');
            const current=this.damaged?null:this.store.currentRaw;
            const choices=heads(await this.candidates(slots)).sort((a,b)=>b.savedAt-a.savedAt);
            if(!choices.length)throw new PlayerSaveError('当前账号尚无云备份。');
            const message=this.damaged?'恢复后将使用这份云档进入游戏。':'恢复后，这份云档将替换本机角色进度。';
            const pick=await this.choose('从云端恢复',message,[...choices.map(c=>c.label),'返回'],{choices,confirm:'恢复到本机'});
            const chosen=choices[pick];if(!chosen)return;
            await this.requireCloudVersions(slots);
            const restoredRaw=this.cloudRestoreRaw(chosen);
            if(this.damaged){
                this.repairCopies(restoredRaw);
            }else{
                if(this.store.currentRaw!==current)throw new PlayerSaveError('本机进度已更新，请重新查看。');
                if(sameVersion(current,chosen.raw)){onUnchanged?.();return;}
                this.store.install(restoredRaw);
            }
            // The player state has committed. Reload it even if writing optional metadata fails.
            try{checkedWrite(this.local,RESTORED,CLOUD_RESTORE_SUCCESS);this.recordConfirmation(chosen.raw,chosen.savedAt);}
            catch{/* Opening the role rechecks the cloud confirmation. */}
            finally{this.p.restart();}
        }catch(e){
            if(e instanceof PlayerSaveError)throw e;
            throw new PlayerSaveError('暂时无法读取云备份，请检查网络后重试。');
        }finally{this.selecting=false;this.notify();}
    }
    private recordConfirmation(raw:string,time:number){
        this.cloudTime=time||this.now();
        if(!sameVersion(raw,this.confirmed)||time>this.confirmedTime){
            this.confirmed=raw;this.confirmedTime=time||this.now();
        }
    }
    private beginUpload(){
        const now=this.now();this.due=Math.max(this.due,Number(this.local.getItem('next-upload'))||0);
        if(now<this.due)return false;
        this.due=now+UPLOAD_INTERVAL;checkedWrite(this.local,'next-upload',String(this.due));
        return true;
    }
    activate(){
        if(this.active)return;
        this.active=true;
        if(!this.p.cloud)return;
        window.addEventListener('online',this.foreground);window.addEventListener('pagehide',this.foreground);
        document.addEventListener('visibilitychange',this.foreground);
        this.wake(20);
    }
    stop(){
        this.active=false;clearTimeout(this.timer);this.nextWake=Infinity;
        window.removeEventListener('online',this.foreground);window.removeEventListener('pagehide',this.foreground);
        document.removeEventListener('visibilitychange',this.foreground);
    }
    private foreground=()=>{if(this.active)void this.sync();};
    private wake(delay:number){
        if(!this.active||!this.p.cloud)return;
        const at=this.now()+delay;if(at>=this.nextWake)return;
        clearTimeout(this.timer);this.nextWake=at;
        this.timer=setTimeout(()=>{this.nextWake=Infinity;void this.sync();},delay);
    }
    async manual(feedback?:(reason?:string)=>void){
        await this.waitForBackup();
        if(!this.active||!this.p.cloud||this.selecting||this.localOnlyCopy){
            feedback?.('当前无法备份到云端，请稍后重试。');
            return false;
        }
        if(feedback)this.backupFeedback=feedback;
        await this.sync();
        return !!feedback&&this.backupFeedback===feedback;
    }
    private finishBackup(reason?:string){
        const feedback=this.backupFeedback;
        this.backupFeedback=undefined;
        feedback?.(reason);
    }
    private async sync(){
        if(!this.active||!this.p.cloud||this.busy||this.selecting)return;
        this.busy=true;this.notify();
        try{
            const locks=typeof navigator==='undefined'?null:navigator.locks;
            if(locks)await locks.request('xdkt-cloud-'+this.writer,{ifAvailable:true},lock=>{
                if(lock)return this.syncLocked();
                this.wake(1500);
            });
            else await this.syncLocked();
        }catch{this.notice='云备份待重试';this.finishBackup('暂时无法连接云端，请稍后重试。');this.wake(15000);}
        finally{this.busy=false;this.notify();}
    }
    private async syncLocked(){
        if(!this.active)return;
        let retry=0;
        let phase:BackupPhase='lookup';
        try{
            const slots=await this.p.cloud.list();if(!this.active)return;
            if(!this.account){
                if(!slots.length){phase='upload';await this.reserveAccount(slots);}
                if(this.active)this.p.restart();
                return;
            }
            if(accountOf(slots)!==this.account){this.p.restart();return;}
            if(this.localOnlyCopy)return;
            this.notice='';
            const remote=await this.inspectCloud(slots);
            const raw=this.store.currentRaw;
            if(!raw){this.finishBackup('本机暂无可备份的存档。');return;}
            if(this.backupFeedback&&remote.some(c=>sameVersion(c.raw,raw)))this.finishBackup();
            if(slots.some(s=>s.name.startsWith(DEVICE_SLOT)&&s.filled&&sameVersion(this.cache.get(s.uuid)?.raw,raw)))return;
            if(this.now()<this.due){retry=Math.max(100,this.due-this.now());return;}
            this.p.validate(raw);
            const owned=slots.filter(s=>s.name===DEVICE_SLOT+this.writer && s.writer===this.writer);
            const readable=owned.filter(s=>s.filled && this.cache.has(s.uuid)&&!this.cache.get(s.uuid).legacyCloud);
            // Reuse only an older generation that another verified device-local slot already covers.
            // Keep concurrent branches and all legacy account files available for restoration.
            const meta=lineage(raw);
            const target=owned.find(s=>!s.filled) || readable.find(s=>{
                const previous=lineage(this.cache.get(s.uuid).raw);
                return contains(meta,previous) && readable.some(other=>{
                    if(other.uuid===s.uuid)return false;
                    const newer=lineage(this.cache.get(other.uuid).raw);
                    return contains(newer,previous)&&!contains(previous,newer);
                });
            });
            await this.requireCloudVersions(slots);
            if(!this.active)return;
            if(!this.beginUpload()){retry=Math.max(100,this.due-this.now());return;}
            phase='upload';
            if(!target){
                await this.p.cloud.write(this.writer,null,null,'设备备份准备中');
                retry=UPLOAD_INTERVAL;
                return;
            }
            await this.p.cloud.write(this.writer,{...target,aliases:[this.account]},raw,summary(raw));
            phase='verify';
            const live=await this.p.cloud.list();
            const uploaded=live.find(s=>s.uuid===target.uuid);
            if(accountOf(live)===this.account && uploaded?.fileId===target.fileId){
                this.notice='云备份等待确认';retry=3000;return;
            }
            if(accountOf(live)!==this.account || !uploaded?.filled ||
                uploaded.name!==target.name || uploaded.writer!==this.writer || await this.p.cloud.read(uploaded)!==raw)
                throw new PlayerSaveError(this.durable?'云备份回读校验失败，已保留本机进度':'云备份回读校验失败');
            this.p.validate(raw);
            await this.requireCloudVersions(live);
            this.cache.set(uploaded.uuid,{id:uploaded.fileId,raw});
            this.recordConfirmation(raw,uploaded.updated||this.now());
            this.finishBackup();
            if(!sameVersion(raw,this.store.currentRaw))retry=UPLOAD_INTERVAL;
        }catch(e){
            const code=e instanceof TapArchiveError?e.code:undefined;
            if(code===400001||code===400007||(code===400002&&phase!=='lookup')){
                this.notice=phase==='verify'?'云备份等待确认':'云存档同步排队中';
                retry=Math.max(15000,this.due-this.now());
            }else{
                const reason=backupFailure(e,phase);
                this.notice=reason;
                this.finishBackup(reason);
                if(code!==400000&&code!==400003&&code!==400005)retry=Math.max(15000,this.due-this.now());
            }
        }finally{if(retry)this.wake(retry);}
    }
}
