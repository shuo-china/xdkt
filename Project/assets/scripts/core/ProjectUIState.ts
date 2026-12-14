import { canWearEquipment, Equipment, requireEquipmentLevel, Slot } from './Equipment';
import { ACTIVE_SKILLS } from './SkillConfig';
import { DEFAULT_COUNTS, SpawnCounts } from './ArenaMap';
import { AttributeBonus } from './CharacterAttributes';
import { EconomyStore, WAREHOUSE_CAPACITY } from './EconomyStore';
import { PLAYER_SAVE_KEY, PLAYER_SAVE_BACKUP, PLAYER_SAVE_BEFORE_UPGRADE, PlayerSaveError, PlayerSaveStorage, SaveStorage } from './PlayerSaveStorage';

export type ItemKind = 'weapon' | 'outfit' | 'bracelet' | 'ring' | 'necklace' | 'bloodstone';
export interface EquipmentItem {
    catalogId?:string;economyItem?:boolean;locked?:boolean;stored?:boolean;weaponLuck?:number;detail?:any;
    id:string; name:string; kind:ItemKind; equipId:string; texture:string;
    width:number; height:number; displayRotation:number; displayOffset?:[number,number];
    iconCanvasSize?:number; dropIconScale?:number;
    rank:number; tier:string; legacyAffixTier?:string; attack:[number,number]|null;
    requiredLevel?:number;
    attributes?:AttributeBonus;
}
export const EQUIPMENT_SLOTS:Slot[]=['weapon','outfit','necklace','braceletLeft','braceletRight','ringLeft','ringRight','bloodstone'];
export const ACTIVE_IDS=['kaitian','zhuri','liehuo'] as const;
export type SkillId='gongsha'|'cisha'|typeof ACTIVE_IDS[number];
export const SKILL_NAMES:Record<SkillId,string>={gongsha:'攻杀',cisha:'刺杀',kaitian:'开天',zhuri:'逐日',liehuo:'烈火'};
let browserStorage:Storage;
let storageMode:'localStorage'|'sessionStorage'|'memory'='memory';

export function projectStorage(publicPlayer=false):Storage {
    if(typeof window==='undefined')return localStorage;
    if(browserStorage)return browserStorage;
    for(const mode of ['localStorage','sessionStorage'] as const){
        try{
            const storage=window[mode];
            const probe='project.storage-probe-'+Math.random().toString(36).slice(2);
            try{
                storage.setItem(probe,'1');
                storage.removeItem(probe);
            }catch{
                // Preserve access and write errors for an existing save when its storage is full.
                const hasSave=publicPlayer
                    ? [PLAYER_SAVE_KEY,PLAYER_SAVE_BACKUP,PLAYER_SAVE_BEFORE_UPGRADE,'project.economy.v1',
                        'project.taptap.v1.last-account'].some(key=>storage.getItem(key)!==null)
                    : Array.from({length:storage.length},(_,index)=>storage.key(index)).some(key=>key?.startsWith('project.'));
                if(!hasSave)continue;
            }
            storageMode=mode;
            return browserStorage=storage;
        }catch{/* The WebView can deny access to the storage object itself. */}
    }
    const saved=new Map<string,string>();
    return browserStorage={
        get length(){return saved.size;},
        key:index=>Array.from(saved.keys())[index]??null,
        getItem:key=>saved.get(key)??null,
        setItem:(key,value)=>{saved.set(key,value);},
        removeItem:key=>{saved.delete(key);},
        clear:()=>saved.clear(),
    };
}

export function projectStorageMode(){projectStorage();return storageMode;}
export function readProject(key:string,fallback:any,storage?:SaveStorage){
    try{
        const raw=(storage||projectStorage()).getItem('project.'+key);
        return raw===null?fallback:JSON.parse(raw)||fallback;
    }catch(error){
        if(error instanceof PlayerSaveError)throw error;
        if(storage instanceof PlayerSaveStorage)throw new PlayerSaveError('角色设置无法读取，原进度已保留。');
        return fallback;
    }
}
export function saveProject(key:string,value:any,storage?:SaveStorage){
    try{(storage||projectStorage()).setItem('project.'+key,JSON.stringify(value));}
    catch(error){if(storage instanceof PlayerSaveStorage)throw error;}
}

