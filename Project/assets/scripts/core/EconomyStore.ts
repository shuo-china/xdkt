import { PARALYSIS_RING_ID } from './ParalysisRing';
import { AutoRecycleSettings, RECYCLE_TIERS, defaultAutoRecycleSettings, validAutoRecycleSettings } from './EquipmentRecycleModel';
import { MONSTER_TEMPLATES, monsterTemplateForMap } from './MonsterTemplates';
import { getSpawnRule, MAP_MONSTER_SPAWNS, resolveMonsterRespawnMs, tombBossRespawnMs } from './MapMonsterSpawns';
import { LEGACY_MONSTER_ECONOMY } from './MonsterRewards';
import { BOSS_HOME_ID, BOSS_HOME_KINDS, bossHomeSpawnIds, isHomeBoss } from './BossHome';
import { BestiaryProgress, bestiaryRewardBps, validBestiary } from './MonsterBestiary';
import { createMonsterLoot, MonsterLootContent, MonsterLootTable, dropChance } from './MonsterLootTables';
import { baseItemAttributes } from './CharacterAttributes';
import { EXPERIENCE_CURVE, grantWalletExperience, restoredWalletExperience, WalletExperience, WarriorProgression, wholeWalletExperience } from './WarriorProgression';
import { enhancementTerms, validateEnhancementRules } from './EquipmentEnhancementRules';
import { payableCurrency, payableQuote } from './CurrencyFormat';
import { rollWeaponLuck, WEAPON_LUCK_COST, WEAPON_LUCK_MAX, weaponLuckLevel } from './WeaponLuckRules';
import { EquipmentDropBonus, hasEquipmentInstanceBonus, projectDropAttributes, savedEquipmentAffixes, validDropBonus } from './EquipmentDropAttributes';
import { DropAffix, EquipmentAffix, WeaponAffix, rollSharedDropAffixes, validFieldDropAffixes, validSharedDropAffixes, validDropAffixes, validEquipmentAffixes, rollWeaponAffixes, validWeaponAffixes } from './WeaponAffixes';
import type { EquipmentItem, SkillId } from './ProjectUIState';
import { canWearEquipment, requireEquipmentLevel } from './Equipment';
import type { Slot } from './Equipment';
import { type RecycleMode, EquipmentMarket } from './EquipmentMarket';
import { PlayerSaveError, PlayerSaveStorage } from './PlayerSaveStorage';
import type { Point } from './Battle';
export { shopEquipmentEligible, compareShopEquipment } from './EquipmentMarket';

export const ECONOMY_KEY='project.economy.v1';
export const QA_ECONOMY_KEY='project.qa.economy.v1';
export const WAREHOUSE_CAPACITY=60;
export const MULTIPLAYER_DROP_BONUS_BPS=5000;
export const MULTIPLAYER_EXPERIENCE_BONUS_BPS=2000;
export const MULTIPLAYER_CURRENCY_MULTIPLIER=1.5;
const SKILLS:SkillId[]=['gongsha','cisha','liehuo','kaitian','zhuri'];
const SLOTS:Slot[]=['weapon','outfit','necklace','braceletLeft','braceletRight','ringLeft','ringRight'];
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const integer=(n:any)=>Number.isSafeInteger(n)&&n>=0;
// Older boss receipts saved the deadline without recording the interval used to set it.
const LEGACY_BOSS_MINUTES:Record<string,number>={
    squareForest:10, centipedeCave:10, lostDesert:10,
    womaForestTemple:30, womaTemple:45, demonDragonWasteland:90,scorchingCanyon:20,
};
const RETIRED_THUNDER:Readonly<Record<string,string>>={
    'bracelet-strengthened-thunder-wristguard-8x-20261030':'bracelet-thunder-wristguard-8x-20261030',
    'ring-strengthened-thunder-war-ring-8x-20261030':'ring-thunder-war-ring-8x-20261030',
    'necklace-enhanced-thunder-necklace-8x-20261103':'necklace-thunder-necklace-8x-20261103',
};
export interface Money {gold:number;yuanbao:number}
export const ROLE_RENAME_COST=1000;
export const REVIVAL_COST=65;
export const RANDOM_SCROLL_COST=30;
export const randomScrollPurchaseGold=(quantity:number)=>payableCurrency(quantity*RANDOM_SCROLL_COST);
export function affordableRandomScrollQuantity(gold:number){
    // At >=10,000, raw prices in the same thousand bucket have the same payable total.
    const budget=gold<10000?gold:Math.min(Number.MAX_SAFE_INTEGER,payableCurrency(gold)+999);
    return Math.floor(budget/RANDOM_SCROLL_COST);
}
export interface EquipmentInstance {
    instanceId:string;catalogId:string;enhancement:number;locked:boolean;
    /** Format 1 starter-grant marker, retained for compatibility with earlier readers. */
    protected:boolean;
    invested:Money;credit:Money;shopPurchased?:boolean;naturalBonus?:EquipmentDropBonus;
    /** An empty array is a completed zero-line roll. Older weapon instances have no field. */
    weaponAffixes?:WeaponAffix[];
    equipmentAffixes?:EquipmentAffix[];
    /** Store new rolls separately so an earlier client still accepts and preserves the saved item. */
    dropAffixesV2?:DropAffix[];
    dropAffixesV3?:DropAffix[];
    /** R7 stores actual monster damage independently of attack speed. */
    dropAffixesV4?:DropAffix[];
    dropAffixesV5?:DropAffix[];
    weaponLuck?:number;
    stored?:true;
    storedOrder?:number;
}
interface SpawnReceipt {
    generation:number;availableAt:number;respawnMs?:number;deathPosition?:Readonly<Point>;
}
export interface EconomySave extends Money, WalletExperience {
    bestiary?:BestiaryProgress;
    autoRecycle?:AutoRecycleSettings;
    /** Legacy fields kept readable for existing characters. */
    activePlayMs?:number;
    legacyLevel80?:true;
    /** First-drop marker from older saves. */
    receivedDragon?:true;
    /** Kept readable for saves created before weapon enhancement was opened. */
    legacyWeapon10?:true;
    pendingDefeat?:true;
    pkPoints?:number;
    randomScrolls?:number;
    redeemedGiftCodes?:string[];
    version:1;skillRulesVersion?:2;ownerEquipmentReset20261116?:true;revision:number;nextId:number;rng:number;enhancementRng?:number;weaponLuckRng?:number;dropBonusRng?:number;vip:number;stone:number;
    skills:Record<SkillId,number>;instances:EquipmentInstance[];equipped:Partial<Record<Slot,string>>;
    spawns:Record<string,SpawnReceipt>;
    /** Ignored legacy daily-limit fields remain readable in existing saves. */
    bossDay?:string;bossCount?:number;lastClock:number;
    /** Device time sampled at lastClock when restoring a character on a slower clock. */
    spawnClockWall?:number;
    weaponAffixRng?:number;
}
export interface EconomyStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}
export interface RewardReceipt extends Money {
    items:string[];experience:number;boss:boolean;respawnMs:number;eventId:string;
    autoRecycled?:Money & {items:string[]};
}
export interface EconomyDeltaPatch {
    baseRevision:number;
    revision:number;
    gold:number;
    yuanbao:number;
    experienceMilli:number;
    experienceBase?:number;
    experienceCurve?:EconomySave['experienceCurve'];
    nextId:number;
    lastClock:number;
    vip?:number;
    stone?:number;
    skillsPatch?:Partial<Record<SkillId,number>>;
    randomScrolls?:number;
    redeemedGiftCodes?:string[];
    autoRecycle?:AutoRecycleSettings;
    equipped?:Partial<Record<Slot,string>>;
    pendingDefeat?:boolean;
    pkPoints?:number;
    receivedDragon?:boolean;
    removedInstanceIds?:string[];
    updatedInstances?:EquipmentInstance[];
    appendInstances?:EquipmentInstance[];
    spawnsPatch?:Record<string,SpawnReceipt>;
    bestiaryPatch?:BestiaryProgress;
}
export function buildEconomyDeltaPatch(beforeRaw:EconomySave,afterRaw:EconomySave):EconomyDeltaPatch{
    const before=sanitizeEconomySaveForClient(beforeRaw);
    const after=sanitizeEconomySaveForClient(afterRaw);
    const patch:EconomyDeltaPatch={
        baseRevision:before.revision,
        revision:after.revision,
        gold:after.gold,
        yuanbao:after.yuanbao,
        experienceMilli:after.experienceMilli,
        ...(after.experienceBase!==undefined?{experienceBase:after.experienceBase}:{}),
        ...(after.experienceCurve!==undefined?{experienceCurve:after.experienceCurve}:{}),
        nextId:after.nextId,
        lastClock:after.lastClock,
    };
    if(before.vip!==after.vip)patch.vip=after.vip;
    if(before.stone!==after.stone)patch.stone=after.stone;
    const skillsPatch:Partial<Record<SkillId,number>>={};
    let hasSkillDiff=false;
    for(const id of SKILLS){
        if(before.skills?.[id]!==after.skills?.[id]){
            skillsPatch[id]=after.skills[id];
            hasSkillDiff=true;
        }
    }
    if(hasSkillDiff)patch.skillsPatch=skillsPatch;
    if((before.randomScrolls??0)!==(after.randomScrolls??0)){
        patch.randomScrolls=after.randomScrolls??0;
    }
    if(JSON.stringify(before.redeemedGiftCodes??[])!==JSON.stringify(after.redeemedGiftCodes??[])){
        patch.redeemedGiftCodes=clone(after.redeemedGiftCodes??[]);
    }
    if(JSON.stringify(before.autoRecycle??null)!==JSON.stringify(after.autoRecycle??null)&&after.autoRecycle){
        patch.autoRecycle=clone(after.autoRecycle);
    }
    if(JSON.stringify(before.equipped)!==JSON.stringify(after.equipped)){
        patch.equipped=clone(after.equipped);
    }
    if(Boolean(before.pendingDefeat)!==Boolean(after.pendingDefeat)){
        patch.pendingDefeat=Boolean(after.pendingDefeat);
    }
    if((before.pkPoints??0)!==(after.pkPoints??0)){
        patch.pkPoints=after.pkPoints??0;
    }
    if(!before.receivedDragon&&after.receivedDragon){
        patch.receivedDragon=true;
    }
    const beforeById=new Map(before.instances.map(i=>[i.instanceId,i]));
    const afterById=new Map(after.instances.map(i=>[i.instanceId,i]));
    const removed:string[]=[];
    for(const id of beforeById.keys()){
        if(!afterById.has(id))removed.push(id);
    }
    if(removed.length>0)patch.removedInstanceIds=removed;
    const added:EquipmentInstance[]=[];
    const updated:EquipmentInstance[]=[];
    for(const item of after.instances){
        const prev=beforeById.get(item.instanceId);
        if(!prev){
            added.push(item);
        }else if(JSON.stringify(prev)!==JSON.stringify(item)){
            updated.push(item);
        }
    }
    if(added.length>0)patch.appendInstances=clone(added);
    if(updated.length>0)patch.updatedInstances=clone(updated);
    const spawnsPatch:Record<string,SpawnReceipt>={};
    let hasSpawnDiff=false;
    for(const [k,v] of Object.entries(after.spawns||{})){
        const prev=before.spawns?.[k];
        if(!prev||prev.generation!==v.generation||prev.availableAt!==v.availableAt){
            spawnsPatch[k]=clone(v);
            hasSpawnDiff=true;
        }
    }
    if(hasSpawnDiff)patch.spawnsPatch=spawnsPatch;
    if(after.bestiary){
        const bestiaryPatch:BestiaryProgress={};
        let hasBestiaryDiff=false;
        for(const [k,v] of Object.entries(after.bestiary)){
            if(before.bestiary?.[k]!==v){
                bestiaryPatch[k]=v;
                hasBestiaryDiff=true;
            }
        }
        if(hasBestiaryDiff)patch.bestiaryPatch=bestiaryPatch;
    }
    return patch;
}
/** True when a delta only touches fields understood by legacy v1 clients (kill/defeat/travel/buy/bestiary). */
export function isDeltaV1Compatible(delta:EconomyDeltaPatch):boolean{
    return (
        delta.vip===undefined&&
        delta.stone===undefined&&
        delta.skillsPatch===undefined&&
        delta.randomScrolls===undefined&&
        delta.redeemedGiftCodes===undefined&&
        delta.autoRecycle===undefined&&
        delta.equipped===undefined&&
        delta.removedInstanceIds===undefined&&
        delta.updatedInstances===undefined&&
        delta.pkPoints===undefined
    );
}
export type OnlineRoleActionHandler = (action:string,payload?:Record<string,unknown>)=>Promise<any>;

