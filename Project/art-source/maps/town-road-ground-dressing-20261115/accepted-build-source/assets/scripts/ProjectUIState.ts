import { Equipment, Slot } from './Equipment';
import { ACTIVE_SKILLS } from './SkillConfig';
import { DEFAULT_COUNTS, SpawnCounts } from './ArenaMap';
import { AttributeBonus } from './CharacterAttributes';
import { EconomyStore } from './EconomyStore';

export type ItemKind = 'weapon' | 'outfit' | 'bracelet' | 'ring' | 'necklace' | 'bloodstone';
export interface EquipmentItem {
    catalogId?:string;economyItem?:boolean;locked?:boolean;protected?:boolean;detail?:any;
    id:string; name:string; kind:ItemKind; equipId:string; texture:string;
    width:number; height:number; displayRotation:number; displayOffset?:[number,number];
    iconCanvasSize?:number; dropIconScale?:number;
    rank:number; tier:string; attack:[number,number]|null;
    attributes?:AttributeBonus;
}
export const EQUIPMENT_SLOTS:Slot[]=['weapon','outfit','necklace','braceletLeft','braceletRight','ringLeft','ringRight','bloodstone'];
export const ACTIVE_IDS=['kaitian','zhuri','liehuo'] as const;
export type SkillId='gongsha'|'cisha'|typeof ACTIVE_IDS[number];
export const SKILL_NAMES:Record<SkillId,string>={gongsha:'攻杀',cisha:'刺杀',kaitian:'开天',zhuri:'逐日',liehuo:'烈火'};
export function readProject(key:string,fallback:any){try{return JSON.parse(localStorage.getItem('project.'+key)||'null')||fallback;}catch{return fallback;}}
export function saveProject(key:string,value:any){try{localStorage.setItem('project.'+key,JSON.stringify(value));}catch{}}

