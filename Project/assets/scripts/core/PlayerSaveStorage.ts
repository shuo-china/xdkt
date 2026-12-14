/** Stable browser keys for the public H5 player. Build IDs belong to the asset cache only. */
export const PLAYER_SAVE_KEY = 'project.player.progress';
export const PLAYER_SAVE_BACKUP = PLAYER_SAVE_KEY + '.backup';
export const PLAYER_SAVE_BEFORE_UPGRADE = PLAYER_SAVE_KEY + '.before-upgrade';

export const PLAYER_SAVE_HISTORY = PLAYER_SAVE_KEY + '.history';
export const PLAYER_SAVE_RESTORE = PLAYER_SAVE_KEY + '.before-restore';

export type SaveStorage = Pick<Storage, 'getItem'|'setItem'> & {
    listKeys?:()=>string[]; length?:number; key?:(index:number)=>string|null;
};

export function saveKeys(storage:SaveStorage):string[]{
    if(storage.listKeys)return storage.listKeys();
    return Array.from({length:storage.length||0},(_,index)=>storage.key(index)).filter(key=>key!==null);
}

/** Read existing copies without repairing or writing to the source during discovery. */
export function peekPlayerSave(storage:SaveStorage, validate?:(raw:string)=>void):string|null{
    const shadow=new Map<string,string>();
    return new PlayerSaveStorage({
        listKeys:()=>saveKeys(storage),getItem:key=>shadow.get(key)??storage.getItem(key),setItem:(key,value)=>{shadow.set(key,value);}
    }, undefined, undefined, undefined, validate).currentRaw;
}
type Records = Record<string, string>;
type Migration = (records: Records) => Records;

// Published format 1 starts here. Append a conversion for each incompatible format change.
const MIGRATIONS: readonly Migration[] = [];

interface Snapshot {
    version: number;
    revision: number;
    records: Records;
}
export class PlayerSaveError extends Error {}
export class CorruptPlayerSave extends PlayerSaveError {}

function validRecords(value: unknown): value is Records {
    return !!value && typeof value === 'object' && !Array.isArray(value)
        && Object.values(value).every(record => typeof record === 'string');
}

function hashString(text: string): string {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, '0');
}

function checksum(snapshot: Snapshot): string {
    return hashString(JSON.stringify([snapshot.version, snapshot.revision, snapshot.records]));
}

function serializeSnapshot(snapshot: Snapshot): string {
    const recordsJson = JSON.stringify(snapshot.records);
    const sum = hashString(`[${snapshot.version},${snapshot.revision},${recordsJson}]`);
    return `{"version":${snapshot.version},"revision":${snapshot.revision},"records":${recordsJson},"checksum":"${sum}"}`;
}

export function unpackPlayerSave(raw: string | null): Snapshot | null {
    if (raw === null) return null;
    try {
        const data = JSON.parse(raw);
        if (data && Number.isSafeInteger(data.version) && data.version >= 1
            && Number.isSafeInteger(data.revision) && data.revision >= 0
            && validRecords(data.records) && data.checksum === checksum(data)) return data;
    } catch { /* The caller can still use the independent copy. */ }
    return null;
}

export function packPlayerSave(records: Records, revision=1): string {
    return serializeSnapshot({version:1, revision, records});
}

/** Keeps the existing game stores' synchronous transaction interface. */
export class PlayerSaveStorage implements SaveStorage {
    readonly recoveredFromHistory:boolean=false;
    private raw: string | null;
    private snapshot: Snapshot;
    private migrationSource: {raw: string; records: Records} | null = null;
    private dirty = false;
    private flushTimer: ReturnType<typeof setTimeout> | null = null;
    private lifecycleCleanup: (() => void) | null = null;

