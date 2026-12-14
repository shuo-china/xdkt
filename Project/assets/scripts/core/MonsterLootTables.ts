import { PARALYSIS_RING_ID } from './ParalysisRing';
import { FIELD_BALANCE, HUANGQUAN_BALANCE } from './FieldBalance';
/** Basis points: 10000 = 100%. Multipliers affect chance only, never weight or quantity. */
export type DropBonusScope='equipment'|'none';
export interface IndependentDrop {id:string;catalogId:string;quantity:number;chanceBps:number;bonusScope:DropBonusScope}
export interface LowerBandDrop {group:string;chanceBps:number}
export interface MonsterLootTable {mode:'perTier'|'perItem'|'singleWeighted';chanceBps:number;bonusScope:DropBonusScope;weights:Record<string,number>;weightTotal?:number;itemBaseBps?:Record<string,number>;independent:IndependentDrop[];lowerBand?:LowerBandDrop}
export interface MonsterLootContent {groups:Record<string,string[]>;tables:Record<string,MonsterLootTable>}
// Upper and lower bounds refer to the item's required wear level in the backpack catalog.
export function createMonsterLoot(catalog:readonly {id:string;tier?:string}[],includeTomb=false):MonsterLootContent {
    const groups:Record<string,string[]>={},tables:Record<string,MonsterLootTable>={};
    for(const item of catalog){
        if(!item.tier)throw new Error('装备缺少品阶 '+item.id);
        (groups[item.tier]??=[]).push(item.id);
    }
    const fields=Object.values(FIELD_BALANCE);
    for(const field of includeTomb?[...fields,HUANGQUAN_BALANCE]:fields){
        const weights:Record<string,number>={};
        let miss=1,total=0;
        for(const [tier,probability] of Object.entries(field.tierRates)){
            weights[tier]=probability*10000;
            total+=weights[tier];
            miss*=1-probability;
        }
        const ringChance = field.paralysisRingChanceBps ?? 0;
        const independent: IndependentDrop[] = ringChance && catalog.some(item => item.id === PARALYSIS_RING_ID)
            ? [{id:PARALYSIS_RING_ID,catalogId:PARALYSIS_RING_ID,quantity:1,chanceBps:ringChance,bonusScope:'equipment'}] : [];
        tables[field.reward.lootTableId]={mode:'perTier',chanceBps:(1-miss)*10000,
            bonusScope:'equipment',weights,weightTotal:total,independent};
    }
    return {groups,tables};
}
export function dropChance(chanceBps:number,scope:DropBonusScope,equipmentBonusBps:number){return Math.min(1,chanceBps/10000*(scope==='equipment'?1+Math.max(0,equipmentBonusBps)/10000:1));}
