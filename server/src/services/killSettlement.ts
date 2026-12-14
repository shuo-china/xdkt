import {setImmediate as nextTurn,setTimeout as waitForBatch} from 'node:timers/promises';
import {randomUUID} from 'node:crypto';
import type {RowDataPacket} from 'mysql2/promise';
import {withTransaction} from '../db';
import {claimKillReceipt} from './commandReceipt';
import {lockReceiptWindow} from './commandRetention';
import {withUserRoleLock,roleQueueTail} from './roleLock';
import {notifyPresenceProfileChanged,type MonsterKill} from './roleService';
import {changeRewards} from './rewardState';
import type {RewardReceipt} from '../../../Project/assets/scripts/core/EconomyStore';

export function recordMonsterKill(input:Omit<MonsterKill,'killId'>):MonsterKill {
    return {...input,killId:'k_'+input.killedAt+'_'+randomUUID()};
}
async function settle(kills:MonsterKill[]) {
    const userId=kills[0].userId;
    const result=await withTransaction(async conn=>{
        const [rows]=await conn.execute<RowDataPacket[]>('SELECT * FROM game_role WHERE user_id=? AND server_id=1 AND delete_time IS NULL LIMIT 1 FOR UPDATE',[userId]);
        if(!rows.length) throw new Error('Missing reward owner');
        const row=rows[0];
        const window=await lockReceiptWindow(conn);
        const fresh=new Set<string>();
        for (const k of kills) {
            if(!fresh.has(k.killId) && await claimKillReceipt(conn,k.killId,k.killedAt,window)) fresh.add(k.killId);
        }
        if(!fresh.size) return null;
        const receipts=new Map<string,RewardReceipt>();
        const {extracted,delta,nextRevision}=await changeRewards(conn,row,kills.filter(k=>!k.isMultiplayer).map(k=>k.spawnId),(eco,bonus)=>{
            for(const k of kills) {
                if(!fresh.delete(k.killId))continue;
                const reward=k.isMultiplayer?
                    eco.claimMultiplayerKill(k.mapId,k.kind,k.spawnId,k.killId,bonus,k.deathPosition):
                    eco.claimKill(k.spawnId,eco.spawnState(k.spawnId).generation,k.mapId,k.kind,bonus,k.deathPosition,k.killedAt);
                if(!reward) throw new Error('Invalid spawn '+k.spawnId);
                receipts.set(k.killId,reward);
            }
        });
        return {receipts,extracted,saveRevision:nextRevision,leveledUp:extracted.level>Number(row.level),
            economyDelta:delta};
    },true);
    if(result?.leveledUp) notifyPresenceProfileChanged(userId,result.extracted.normalizedRaw);
    return result;
}
type Result=NonNullable<Awaited<ReturnType<typeof settle>>>;
function receipt(r:Result,killId:string) {
    const reward=r.receipts.get(killId);
    const e=r.extracted;
    return reward?{get economySnapshot(){return e.economySnapshot;},get normalizedRaw(){return e.normalizedRaw;},
        gold:e.gold,yuanbao:e.yuanbao,experienceMilli:e.experienceMilli,level:e.level,reward,saveRevision:r.saveRevision,economyDelta:r.economyDelta,leveledUp:r.leveledUp}:null;
}
interface Job { kill:MonsterKill; resolve:(v:ReturnType<typeof receipt>)=>void;reject:(reason:unknown)=>void }
interface Batch { jobs: Job[]; tail?: Promise<unknown> }
const groups=new Map<number,Batch>();
const pending=new Set<Promise<void>>();
export async function drainSettlements(){while(pending.size) await Promise.all([...pending]);}
export function deliverMonsterKill(kill:MonsterKill):Promise<ReturnType<typeof receipt>> {
    return new Promise((resolve,reject)=>{
        const group=groups.get(kill.userId);
        const job={kill,resolve,reject};
        if(group && group.tail===roleQueueTail(kill.userId)){group.jobs.push(job);return;}
        const jobs=[job];
        const batch: Batch={jobs};
        groups.set(kill.userId,batch);
        const delay=pending.size>=16?20:pending.size>=5?8:0;
        const window=(delay?waitForBatch(delay):nextTurn()).then(()=>{if(groups.get(kill.userId)===batch) groups.delete(kill.userId);});
        // Reserve ordering now, before accepting a subsequent purchase, map switch or logout.
        const work=withUserRoleLock(kill.userId, async()=>{
            await window;
            for(let i=0;;i++) {
                try{
                    const r=await settle(jobs.map(j=>j.kill));
                    for (const j of jobs) {
                        const item=r?receipt(r,j.kill.killId):null;
                        r?.receipts.delete(j.kill.killId);
                        j.resolve(item);
                    }
                    return;
                }catch(err) {
                    if(i>=4) throw err;
                    await waitForBatch(100*2**i);
                }
            }
        }).catch(err=>{for(const j of jobs)j.reject(err);});
        batch.tail=roleQueueTail(kill.userId);
        pending.add(work);
        void work.finally(()=>pending.delete(work));
    });
}
