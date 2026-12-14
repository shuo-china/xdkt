import {createHash} from 'node:crypto';
import type {EconomySave} from '../../../Project/assets/scripts/core/EconomyStore';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { ECONOMY_KEY } from '../../../Project/assets/scripts/core/EconomyStore';
import { packPlayerSave, unpackPlayerSave } from '../../../Project/assets/scripts/core/PlayerSaveStorage';

// Only the internal envelope revision lives on the frequently updated game_role row.
// The external save_revision also advances for location-only changes.
export const V1 = '@role-parts-v1/';
type Parts = Map<string, string>;

export function isV1Save(payload: string): boolean {
    return payload.startsWith(V1);
}

function joinParts(revision: number, parts: Parts): string {
    if (parts.has('verbatim')) return parts.get('verbatim')!;
    const records = JSON.parse(parts.get('records')!);
    const core = JSON.parse(parts.get('economy')!);
    const items: unknown[] = [];
    const spawns: [string, unknown][] = [];
    for (const [key, value] of parts) {
        if (key.startsWith('item/')) items[Number(key.slice(5))] = JSON.parse(value);
        if (key.startsWith('spawn/')) spawns[Number(key.slice(6))] = JSON.parse(value);
    }
    core.instances = items;
    core.spawns = Object.fromEntries(spawns);
    records[ECONOMY_KEY] = JSON.stringify(core);
    return packPlayerSave(records, revision);
}

/** Lock all participating parent rows before the transaction's first snapshot read.
 * Writers use those same parent locks, so reading parts needs no range locks. */
export async function readV1(conn: PoolConnection, row: RowDataPacket): Promise<RowDataPacket> {
    if (!isV1Save(row.save_payload)) return row;
    const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT part_key, part_value FROM game_role_save_part FORCE INDEX (PRIMARY) WHERE role_id=?', [row.id]
    );
    const parts: Parts = new Map(rows.map(r => [r.part_key, r.part_value]));
    const revision = Number(row.save_payload.slice(V1.length));
    const raw = joinParts(revision, parts);
    const save = unpackPlayerSave(raw);
    if (!save || save.revision !== revision || JSON.parse(raw).checksum !== row.save_checksum) {
        throw new Error('Role save parts failed checksum for role ' + row.id);
    }
    return { ...row, save_payload: raw, storageParts: parts } as RowDataPacket;
}


import { afterCommit } from '../db';
export const ROLE_PARTS_PREFIX = '@role-v2/';
export const isSplitSave = (raw: string) => raw.startsWith(ROLE_PARTS_PREFIX);
const enum Domain { Layout, Wallet, Item, Spawn, Preferences, Progression, Original }
type Value = { version?:number; domain: Domain; key: string; ordinal: number; payload: string };
type Values = Map<string,Value>;
type Cache = {marker:string; checksum:string; raw:string; values:Values};
const cache = new Map<number,Cache>();
let memory = 0;
function publish(id:number, value:Cache) {
    const old = cache.get(id);
    if (old) { memory -= old.raw.length; cache.delete(id); }
    memory += value.raw.length;
    cache.set(id,value);
    while (memory > 32*1024*1024 || cache.size > 1200) {
        const first = cache.keys().next().value!;
        memory -= cache.get(first)!.raw.length;
        cache.delete(first);
    }
}
const walletKeys = ['revision','nextId','gold','yuanbao','experienceMilli','lastClock','spawnClockWall','rng',
    'enhancementRng','weaponLuckRng','dropBonusRng','weaponAffixRng'];