    constructor(private readonly storage: SaveStorage, migrations: readonly Migration[] = MIGRATIONS,
        private readonly stamp?: (records: Records) => void, private readonly changed?: () => void, validate?: (raw:string)=>void,
        private readonly flushDelayMs = 0) {
        if (this.flushDelayMs > 0 && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            const onFlush = () => { try { this.flush(); } catch { /* Best-effort flush on page exit. */ } };
            const onVisibility = () => { if (typeof document !== 'undefined' && document.visibilityState === 'hidden') onFlush(); };
            window.addEventListener('pagehide', onFlush);
            window.addEventListener('beforeunload', onFlush);
            if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
                document.addEventListener('visibilitychange', onVisibility);
            }
            this.lifecycleCleanup = () => {
                window.removeEventListener('pagehide', onFlush);
                window.removeEventListener('beforeunload', onFlush);
                if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
                    document.removeEventListener('visibilitychange', onVisibility);
                }
            };
        }
        const version = migrations.length + 1;
        this.raw = storage.getItem(PLAYER_SAVE_KEY);
        const backupRaw = storage.getItem(PLAYER_SAVE_BACKUP);
        const candidates = Array.from(new Set([this.raw, backupRaw]), raw => ({raw, save: unpackPlayerSave(raw)}));
        if (candidates.some(c => c.save && c.save.version > version))
            throw new PlayerSaveError('此存档来自较新的游戏版本，请打开最新版本继续。');
        candidates.sort((a,b) => (b.save?.revision ?? -1) - (a.save?.revision ?? -1));
        const readable = (c: typeof candidates[number]) => {
            if (!c.save) return false;
            if (c.save.version < version || !validate) return true;
            try { validate(c.raw); return true; } catch { return false; }
        };
        let candidate = candidates.find(readable);
        if (!candidate) {
            const keys=[PLAYER_SAVE_HISTORY, PLAYER_SAVE_RESTORE, ...saveKeys(storage).filter(key=>key.startsWith(PLAYER_SAVE_RESTORE+'.')), PLAYER_SAVE_BEFORE_UPGRADE];
            const copies=keys.map(key=>storage.getItem(key)).filter(raw=>raw!==null)
                .map(raw=>({raw,save:unpackPlayerSave(raw)}));
            if (this.raw===null && backupRaw===null && !copies.length) {
                this.snapshot = {version, revision: 0, records: {}};
                return;
            }
            if(copies.some(c=>c.save && c.save.version>version))
                throw new PlayerSaveError('此存档来自较新的游戏版本，请打开最新版本继续。');
            candidate=copies.find(readable);
            if(!candidate)throw new CorruptPlayerSave('本地存档无法校验，请保留设备数据。');
            this.recoveredFromHistory=true;
            if(this.raw!==null || backupRaw!==null){
                this.assertCurrent();
                const evidence=JSON.stringify({primary:this.raw,backup:backupRaw});
                const prefix=PLAYER_SAVE_KEY+'.damaged.';
                let index=0;
                while(storage.getItem(prefix+index)!==null && storage.getItem(prefix+index)!==evidence)index++;
                this.writeChecked(prefix+index,evidence);
            }
        }
        const {save: chosen, raw: chosenRaw} = candidate;
        this.snapshot = chosen;
        if (chosen.version < version) {
            let records = {...chosen.records};
            try {
                for (let from = chosen.version; from < version; from++) {
                    records = migrations[from - 1](records);
                    if (!validRecords(records)) throw new Error('Invalid migrated records');
                }
            } catch {
                throw new PlayerSaveError('存档升级未完成，原进度已保留。');
            }
            // Let the actual economy, inventory and settings readers load the result first.
            this.migrationSource = {raw: chosenRaw, records: chosen.records};
            this.snapshot = {version, revision: chosen.revision + 1, records};
        } else {
            if (chosenRaw !== this.raw) {
                this.assertCurrent();
                this.writeChecked(PLAYER_SAVE_KEY, chosenRaw);
                this.raw = chosenRaw;
            }
            if (backupRaw !== chosenRaw) this.mirror(chosenRaw);
            if(storage.getItem(PLAYER_SAVE_HISTORY)===null){
                try{storage.setItem(PLAYER_SAVE_HISTORY,chosenRaw);}catch{/* Preserve existing copies when full. */}
            }
        }
    }

    get canCreateCharacter(): boolean { return this.raw === null && !this.dirty && this.migrationSource === null; }

    get currentRaw(): string | null {
        if (this.dirty) this.flush();
        this.assertCurrent();
        return this.raw;
    }

    /** Immediately persist any debounced writes to the underlying storage. */
    flush(): void {
        if (this.flushTimer !== null) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
        }
        if (!this.dirty || this.migrationSource !== null) return;
        this.commit(this.snapshot, false);
        this.dirty = false;
    }

    dispose(): void {
        this.flush();
        this.lifecycleCleanup?.();
        this.lifecycleCleanup = null;
    }

    /** The caller validates game records before installing them. Keep the last good role for recovery. */
    install(raw:string, previous?:string|null):void {
        if (this.dirty) this.flush();
        const prev = previous === undefined ? this.raw : previous;
        const next=unpackPlayerSave(raw);
        if(!next||next.version!==this.snapshot.version)throw new PlayerSaveError('此角色存档无法校验。');
        this.assertCurrent();
        if(prev){
            const older=this.storage.getItem(PLAYER_SAVE_RESTORE);
            if(older && older!==prev){
                const id=unpackPlayerSave(older);
                const prefix=PLAYER_SAVE_RESTORE+'.'+(id?.revision??0)+'-';
                let index=0;
                let key=prefix+index;
                while(this.storage.getItem(key)!==null && this.storage.getItem(key)!==older)key=prefix+(++index);
                if(this.storage.getItem(key)===null)this.writeChecked(key,older);
            }
            this.writeChecked(PLAYER_SAVE_RESTORE,prev);
        }
        this.commit({...next,revision:Math.max(this.snapshot.revision+1,next.revision)});
    }

    getItem(key: string): string | null {
        if (!this.dirty) this.assertCurrent();
        if (Object.prototype.hasOwnProperty.call(this.snapshot.records, key)) return this.snapshot.records[key];
        if (this.migrationSource && Object.prototype.hasOwnProperty.call(this.migrationSource.records, key))
            throw new PlayerSaveError('存档升级缺少已有数据，原进度已保留。');
        return null;
    }

    setItem(key: string, value: string): void {
        if (this.getItem(key) === value) return;
        const next = {version: this.snapshot.version, revision: this.snapshot.revision + 1,
            records: {...this.snapshot.records, [key]: value}};
        this.stamp?.(next.records);
        if (this.migrationSource !== null) {
            this.snapshot = next;
        } else if (this.flushDelayMs > 0) {
            if (!Number.isSafeInteger(next.revision)) throw new PlayerSaveError('存档修订号超出范围。');
            this.snapshot = next;
            this.dirty = true;
            if (this.flushTimer === null) {
                this.flushTimer = setTimeout(() => {
                    this.flushTimer = null;
                    try { this.flush(); } catch (err) { console.error('Deferred player save flush failed', err); }
                }, this.flushDelayMs);
            }
            this.changed?.();
        } else {
            this.commit(next);
        }
    }

    /** Allow a game store to stage a rules-only migration without changing the save envelope.
     * The original is backed up and the update committed only after the game has read it. */
    beginContentMigration(): void {
        if (this.dirty) this.flush();
        if(this.migrationSource!==null||this.raw===null)return;
        this.assertCurrent();
        this.migrationSource={raw:this.raw,records:this.snapshot.records};
    }

    finishMigration(): void {
        if (this.migrationSource === null) return;
        this.assertCurrent();
        this.writeChecked(PLAYER_SAVE_BEFORE_UPGRADE, this.migrationSource.raw);
        this.commit(this.snapshot);
        this.migrationSource = null;
    }

    private assertCurrent(): void {
        if (this.storage.getItem(PLAYER_SAVE_KEY) !== this.raw)
            throw new PlayerSaveError('存档已在其他页面更新，请刷新后继续。');
    }

    private writeChecked(key: string, value: string): void {
        try { this.storage.setItem(key, value); }
        catch { throw new PlayerSaveError('存档写入失败，请为此站点释放存储空间后重试。'); }
        if (this.storage.getItem(key) !== value)
            throw new PlayerSaveError('存档写入未完成，请刷新后重试。');
    }

    private commit(next: Snapshot, notify = true): void {
        if (!Number.isSafeInteger(next.revision)) throw new PlayerSaveError('存档修订号超出范围。');
        const raw = serializeSnapshot(next);
        this.assertCurrent();
        const prior=this.raw;
        this.writeChecked(PLAYER_SAVE_KEY, raw);
        try { this.storage.setItem(PLAYER_SAVE_HISTORY,prior || raw); } catch { /* Keep the last available history when full. */ }
        this.raw = raw;
        this.snapshot = next;
        this.mirror(raw);
        if (notify) this.changed?.();
    }

    private mirror(raw: string): void {
        // The primary setItem is the commit. A mirror quota error leaves the last backup usable.
        try {
            if (this.storage.getItem(PLAYER_SAVE_KEY) === raw) this.storage.setItem(PLAYER_SAVE_BACKUP, raw);
        } catch { /* A subsequent successful write or reload refreshes the mirror. */ }
    }
}