export function restoredEquipmentItem(slot:Slot,savedId:string|null|undefined,choices:readonly EquipmentItem[],characterLevel:number){
    const kind=slot.replace(/Left|Right/,'');
    const saved=choices.find(item=>item.id===savedId&&item.kind===kind);
    if(saved&&canWearEquipment(saved,characterLevel))return saved;
    if(slot==='bloodstone'||(savedId!==null&&(slot==='weapon'||slot==='outfit')))
        return choices.find(item=>item.kind===kind&&canWearEquipment(item,characterLevel));
}

/** Single equipment owner for both the game-facing UI and developer controls. */
export class EquipmentStore {
    readonly equipment=new Equipment();
    private listeners=new Set<()=>void>();
    private economyCleanup:(()=>void)|null=null;
    constructor(readonly items:EquipmentItem[],private game:any,readonly recoveryStones:EquipmentItem[]=[],readonly economy?:EconomyStore){
        if(economy){this.syncFromEconomy();this.economyCleanup=economy.subscribe(()=>this.syncFromEconomy());return;}
        const saved=readProject(this.storageKey,{});
        for(const slot of EQUIPMENT_SLOTS){
            const choices=slot==='bloodstone'?recoveryStones:items;
            const item=restoredEquipmentItem(slot,saved[slot],choices,this.characterLevel);
            if(slot==='bloodstone'&&!item)continue;
            this.equipment.equip(slot,item);
            if(slot==='weapon'||slot==='outfit')this.applyAppearance(slot,item);
        }
        this.sync();
    }
    get(slot:Slot):EquipmentItem{return this.equipment.slots[slot];}
    get characterLevel():number{return this.economy?.characterLevel??this.game.battle.progression?.level??1;}
    private get storageKey(){return this.game.battle.attributeProfile==='classic'?'attributeTrial.equipment':'equipment';}
    get ownedItems(){return this.economy?this.economy.ownedItems:this.items;}
    get warehouseItems(){return this.economy?this.economy.warehouseItems:[];}
    get warehouseCount(){return this.economy?this.economy.warehouseCount:0;}
    get warehouseCapacity(){return this.economy?this.economy.warehouseCapacity:WAREHOUSE_CAPACITY;}
    depositToWarehouse(id:string):void|Promise<void>{
        if(!this.economy)throw new Error('当前模式不支持仓库');
        if(this.economy.isServerAuthoritative){
            return this.economy.performOnlineAction('warehouse_deposit',{instanceId:id}).then(()=>{});
        }
        this.economy.depositToWarehouse(id);
    }
    withdrawFromWarehouse(id:string):void|Promise<void>{
        if(!this.economy)throw new Error('当前模式不支持仓库');
        if(this.economy.isServerAuthoritative){
            return this.economy.performOnlineAction('warehouse_withdraw',{instanceId:id}).then(()=>{});
        }
        this.economy.withdrawFromWarehouse(id);
    }
    sortWarehouse():void|Promise<void>{
        if(!this.economy)throw new Error('当前模式不支持仓库');
        if(this.economy.isServerAuthoritative){
            return this.economy.performOnlineAction('warehouse_sort').then(()=>{});
        }
        this.economy.sortWarehouse();
    }
    findItem(id:string){return this.economy?.ownedItem(id)||(this.economy?.stoneItem.id===id?this.economy.stoneItem:null)||this.items.find(i=>i.id===id)||this.recoveryStones.find(i=>i.id===id);}
    equippedSlots(id:string){return EQUIPMENT_SLOTS.filter(s=>this.get(s)?.id===id);}
    /** Developer appearance selection; gameplay upgrade rules are deliberately not assigned yet. */
    setRecoveryStone(id:string){
        if(this.economy)throw new Error('请通过魔血石升级提升等级');
        const item=this.recoveryStones.find(i=>i.id===id&&i.kind==='bloodstone');
        if(!item)throw new Error('回血石不存在');
        this.equipment.equip('bloodstone',item);this.sync();
    }
    private equipRevision=new Map<Slot,number>();
    private appearanceId(slot:'weapon'|'outfit',item:EquipmentItem){
        return item?.equipId??(slot==='weapon'?'':this.game.defaultOutfitId||this.items.find(choice=>choice.kind==='outfit')?.equipId);
    }
    private applyAppearance(slot:'weapon'|'outfit',item:EquipmentItem){
        const id=this.appearanceId(slot,item);
        return slot==='weapon'?this.game.setWeapon(id):!id||this.game.setOutfit(id,!!item);
    }
    equip(slot:Slot,id:string|null){
        const revision=(this.equipRevision.get(slot)||0)+1;this.equipRevision.set(slot,revision);
        const item=id?this.findItem(id):null;
        const appearance=(slot==='weapon'||slot==='outfit')&&(!id||item)?this.appearanceId(slot,item):null;
        if(appearance&&(slot==='weapon'||slot==='outfit')&&this.game.appearanceLoaded&&!this.game.appearanceLoaded(slot,appearance)){
            if(item)requireEquipmentLevel(item,this.characterLevel);
            return this.game.prepareAppearance(slot,appearance).then(()=>{
                if(this.equipRevision.get(slot)!==revision)return false;
                const committed=this.commitEquip(slot,id);
                return committed instanceof Promise?committed.then(()=>true):true;
            });
        }
        const committed=this.commitEquip(slot,id);
        return committed instanceof Promise?committed.then(()=>true):true;
    }
    private commitEquip(slot:Slot,id:string|null):void|Promise<void>{
        if(this.economy){
            if(this.economy.isServerAuthoritative){
                return this.economy.performOnlineAction('equip',{slot,instanceId:id}).then(()=>{});
            }
            this.economy.equip(slot,id);return;
        }
        if(!EQUIPMENT_SLOTS.includes(slot))throw new Error('无效装备槽');
        if(slot==='bloodstone')throw new Error('回血石固定佩戴，不可卸下或替换');
        const item=id?this.items.find(i=>i.id===id):undefined;
        if(id&&!item)throw new Error('装备不存在');
        if(item&&item.kind!==slot.replace(/Left|Right/,''))throw new Error('装备类型不匹配');
        if(item)requireEquipmentLevel(item,this.characterLevel);
        if((slot==='weapon'||slot==='outfit')&&!this.applyAppearance(slot,item))throw new Error('装备外观资源未就绪');
        this.equipment.equip(slot,item);this.sync();
    }
    sync(){
        const battle=this.game.battle;
        if(battle.applyEquipment)battle.applyEquipment(Object.values(this.equipment.slots));
        else {const attributes=this.equipment.resolve(battle.attributeProfile||'legacy',battle.progression?.level||1);
            if(battle.applyAttributes)battle.applyAttributes(attributes);else battle.attackRange=attributes.attackRange;}
        if(!this.economy)saveProject(this.storageKey,Object.fromEntries(EQUIPMENT_SLOTS.map(s=>[s,this.get(s)?.id??(s==='weapon'||s==='outfit'?null:undefined)])));
        for(const fn of this.listeners)fn();
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
    private syncFromEconomy(){
        const oldWeapon=this.get('weapon')?.equipId,oldOutfit=this.get('outfit')?.equipId;
        this.equipment.slots={};
        for(const [slot,id] of Object.entries(this.economy.equipped))this.equipment.equip(slot as Slot,this.economy.ownedItem(id));
        this.equipment.equip('bloodstone',this.economy.stoneItem);
        if(this.get('weapon')?.equipId!==oldWeapon)this.applyAppearance('weapon',this.get('weapon'));
        if(this.get('outfit')?.equipId!==oldOutfit)this.applyAppearance('outfit',this.get('outfit'));
        this.sync();
    }
    destroy(){this.equipRevision.clear();this.economyCleanup?.();this.listeners.clear();}
}

export class CombatSettingsStore {
    readonly enabled:Record<SkillId,boolean>={kaitian:true,zhuri:true,liehuo:true,gongsha:true,cisha:true};
    readonly counts:SpawnCounts={...DEFAULT_COUNTS};
    private listeners=new Set<()=>void>();
    constructor(private game:any,private readonly storage:SaveStorage=projectStorage()){
        const trial=game.battle.attributeProfile==='classic';
        if(trial)for(const id of Object.keys(this.enabled))this.enabled[id]=false;
        const settings=readProject(trial?'attributeTrial.combat':'combat',{},this.storage);
        for(const id of Object.keys(this.enabled))if(typeof settings.enabled?.[id]==='boolean')this.enabled[id]=settings.enabled[id];
        // The retired build wrote false on every launch, even for learned skills.
        if(!trial&&!settings.cishaRestored)this.enabled.cisha=true;
        // Never allow client storage to tamper with ACTIVE_SKILLS cooldowns/multipliers in economy mode.
        if(!game.economy){
            for(const id of ACTIVE_IDS)for(const key of ['cooldownMs','multiplier'] as const){
                const n=settings.skills?.[id]?.[key];
                if(Number.isFinite(n)&&n>0&&n<=(key==='cooldownMs'?300000:1000000))ACTIVE_SKILLS[id][key]=n;
            }
        }
        for(const kind of Object.keys(this.counts))if(Number.isInteger(settings.counts?.[kind]))this.counts[kind]=Math.max(0,Math.min(20,settings.counts[kind]));
        this.sync();
    }
    setEnabled(id:SkillId,value:boolean){if(!(id in this.enabled))return;this.enabled[id]=value;this.sync();}
    setSkill(id:typeof ACTIVE_IDS[number],key:'cooldownMs'|'multiplier',displayValue:number){
        if(this.game.economy)return false;
        if(!ACTIVE_IDS.includes(id)||!['cooldownMs','multiplier'].includes(key))return false;
        const scale=key==='cooldownMs'?1000:10000,max=key==='cooldownMs'?300:100;
        if(!Number.isFinite(displayValue)||displayValue<=0||displayValue>max)return false;
        ACTIVE_SKILLS[id][key]=displayValue*scale;this.sync();return true;
    }
    sync(){
        for(const id of ACTIVE_IDS)this.game.battle.enabled[id]=this.enabled[id];
        this.game.battle.gongshaEnabled=this.enabled.gongsha;this.game.battle.cishaEnabled=this.enabled.cisha;
        this.game.battle.economyPreferences={...this.enabled};this.game.battle.refreshEconomy?.();
        saveProject(this.game.battle.attributeProfile==='classic'?'attributeTrial.combat':'combat',{enabled:this.enabled,skills:ACTIVE_SKILLS,counts:this.counts,cishaRestored:true},this.storage);
        for(const fn of this.listeners)fn();
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};}
    destroy(){this.listeners.clear();}
}