const progressKeys = ['skills','vip','stone','equipped','pkPoints','bestiary','autoRecycle','redeemedGiftCodes'];
function restore(revision:number, values:Values, wallet?:string) {
    const get=(domain:Domain)=>values.get(domain+'/')?.payload;
    if (get(Domain.Original)) return get(Domain.Original)!;
    const records=JSON.parse(get(Domain.Preferences)!);
    const core=JSON.parse(get(Domain.Layout)!);
    const fill=(keys:string[],domain:Domain)=>{
        const data=JSON.parse(domain===Domain.Wallet&&wallet?wallet:get(domain)!);
        keys.forEach((key,i)=>{ if (key in core) core[key]=data[i]; });
    };
    fill(walletKeys,Domain.Wallet);
    fill(progressKeys,Domain.Progression);
    const ordered=(domain:Domain)=>Array.from(values.values()).filter(v=>v.domain===domain).sort((a,b)=>a.ordinal-b.ordinal);
    core.instances=ordered(Domain.Item).map(v=>JSON.parse(v.payload));
    core.spawns=Object.fromEntries(ordered(Domain.Spawn).map(v=>[v.key, JSON.parse(v.payload)]));
    records[ECONOMY_KEY]=JSON.stringify(core);
    return packPlayerSave(records,revision);
}
function encode(raw:string,previous:Values,stableItems:number) {
    const save=unpackPlayerSave(raw);
    if (!save) throw new Error('Invalid role checksum');
    const values:Values=new Map();
    const add=(domain:Domain,payload:string,key='',ordinal=0)=>{
        const k=domain+'/'+key;
        if(values.has(k) || Buffer.byteLength(key)>240) throw new Error('Invalid or duplicate entity key');
        values.set(k,{domain,key,ordinal,payload});
    };
    let core;
    try { core=JSON.parse(save.records[ECONOMY_KEY]); } catch { /* Historical nonstandard envelope */ }
    if (Array.isArray(core?.instances) && core.spawns && typeof core.spawns==='object') {
        const entities=(domain:Domain, rows:Array<[string,unknown]>)=>{
            let last=-1;
            let index=0;
            for (const [key,item] of rows) {
                const prior=previous.get(domain+'/'+key);
                // Gaps after deletion are intentional: removing the first item never rewrites the tail.
                last=Math.max(last+1,prior?.ordinal??0);
                const unchanged=domain===Domain.Item&&index++<stableItems&&prior;
                add(domain,unchanged?prior.payload:JSON.stringify(item),key,last);
            }
        };
        entities(Domain.Item,core.instances.map((v:{instanceId:string})=>[v.instanceId,v]));
        entities(Domain.Spawn,Object.entries(core.spawns));
        core.instances=[];core.spawns={};
        const take=(keys:string[])=>JSON.stringify(keys.map(key=>{
            const v=core[key]; if (key in core) core[key]=null; return v;
        }));
        add(Domain.Wallet,take(walletKeys));
        add(Domain.Progression,take(progressKeys));
        add(Domain.Layout,JSON.stringify(core));
        add(Domain.Preferences,JSON.stringify({...save.records,[ECONOMY_KEY]:''}));
    }
    if (!values.size || (!previous.size && restore(save.revision,values)!==raw)) {
        values.clear();add(Domain.Original,raw);
    }
    return {marker:ROLE_PARTS_PREFIX+save.revision,values,raw,checksum:String(JSON.parse(raw).checksum)};
}
// Exercise the same key validation and byte-exact round trip before any legacy row is changed.
export function verifyRoleConversion(raw: string): void {
    encode(raw, new Map(), 0);
}
export async function hydrateRole(conn:PoolConnection,row:RowDataPacket,verify=false):Promise<RowDataPacket> {
    if (!isSplitSave(row.save_payload)) return readV1(conn,row);
    const id=Number(row.id), marker=String(row.save_payload), checksum=String(row.save_checksum);
    let entry=verify?undefined:cache.get(id);
    if(!entry || entry.marker!==marker || entry.checksum!==checksum) {
        // Verification is also used against the pre-004 schema, before any DDL is allowed.
        const columns=verify?'*':'domain_id,entity_key,ordinal,state_revision,payload';
        const [rows]=await conn.query<RowDataPacket[]>('SELECT '+columns+' FROM game_role_v2_state FORCE INDEX(PRIMARY) WHERE role_id=?',[id]);
        const values:Values=new Map();
        for (const v of rows) {
            const key=v.entity_key.toString('utf8');
            values.set(v.domain_id+'/'+key,{domain:v.domain_id,key,ordinal:v.ordinal,version:Number(v.state_revision??0),payload:v.payload});
        }
        const boundary=marker.indexOf('~');
        const revision=Number(marker.slice(ROLE_PARTS_PREFIX.length,boundary<0?undefined:boundary));
        const wallet=boundary<0?'':marker.slice(boundary+1);
        if(boundary>=0&&new PartLedger(values).checksum(revision,wallet)!==checksum)throw Error('Invalid V2 ledger '+id);
        const raw=restore(revision,values,wallet);
        if(unpackPlayerSave(raw)?.revision!==revision||boundary<0&&JSON.parse(raw).checksum!==checksum)throw Error('Invalid V2 state '+id);
        entry={marker,checksum,raw,values};
        if(!verify) afterCommit(conn,()=>publish(id,entry!));
    }
    return {...row,save_payload:entry.raw,save_checksum:marker.includes('~')?JSON.parse(entry.raw).checksum:checksum,v2Values:entry.values} as RowDataPacket;
}
export async function storeRoleParts(conn:PoolConnection,row:RowDataPacket,raw:string,stableItems=0):Promise<string> {
    const id=Number(row.id), previous:Values=row.v2Values??new Map();
    const entry=encode(raw,previous,stableItems);
    const changed:Value[]=[];
    for(const [k,v] of entry.values) {
        const old=previous.get(k);
        if (old?.payload!==v.payload || old?.ordinal!==v.ordinal) changed.push(v);
        else v.version=old.version;
    }
    if (!previous.size) {
        await conn.execute('DELETE FROM game_role_v2_state WHERE role_id=?',[id]);
        if (row.storageParts || isV1Save(row.save_payload)) await conn.execute('DELETE FROM game_role_save_part WHERE role_id=?',[id]);
    }
    for(let i=0;i<changed.length;i+=64) {
        const batch=changed.slice(i,i+64).map(v=>[id,v.domain,v.key,v.ordinal,v.payload]);
        await conn.query('INSERT INTO game_role_v2_state (role_id,domain_id,entity_key,ordinal,payload) VALUES ? ON DUPLICATE KEY UPDATE ordinal=VALUES(ordinal),payload=VALUES(payload),state_revision=0',[batch]);
    }
    const removed=Array.from(previous.entries()).filter(([k])=>!entry.values.has(k)).map(([,v])=>[v.domain,v.key]);
    if (removed.length) await conn.query('DELETE FROM game_role_v2_state WHERE role_id=? AND (domain_id,entity_key) IN (?)',[id,removed]);
    afterCommit(conn,()=>publish(id,entry));
    return entry.marker;
}

