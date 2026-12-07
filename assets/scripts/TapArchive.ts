import { PlayerSaveError, SaveStorage } from './PlayerSaveStorage';

export const ACCOUNT_SLOT='xdkt_account_v1';
export const DEVICE_SLOT='xdkt_backup_v2_';
const DEVICE_PREFIX='xdkt_device_v1_';
export const UPLOAD_INTERVAL=60000;
export interface TapSlot { uuid:string; fileId:string; name:string; writer:string; filled:boolean; created:number; updated:number; aliases?:string[]; }
export class TapArchiveError extends Error {
    constructor(readonly method:string,readonly code:number|undefined,message:string){super(message);}
}

export function saveId():string {
    const bytes=new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

/** Some client versions return a Promise, others only invoke the callbacks. */
function invoke(api:any,method:string,options:Record<string,unknown>={}):Promise<any> {
    return new Promise((resolve,reject)=>{
        const uploading=method==='createArchive'||method==='updateArchive';
        const timer=setTimeout(()=>reject(new TapArchiveError(method,undefined,'TapTap 请求超时')),uploading?60000:15000);
        const success=(value:any)=>{clearTimeout(timer);resolve(value);};
        const fail=(err:any)=>{
            clearTimeout(timer);
            const code=Number(err?.errno??err?.code);
            reject(new TapArchiveError(method,Number.isSafeInteger(code)&&code>0?code:undefined,
                err?.errMsg||err?.message||'TapTap 请求失败'));
        };
        try { const result=api[method]({...options,success,fail}); if(result?.then)result.then(success,fail); }
        catch(error){fail(error);}
    });
}

export function checkedWrite(disk:SaveStorage,key:string,value:string):void {
    try{if(disk.getItem(key)===value)return;disk.setItem(key,value);if(disk.getItem(key)===value)return;}catch{/* Preserve the old copy. */}
    throw new PlayerSaveError('存档写入失败，请保留设备数据后重试。');
}

export class TapArchive {
    constructor(private readonly tap?:any){}
    private get runtime(){return this.tap||(globalThis as any).tap;}
    private get files(){return this.runtime?.getFileSystemManager?.();}
    private get manager(){return this.runtime?.getCloudSaveManager?.();}
    private get base(){return this.runtime?.env?.USER_DATA_PATH||'tapfile://usr';}

    get available():boolean{
        try{
            const manager=this.manager,files=this.files;
            return typeof manager?.getArchiveList==='function' && typeof manager?.getArchiveData==='function'
                && typeof manager?.createArchive==='function' && typeof manager?.updateArchive==='function'
                && typeof files?.readFile==='function'
                && (typeof files?.writeFile==='function'||typeof files?.writeFileSync==='function');
        }catch{return false;}
    }

    /** All data-bearing writes address an existing account-owned UUID. Slot creation contains no role data. */
    async list():Promise<TapSlot[]> {
        const manager=this.manager;
        if(!manager?.getArchiveList||!this.files?.readFile)throw new Error('此环境暂时无法连接 TapTap 云存档');
        const result=await invoke(manager,'getArchiveList');
        if(!Array.isArray(result?.saves))throw new Error('云存档清单无法读取');
        const ours:TapSlot[]=[];
        for(const entry of result.saves){
            if(typeof entry?.name!=='string')throw new Error('云存档清单不完整');
            if(entry.name!==ACCOUNT_SLOT&&!entry.name.startsWith(DEVICE_PREFIX)&&!entry.name.startsWith(DEVICE_SLOT))continue;
            const match=/^xdkt1:([0-9a-f]{24}):([01])(?::([a-zA-Z0-9_-]+(?:,[a-zA-Z0-9_-]+)*))?$/.exec(entry.extra);
            if(!match||!entry.uuid||!entry.fileId)throw new Error('云存档版本无法识别，请保留原进度');
            ours.push({name:entry.name,uuid:entry.uuid,fileId:entry.fileId,writer:match[1],filled:match[2]==='1',
                aliases:match[3]?.split(',')||[],created:Number(entry.createdTime)||0,updated:(Number(entry.modifiedTime)||0)*1000});
        }
        if(result.saves.length&&!ours.length)throw new PlayerSaveError('发现无法识别的云存档，请保留原档后核对。');
        return ours.sort((a,b)=>a.created-b.created||a.uuid.localeCompare(b.uuid));
    }

    async read(slot:TapSlot):Promise<string>{
        const result=await invoke(this.manager,'getArchiveData',{archiveUUID:slot.uuid,archiveFileId:slot.fileId});
        if(typeof result?.filePath!=='string')throw new Error('云存档文件缺失');
        try{
            const file=await invoke(this.files,'readFile',{filePath:result.filePath,encoding:'utf8'});
            const data=file?.data;
            // Some bridges return bytes even for a UTF-8 read. Accept those and a UTF-8 BOM,
            // but never repair malformed bytes or bypass the game's checksum.
            if(typeof data==='string')return data.replace(/^\uFEFF/,'');
            if(data instanceof ArrayBuffer||ArrayBuffer.isView(data))
                return new TextDecoder('utf-8',{fatal:true}).decode(data);
            throw new Error('云存档格式无法识别');
        }finally{this.removeTemp(result.filePath);}
    }

    async write(writer:string,slot:TapSlot|null,raw:string|null,summary:string):Promise<string>{
        const name=DEVICE_SLOT+writer;
        if(slot && (slot.name!==name||slot.writer!==writer))throw new PlayerSaveError('只能写入本设备的备份。');
        if(!slot && raw!==null)throw new PlayerSaveError('请先确认当前账号的备份位置。');
        if(slot?.aliases?.some(id=>typeof id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(id)))
            throw new PlayerSaveError('旧云档标记无法校验，请保留原云档。');
        const extra='xdkt1:'+writer+':'+(raw===null?'0':'1')+(slot?.aliases?.length?':'+slot.aliases.join(','):'');
        if(extra.length>1000)throw new PlayerSaveError('旧账号标记过多，请保留云档并联系支持。');
        const meta={name,summary,playtime:0,extra};
        const path=await this.stageUpload(raw??'{}');
        try{
            const fields={archiveMetaData:meta,archiveFilePath:path};
            const result=slot?await invoke(this.manager,'updateArchive',{...fields,archiveUUID:slot.uuid})
                :await invoke(this.manager,'createArchive',fields);
            if(!result?.uuid||!result?.fileId||(slot&&result.uuid!==slot.uuid))throw new Error('未收到云备份确认');
            return result.uuid;
        }finally{this.removeTemp(path);}
    }

    // Some desktop bridges expose the callback but reject text writes. Stage with
    // the platform's documented sync or binary alternatives before any cloud call.
    private async stageUpload(raw:string):Promise<string>{
        const fs=this.files,base=this.base.replace(/\/+$/,'');
        const attempts:Array<(path:string)=>Promise<unknown>|unknown>=[];
        const asyncWrite=typeof fs?.writeFile==='function';
        const syncWrite=typeof fs?.writeFileSync==='function';
        if(asyncWrite)attempts.push(path=>invoke(fs,'writeFile',{filePath:path,data:raw,encoding:'utf8'}));
        if(syncWrite)attempts.push(path=>fs.writeFileSync(path,raw,'utf8'));
        if(asyncWrite)attempts.push(path=>invoke(fs,'writeFile',{filePath:path,data:new TextEncoder().encode(raw).buffer}));
        let failure:TapArchiveError|null=null;
        for(const attempt of attempts){
            const path=base+'/xdkt_upload_'+saveId()+'.json';
            try{await attempt(path);return path;}
            catch(err){
                this.removeTemp(path);
                const code=Number((err as any)?.errno??(err as any)?.code);
                const message=(err as any)?.errMsg||(err as any)?.message||'TapTap 请求失败';
                const normalized=err instanceof TapArchiveError?err:new TapArchiveError('writeFile',
                    Number.isSafeInteger(code)&&code>0?code:undefined,message);
                if(normalized.code===1300202)throw normalized;
                if(!failure||(!failure.code&&normalized.code))failure=normalized;
            }
        }
        throw failure||new TapArchiveError('writeFile',undefined,'此环境没有可用的 TapTap 文件写入接口');
    }

    async remove(slot:TapSlot):Promise<void>{
        await invoke(this.manager,'deleteArchive',{archiveUUID:slot.uuid});
    }

    private removeTemp(path:string){
        try{
            const fs=this.files;
            const sync=()=>{try{fs?.unlinkSync?.(path);}catch{/* Best effort. */}};
            if(typeof fs?.unlink!=='function'){sync();return;}
            const r=fs.unlink({filePath:path,fail:sync});r?.catch?.(sync);
        }catch{/* Best effort. */}
    }

    /** Prefer the platform's durable directory when the WebView cannot retain localStorage. */
    localFiles():SaveStorage|null{
        let fs:any;
        try{fs=this.files;}catch{return null;}
        const base=this.base;
        if(!fs?.readdirSync||!fs.writeFileSync||!fs.readFileSync||!fs.renameSync||!fs.unlinkSync)return null;
        const path=(key:string)=>base+'/xdkt_'+encodeURIComponent(key)+'.json';
        const disk:SaveStorage={
            listKeys:()=>fs.readdirSync(base).filter((n:string)=>n.startsWith('xdkt_')&&n.endsWith('.json'))
                .map((n:string)=>decodeURIComponent(n.slice(5,-5))),
            getItem(key){const file=path(key);
                try{return fs.readFileSync(file,'utf8');}
                catch(error){if(!fs.readdirSync(base).includes(file.slice(base.length+1)))return null;throw error;}},
            setItem(key,value){const file=path(key);const temp=file+'.tmp';fs.writeFileSync(temp,value,'utf8');fs.renameSync(temp,file);}
        };
        const probe='probe_'+saveId();
        try{checkedWrite(disk,probe,'1');checkedWrite(disk,probe,'2');fs.unlinkSync(path(probe));return disk;}
        catch{
            // If the directory is full, keep access to its existing role and report actual write failures.
            try{return disk.listKeys().some(k=>k.startsWith('project.'))?disk:null;}catch{return null;}
        }
    }
}
