import { PARALYSIS_RING_ID } from './ParalysisRing';
import type { EquipmentInstance, Money } from './EconomyStore';
import type { EquipmentItem } from './ProjectUIState';

interface Price extends Money { itemId:string; randomDropEligible:boolean; attributePending?:boolean; shopGold?:number; shopRecycleGold?:number }

export function shopEquipmentEligible(item:Pick<EquipmentItem,'tier'>){return item.tier==='入门'||item.tier==='成长';}
export function compareShopEquipment(first:EquipmentItem,second:EquipmentItem){
    const tier=(item:EquipmentItem)=>item.tier==='入门'?0:item.tier==='成长'?1:2;
    return tier(first)-tier(second)||first.rank-second.rank||first.id.localeCompare(second.id);
}

export type RecycleMode='manual'|'automatic';

export class EquipmentMarket {
    readonly items:ReadonlyMap<string,EquipmentItem>;
    readonly prices:ReadonlyMap<string,Price>;

    constructor(catalog:readonly EquipmentItem[],prices:readonly Price[]){
        this.items=new Map(catalog.map(item=>[item.id,item]));
        this.prices=new Map(prices.map(row=>[row.itemId,row]));
        if(this.items.size!==catalog.length || this.prices.size!==prices.length ||
            this.prices.size!==this.items.size || catalog.some(item=>!this.prices.has(item.id))){
            throw new Error('装备价格与目录不一致');
        }
    }

    shopQuote(id:string):Money{
        const item=this.items.get(id);
        if(!item)throw new Error('装备不存在');
        if(!shopEquipmentEligible(item))throw new Error('该装备不在商店出售');
        const row = this.prices.get(id);
        const gold = row.shopGold === undefined ? row.gold * 2 : row.shopGold;
        const refundGold = row.shopRecycleGold ?? row.gold;
        if(!Number.isSafeInteger(gold)||!Number.isSafeInteger(refundGold)||refundGold<0||gold<refundGold)throw new Error('装备价格无效');
        return {gold,yuanbao:0};
    }

    recycleBlockReason(item:EquipmentInstance,equipped:boolean,mode:RecycleMode='manual'):string|null{
        if(item.stored)return '仓库装备不可回收';
        if(item.locked||equipped)return '装备已佩戴或锁定';
        const base=this.items.get(item.catalogId);
        if(mode==='automatic'&&item.catalogId===PARALYSIS_RING_ID)return '麻痹戒指不可自动回收';
        if(base?.kind==='bloodstone')return '血石不可回收';
        if(mode==='automatic'&&(item.weaponLuck??0)>0)return '幸运武器不可自动回收';
        if(mode==='automatic'&&item.enhancement>0)return '强化装备不可自动回收';
        return null;
    }

    recycleQuote(ids:readonly string[],instances:readonly EquipmentInstance[],worn:readonly string[],mode:RecycleMode='manual'):Money{
        const pending=new Set(ids),equipped=new Set(worn),total={gold:0,yuanbao:0};
        if(pending.size!==ids.length)throw new Error('回收清单包含重复装备');
        for(const item of instances){
            if(!pending.delete(item.instanceId))continue;
            const blocked=this.recycleBlockReason(item,equipped.has(item.instanceId),mode);
            if(blocked)throw new Error(blocked);
            const row=this.prices.get(item.catalogId);
            total.gold+=item.shopPurchased?(row.shopRecycleGold??row.gold):row.gold;
            if(!item.shopPurchased)total.yuanbao+=row.yuanbao;
        }
        if(pending.size)throw new Error('未持有该装备');
        return total;
    }
}
