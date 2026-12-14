import {hydrateRole,PartLedger} from './roleSaveParts';
import {recordSaveHistoryIfNeeded,persistExtractedRoleInTx} from './roleService';
import {unpackPlayerSave,packPlayerSave} from '../../../Project/assets/scripts/core/PlayerSaveStorage';
import {ECONOMY_KEY,sanitizeEconomySaveForClient} from '../../../Project/assets/scripts/core/EconomyStore';
import type {ExtractedRoleStats} from './roleValidator';
import type {PoolConnection,RowDataPacket,ResultSetHeader} from 'mysql2/promise';
import {afterCommit} from '../db';
import {EconomyStore,buildEconomyDeltaPatch,type EconomySave} from '../../../Project/assets/scripts/core/EconomyStore';
import {InventoryStore} from '../../../Project/assets/scripts/core/InventoryStore';
import {PLAYER_SAVE_KEY,PlayerSaveStorage} from '../../../Project/assets/scripts/core/PlayerSaveStorage';
import {
    economyConfig, equipmentItems, recoveryStones, inventoryItems, validEquipmentAndStoneIds,
    computeAuthoritativeCombatProfile, extractClientSafeEconomy, extractFromStorage, csprngFloat
} from './roleValidator';

// A checked-out entry has exactly one writer. Errors/rollback discard it. A different snapshot,
// e.g. from an equip or PK transaction, invalidates both the equipment bonus and the inventory.
class RewardState {
    readonly scratch:PlayerSaveStorage;
    readonly economy:EconomyStore;
    readonly inventory:InventoryStore;
    readonly bonus:number;
    snapshot:EconomySave;
    count=0;
    marker='';
    checksum='';
    ledger?:PartLedger;
    revision=0;
    records:Record<string,string>={};
    constructor(public raw:string){
        const values=new Map([[PLAYER_SAVE_KEY,raw]]);
        this.scratch=new PlayerSaveStorage({
            getItem:key=>values.get(key)??null,
            setItem:(key,value)=>{values.set(key,value);}
        });
        this.snapshot=extractClientSafeEconomy(raw);
        this.bonus=computeAuthoritativeCombatProfile(raw).equipmentDropBonusBps;
        this.economy=new EconomyStore(economyConfig,equipmentItems,recoveryStones,this.scratch);
        this.economy.setExternalRandom(csprngFloat);
        this.inventory=new InventoryStore(inventoryItems,validEquipmentAndStoneIds,'project.inventory.v1',this.scratch);
    }
    close(){
        this.inventory.destroy();this.economy.destroy();this.scratch.dispose();
    }
}

const states=new Map<number,RewardState>();
let total=0;
function take(id:number){
    const entry=states.get(id);
    if(entry){states.delete(id);total-=entry.raw.length;}
    return entry;
}
function put(id:number,entry:RewardState){
    take(id)?.close();
    states.set(id,entry);total+=entry.raw.length;
    while(total>16*1024*1024||states.size>600)take(states.keys().next().value!)?.close();
}
export function clearRewardStates(){
    for(const entry of states.values())entry.close();
    states.clear();total=0;
}