// Each keyed leaf includes its ordinal and version. The order-independent accumulator
// allows replacement in constant time. A cold read recomputes it from all SQL rows.
export class PartLedger {
    private readonly root=Buffer.alloc(32);
    private readonly values:Values;
    private nextItem=0;
    private nextSpawn=0;
    private readonly layout:Record<string,unknown>;
    constructor(values:Values){
        this.values=new Map(values);
        for(const v of values.values()){
            if(v.domain===Domain.Item)this.nextItem=Math.max(this.nextItem,v.ordinal+1);
            if(v.domain===Domain.Spawn)this.nextSpawn=Math.max(this.nextSpawn,v.ordinal+1);
            this.fold(v);
        }
        this.layout=JSON.parse(values.get(Domain.Layout+'/')!.payload);
    }
    private fold(v:Value){
        const digest=createHash('sha256').update(JSON.stringify([v.domain,v.key,v.ordinal,v.version??0])).update(v.payload).digest();
        for(let i=0;i<this.root.length;i++)this.root[i]^=digest[i];
    }
    checksum(revision:number,wallet=''){
        return createHash('sha256').update(this.root).update('/'+revision).update(wallet).digest('hex').slice(0,32);
    }
    // A ledger is checked out exclusively and discarded on any rollback.
    async write(conn:PoolConnection,id:number,draft:EconomySave,revision:number){
        const rows:Value[]=[];
        const set=(domain:Domain,key:string,payload:string,ordinal=0)=>{
            const index=domain+'/'+key,old=this.values.get(index);
            if(old&&domain===Domain.Item)throw Error('Duplicate reward instance');
            if(old?.payload===payload)return;
            if(Buffer.byteLength(key)>240)throw Error('Oversize entity key');
            const value={domain,key,payload,ordinal:old?.ordinal??ordinal,version:revision};
            if(old)this.fold(old);
            this.fold(value);this.values.set(index,value);rows.push(value);
        };
        const data=draft as unknown as Record<string,unknown>;
        for(const k of [...walletKeys,...progressKeys]){
            if(data[k]!==undefined&&!(k in this.layout))this.layout[k]=null;
        }
        for(const k of ['experienceBase','experienceCurve'])if(data[k]!==undefined)this.layout[k]=data[k];
        set(Domain.Layout,'',JSON.stringify(this.layout));
        // game_role is already updated for ranking and revision. Pack the new wallet into
        // that row, leaving the last full checkpoint untouched until the next full save.
        // Include the exact bytes in the ledger root and reconstruct absent keys as before.
        const wallet=JSON.stringify(walletKeys.map(k=>data[k]));
        set(Domain.Progression,'',JSON.stringify(progressKeys.map(k=>data[k])));
        for(const item of draft.instances)set(Domain.Item,item.instanceId,JSON.stringify(item),this.nextItem++);
        for(const [key,value] of Object.entries(draft.spawns)){
            const prior=this.values.get(Domain.Spawn+'/'+key);
            set(Domain.Spawn,key,JSON.stringify(value),prior?.ordinal??this.nextSpawn++);
        }
        for(let i=0;i<rows.length;i+=64){
            const parts=rows.slice(i,i+64).map(v=>[id,v.domain,v.key,v.ordinal,v.version,v.payload]);
            await conn.query('INSERT INTO game_role_v2_state(role_id,domain_id,entity_key,ordinal,state_revision,payload) VALUES ? ON DUPLICATE KEY UPDATE state_revision=VALUES(state_revision),payload=VALUES(payload)',[parts]);
        }
        return {marker:ROLE_PARTS_PREFIX+revision+'~'+wallet,checksum:this.checksum(revision,wallet)};
    }
}