/** Modal input capture is independent of scene transitions and defeat. */
export class PauseController {
    private owners=new Set<string>();private baseline=false;
    private modals=new Set<string>();
    constructor(private game:any){}
    get active(){return this.owners.size>0;}
    get inputBlocked(){return this.active||this.modals.size>0;}
    setModal(owner:string,open:boolean){
        if(open)this.modals.add(owner);else this.modals.delete(owner);
    }
    set(owner:'map-switch'|'death-recovery'|'random-scroll-travel'|'online-halt'|'online-offline',paused:boolean){
        if(paused){if(!this.owners.size)this.baseline=!!this.game.paused;this.owners.add(owner);}
        else {if(!this.owners.delete(owner))return;}
        this.refresh();
    }
    refresh(){
        const paused=this.active||this.baseline;
        this.game.paused=paused;this.game.keys.clear();this.game.resetPointer();this.game.battle.setInput(0,0);this.game.accumulator=0;
        for(const actor of this.game.actors.values())actor.skeleton.paused=paused;
    }
    destroy(){this.modals.clear();this.owners.clear();this.refresh();}
}

export type PopupPage='character'|'equipment'|'skills'|'backpack'|'shop'|'recycle'|'bestiary'|'warehouse'|'warehouse-preview';
/** The root page and its topmost detail form the minimal navigation stack. */
export class PopupState {
    page:PopupPage|null=null;detail:{itemId:string;slot?:Slot}|null=null;revision=0;
    get depth(){return (this.page?1:0)+(this.detail?1:0);}
    open(page:PopupPage){this.page=page;this.detail=null;return ++this.revision;}
    showDetail(itemId:string,slot?:Slot){if(this.page==='equipment')this.detail={itemId,slot};}
    showShopDetail(itemId:string){if(this.page==='shop')this.detail={itemId};}
    back(){if(this.detail)this.detail=null;else{this.page=null;++this.revision;}}
    close(){this.detail=null;this.page=null;++this.revision;}
    current(revision:number){return this.page!==null&&revision===this.revision;}
}