export const rewardMetrics={cold:0,warm:0,snapshots:0};
type Apply=(store:EconomyStore,bonus:number)=>void;
export async function changeRewards(conn:PoolConnection,stored:RowDataPacket,spawnKeys:string[],apply:Apply){
    const id=Number(stored.id);
    const cached=take(id);
    if(cached&&cached.marker===stored.save_payload&&cached.checksum===stored.save_checksum){
        try{return await applyIncrement(conn,stored,cached,spawnKeys,apply);}
        catch(err){cached.close();throw err;}
    }
    cached?.close();
    rewardMetrics.cold++;
    const row=await hydrateRole(conn,stored);
    const entry=new RewardState(row.save_payload);
    try{
        const before=entry.snapshot;
        apply(entry.economy,entry.bonus);
        const extracted=extractFromStorage(entry.scratch,entry.economy);
        const delta=buildEconomyDeltaPatch(before,extracted.economySnapshot);
        const {nextRevision}=await persistExtractedRoleInTx(conn,row,Number(row.user_id),extracted,row.map_id,
            Number(row.pos_x),Number(row.pos_y),'server','127.0.0.1');
        const raw=extracted.normalizedRaw;
        const envelope=unpackPlayerSave(raw)!;
        entry.raw=raw;
        entry.snapshot={...extracted.economySnapshot,instances:extracted.economySnapshot.instances.slice()};
        entry.revision=envelope.revision;
        entry.records={...envelope.records,[ECONOMY_KEY]:''};
        entry.checksum=extracted.saveChecksum;
        entry.marker='@role-v2/'+entry.revision;
        if(!delta.equipped&&extracted.level===Number(row.level)&&entry.snapshot.spawnClockWall===undefined)
            afterCommit(conn,()=>put(id,entry));
        else entry.close();
        return {extracted,delta,nextRevision};
    }catch(error){entry.close();throw error;}
}
async function applyIncrement(conn:PoolConnection,row:RowDataPacket,entry:RewardState,spawnKeys:string[],apply:Apply){
    const id=Number(row.id);
    if(!entry.ledger){
        const base=await hydrateRole(conn,row);
        entry.ledger=new PartLedger(base.v2Values);
    }
    const before=entry.snapshot;
    const spawns:EconomySave['spawns']={};
    for(const k of spawnKeys)if(before.spawns[k])spawns[k]=before.spawns[k];
    const prior={...before,instances:[],spawns:{...spawns}};
    const draft=entry.economy.draftRewards(spawns,()=>apply(entry.economy,entry.bonus));
    const delta=buildEconomyDeltaPatch(prior,draft);
    const revision=entry.revision+draft.revision-before.revision;
    const {marker,checksum}=await entry.ledger.write(conn,id,draft,revision);
    const now=Math.floor(Date.now()/1000),nextRevision=Number(row.save_revision)+1;
    const added=draft.instances;
    const next={...draft,instances:before.instances,spawns:spawnKeys.length?{...before.spawns,...draft.spawns}:before.spawns};
    for(const item of added)next.instances.push(item);
    const length=next.instances.length;
    entry.economy.acceptRewards(next);
    const level=entry.economy.characterLevel;
    const [res]=await conn.execute<ResultSetHeader>(
        'UPDATE game_role SET level=?,gold=?,yuanbao=?,experience_milli=?,save_revision=?,save_checksum=?,save_payload=?,last_save_time=?,update_time=? WHERE id=? AND save_revision=?',
        [level,next.gold,next.yuanbao,next.experienceMilli,nextRevision,checksum,marker,now,now,id,row.save_revision]);
    if(res.affectedRows!==1)throw Error('Reward revision conflict');
    let serialized:string|undefined;
    function materialize(){
        if(!serialized){
            rewardMetrics.snapshots++;
            serialized=packPlayerSave({...entry.records,[ECONOMY_KEY]:JSON.stringify(extracted.economySnapshot)},revision);
        }
        return serialized;
    }
    const extracted:ExtractedRoleStats={
        saveVersion:1,level,gold:next.gold,yuanbao:next.yuanbao,experienceMilli:next.experienceMilli!,vip:next.vip,
        weaponId:row.weapon_id,outfitId:row.outfit_id,
        get normalizedRaw(){return materialize();},
        get clientSafeRaw(){return materialize();},
        get saveChecksum(){return JSON.parse(materialize()).checksum;},
        get economySnapshot(){return sanitizeEconomySaveForClient({...next,instances:next.instances.slice(0,length)});}
    };
    await recordSaveHistoryIfNeeded(conn,{roleId:id,userId:Number(row.user_id),prevLevel:Number(row.level),
        prevVip:Number(row.vip),nextRevision,extracted,clientVersion:'server',now});
    entry.snapshot=next;entry.revision=revision;entry.marker=marker;entry.checksum=checksum;
    rewardMetrics.warm++;
    if(++entry.count<2048&&level===Number(row.level))afterCommit(conn,()=>put(id,entry));
    else entry.close();
    return {extracted,delta,nextRevision};
}