export function sanitizeEconomySaveForClient(save:EconomySave):EconomySave {
    const clean=clone(save);
    clean.rng=1;
    delete clean.enhancementRng;
    delete clean.weaponLuckRng;
    delete clean.dropBonusRng;
    delete clean.weaponAffixRng;
    return clean;
}

/** Local-character transactions persist currency, instances, progression and spawn receipts together. */
export class EconomyStore {
    private lastWall:number;
    private rollbackClock:{logical:number;steady:number}|null=null;
    private clockNeedsCheckpoint=false;
    private readonly market:EquipmentMarket;
    private readonly eligibleDropGroups:Record<string,string[]> = {};
    private readonly itemRolls=new Map<MonsterLootTable,Map<string,number>>();
    private readonly claimedMultiplayerKills=new Set<string>();
    private state:EconomySave;private raw:string|null;private listeners=new Set<()=>void>();
    private externalRandom:(()=>number)|null=null;
    private onlineActionHandler:OnlineRoleActionHandler|null=null;
    constructor(readonly config:any,readonly catalog:EquipmentItem[],readonly stones:EquipmentItem[],
        private storage:EconomyStorage,legacyEquipment:any={},readonly key=ECONOMY_KEY,private clock=()=>Date.now(),readonly monsterLoot:MonsterLootContent=createMonsterLoot(catalog,true),
        private steadyClock=()=>performance.now()){
        this.lastWall=this.clock();
        this.market=new EquipmentMarket(catalog,config.recycle);
        this.validateConfig();this.raw=storage.getItem(key);
        if(this.raw!==null){
            try{
                this.state=JSON.parse(this.raw);
                // R9 through R11 already use current item tiers; newer curves only migrate XP.
                if(this.state.experienceCurve!==EXPERIENCE_CURVE&&this.state.experienceCurve!=='R9'&&this.state.experienceCurve!=='R10'&&this.state.experienceCurve!=='R11'&&this.state.experienceCurve!=='R12'&&this.state.experienceCurve!=='R13'&&this.state.experienceCurve!=='R14'){
                    for(const item of this.state.instances){
                        const replacement=RETIRED_THUNDER[item.catalogId];
                        if(replacement)item.catalogId=replacement;
                    }
                    const settings=this.state.autoRecycle;
                    if(settings){
                        const selected:readonly string[]=settings.tiers;
                        const oldTiers=['入门','成长','进阶','名器','王者','天龙'];
                        if(!Array.isArray(selected)||new Set(selected).size!==selected.length||selected.some(t=>!oldTiers.includes(t)))
                            throw new Error('Invalid legacy auto recycle settings');
                        // Only select a new tier when every member was covered by the old setting.
                        settings.tiers=RECYCLE_TIERS.filter(tier=>this.catalog.filter(i=>i.tier===tier)
                            .every(i=>selected.includes(i.legacyAffixTier??i.tier)));
                    }
                }
                this.validateSave(this.state);
            }catch{
                if(storage instanceof PlayerSaveStorage)throw new PlayerSaveError('角色存档无法读取，原进度已保留。');
                throw new Error('经济存档无法读取，已保留原存档；请恢复备份后重试');
            }
            const savedWall=this.state.spawnClockWall??this.state.lastClock;
            const clockRolledBack=this.lastWall<savedWall;
            const logicalAtOpen=this.state.lastClock+Math.max(0,this.lastWall-savedWall);
            if(logicalAtOpen>this.lastWall)this.rollbackClock={logical:logicalAtOpen,steady:this.steadyClock()};
            const migrateExperience=this.state.experienceCurve!==EXPERIENCE_CURVE;
            const retiredEnhancements=new Set(this.state.instances
                .filter(item=>item.enhancement>0&&this.market.items.get(item.catalogId).kind!=='weapon')
                .map(item=>item.instanceId));
            if((migrateExperience||retiredEnhancements.size)&&storage instanceof PlayerSaveStorage)
                storage.beginContentMigration();
            const newExperience=restoredWalletExperience(this.state);
            const restoredProgress=new WarriorProgression();restoredProgress.setTotal(wholeWalletExperience(newExperience));
            const characterLevel=restoredProgress.level;
            const underLevelSlots=SLOTS.filter(slot=>{
                const id=this.state.equipped[slot];
                return id&&!canWearEquipment(this.market.items.get(this.instance(id).catalogId),characterLevel);
            });
            const bossTimers=this.retimedBossSpawns();
            const historical:BestiaryProgress={};
            if(!this.state.bestiary)for(const [key,receipt] of Object.entries(this.state.spawns)){
                const [map,id]=key.split('|');
                // An old anchor can have a different boss today. Recover only unambiguous kills.
                const rows=MAP_MONSTER_SPAWNS[map];
                if(receipt.generation>0 && rows?.some(row=>row.monsterId===id) && bestiaryRewardBps(id)
                    && !rows.some(row=>row.spawnId===key&&row.monsterId!==id))historical[id]='ready';
            }
            const needsAffixes=this.state.instances.some(i=>i.equipmentAffixes===undefined&&i.weaponAffixes===undefined&&this.market.items.get(i.catalogId).kind==='weapon');
            if(migrateExperience||retiredEnhancements.size||clockRolledBack||this.state.skillRulesVersion!==2||underLevelSlots.length||Object.keys(bossTimers).length||needsAffixes||Object.keys(historical).length)this.transaction(s=>{
                if(migrateExperience){delete s.experienceBase;Object.assign(s,newExperience,{experienceCurve:EXPERIENCE_CURVE});}
                for(const item of s.instances)if(retiredEnhancements.has(item.instanceId))item.enhancement=0;
                if(Object.keys(historical).length)s.bestiary=historical;
                if(s.skillRulesVersion!==2){
                    // Fold old ten-level saves into the next four-level milestone without losing skill effects.
                    for(const id of SKILLS)s.skills[id]=s.skills[id]===0?0:s.skills[id]===1?1:s.skills[id]<=4?2:s.skills[id]<=7?3:4;
                    s.skillRulesVersion=2;
                }
                for(const slot of underLevelSlots)delete s.equipped[slot];
                Object.assign(s.spawns,bossTimers);
                if(needsAffixes)for(const instance of s.instances)this.assignWeaponAffixes(s,instance);
            });
        }else{
            if(storage instanceof PlayerSaveStorage&&!storage.canCreateCharacter)
                throw new PlayerSaveError('角色进度缺失，原存档已保留。');
            const now=this.lastWall;
            this.state={version:1,skillRulesVersion:2,revision:0,nextId:1,rng:(now>>>0)||1,gold:config.initialGrant.gold,yuanbao:config.initialGrant.yuanbao,
                vip:config.initialGrant.vip??0,stone:1,skills:{gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0},instances:[],equipped:{},spawns:{},bestiary:{},
                experienceMilli:0,experienceCurve:EXPERIENCE_CURVE,lastClock:now};
            for(const slot of SLOTS){
                const kind=slot.replace(/Left|Right/,''),starterId=config.initialGrant.equipment?.[slot];
                const previousId=legacyEquipment?.[slot];
                const item=catalog.find(i=>i.id===(RETIRED_THUNDER[previousId]??previousId)&&i.kind===kind)
                    ||(starterId?catalog.find(i=>i.id===starterId&&i.kind===kind):
                        (slot==='weapon'||slot==='outfit')?catalog.find(i=>i.kind===kind):null);
                if(starterId&&!item)throw new Error('初始装备配置缺失');
                if(item){
                    const instance=this.addInstance(this.state,item.id);
                    if(canWearEquipment(item,1))this.state.equipped[slot]=instance.instanceId;
                }
            }
            this.validateSave(this.state);this.raw=JSON.stringify(this.state);storage.setItem(key,this.raw);
        }
    }
    private retimedBossSpawns():EconomySave['spawns']{
        const changes:EconomySave['spawns']={},now=this.now();
        const retime=(key:string,interval:number,legacyMs=0)=>{
            const saved=this.state.spawns[key];
            if(!saved||saved.availableAt<=now)return;
            const previous=saved.respawnMs??legacyMs;
            if(previous>0&&previous!==interval){
                const killedAt=saved.availableAt-previous;
                changes[key]={...saved,availableAt:Math.max(0,killedAt+interval),respawnMs:interval};
            }
        };
        for(const rows of Object.values(MAP_MONSTER_SPAWNS))for(const row of rows){
            if(MONSTER_TEMPLATES[row.monsterId]?.category==='boss')
                retime(row.spawnId,row.respawn.delayMs,LEGACY_BOSS_MINUTES[row.mapId]*60000);
        }
        for(const kind of BOSS_HOME_KINDS){
            const interval=tombBossRespawnMs(kind);
            for(const key of bossHomeSpawnIds(kind))retime(key,interval);
        }
        return changes;
    }
    /** Owner-requested one-time cleanup. Never repeats after new loot is earned. */
    resetOwnerEquipmentOnce(storageSnapshot:Record<string,string>){
        if(this.state.ownerEquipmentReset20261116)return false;
        if(this.storage.getItem(this.key)!==this.raw)throw new Error('存档已在另一窗口更新，请刷新后继续');
        const backupKey=this.key+'.backup-before-owner-equipment-reset-20261116-r'+this.state.revision;
        const payload=JSON.stringify({version:1,createdAt:Date.now(),storage:{...storageSnapshot,[this.key]:this.raw}});
        // Preserve any existing recovery point. A failed/partial backup must never permit deletion.
        const prior=this.storage.getItem(backupKey);
        if(prior===null)this.storage.setItem(backupKey,payload);
        const verified=this.storage.getItem(backupKey);
        if(verified!==(prior===null?payload:prior))throw new Error('存档备份校验失败，未清理装备');
        let saved:any;try{saved=JSON.parse(verified);}catch{throw new Error('存档备份不可读取，未清理装备');}
        if(saved?.storage?.[this.key]!==this.raw||Object.entries(storageSnapshot).some(([k,v])=>saved.storage[k]!==v))throw new Error('存档备份不完整或已过期，未清理装备');
        this.validateSave(JSON.parse(saved.storage[this.key]));
        return this.transaction(s=>{
            const kept:EquipmentInstance[]=[],equipped:Partial<Record<Slot,string>>={};
            for(const [slot,name] of [['weapon','木剑'],['outfit','布衣']] as const){
                const item=this.catalog.find(i=>i.kind===slot&&i.name===name);
                if(!item)throw new Error('初始装备目录缺失，未清理装备');
                const matching=s.instances.filter(i=>i.catalogId===item.id);
                const keep=matching.find(i=>i.instanceId===s.equipped[slot])||matching[0]||this.addInstance(s,item.id);
                kept.push(keep);equipped[slot]=keep.instanceId;
            }
            s.instances=kept;s.equipped=equipped;s.ownerEquipmentReset20261116=true;
            return true;
        });
    }
    private validateConfig(){
        const c=this.config;if(c.version!==1||c.skillLevelCap!==4||c.skills.length!==20||c.membership.length!==10||c.bloodstones.length!==8)throw new Error('经济配置版本不正确');
        for(const id of SKILLS)for(let level=1;level<=c.skillLevelCap;level++){
            const rows=c.skills.filter(r=>r.skillId===id&&r.toLevel===level);
            if(rows.length!==1||rows[0].fromLevel!==level-1)throw new Error('技能等级配置无效');
            if(id==='gongsha'||id==='cisha'){
                const chance=rows[0].triggerChanceBps;
                if(!integer(chance)||chance>10000)throw new Error('剑术触发概率无效');
            }
        }
        for(const section of ['skills','membership','bloodstones','recycle'])for(const row of c[section]){
            if(!integer(row.gold)||!integer(row.yuanbao))throw new Error('经济费用必须为非负整数');
        }
        for(const [code,reward] of Object.entries<Money>(c.giftCodes??{})){
            if(!code||code!==code.trim().toLowerCase()||!integer(reward?.gold)||!integer(reward?.yuanbao))
                throw new Error('礼包码奖励配置无效');
        }
        for(const row of c.skills)if(row.fromLevel===0&&(!integer(row.requiredCharacterLevel)||row.requiredCharacterLevel<1))throw new Error('技能学习等级配置无效');
        validateEnhancementRules(c.enhancement);
        for(const item of this.catalog){
            if(!integer(item.requiredLevel)||item.requiredLevel<1)throw new Error(item.name+'缺少有效的穿戴等级');
        }
        for(const row of [...LEGACY_MONSTER_ECONOMY.normalMonsterRewards,...LEGACY_MONSTER_ECONOMY.bosses])if(Math.abs(row.equipmentTierWeights.reduce((a:number,b:number)=>a+b,0)-100)>1e-7)throw new Error('掉落权重总和必须为100');
        for(const tier of c.tierOrder)if(!this.catalog.some(i=>i.tier===tier&&c.recycle.some(r=>r.itemId===i.id&&r.randomDropEligible)))throw new Error('掉落品级缺少装备');
        for(const template of Object.values(MONSTER_TEMPLATES))if(template.reward)this.validateMonsterReward(template.reward);
        for(const kind of BOSS_HOME_KINDS){
            const template=monsterTemplateForMap(BOSS_HOME_ID,kind);
            if(!template?.enabled || template.category!=='boss')throw new Error('Invalid BOSS home monster: '+kind);
            this.validateMonsterReward(template.reward);
        }
        for(const rows of Object.values(MAP_MONSTER_SPAWNS))for(const spawn of rows){
            const template=monsterTemplateForMap(spawn.mapId,spawn.monsterId);if(!template?.enabled||template.status!=='field')throw new Error('Invalid field monster');
            this.validateMonsterReward({...template.reward,...spawn.rewardOverride});
        }
        const tables=this.monsterLoot;
        if(!tables||!tables.groups||!tables.tables)throw new Error('Invalid monster loot tables');
        const allIds:string[]=Object.values(tables.groups).flat();
        if(allIds.length!==this.catalog.length||new Set(allIds).size!==allIds.length||this.catalog.some(i=>!allIds.includes(i.id)))throw new Error('Incomplete loot groups');
        for(const [name,group] of Object.entries(tables.groups)){
            const eligible=group.filter(id=>this.market.prices.get(id)?.randomDropEligible);
            if(!eligible.length)throw new Error('No eligible loot in group');
            this.eligibleDropGroups[name]=eligible;
        }
        for(const row of Object.values(tables.tables)){
            const weights=Object.entries(row.weights||{});
            const total=row.weightTotal??100;
            const validWeight=(n:number)=>Number.isFinite(n)&&n>=0;
            const matches=(a:number,b:number)=>Math.abs(a-b)<=1e-12*Math.max(1,Math.abs(b));
            if(!['perTier','perItem','singleWeighted'].includes(row.mode)||!['equipment','none'].includes(row.bonusScope)
                ||!validWeight(row.chanceBps)||row.chanceBps>10000
                ||!validWeight(total)||total===0||!weights.length||weights.some(([name,n])=>!tables.groups[name]||!validWeight(n)||(row.mode==='perTier'&&n>10000))
                ||!matches(weights.reduce((sum,[,n])=>sum+n,0),total))throw new Error('Invalid weighted loot table');
            if(row.itemBaseBps){
                if(row.mode!=='perItem'||!matches(total,row.chanceBps)
                    ||Object.entries(row.itemBaseBps).some(([id,n])=>!this.market.items.has(id)||!validWeight(n))
                    ||!matches(Object.values(row.itemBaseBps).reduce((a,b)=>a+b,0),total)
                    ||weights.some(([group,n])=>!matches(tables.groups[group].reduce((sum,id)=>sum+(row.itemBaseBps[id]??0),0),n)))
                    throw new Error('Invalid per-item loot probabilities');
                const rolls=new Map(Object.entries(row.itemBaseBps));
                for(const [group,weight] of weights){
                    const disabled=tables.groups[group].filter(id=>rolls.has(id)&&!this.market.prices.get(id).randomDropEligible);
                    if(!disabled.length)continue;
                    for(const id of disabled)rolls.delete(id);
                    const candidates=this.eligibleDropGroups[group].filter(id=>rolls.has(id));
                    const remaining=candidates.reduce((sum,id)=>sum+rolls.get(id),0);
                    if(remaining){
                        for(const id of candidates)rolls.set(id,weight*rolls.get(id)/remaining);
                    }else{
                        const eligible=this.eligibleDropGroups[group];
                        for(const id of eligible)rolls.set(id,weight/eligible.length);
                    }
                }
                this.itemRolls.set(row,rolls);
            }
            const lowerBand=row.lowerBand;
            if(lowerBand!==undefined && (!lowerBand || !Array.isArray(this.eligibleDropGroups[lowerBand.group])
                || Object.prototype.hasOwnProperty.call(row.weights,lowerBand.group)
                || !validWeight(lowerBand.chanceBps) || lowerBand.chanceBps===0 || lowerBand.chanceBps>10000)){
                throw new Error('Invalid lower band loot');
            }
            const ids=new Set<string>();if(!Array.isArray(row.independent))throw new Error('Invalid independent loot');
            for(const entry of row.independent){
                // Independent rates can have fractional basis points, just like tier rates.
                if(!entry.id||ids.has(entry.id)||!validWeight(entry.chanceBps)||entry.chanceBps>10000||!integer(entry.quantity)||entry.quantity<1||!['equipment','none'].includes(entry.bonusScope)||!this.catalog.some(i=>i.id===entry.catalogId&&c.recycle.some(r=>r.itemId===i.id&&r.randomDropEligible)))throw new Error('Invalid independent loot entry');
                ids.add(entry.id);
            }
        }
    }
    private validateMonsterReward(row:any){
        if(![row.experience,row.goldMin,row.goldMax,row.yuanbaoMin,row.yuanbaoMax].every(integer)||row.goldMin>row.goldMax||row.yuanbaoMin>row.yuanbaoMax||
            [row.goldChanceBps,row.yuanbaoChanceBps].some(rate=>rate!==undefined&&(!integer(rate)||rate>10000))||
            !this.monsterLoot?.tables[row.lootTableId])throw new Error('Invalid monster reward');
    }
    private validateSave(s:EconomySave){
        if(!s||s.version!==1||!integer(s.revision)||!integer(s.gold)||!integer(s.yuanbao)||!integer(s.nextId)||s.nextId<1
            ||!integer(s.vip)||s.vip>10||!integer(s.stone)||s.stone<1||s.stone>8||!integer(s.experienceMilli)
            ||!integer(s.rng)||s.rng>0xffffffff||!integer(s.lastClock)||!Array.isArray(s.instances)||!s.equipped||!s.spawns||(s.bossCount!==undefined&&!integer(s.bossCount))||(s.bossDay!==undefined&&typeof s.bossDay!=='string'))throw new Error('Invalid save');
        if(s.autoRecycle!==undefined&&!validAutoRecycleSettings(s.autoRecycle))throw new Error('Invalid auto recycle settings');
        if(s.experienceCurve!==undefined&&s.experienceCurve!=='R7'&&s.experienceCurve!=='R8'&&s.experienceCurve!=='R9'&&s.experienceCurve!=='R10'&&s.experienceCurve!=='R11'&&s.experienceCurve!=='R12'&&s.experienceCurve!=='R13'&&s.experienceCurve!=='R14'&&s.experienceCurve!==EXPERIENCE_CURVE)throw new Error('Unknown experience curve');
        if(s.experienceBase!==undefined&&((s.experienceCurve!==EXPERIENCE_CURVE&&s.experienceCurve!=='R8'&&s.experienceCurve!=='R9'&&s.experienceCurve!=='R10'&&s.experienceCurve!=='R11'&&s.experienceCurve!=='R12'&&s.experienceCurve!=='R13'&&s.experienceCurve!=='R14')||!integer(s.experienceBase)||s.experienceMilli>=1000
            ||(typeof BigInt==='function'
                ? BigInt(s.experienceBase)*BigInt(1000)+BigInt(s.experienceMilli)<=BigInt(Number.MAX_SAFE_INTEGER)
                : s.experienceBase<=Math.floor((Number.MAX_SAFE_INTEGER-s.experienceMilli)/1000))
            ||(s.experienceBase===Number.MAX_SAFE_INTEGER&&s.experienceMilli!==0)))throw new Error('Invalid experience base');
        if(s.bestiary!==undefined&&!validBestiary(s.bestiary))throw new Error('Invalid bestiary');
        if(s.spawnClockWall!==undefined&&(!integer(s.spawnClockWall)||s.spawnClockWall>s.lastClock))throw new Error('Invalid spawn clock');
        if((s.activePlayMs!==undefined&&!integer(s.activePlayMs))
            ||[s.receivedDragon,s.legacyLevel80,s.legacyWeapon10].some(flag=>flag!==undefined&&flag!==true))throw new Error('Invalid legacy progress');
        if(s.skillRulesVersion!==undefined&&s.skillRulesVersion!==2)throw new Error('Invalid skill version');
        if(s.pendingDefeat!==undefined&&s.pendingDefeat!==true)throw new Error('Invalid defeat state');
        if(s.randomScrolls!==undefined&&!integer(s.randomScrolls))throw new Error('Invalid random scroll balance');
        if(s.redeemedGiftCodes!==undefined&&(!Array.isArray(s.redeemedGiftCodes)
            ||s.redeemedGiftCodes.some(code=>typeof code!=='string'||!code||code!==code.trim().toLowerCase())
            ||new Set(s.redeemedGiftCodes).size!==s.redeemedGiftCodes.length))throw new Error('Invalid gift code history');
        if(SKILLS.some(id=>!integer(s.skills?.[id])||s.skills[id]>(s.skillRulesVersion===2?4:10)))throw new Error('Invalid skills');
        if(s.enhancementRng!==undefined&&(!integer(s.enhancementRng)||s.enhancementRng<1||s.enhancementRng>0xffffffff))throw new Error('Invalid enhancement random state');
        if(s.weaponLuckRng!==undefined&&(!integer(s.weaponLuckRng)||s.weaponLuckRng<1||s.weaponLuckRng>0xffffffff))throw new Error('Invalid weapon luck random state');
        if(s.dropBonusRng!==undefined&&(!integer(s.dropBonusRng)||s.dropBonusRng<1||s.dropBonusRng>0xffffffff))throw new Error('Invalid equipment bonus random state');
        if(s.weaponAffixRng!==undefined&&(!integer(s.weaponAffixRng)||s.weaponAffixRng<1||s.weaponAffixRng>0xffffffff))throw new Error('Invalid weapon affix random state');
        if(s.pkPoints!==undefined&&!integer(s.pkPoints))throw new Error('Invalid PK points');
        const ids=new Set<string>();
        let storedCount=0;
        for(const i of s.instances){
            if(typeof i.instanceId!=='string'||ids.has(i.instanceId)||!this.market.items.has(i.catalogId)
                ||!integer(i.enhancement)||typeof i.protected!=='boolean'||typeof i.locked!=='boolean'
                ||(i.stored!==undefined&&i.stored!==true)
                ||(i.storedOrder!==undefined&&(!i.stored||!integer(i.storedOrder)))
                ||(i.shopPurchased!==undefined&&typeof i.shopPurchased!=='boolean')
                ||(i.naturalBonus!==undefined&&(i.shopPurchased||!validDropBonus(i.naturalBonus)))
                ||!integer(i.invested?.gold)||!integer(i.invested?.yuanbao)||!integer(i.credit?.gold)||!integer(i.credit?.yuanbao))throw new Error('Invalid equipment');
            if(i.stored)storedCount++;
            const item=this.market.items.get(i.catalogId);
            if(i.weaponLuck!==undefined&&(item.kind!=='weapon'||!integer(i.weaponLuck)||i.weaponLuck>WEAPON_LUCK_MAX))throw new Error('Invalid weapon luck');
            const legacyTier=item.legacyAffixTier??item.tier;
            // Black Crystal Ring was promoted to the starter category; pre-change rolls remain valid in saves.
            const previousAffixTier=i.catalogId==='ring-black-crystal-ring-8x-20261030'?'成长':undefined;
            if(i.equipmentAffixes!==undefined){
                if(i.weaponAffixes!==undefined||i.naturalBonus!==undefined
                    ||!(validEquipmentAffixes(i.equipmentAffixes,legacyTier)
                        ||(previousAffixTier&&validEquipmentAffixes(i.equipmentAffixes,previousAffixTier)))
                    ||(i.shopPurchased&&i.equipmentAffixes.length>0))throw new Error('Invalid equipment affixes');
            }
            if(i.dropAffixesV3!==undefined){
                if(i.shopPurchased||i.naturalBonus!==undefined||i.weaponAffixes!==undefined||i.dropAffixesV2!==undefined
                    ||i.equipmentAffixes?.length!==0||!(validSharedDropAffixes(i.dropAffixesV3,legacyTier,true)
                        ||(previousAffixTier&&validSharedDropAffixes(i.dropAffixesV3,previousAffixTier,true))))throw new Error('Invalid shared drop affixes');
            }
            if(i.dropAffixesV4!==undefined&&(i.shopPurchased||i.naturalBonus!==undefined||i.weaponAffixes!==undefined
                ||i.dropAffixesV2!==undefined||i.dropAffixesV3!==undefined||i.equipmentAffixes?.length!==0
                ||!validSharedDropAffixes(i.dropAffixesV4,legacyTier)))throw new Error('Invalid R7 drop affixes');
            if(i.dropAffixesV2!==undefined){
                if(i.shopPurchased||i.naturalBonus!==undefined||i.weaponAffixes!==undefined
                    ||i.equipmentAffixes?.length!==0||!(validDropAffixes(i.dropAffixesV2,{...item,tier:legacyTier})
                        ||(previousAffixTier&&validDropAffixes(i.dropAffixesV2,{...item,tier:previousAffixTier}))))throw new Error('Invalid current drop affixes');
            }
            if(i.weaponAffixes!==undefined){
                if(item.kind!=='weapon'||!validWeaponAffixes(i.weaponAffixes,legacyTier,Object.keys(i.naturalBonus??{}).length))
                    throw new Error('Invalid weapon affixes');
            }
            if(i.dropAffixesV5!==undefined&&(i.shopPurchased||i.naturalBonus!==undefined||i.weaponAffixes!==undefined
                ||i.dropAffixesV2!==undefined||i.dropAffixesV3!==undefined||i.dropAffixesV4!==undefined||i.equipmentAffixes?.length!==0
                ||!validFieldDropAffixes(i.dropAffixesV5,item.tier)))throw new Error('Invalid field drop affixes');
            ids.add(i.instanceId);
        }
        if(storedCount>WAREHOUSE_CAPACITY)throw new Error('Warehouse capacity exceeded');
        const worn=new Set<string>();
        for(const [slot,id] of Object.entries(s.equipped)){
            const item=s.instances.find(i=>i.instanceId===id),base=item&&this.catalog.find(c=>c.id===item.catalogId);
            if(!SLOTS.includes(slot as Slot)||!base||base.kind!==slot.replace(/Left|Right/,'')||worn.has(id)||item.stored)throw new Error('Invalid equipped slots');worn.add(id);
        }
        for(const row of Object.values(s.spawns))if(!integer(row.generation)||!integer(row.availableAt)
            ||(row.respawnMs!==undefined&&(!integer(row.respawnMs)||row.respawnMs===0))
            ||(row.deathPosition!==undefined&&(!Number.isFinite(row.deathPosition?.x)||!Number.isFinite(row.deathPosition?.y))))throw new Error('Invalid respawn');
    }
    private rewardDraft=false;
    /**
     * Called only on a detached reward store. Previous equipment is read-only and kept out
     * of loot rolls, including automatic recycling. SQL owns publication and rollback.
     */
    draftRewards(spawns:EconomySave['spawns'],run:()=>void){
        if(!this.externalRandom||this.rewardDraft)throw Error('Detached reward store required');
        const original=this.state;
        this.state={...original,instances:[],spawns,bestiary:{...original.bestiary}};
        this.rewardDraft=true;
        try{
            run();
            const next=this.state;
            if(![next.revision,next.nextId,next.gold,next.yuanbao,next.experienceMilli,next.lastClock].every(integer))
                throw Error('Invalid reward wallet');
            return next;
        }finally{
            this.state=original;this.rewardDraft=false;
        }
    }
    acceptRewards(next:EconomySave){
        if(next.revision<=this.state.revision)throw Error('Stale reward draft');
        this.state=next;
    }
    private transaction<T>(mutate:(s:EconomySave)=>T,notify=true):T{
        if(this.rewardDraft){
            const result=mutate(this.state);
            this.state.revision++;
            return result;
        }
        if(this.storage.getItem(this.key)!==this.raw)throw new Error('存档已在另一窗口更新，请刷新后继续');
        const next=clone(this.state);
        const result=mutate(next);
        if(this.rollbackClock||next.spawnClockWall!==undefined){
            next.lastClock=this.now();
            if(this.rollbackClock)next.spawnClockWall=this.lastWall;
            else delete next.spawnClockWall;
        }
        next.revision++;this.validateSave(next);
        const raw=JSON.stringify(next);
        try{this.storage.setItem(this.key,raw);}catch{throw new Error('存档写入失败，本次操作未生效');}
        this.state=next;this.raw=raw;this.clockNeedsCheckpoint=false;if(notify)for(const fn of this.listeners)try{fn();}catch(error){console.error('Economy view refresh failed',error);}return result;
    }
    private spend(s:EconomySave,m:Money){
        if(!integer(m.gold)||!integer(m.yuanbao))throw new Error('费用无效');
        if(s.gold<m.gold)throw new Error('金币不足');if(s.yuanbao<m.yuanbao)throw new Error('钻石不足');
        s.gold-=m.gold;s.yuanbao-=m.yuanbao;
    }
    private assignWeaponAffixes(s:EconomySave,instance:EquipmentInstance){
        const item=this.market.items.get(instance.catalogId);
        if(item.kind!=='weapon'||instance.weaponAffixes!==undefined||instance.equipmentAffixes!==undefined)return;
        const existingLines=Object.keys(instance.naturalBonus??{}).length;
        instance.weaponAffixes=rollWeaponAffixes(item.legacyAffixTier??item.tier,()=>this.random(s,'weaponAffixRng'),existingLines);
    }
    private addInstance(s:EconomySave,id:string){
        if(!this.market.items.has(id))throw new Error('装备不存在');
        const instance:EquipmentInstance={instanceId:'eq-'+s.nextId++,catalogId:id,enhancement:0,locked:false,protected:false,invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0}};
        instance.equipmentAffixes=[];
        s.instances.push(instance);return instance;
    }
    get snapshot(){return clone(this.state);}
    setExternalRandom(fn:(()=>number)|null){this.externalRandom=fn;}
    attachOnlineActionHandler(handler:OnlineRoleActionHandler|null){this.onlineActionHandler=handler;}
    get isServerAuthoritative():boolean{return this.onlineActionHandler!==null;}
    async performOnlineAction<T=any>(action:string,payload:Record<string,unknown>={}):Promise<T>{
        if(!this.onlineActionHandler)throw new Error('未连接联机服务器');
        return this.onlineActionHandler(action,payload);
    }
    applyAuthoritativeSnapshot(nextState:EconomySave,notify=true):void{
        const raw=JSON.stringify(nextState);
        const next=JSON.parse(raw) as EconomySave;
        this.validateSave(next);
        this.storage.setItem(this.key,raw);
        this.state=next;
        this.raw=raw;
        this.clockNeedsCheckpoint=false;
        if(notify){
            for(const fn of this.listeners){
                try{fn();}catch(error){console.error('Economy view refresh failed',error);}
            }
        }
    }
    /** Apply lightweight authoritative patch; returns false if a revision gap requires full pull. */
    applyAuthoritativeDelta(delta:EconomyDeltaPatch,notify=true):boolean{
        const cleanCurrent=sanitizeEconomySaveForClient(this.state);
        if(delta.revision<cleanCurrent.revision)return true;
        const sequential=delta.baseRevision===cleanCurrent.revision||delta.revision===cleanCurrent.revision;
        if(!sequential)return false;
        const next=clone(this.state);
        next.gold=delta.gold;
        next.yuanbao=delta.yuanbao;
        next.experienceMilli=delta.experienceMilli;
        if(delta.experienceBase!==undefined)next.experienceBase=delta.experienceBase;
        else delete next.experienceBase;
        if(delta.experienceCurve!==undefined)next.experienceCurve=delta.experienceCurve;
        next.nextId=Math.max(next.nextId,delta.nextId);
        next.revision=Math.max(next.revision,delta.revision);
        next.lastClock=Math.max(next.lastClock,delta.lastClock);
        if(delta.vip!==undefined)next.vip=delta.vip;
        if(delta.stone!==undefined)next.stone=delta.stone;
        if(delta.skillsPatch){
            for(const [k,v] of Object.entries(delta.skillsPatch)){
                if(v!==undefined)next.skills[k as SkillId]=v;
            }
        }
        if(delta.randomScrolls!==undefined)next.randomScrolls=delta.randomScrolls;
        if(delta.redeemedGiftCodes!==undefined)next.redeemedGiftCodes=clone(delta.redeemedGiftCodes);
        if(delta.autoRecycle!==undefined)next.autoRecycle=clone(delta.autoRecycle);
        if(delta.pendingDefeat===true)next.pendingDefeat=true;
        else if(delta.pendingDefeat===false)delete next.pendingDefeat;
        if(delta.pkPoints!==undefined){
            if(delta.pkPoints>0)next.pkPoints=delta.pkPoints;
            else delete next.pkPoints;
        }
        if(delta.receivedDragon)next.receivedDragon=true;
        if(delta.removedInstanceIds?.length){
            const removed=new Set(delta.removedInstanceIds);
            next.instances=next.instances.filter(i=>!removed.has(i.instanceId));
        }
        if(delta.updatedInstances?.length){
            const updates=new Map(delta.updatedInstances.map(i=>[i.instanceId,clone(i)]));
            next.instances=next.instances.map(i=>updates.get(i.instanceId)??i);
        }
        if(delta.appendInstances?.length){
            const seen=new Set(next.instances.map(i=>i.instanceId));
            for(const item of delta.appendInstances){
                if(!seen.has(item.instanceId)){
                    next.instances.push(clone(item));
                    seen.add(item.instanceId);
                }
            }
        }
        if(delta.equipped!==undefined)next.equipped=clone(delta.equipped);
        if(delta.spawnsPatch){
            next.spawns??={};
            for(const [k,v] of Object.entries(delta.spawnsPatch)){
                next.spawns[k]=clone(v);
            }
        }
        if(delta.bestiaryPatch){
            next.bestiary??={};
            for(const [k,v] of Object.entries(delta.bestiaryPatch)){
                if(v!==undefined)next.bestiary[k]=v;
            }
        }
        try{
            this.validateSave(next);
        }catch(error){
            if(!sequential)return false;
            throw error;
        }
        const raw=JSON.stringify(next);
        this.storage.setItem(this.key,raw);
        this.state=next;
        this.raw=raw;
        this.clockNeedsCheckpoint=false;
        if(notify){
            for(const fn of this.listeners){
                try{fn();}catch(error){console.error('Economy view refresh failed',error);}
            }
        }
        return sequential;
    }
    grantVerifiedGiftReward(rawCode:string,reward:Money):Money{
        const code=rawCode.trim().toLowerCase();
        if(!code)throw new Error('请输入礼包码');
        if(!integer(reward.gold)||!integer(reward.yuanbao))throw new Error('礼包奖励无效');
        return this.transaction(s=>{
            if(s.redeemedGiftCodes?.includes(code))throw new Error('该礼包码已兑换');
            if(!integer(s.gold+reward.gold)||!integer(s.yuanbao+reward.yuanbao))throw new Error('领取后余额将超出上限');
            s.gold+=reward.gold;
            s.yuanbao+=reward.yuanbao;
            s.redeemedGiftCodes=[...(s.redeemedGiftCodes??[]),code];
            return {gold:reward.gold,yuanbao:reward.yuanbao};
        });
    }
    /** Reset resources and character progression in the same transaction. */
    resetResources(inventoryKey:string){
        if(this.storage.getItem(this.key)!==this.raw)throw new Error('存档已在另一窗口更新，请刷新后继续');
        const starter=([['weapon','木剑'],['outfit','布衣']] as const).map(([slot,name])=>{
            const item=this.catalog.find(i=>i.kind===slot&&i.name===name);
            if(!item)throw new Error('初始装备目录缺失，未重置');
            return {slot,item};
        });
        const inventory=this.storage.getItem(inventoryKey);
        const backupKey=this.key+'.backup-before-resource-reset-'+Date.now()+'-r'+this.state.revision;
        const backup=JSON.stringify({version:1,economy:this.raw,inventoryKey,inventory});
        this.storage.setItem(backupKey,backup);
        if(this.storage.getItem(backupKey)!==backup)throw new Error('备份校验失败，未重置');
        const empty=JSON.stringify({version:1,quantities:{}});
        this.storage.setItem(inventoryKey,empty);
        try{
            this.transaction(s=>{
                s.gold=0;s.yuanbao=0;s.stone=1;s.skills={gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0};s.instances=[];s.equipped={};
                delete s.randomScrolls;
                s.experienceMilli=0;delete s.experienceBase;delete s.activePlayMs;delete s.receivedDragon;
                delete s.legacyLevel80;delete s.legacyWeapon10;
                for(const {slot,item} of starter)s.equipped[slot]=this.addInstance(s,item.id).instanceId;
            });
        }catch(error){
            // A valid empty inventory represents a previously absent inventory too.
            this.storage.setItem(inventoryKey,inventory===null?empty:inventory);
            throw error;
        }
    }
    get wallet():Money{return {gold:this.state.gold,yuanbao:this.state.yuanbao};}
    get randomScrolls(){return this.state.randomScrolls??0;}
    buyRandomScrolls(quantity:number){
        if(!integer(quantity)||quantity===0)throw new Error('购买数量无效');
        this.transaction(s=>{
            const next=(s.randomScrolls??0)+quantity;
            if(!integer(next))throw new Error('卷轴数量已达上限');
            this.spend(s,{gold:randomScrollPurchaseGold(quantity),yuanbao:0});
            s.randomScrolls=next;
        });
    }
    useRandomScroll(){
        this.transaction(s=>{
            const stock=s.randomScrolls??0;
            if(stock===0)throw new Error('随机卷轴不足');
            s.randomScrolls=stock-1;
        });
    }
    redeemGiftCode(input:string):Money{
        const code=input.trim().toLowerCase();
        if(!code)throw new Error('请输入礼包码');
        const codes=this.config.giftCodes;
        if(!codes||!Object.prototype.hasOwnProperty.call(codes,code))throw new Error('礼包码无效');
        const {gold,yuanbao}:Money=codes[code];
        return this.transaction(s=>{
            if(s.redeemedGiftCodes?.includes(code))throw new Error('该礼包码已兑换');
            if(!integer(s.gold+gold)||!integer(s.yuanbao+yuanbao))throw new Error('领取后余额将超出上限');
            s.gold+=gold;
            s.yuanbao+=yuanbao;
            s.redeemedGiftCodes=[...(s.redeemedGiftCodes??[]),code];
            return {gold,yuanbao};
        });
    }
    get pendingDefeat(){return this.state.pendingDefeat===true;}
    bestiaryState(id:string){return this.state.bestiary?.[id]??'unseen';}
    get bestiaryBonusBps(){
        return Object.entries(this.state.bestiary??{}).reduce((sum,[id,state])=>sum+(state==='collected'?bestiaryRewardBps(id):0),0);
    }
    collectMonster(id:string){
        if(this.bestiaryState(id)!=='ready')return false;
        return this.transaction(s=>{s.bestiary![id]='collected';return true;});
    }
    recordDefeat(){if(!this.pendingDefeat)this.transaction(s=>{s.pendingDefeat=true;});}
    get pkPoints(){return this.state.pkPoints??0;}
    setPkPoints(points:number){
        const clean=Number.isFinite(points)?Math.max(0,Math.floor(points)):0;
        if((this.state.pkPoints??0)===clean)return clean;
        return this.transaction(s=>{
            if(clean>0)s.pkPoints=clean;
            else delete s.pkPoints;
            return clean;
        });
    }
    extractDeathDrops(equippedIds:readonly string[],bagIds:readonly string[]):{
        dropped:Array<{instance:EquipmentInstance;source:'equipped'|'bag'}>;
    }{
        const eqSet=new Set(equippedIds);
        const bagSet=new Set(bagIds);
        const dropSet=new Set([...eqSet,...bagSet]);
        if(dropSet.size===0){
            if(!this.pendingDefeat)this.transaction(s=>{s.pendingDefeat=true;});
            return {dropped:[]};
        }
        return this.transaction(s=>{
            s.pendingDefeat=true;
            const worn=new Set(Object.values(s.equipped).filter((id):id is string=>Boolean(id)));
            const dropped:Array<{instance:EquipmentInstance;source:'equipped'|'bag'}>=[];
            const kept:EquipmentInstance[]=[];
            for(const item of s.instances){
                if(!dropSet.has(item.instanceId)){
                    kept.push(item);
                    continue;
                }
                const isEquipped=worn.has(item.instanceId);
                if(isEquipped&&!eqSet.has(item.instanceId)){
                    kept.push(item);
                    continue;
                }
                if(!isEquipped&&(item.stored||!bagSet.has(item.instanceId))){
                    kept.push(item);
                    continue;
                }
                const meta=this.market.items.get(item.catalogId);
                if(meta?.kind==='bloodstone'){
                    kept.push(item);
                    continue;
                }
                dropped.push({instance:clone(item),source:isEquipped?'equipped':'bag'});
            }
            s.instances=kept;
            const droppedIds=new Set(dropped.map(d=>d.instance.instanceId));
            for(const slot of SLOTS){
                const id=s.equipped[slot];
                if(id&&droppedIds.has(id))delete s.equipped[slot];
            }
            return {dropped};
        });
    }
    receiveTransferredItems(items:readonly EquipmentInstance[]):EquipmentInstance[]{
        if(!items.length)return [];
        return this.transaction(s=>{
            const added:EquipmentInstance[]=[];
            for(const raw of items){
                if(!this.market.items.has(raw.catalogId))continue;
                const copy=clone(raw);
                copy.instanceId='eq-'+s.nextId++;
                copy.locked=false;
                copy.protected=false;
                delete copy.stored;
                delete copy.storedOrder;
                s.instances.push(copy);
                added.push(clone(copy));
            }
            return added;
        });
    }
    finishTownRecovery(){if(this.pendingDefeat)this.transaction(s=>{delete s.pendingDefeat;});}
    spendRoleRename(){this.transaction(s=>{this.spend(s,{gold:0,yuanbao:ROLE_RENAME_COST});});}
    spendRevival(){this.transaction(s=>{this.spend(s,{gold:0,yuanbao:payableCurrency(REVIVAL_COST)});delete s.pendingDefeat;});}
    spendTravel(cost:Money){return this.transaction(s=>{
        this.spend(s,payableQuote(cost));
        // A recovered town can retry clearing its marker with the next successful departure.
        delete s.pendingDefeat;
    });}
    spendTravelGold(amount:number){return this.spendTravel({gold:amount,yuanbao:0});}
    get vip(){return this.state.vip;}get stone(){return this.state.stone;}
    get totalExperience(){return wholeWalletExperience(this.state);}
    get characterLevel(){const progression=new WarriorProgression();progression.grant(this.totalExperience);return progression.level;}
    get membershipBonus(){return this.config.membership[this.vip-1]||{attackSpeedBonusBps:0,experienceBonusBps:0,equipmentDropBonusBps:0,monsterDamageBonusBps:0,moveSpeedBonusBps:0,criticalRateBonusBps:0};}
    get nextMembership(){const row=this.config.membership[this.vip];return row?payableQuote(row):null;}
    get nextStone(){const row=this.config.bloodstones[this.stone];return row?payableQuote(row):null;}
    get stoneItem():EquipmentItem{
        const row=this.config.bloodstones[this.stone-1],item=this.stones.find(i=>i.id===row.itemId);
        return {...item,economyItem:true,attributes:{hpRegenMilli:row.hpRegenMilli}};
    }
    level(id:SkillId){return this.state.skills[id]||0;}
    skillRow(id:SkillId,level=this.level(id)){const row=this.config.skills.find(r=>r.skillId===id&&r.toLevel===level);return row?payableQuote(row):null;}
    nextSkill(id:SkillId){return this.skillRow(id,this.level(id)+1);}
    skillRequirement(id:SkillId){
        const row=this.nextSkill(id);if(!row)return '已满级';
        if(row.fromLevel===0&&this.characterLevel<row.requiredCharacterLevel)return '角色'+row.requiredCharacterLevel+'级解锁';
        if(this.wallet.gold<row.gold)return '金币不足';if(this.wallet.yuanbao<row.yuanbao)return '钻石不足';return '';
    }
    upgradeSkill(id:SkillId,expected=this.level(id)){
        if(!SKILLS.includes(id))throw new Error('技能不存在');
        return this.transaction(s=>{if(s.skills[id]!==expected)throw new Error('技能等级已变更');
            const problem=this.skillRequirement(id);if(problem)throw new Error(problem);const row=this.nextSkill(id);
            this.spend(s,row);s.skills[id]++;return s.skills[id];});
    }
    upgradeMembership(expected=this.vip){return this.transaction(s=>{if(s.vip!==expected)throw new Error('会员等级已变更');const next=this.nextMembership;if(!next)throw new Error('会员已满级');this.spend(s,next);return ++s.vip;});}
    upgradeStone(expected=this.stone){return this.transaction(s=>{if(s.stone!==expected)throw new Error('魔血石等级已变更');const next=this.nextStone;if(!next)throw new Error('魔血石已满级');this.spend(s,next);return ++s.stone;});}
    private instance(id:string,s=this.state){const item=s.instances.find(i=>i.instanceId===id);if(!item)throw new Error('未持有该装备');return item;}
    projectInstance(instance:EquipmentInstance,level=instance.enhancement):EquipmentItem{
        const base=this.market.items.get(instance.catalogId),bonus=baseItemAttributes(base,'classic');
        const affixes=savedEquipmentAffixes(instance);
        const appliedLevel=base.kind==='weapon'?level:0;
        const {attributes,breakdown,additional}=projectDropAttributes(bonus,instance.naturalBonus,appliedLevel,this.config.enhancement,affixes,base.kind,instance.dropAffixesV5!==undefined||instance.dropAffixesV4!==undefined);
        return {...base,id:instance.instanceId,catalogId:base.id,economyItem:true,attack:attributes.attack??base.attack,attributes,
            weaponLuck:base.kind==='weapon'&&instance.weaponLuck?instance.weaponLuck:undefined,
            ...(instance.stored?{stored:true}:{}),
            locked:instance.locked,detail:{enhancementLevel:appliedLevel,hasNaturalBonus:additional.length>0,showIndividualAffixes:instance.dropAffixesV5!==undefined||instance.dropAffixesV4!==undefined||instance.dropAffixesV3!==undefined,breakdown,additional}} as EquipmentItem;
    }
    get ownedItems(){return this.state.instances.filter(i=>!i.stored).map(i=>this.projectInstance(i));}
    get warehouseItems(){
        return this.state.instances
            .filter(i=>i.stored)
            .slice()
            .sort((a,b)=>(a.storedOrder??Number.MAX_SAFE_INTEGER)-(b.storedOrder??Number.MAX_SAFE_INTEGER)||a.instanceId.localeCompare(b.instanceId))
            .map(i=>this.projectInstance(i));
    }
    get warehouseCount(){return this.state.instances.reduce((sum,i)=>sum+(i.stored?1:0),0);}
    get warehouseCapacity(){return WAREHOUSE_CAPACITY;}
    /** Canonical non-warehouse equipment pool for future PK drop rules (equipped + bag, never warehouse or bloodstone). */
    get pkDroppableItems(){
        return this.state.instances
            .filter(i=>!i.stored&&this.market.items.get(i.catalogId)?.kind!=='bloodstone')
            .map(i=>this.projectInstance(i));
    }
    ownedItem(id:string){const i=this.state.instances.find(i=>i.instanceId===id);return i?this.projectInstance(i):null;}
    depositToWarehouse(id:string){
        return this.transaction(s=>{
            const item=this.instance(id,s);
            if(item.stored)throw new Error('该装备已在仓库中');
            if(Object.values(s.equipped).includes(id))throw new Error('已穿戴装备请先卸下后再存入仓库');
            const base=this.market.items.get(item.catalogId);
            if(base.kind==='bloodstone')throw new Error('回血石不可存入仓库');
            const stored=s.instances.filter(i=>i.stored);
            if(stored.length>=WAREHOUSE_CAPACITY)throw new Error(`仓库已满（${WAREHOUSE_CAPACITY}/${WAREHOUSE_CAPACITY}）`);
            const nextOrder=stored.reduce((max,i)=>Math.max(max,i.storedOrder??-1),-1)+1;
            item.stored=true;
            item.storedOrder=nextOrder;
            return {instanceId:id,warehouseCount:stored.length+1};
        });
    }
    withdrawFromWarehouse(id:string){
        return this.transaction(s=>{
            const item=this.instance(id,s);
            if(!item.stored)throw new Error('仓库中不存在该装备');
            delete item.stored;
            delete item.storedOrder;
            const remaining=s.instances.reduce((sum,i)=>sum+(i.stored?1:0),0);
            return {instanceId:id,warehouseCount:remaining};
        });
    }
    sortWarehouse(){
        return this.transaction(s=>{
            const stored=s.instances.filter(i=>i.stored);
            const tierIndex=(catalogId:string)=>RECYCLE_TIERS.indexOf(this.market.items.get(catalogId)?.tier as typeof RECYCLE_TIERS[number]);
            const affixCount=(inst:EquipmentInstance)=>savedEquipmentAffixes(inst).length+Object.keys(inst.naturalBonus??{}).length;
            stored.sort((a,b)=>{
                const baseA=this.market.items.get(a.catalogId),baseB=this.market.items.get(b.catalogId);
                return tierIndex(b.catalogId)-tierIndex(a.catalogId)
                    ||b.enhancement-a.enhancement
                    ||(b.weaponLuck??0)-(a.weaponLuck??0)
                    ||affixCount(b)-affixCount(a)
                    ||(baseB?.rank??0)-(baseA?.rank??0)
                    ||a.catalogId.localeCompare(b.catalogId)
                    ||a.instanceId.localeCompare(b.instanceId);
            });
            stored.forEach((item,index)=>{item.storedOrder=index;});
            return {warehouseCount:stored.length};
        });
    }
    setEquipmentLocked(id:string,locked:boolean){
        if(this.instance(id).locked===locked)return;
        this.transaction(s=>{this.instance(id,s).locked=locked;});
    }
    get equipped(){return {...this.state.equipped};}
    equip(slot:Slot,id:string|null){return this.transaction(s=>{
        if(!SLOTS.includes(slot))throw new Error('装备槽无效');
        if(!id){delete s.equipped[slot];return;}
        const i=this.instance(id,s),base=this.market.items.get(i.catalogId);
        if(i.stored)throw new Error('仓库中的装备请先取出后再穿戴');
        if(base.kind!==slot.replace(/Left|Right/,''))throw new Error('装备类型不匹配');
        requireEquipmentLevel(base,this.characterLevel);
        for(const key of SLOTS)if(s.equipped[key]===id)delete s.equipped[key];s.equipped[slot]=id;
    });}
    isRecyclable(id:string){
        const item=this.state.instances.find(i=>i.instanceId===id);
        return !!item&&!this.market.recycleBlockReason(item,Object.values(this.state.equipped).includes(id));
    }
    recycleQuote(ids:readonly string[]):Money{
        return this.market.recycleQuote(ids,this.state.instances,Object.values(this.state.equipped));
    }
    private settleRecycle(s:EconomySave,ids:readonly string[],mode:RecycleMode):Money {
        const quote=this.market.recycleQuote(ids,s.instances,Object.values(s.equipped),mode);
        const selected=new Set(ids);
        s.instances=s.instances.filter(item=>!selected.has(item.instanceId));
        s.gold+=quote.gold;
        s.yuanbao+=quote.yuanbao;
        return quote;
    }
    recycle(ids:readonly string[]){
        if(!ids.length)throw new Error('没有可回收的装备');
        return this.transaction(s=>this.settleRecycle(s,ids,'manual'));
    }
    get autoRecycle(){
        return defaultAutoRecycleSettings(this.state.autoRecycle);
    }
    private autoMatches(item:EquipmentInstance,settings:AutoRecycleSettings){
        const base=this.market.items.get(item.catalogId);
        return settings.enabled && item.enhancement===0 && base.kind!=='bloodstone'
            && settings.tiers.some(tier=>tier===base.tier)&&!this.market.recycleBlockReason(item,false,'automatic')
            && (settings.keepExceptional===false||!hasEquipmentInstanceBonus(item,base));
    }
    private autoInventoryIds(s:EconomySave,settings:AutoRecycleSettings){
        const worn=new Set(Object.values(s.equipped));
        // Saving settings applies the same criteria to owned gear as to future drops.
        return s.instances.filter(item=>!worn.has(item.instanceId)&&!item.stored&&this.autoMatches(item,settings)).map(item=>item.instanceId);
    }
    autoRecycleCount(settings:AutoRecycleSettings){return this.autoInventoryIds(this.state,settings).length;}
    saveAutoRecycle(settings:AutoRecycleSettings){
        if(!validAutoRecycleSettings(settings))throw new Error('回收设置无效');
        return this.transaction(s=>{
            s.autoRecycle=defaultAutoRecycleSettings(settings);
            const ids=this.autoInventoryIds(s,s.autoRecycle);
            const reward=ids.length?this.settleRecycle(s,ids,'automatic'):{gold:0,yuanbao:0};
            return {...reward,count:ids.length};
        });
    }
    /** Listing and purchase use the same gold quote for each item. */
    shopQuote(id:string):Money{
        const quote=this.market.shopQuote(id);
        // Shop prices below 1W are displayed in full and charged exactly as listed.
        return quote.gold<10000?quote:payableQuote(quote);
    }
    buyEquipment(id:string){return this.transaction(s=>{
        const quote=this.shopQuote(id);this.spend(s,quote);const item=this.addInstance(s,id);item.shopPurchased=true;return item.instanceId;
    });}
    enhancementQuote(id:string){
        const instance=this.instance(id),base=this.market.items.get(instance.catalogId);
        if(instance.stored)throw new Error('仓库中的装备请先取出后再强化');
        if(base.kind!=='weapon')throw new Error('仅武器可强化');
        if(this.market.prices.get(base.id).attributePending)throw new Error('该装备属性待确认');
        const row=enhancementTerms(this.config.enhancement,instance.enhancement);
        return {...row,fullGold:row.gold,fullYuanbao:row.yuanbao,gold:payableCurrency(Math.max(0,row.gold-instance.credit.gold)),yuanbao:payableCurrency(Math.max(0,row.yuanbao-instance.credit.yuanbao)),
            next:this.projectInstance(instance,instance.enhancement+1)};
    }
    enhance(id:string,expected=this.instance(id).enhancement){return this.transaction(s=>{
        const i=this.instance(id,s);if(i.stored)throw new Error('仓库中的装备请先取出后再强化');if(i.enhancement!==expected)throw new Error('强化等级已变更');const q=this.enhancementQuote(id);
        this.spend(s,q);i.credit.gold=Math.max(0,i.credit.gold-q.fullGold);i.credit.yuanbao=Math.max(0,i.credit.yuanbao-q.fullYuanbao);
        const success=this.random(s,'enhancementRng')<q.successChance;
        i.invested.gold+=q.gold;i.invested.yuanbao+=q.yuanbao;i.enhancement=success?q.toLevel:q.failureLevel;
        return {success,fromLevel:q.fromLevel,toLevel:i.enhancement,gold:q.gold,yuanbao:q.yuanbao,successChance:q.successChance};
    });}
    get equippedWeaponLuck(){const id=this.state.equipped.weapon;return id?weaponLuckLevel(this.instance(id).weaponLuck):0;}
    get equippedAttackLuck(){
        const id=this.state.equipped.necklace;
        const necklace=id?this.market.items.get(this.instance(id).catalogId):null;
        return this.equippedWeaponLuck+(necklace?.attributes?.luck??0);
    }
    improveWeaponLuck(id:string,expectedLuck:number){return this.transaction(s=>{
        const item=this.instance(id,s),current=weaponLuckLevel(item.weaponLuck);
        if(item.stored)throw new Error('仓库中的装备请先取出后再提升幸运');
        if(this.market.items.get(item.catalogId).kind!=='weapon')throw new Error('仅武器可提升幸运');
        if(current!==expectedLuck)throw new Error('武器幸运已变更');
        if(current>=WEAPON_LUCK_MAX)throw new Error('武器幸运已满');
        this.spend(s,WEAPON_LUCK_COST);
        const next=rollWeaponLuck(current,()=>this.random(s,'weaponLuckRng'));
        if(next) item.weaponLuck=next; else delete item.weaponLuck;
        return {from:current,to:next,...WEAPON_LUCK_COST};
    });}
    flushSpawnClock(){if(this.clockNeedsCheckpoint)this.transaction(()=>{},false);}
    now(){
        const wall=this.clock();
        if(wall<this.lastWall){
            this.rollbackClock??={logical:this.lastWall,steady:this.steadyClock()};
            this.clockNeedsCheckpoint=true;
        }
        this.lastWall=wall;
        if(!this.rollbackClock)return wall;
        const logical=this.rollbackClock.logical+Math.floor(this.steadyClock()-this.rollbackClock.steady);
        if(logical>wall)return logical;
        this.rollbackClock=null;
        return wall;
    }
    spawnState(key:string):Pick<SpawnReceipt,'generation'|'availableAt'|'deathPosition'>{
        const row=this.state.spawns[key];
        const state={generation:row?.generation??0,availableAt:row?.availableAt??0};
        return row?.deathPosition?{...state,deathPosition:{...row.deathPosition}}:state;
    }
    rewardPlan(mapId:string,kind:string,spawnKey?:string){
        if(mapId===BOSS_HOME_ID){
            if(!isHomeBoss(kind) || (spawnKey!==undefined && !bossHomeSpawnIds(kind).includes(spawnKey)))return null;
            const reward=monsterTemplateForMap(mapId,kind).reward;
            return {boss:undefined,normal:undefined,drop:this.monsterLoot.tables[reward.lootTableId],
                reward,isBoss:true,respawnMs:tombBossRespawnMs(kind),doubleAffixChance:true};
        }
        const legacy=LEGACY_MONSTER_ECONOMY;
        const boss=legacy.bosses.find(b=>b.enabled&&b.id===legacy.bossBindings[kind]&&b.currentDeployedMapId===mapId);
        const normal=legacy.normalMonsterRewards.find(r=>r.mapId===mapId);
        const template=monsterTemplateForMap(mapId,kind);
        const spawn=getSpawnRule(mapId,kind,spawnKey);
        if(MAP_MONSTER_SPAWNS[mapId]&&!spawn)return null;
        const reward=spawn&&template?.reward?{...template.reward,...spawn.rewardOverride}:undefined;
        if(!reward&&!normal)return null;
        const tableId=reward?.lootTableId||('boss:'+mapId+':'+kind in this.monsterLoot.tables?'boss:'+mapId+':'+kind:'normal:'+mapId);
        const drop=this.monsterLoot.tables[tableId];
        return {boss,normal,drop,reward,isBoss:template?.category==='boss',respawnMs:spawn?.respawn.delayMs??(boss?boss.respawnMinutes*60000:normal.proposedRespawnMs)};
    }
    baseTierDropPercent(mapId:string,kind:string,band:string){
        const drop=this.rewardPlan(mapId,kind)?.drop;
        if(drop?.mode==='perTier')return (drop.weights[band]??0)/100;
        const count=this.eligibleDropGroups[band]?.length??0;
        if(!drop||drop.mode!=='perItem'||!count||!drop.weightTotal)return 0;
        const rolls=this.itemRolls.get(drop);
        if(rolls){
            const sum=this.eligibleDropGroups[band].reduce((logMiss,id)=>logMiss+Math.log1p(-(rolls.get(id)??0)/10000),0);
            return -Math.expm1(sum)*100;
        }
        const perItem=dropChance(drop.chanceBps,drop.bonusScope,0)*(drop.weights[band]??0)/drop.weightTotal/count;
        return (1-Math.pow(1-perItem,count))*100;
    }
    private random(s:EconomySave,key:'rng'|'enhancementRng'|'dropBonusRng'|'weaponAffixRng'|'weaponLuckRng'='rng'){
        if(this.externalRandom){
            const v=this.externalRandom();
            return Number.isFinite(v)&&v>=0&&v<1?v:0;
        }
        const seedSalt=key==='weaponLuckRng'?0xa1b39e67:key==='weaponAffixRng'?0xc2b2ae35:key==='dropBonusRng'?0x85ebca6b:0x9e3779b9;
        let x=s[key]??((s.rng^seedSalt)>>>0);x=x||1;x^=x<<13;x^=x>>>17;x^=x<<5;s[key]=x>>>0||1;return s[key]/4294967296;
    }
    private rollPlanLoot(s:EconomySave,plan:NonNullable<ReturnType<EconomyStore['rewardPlan']>>,bonusBps:number){
        const {boss,normal,drop}=plan;
        const chance=dropChance(drop?.chanceBps??(boss?boss.extraEquipmentChanceBps:normal.equipmentChanceBps),
            drop?.bonusScope??'equipment',bonusBps);
        const items:string[]=[],weights=(boss||normal)?.equipmentTierWeights||[];
        const recycleIds:string[]=[],recycledItems:string[]=[];
        const grantDrop=(id:string)=>{
            const instance=this.addInstance(s,id);
            const item=this.market.items.get(id);
            if(id!==PARALYSIS_RING_ID)instance.dropAffixesV5=rollSharedDropAffixes(item.tier,()=>this.random(s,'dropBonusRng'),plan.doubleAffixChance);
            if(s.autoRecycle?.enabled&&this.autoMatches(instance,s.autoRecycle)){
                recycleIds.push(instance.instanceId);recycledItems.push(id);
            }else items.push(id);
        };
        const rolls=this.itemRolls.get(drop);
        if(drop?.mode==='perTier'){
            for(const [tier,base] of Object.entries(drop.weights)){
                if(this.random(s)>=dropChance(base,drop.bonusScope,bonusBps))continue;
                const pool=this.eligibleDropGroups[tier];
                grantDrop(pool[Math.floor(this.random(s)*pool.length)]);
            }
        }else if(rolls){
            const factor=chance/drop.weightTotal;
            for(const [id,base] of rolls)if(this.random(s)<base*factor)grantDrop(id);
        }else if(drop?.mode==='perItem'){
            // Apply the old bonus and cap before distributing probability to individual items.
            const total=drop.weightTotal??100;
            for(const [group,weight] of Object.entries(drop.weights)){
                const ids=this.eligibleDropGroups[group];
                const itemChance=chance*weight/total/ids.length;
                for(const id of ids)if(this.random(s)<itemChance)grantDrop(id);
            }
        }else if(this.random(s)<chance){
            let choices:EquipmentItem[];
            if(drop){
                let r=this.random(s)*(drop.weightTotal??100),group='';
                for(const [name,weight] of Object.entries(drop.weights) as [string,number][]){r-=weight;if(r<0){group=name;break;}}
                const ids:string[]=this.monsterLoot.groups[group]||[];
                choices=this.catalog.filter(i=>ids.includes(i.id)&&this.market.prices.get(i.id).randomDropEligible);
            }else{
                let r=this.random(s)*100,tier=this.config.tierOrder[weights.length-1];
                for(let j=0;j<weights.length;j++){r-=weights[j];if(r<0){tier=this.config.tierOrder[j];break;}}
                choices=this.catalog.filter(i=>i.tier===tier&&this.market.prices.get(i.id).randomDropEligible);
            }
            if(!choices.length)throw new Error('掉落配置缺少装备');const item=choices[Math.floor(this.random(s)*choices.length)];
            grantDrop(item.id);
        }
        // Independent entries always roll separately, even when the weighted roll misses.
        // Empty migrated arrays consume no RNG, preserving existing seeded rewards exactly.
        for(const entry of drop?.independent||[]){
            if(this.random(s)>=dropChance(entry.chanceBps,entry.bonusScope,bonusBps))continue;
            for(let n=0;n<entry.quantity;n++)grantDrop(entry.catalogId);
        }
        if(drop?.lowerBand){
            // A separate roll keeps the original pool's weights and boosted cap intact.
            const extraChance=dropChance(drop.lowerBand.chanceBps,drop.bonusScope,bonusBps);
            const roll=this.random(s);
            if(roll<extraChance){
                const ids=this.eligibleDropGroups[drop.lowerBand.group];
                const index=Math.floor(roll/extraChance*ids.length);
                grantDrop(ids[index]);
            }
        }
        return {items,recycleIds,recycledItems};
    }
    private grantBaseReward(s:EconomySave,plan:NonNullable<ReturnType<EconomyStore['rewardPlan']>>,equipmentBonusBps:number,now:number,eventId:string):RewardReceipt{
        const {boss,normal,reward,isBoss,respawnMs}=plan;
        const randomInt=(a:number,b:number)=>a+Math.floor(this.random(s)*(b-a+1));
        const rollCurrency=(min:number,max:number,chanceBps?:number)=>
            chanceBps!==undefined&&this.random(s)>=chanceBps/10000?0:randomInt(min,max);
        const gold=reward?rollCurrency(reward.goldMin,reward.goldMax,reward.goldChanceBps):
            boss?boss.gold:randomInt(normal.goldMin,normal.goldMax);
        const yuanbao=reward?rollCurrency(reward.yuanbaoMin,reward.yuanbaoMax,reward.yuanbaoChanceBps):
            boss?randomInt(boss.yuanbaoMin,boss.yuanbaoMax):0;
        const bonusBps=Math.max(0,equipmentBonusBps)+this.membershipBonus.equipmentDropBonusBps;
        const {items,recycleIds,recycledItems}=this.rollPlanLoot(s,plan,bonusBps);
        const before=wholeWalletExperience(s),base=reward?.experience??LEGACY_MONSTER_ECONOMY.baseExperience[boss?'boss':'normal'];
        grantWalletExperience(s,base*(10000+this.membershipBonus.experienceBonusBps)/10);
        s.gold+=gold;s.yuanbao+=yuanbao;s.lastClock=now;
        const recycled=recycleIds.length?this.settleRecycle(s,recycleIds,'automatic'):{gold:0,yuanbao:0};
        return {gold:gold+recycled.gold,yuanbao:yuanbao+recycled.yuanbao,items,experience:wholeWalletExperience(s)-before,boss:isBoss,respawnMs,eventId,
            ...(recycleIds.length?{autoRecycled:{...recycled,items:recycledItems}}:{})};
    }
    private markMonsterDefeated(s:EconomySave,mapId:string,kind:string){
        if(!bestiaryRewardBps(kind) || monsterTemplateForMap(mapId,kind)?.status!=='field')return;
        if(mapId===BOSS_HOME_ID ? !isHomeBoss(kind) : !getSpawnRule(mapId,kind))return;
        const book=s.bestiary??(s.bestiary={});
        book[kind]??='ready';
    }
    claimKill(key:string,generation:number,mapId:string,kind:string,equipmentBonusBps=0,deathPosition?:Readonly<Point>,serverKillTime?:number):RewardReceipt|null{
        if(mapId===BOSS_HOME_ID && !key)return null;
        const plan=this.rewardPlan(mapId,kind,key),now=this.now(),old=this.spawnState(key);
        if(!plan||old.generation!==generation||(serverKillTime===undefined&&old.availableAt>now))return null;
        return this.transaction(s=>{
            const {isBoss,respawnMs}=plan;
            const receipt=this.grantBaseReward(s,plan,equipmentBonusBps,now,key+':'+generation);
            // Replaying a confirmed kill must neither restart nor shorten a newer respawn timer.
            const respawnAt=(serverKillTime??now)+respawnMs;
            const spawn:SpawnReceipt={generation:generation+1,availableAt:Math.max(old.availableAt,respawnAt)};
            if(isBoss)spawn.respawnMs=respawnMs;
            const position=old.availableAt>respawnAt?old.deathPosition:deathPosition;
            if(position)spawn.deathPosition={x:position.x,y:position.y};
            s.spawns[key]=spawn;
            this.markMonsterDefeated(s,mapId,kind);
            return receipt;
        });
    }
    claimMultiplayerKill(mapId:string,kind:string,spawnKey:string,killId:string,equipmentBonusBps=0,_deathPosition?:Readonly<Point>):RewardReceipt|null{
        if(!killId||this.claimedMultiplayerKills.has(killId))return null;
        const home=mapId===BOSS_HOME_ID;
        if(home && !spawnKey)return null;
        const plan=this.rewardPlan(mapId,kind,spawnKey)??(home?null:this.rewardPlan(mapId,kind)),now=this.now();
        if(!plan)return null;
        const receipt=this.transaction(s=>{
            this.markMonsterDefeated(s,mapId,kind);
            // The tomb shares the solo currency rolls and XP. Only equipment gains the multiplayer bonus.
            if(home){
                const base={...plan,respawnMs:tombBossRespawnMs(kind,true)};
                return this.grantBaseReward(s,base,Math.max(0,equipmentBonusBps)+MULTIPLAYER_DROP_BONUS_BPS,now,'multi:'+killId);
            }
            const {boss,normal,reward,isBoss,respawnMs:soloRespawnMs}=plan;
            const respawnMs=resolveMonsterRespawnMs(soloRespawnMs,isBoss,true);
            const randomInt=(a:number,b:number)=>a+Math.floor(this.random(s)*(b-a+1));
            const rawGold=reward?randomInt(reward.goldMin,reward.goldMax):
                boss?boss.gold:randomInt(normal.goldMin,normal.goldMax);
            const rawYuanbao=reward?(reward.yuanbaoChanceBps!==undefined&&this.random(s)>=reward.yuanbaoChanceBps/10000?0:randomInt(reward.yuanbaoMin,reward.yuanbaoMax)):boss?randomInt(boss.yuanbaoMin,boss.yuanbaoMax):0;
            const gold=Math.round(rawGold*MULTIPLAYER_CURRENCY_MULTIPLIER);
            const yuanbao=Math.round(rawYuanbao*MULTIPLAYER_CURRENCY_MULTIPLIER);
            const bonusBps=Math.max(0,equipmentBonusBps)+this.membershipBonus.equipmentDropBonusBps+MULTIPLAYER_DROP_BONUS_BPS;
            const {items,recycleIds,recycledItems}=this.rollPlanLoot(s,plan,bonusBps);
            const before=wholeWalletExperience(s),base=reward?.experience??LEGACY_MONSTER_ECONOMY.baseExperience[boss?'boss':'normal'];
            grantWalletExperience(s,base*(10000+this.membershipBonus.experienceBonusBps+MULTIPLAYER_EXPERIENCE_BONUS_BPS)/10);
            s.gold+=gold;s.yuanbao+=yuanbao;s.lastClock=now;
            const recycled=recycleIds.length?this.settleRecycle(s,recycleIds,'automatic'):{gold:0,yuanbao:0};
            return {gold:gold+recycled.gold,yuanbao:yuanbao+recycled.yuanbao,items,experience:wholeWalletExperience(s)-before,boss:isBoss,respawnMs,eventId:'multi:'+killId,
                ...(recycleIds.length?{autoRecycled:{...recycled,items:recycledItems}}:{})};
        });
        this.claimedMultiplayerKills.add(killId);
        return receipt;
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
    destroy(){this.listeners.clear();}
}