/** Single equipment owner for both the game-facing UI and developer controls. */
export class EquipmentStore {
    readonly equipment=new Equipment();
    private listeners=new Set<()=>void>();
    private economyCleanup:(()=>void)|null=null;
    constructor(readonly items:EquipmentItem[],private game:any,readonly recoveryStones:EquipmentItem[]=[],readonly economy?:EconomyStore){
        if(economy){this.syncFromEconomy();this.economyCleanup=economy.subscribe(()=>this.syncFromEconomy());return;}
        const saved=readProject(this.storageKey,{});
        for(const slot of EQUIPMENT_SLOTS){
            const kind=slot.replace(/Left|Right/,'');
            const choices=slot==='bloodstone'?recoveryStones:items;
            const item=choices.find(i=>i.id===saved[slot]&&i.kind===kind)
                || (slot==='bloodstone'?choices.find(i=>i.kind===kind):undefined)
                || ((slot==='weapon'||slot==='outfit')?items.find(i=>i.kind===kind):undefined);
            if(slot==='bloodstone'&&!item)continue;
            this.equipment.equip(slot,item);
            if(item&&slot==='weapon')game.setWeapon(item.equipId);
            if(item&&slot==='outfit')game.setOutfit(item.equipId);
        }
        this.sync();
    }
    get(slot:Slot):EquipmentItem{return this.equipment.slots[slot];}
    private get storageKey(){return this.game.battle.attributeProfile==='classic'?'attributeTrial.equipment':'equipment';}
    get ownedItems(){return this.economy?this.economy.ownedItems:this.items;}
    findItem(id:string){return this.economy?.ownedItem(id)||(this.economy?.stoneItem.id===id?this.economy.stoneItem:null)||this.items.find(i=>i.id===id)||this.recoveryStones.find(i=>i.id===id);}
    equippedSlots(id:string){return EQUIPMENT_SLOTS.filter(s=>this.get(s)?.id===id);}
    /** Developer appearance selection; gameplay upgrade rules are deliberately not assigned yet. */
    setRecoveryStone(id:string){
        if(this.economy)throw new Error('请通过魔血石升级提升等级');
        const item=this.recoveryStones.find(i=>i.id===id&&i.kind==='bloodstone');
        if(!item)throw new Error('回血石不存在');
        this.equipment.equip('bloodstone',item);this.sync();
    }
    equip(slot:Slot,id:string|null){
        if(this.economy){this.economy.equip(slot,id);return;}
        if(!EQUIPMENT_SLOTS.includes(slot))throw new Error('无效装备槽');
        if(slot==='bloodstone')throw new Error('回血石固定佩戴，不可卸下或替换');
        const item=id?this.items.find(i=>i.id===id):undefined;
        if(id&&!item)throw new Error('装备不存在');
        if(!item&&(slot==='weapon'||slot==='outfit'))throw new Error('武器和衣服需要选择替换装备');
        if(item&&item.kind!==slot.replace(/Left|Right/,''))throw new Error('装备类型不匹配');
        if(item&&slot==='weapon'&&!this.game.setWeapon(item.equipId))throw new Error('武器资源未就绪');
        if(item&&slot==='outfit'&&!this.game.setOutfit(item.equipId))throw new Error('衣服资源未就绪');
        this.equipment.equip(slot,item);this.sync();
    }
    sync(){
        const battle=this.game.battle;
        if(battle.applyEquipment)battle.applyEquipment(Object.values(this.equipment.slots));
        else {const attributes=this.equipment.resolve(battle.attributeProfile||'legacy',battle.progression?.level||1);
            if(battle.applyAttributes)battle.applyAttributes(attributes);else battle.attackRange=attributes.attackRange;}
        if(!this.economy)saveProject(this.storageKey,Object.fromEntries(EQUIPMENT_SLOTS.map(s=>[s,this.get(s)?.id])));
        for(const fn of this.listeners)fn();
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
    private syncFromEconomy(){
        const oldWeapon=this.get('weapon')?.equipId,oldOutfit=this.get('outfit')?.equipId;
        this.equipment.slots={};
        for(const [slot,id] of Object.entries(this.economy.equipped))this.equipment.equip(slot as Slot,this.economy.ownedItem(id));
        this.equipment.equip('bloodstone',this.economy.stoneItem);
        if(this.get('weapon')?.equipId!==oldWeapon)this.game.setWeapon(this.get('weapon').equipId);
        if(this.get('outfit')?.equipId!==oldOutfit)this.game.setOutfit(this.get('outfit').equipId);
        this.sync();
    }
    destroy(){this.economyCleanup?.();this.listeners.clear();}
}

export class CombatSettingsStore {
    readonly enabled:Record<SkillId,boolean>={kaitian:true,zhuri:true,liehuo:true,gongsha:true,cisha:true};
    readonly counts:SpawnCounts={...DEFAULT_COUNTS};
    private listeners=new Set<()=>void>();
    constructor(private game:any){
        const trial=game.battle.attributeProfile==='classic';
        if(trial)for(const id of Object.keys(this.enabled))this.enabled[id]=false;
        const settings=readProject(trial?'attributeTrial.combat':'combat',{});
        for(const id of Object.keys(this.enabled))if(typeof settings.enabled?.[id]==='boolean')this.enabled[id]=settings.enabled[id];
        for(const id of ACTIVE_IDS)for(const key of ['cooldownMs','multiplier'] as const){
            const n=settings.skills?.[id]?.[key];
            if(Number.isFinite(n)&&n>0&&n<=(key==='cooldownMs'?300000:1000000))ACTIVE_SKILLS[id][key]=n;
        }
        for(const kind of Object.keys(this.counts))if(Number.isInteger(settings.counts?.[kind]))this.counts[kind]=Math.max(0,Math.min(20,settings.counts[kind]));
        this.sync();
    }
    setEnabled(id:SkillId,value:boolean){if(!(id in this.enabled))return;this.enabled[id]=value;this.sync();}
    setSkill(id:typeof ACTIVE_IDS[number],key:'cooldownMs'|'multiplier',displayValue:number){
        if(!ACTIVE_IDS.includes(id)||!['cooldownMs','multiplier'].includes(key))return false;
        const scale=key==='cooldownMs'?1000:10000,max=key==='cooldownMs'?300:100;
        if(!Number.isFinite(displayValue)||displayValue<=0||displayValue>max)return false;
        ACTIVE_SKILLS[id][key]=displayValue*scale;this.sync();return true;
    }
    sync(){
        for(const id of ACTIVE_IDS)this.game.battle.enabled[id]=this.enabled[id];
        this.game.battle.gongshaEnabled=this.enabled.gongsha;this.game.battle.cishaEnabled=this.enabled.cisha;
        this.game.battle.economyPreferences={...this.enabled};this.game.battle.refreshEconomy?.();
        saveProject(this.game.battle.attributeProfile==='classic'?'attributeTrial.combat':'combat',{enabled:this.enabled,skills:ACTIVE_SKILLS,counts:this.counts});
        for(const fn of this.listeners)fn();
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
    destroy(){this.listeners.clear();}
}

/** Nested menus never resume a battle still owned by another pause reason. */
export class PauseController {
    private owners=new Set<string>();private baseline=false;
    constructor(private game:any){}
    get active(){return this.owners.size>0;}
    set(owner:string,paused:boolean){
        if(paused){if(!this.owners.size)this.baseline=!!this.game.paused;this.owners.add(owner);}
        else {if(!this.owners.delete(owner))return;}
        this.refresh();
    }
    refresh(){
        const paused=this.active||this.baseline;
        this.game.paused=paused;this.game.keys.clear();this.game.resetPointer();this.game.battle.setInput(0,0);this.game.accumulator=0;
        for(const actor of this.game.actors.values())actor.skeleton.paused=paused;
    }
    destroy(){this.owners.clear();this.refresh();}
}

export type PopupPage='character'|'equipment'|'skills'|'backpack'|'shop';
/** The root page and its topmost detail form the minimal navigation stack. */
export class PopupState {
    page:PopupPage|null=null;detail:{itemId:string;slot?:Slot}|null=null;revision=0;
    get depth(){return (this.page?1:0)+(this.detail?1:0);}
    open(page:PopupPage){this.page=page;this.detail=null;return ++this.revision;}
    showDetail(itemId:string,slot?:Slot){if(this.page==='equipment')this.detail={itemId,slot};}
    back(){if(this.detail)this.detail=null;else{this.page=null;++this.revision;}}
    close(){this.detail=null;this.page=null;++this.revision;}
    current(revision:number){return this.page!==null&&revision===this.revision;}
}
