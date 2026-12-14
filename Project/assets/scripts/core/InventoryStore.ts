import { PlayerSaveError, PlayerSaveStorage } from './PlayerSaveStorage';

/** Non-equipment inventory. Catalog definitions never grant ownership. */
export interface InventoryItem {
    id:string; name:string; kind:string; description?:string; texture?:string;
}
export interface InventoryStack { item:InventoryItem; quantity:number; }
const EQUIPMENT_KINDS=new Set(['equipment','weapon','outfit','armor','helmet','bracelet','ring','necklace','bloodstone']);

export class InventoryStore {
    private catalog=new Map<string,InventoryItem>();
    private quantities:Record<string,number>=Object.create(null);
    private listeners=new Set<()=>void>();
    constructor(items:readonly InventoryItem[],equipmentIds:ReadonlySet<string>,readonly storageKey='project.inventory.v1',
        private storage:Pick<Storage,'getItem'|'setItem'>=localStorage){
        for(const item of items){
            if(!item||typeof item.id!=='string'||!item.id||typeof item.name!=='string'||!item.name
                ||typeof item.kind!=='string'||!item.kind||EQUIPMENT_KINDS.has(item.kind)||equipmentIds.has(item.id))continue;
            if(!this.catalog.has(item.id))this.catalog.set(item.id,Object.freeze({...item}));
        }
        try{
            const raw=storage.getItem(storageKey);
            if(raw===null)return;
            const saved=JSON.parse(raw);
            if(saved?.version===1&&saved.quantities&&typeof saved.quantities==='object'&&!Array.isArray(saved.quantities)){
                for(const [id,amount] of Object.entries(saved.quantities)){
                    if(Number.isSafeInteger(amount)&&(amount as number)>0)this.quantities[id]=amount as number;
                    else if(storage instanceof PlayerSaveStorage)throw new Error('Invalid inventory quantity');
                }
            }else if(storage instanceof PlayerSaveStorage)throw new Error('Invalid inventory format');
        }catch(error){
            if(error instanceof PlayerSaveError)throw error;
            if(storage instanceof PlayerSaveStorage)throw new PlayerSaveError('背包存档无法读取，原进度已保留。');
        }
    }
    get stacks():InventoryStack[]{
        return Array.from(this.catalog.values()).filter(item=>this.count(item.id)>0)
            .map(item=>({item,quantity:this.count(item.id)}));
    }
    find(id:string){return this.catalog.get(id);}
    count(id:string){return this.catalog.has(id)?this.quantities[id]||0:0;}
    /** Called only after a gameplay system has actually awarded an item. */
    add(id:string,amount:number){return Number.isSafeInteger(amount)&&amount>0?this.change(id,amount):false;}
    remove(id:string,amount:number){return Number.isSafeInteger(amount)&&amount>0?this.change(id,-amount):false;}
    private change(id:string,delta:number){
        if(!this.catalog.has(id)||!Number.isSafeInteger(delta)||delta===0)return false;
        const quantity=this.count(id)+delta;
        if(!Number.isSafeInteger(quantity)||quantity<0)return false;
        const next={...this.quantities};if(quantity)next[id]=quantity;else delete next[id];
        try{this.storage.setItem(this.storageKey,JSON.stringify({version:1,quantities:next}));}catch{return false;}
        this.quantities=next;for(const fn of this.listeners)fn();return true;
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
    destroy(){this.listeners.clear();}
}
