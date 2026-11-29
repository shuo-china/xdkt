import { MONSTER_TEMPLATES, monsterTemplateForMap } from './MonsterTemplates';
import { getSpawnRule, MAP_MONSTER_SPAWNS } from './MapMonsterSpawns';
import { LEGACY_MONSTER_ECONOMY } from './MonsterRewards';
import { createMonsterLoot, MonsterLootContent, dropChance } from './MonsterLootTables';
import { baseItemAttributes } from './CharacterAttributes';
import { cumulativeExperience, WarriorProgression } from './WarriorProgression';
import { enhancementTerms, validateEnhancementRules } from './EquipmentEnhancementRules';
import { EquipmentDropBonus, MAX_DROP_BONUS_PERCENT, projectDropAttributes, rollDropBonus, validDropBonus } from './EquipmentDropAttributes';
import { WeaponAffix, rollWeaponAffixes, validWeaponAffixes } from './WeaponAffixes';
import type { EquipmentItem, SkillId } from './ProjectUIState';
import { canWearEquipment, requireEquipmentLevel } from './Equipment';
import type { Slot } from './Equipment';
import { EquipmentMarket } from './EquipmentMarket';
import { PlayerSaveError, PlayerSaveStorage } from './PlayerSaveStorage';
import type { Point } from './Battle';
export { shopEquipmentEligible, compareShopEquipment } from './EquipmentMarket';

export const ECONOMY_KEY='project.economy.v1';
const SKILLS:SkillId[]=['gongsha','cisha','liehuo','kaitian','zhuri'];
const SLOTS:Slot[]=['weapon','outfit','necklace','braceletLeft','braceletRight','ringLeft','ringRight'];
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const integer=(n:any)=>Number.isSafeInteger(n)&&n>=0;
// Older boss receipts saved the deadline without recording the interval used to set it.
const LEGACY_BOSS_MINUTES:Record<string,number>={
    squareForest:10, centipedeCave:10, lostDesert:10,
    womaForestTemple:30, womaTemple:45, demonDragonWasteland:90,
};
export interface Money {gold:number;yuanbao:number}
export const REVIVAL_COST=5;
export const MATURITY_MS=150*3600000;
const LEVEL_80_XP=cumulativeExperience(80);
export interface EquipmentInstance {
    instanceId:string;catalogId:string;enhancement:number;locked:boolean;
    /** Format 1 starter-grant marker, retained for compatibility with earlier readers. */
    protected:boolean;
    invested:Money;credit:Money;shopPurchased?:boolean;naturalBonus?:EquipmentDropBonus;
    /** An empty array is a completed zero-line roll. Older weapon instances have no field. */
    weaponAffixes?:WeaponAffix[];
}
interface SpawnReceipt {
    generation:number;availableAt:number;respawnMs?:number;deathPosition?:Readonly<Point>;
}
export interface EconomySave extends Money {
    activePlayMs?:number;receivedDragon?:true;
    legacyLevel80?:true;legacyWeapon10?:true;
    pendingDefeat?:true;
    redeemedGiftCodes?:string[];
    version:1;skillRulesVersion?:2;ownerEquipmentReset20261116?:true;revision:number;nextId:number;rng:number;enhancementRng?:number;dropBonusRng?:number;vip:number;stone:number;
    skills:Record<SkillId,number>;instances:EquipmentInstance[];equipped:Partial<Record<Slot,string>>;
    spawns:Record<string,SpawnReceipt>;
    /** Ignored legacy daily-limit fields remain readable in existing saves. */
    bossDay?:string;bossCount?:number;experienceMilli:number;lastClock:number;
    /** Device time sampled at lastClock when restoring a character on a slower clock. */
    spawnClockWall?:number;
    weaponAffixRng?:number;
}
export interface EconomyStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}
export interface RewardReceipt extends Money {items:string[];experience:number;boss:boolean;respawnMs:number;eventId:string}

/** Local-character transactions persist currency, instances, progression and spawn receipts together. */
export class EconomyStore {
    private lastWall:number;
    private rollbackClock:{logical:number;steady:number}|null=null;
    private clockNeedsCheckpoint=false;
    private pendingPlayMs=0;
    private readonly market:EquipmentMarket;
    private state:EconomySave;private raw:string|null;private listeners=new Set<()=>void>();
    constructor(readonly config:any,readonly catalog:EquipmentItem[],readonly stones:EquipmentItem[],
        private storage:EconomyStorage,legacyEquipment:any={},readonly key=ECONOMY_KEY,private clock=()=>Date.now(),readonly monsterLoot:MonsterLootContent=createMonsterLoot(catalog),
        private steadyClock=()=>performance.now()){
        this.lastWall=this.clock();
        this.market=new EquipmentMarket(catalog,config.recycle);
        this.validateConfig();this.raw=storage.getItem(key);
        if(this.raw!==null){
            try{this.state=JSON.parse(this.raw);this.validateSave(this.state);}catch{
                if(storage instanceof PlayerSaveStorage)throw new PlayerSaveError('角色存档无法读取，原进度已保留。');
                throw new Error('经济存档无法读取，已保留原存档；请恢复备份后重试');
            }
            const savedWall=this.state.spawnClockWall??this.state.lastClock;
            const clockRolledBack=this.lastWall<savedWall;
            const logicalAtOpen=this.state.lastClock+Math.max(0,this.lastWall-savedWall);
            if(logicalAtOpen>this.lastWall)this.rollbackClock={logical:logicalAtOpen,steady:this.steadyClock()};
            const migratePlay=this.state.activePlayMs===undefined;
            const characterLevel=this.characterLevel;
            const underLevelSlots=SLOTS.filter(slot=>{
                const id=this.state.equipped[slot];
                return id&&!canWearEquipment(this.market.items.get(this.instance(id).catalogId),characterLevel);
            });
            const bossTimers=this.retimedBossSpawns();
            const needsAffixes=this.state.instances.some(i=>i.weaponAffixes===undefined&&this.market.items.get(i.catalogId).kind==='weapon');
            if(clockRolledBack||migratePlay||this.state.skillRulesVersion!==2||underLevelSlots.length||Object.keys(bossTimers).length||needsAffixes)this.transaction(s=>{
                if(migratePlay){
                    s.activePlayMs=0;
                    if(characterLevel>=80)s.legacyLevel80=true;
                    if(s.instances.some(i=>i.enhancement>=10&&this.market.items.get(i.catalogId).kind==='weapon'))s.legacyWeapon10=true;
                    if(s.instances.some(i=>this.market.items.get(i.catalogId).tier==='天龙'))s.receivedDragon=true;
                }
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
                vip:config.initialGrant.vip??0,stone:1,skills:{gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0},instances:[],equipped:{},spawns:{},
                experienceMilli:0,activePlayMs:0,lastClock:now};
            for(const slot of SLOTS){
                const kind=slot.replace(/Left|Right/,''),starterId=config.initialGrant.equipment?.[slot];
                const item=catalog.find(i=>i.id===legacyEquipment?.[slot]&&i.kind===kind)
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
        for(const rows of Object.values(MAP_MONSTER_SPAWNS))for(const row of rows){
            const saved=this.state.spawns[row.spawnId];
            if(!saved||saved.availableAt<=now||MONSTER_TEMPLATES[row.monsterId]?.category!=='boss')continue;
            const previous=saved.respawnMs??LEGACY_BOSS_MINUTES[row.mapId]*60000;
            const interval=row.respawn.delayMs;
            if(previous>0&&previous!==interval){
                const killedAt=saved.availableAt-previous;
                changes[row.spawnId]={...saved,availableAt:Math.max(0,killedAt+interval),respawnMs:interval};
            }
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
        if(c.dropAttributeChanceBps!==undefined){
            const chances=[c.dropAttributeChanceBps?.normal,c.dropAttributeChanceBps?.boss];
            if(chances.some(chance=>!integer(chance)||chance>10000))throw new Error('装备附加属性概率配置无效');
        }
        for(const item of this.catalog){
            if(!integer(item.requiredLevel)||item.requiredLevel<1)throw new Error(item.name+'缺少有效的穿戴等级');
            if(!c.enhancement.baseCosts.some(r=>r.tier===item.tier&&r.kind===item.kind))throw new Error('装备强化费用缺失');
        }
        for(const row of [...LEGACY_MONSTER_ECONOMY.normalMonsterRewards,...LEGACY_MONSTER_ECONOMY.bosses])if(Math.abs(row.equipmentTierWeights.reduce((a:number,b:number)=>a+b,0)-100)>1e-7)throw new Error('掉落权重总和必须为100');
        for(const tier of c.tierOrder)if(!this.catalog.some(i=>i.tier===tier&&c.recycle.some(r=>r.itemId===i.id&&r.randomDropEligible)))throw new Error('掉落品级缺少装备');
        for(const template of Object.values(MONSTER_TEMPLATES))if(template.reward)this.validateMonsterReward(template.reward);
        for(const rows of Object.values(MAP_MONSTER_SPAWNS))for(const spawn of rows){
            const template=monsterTemplateForMap(spawn.mapId,spawn.monsterId);if(!template?.enabled||template.status!=='field')throw new Error('Invalid field monster');
            this.validateMonsterReward({...template.reward,...spawn.rewardOverride});
        }
        const tables=this.monsterLoot;
        if(!tables||!tables.groups||!tables.tables)throw new Error('Invalid monster loot tables');
        const allIds:string[]=Object.values(tables.groups).flat();
        if(allIds.length!==this.catalog.length||new Set(allIds).size!==allIds.length||this.catalog.some(i=>!allIds.includes(i.id)))throw new Error('Incomplete loot groups');
        for(const group of Object.values(tables.groups))if(!Array.isArray(group)||!group.some(id=>c.recycle.some(r=>r.itemId===id&&r.randomDropEligible)))throw new Error('No eligible loot in group');
        for(const row of Object.values(tables.tables)){
            const weights=Object.entries(row.weights||{});
            const total=row.weightTotal??100;
            if(row.mode!=='singleWeighted'||!['equipment','none'].includes(row.bonusScope)
                ||!Number.isFinite(row.chanceBps)||!integer(row.chanceBps*10)||row.chanceBps>10000
                ||!integer(total)||total===0||!weights.length||weights.some(([name,n])=>!tables.groups[name]||!integer(n))
                ||weights.reduce((sum,[,n])=>sum+n,0)!==total)throw new Error('Invalid weighted loot table');
            const ids=new Set<string>();if(!Array.isArray(row.independent))throw new Error('Invalid independent loot');
            for(const entry of row.independent){
                if(!entry.id||ids.has(entry.id)||!integer(entry.chanceBps)||entry.chanceBps>10000||!integer(entry.quantity)||entry.quantity<1||!['equipment','none'].includes(entry.bonusScope)||!this.catalog.some(i=>i.id===entry.catalogId&&c.recycle.some(r=>r.itemId===i.id&&r.randomDropEligible)))throw new Error('Invalid independent loot entry');
                ids.add(entry.id);
            }
        }
    }
    private validateMonsterReward(row:any){
        if(![row.experience,row.goldMin,row.goldMax,row.yuanbaoMin,row.yuanbaoMax].every(integer)||row.goldMin>row.goldMax||row.yuanbaoMin>row.yuanbaoMax||(row.yuanbaoChanceBps!==undefined&&(!integer(row.yuanbaoChanceBps)||row.yuanbaoChanceBps>10000))||!this.monsterLoot?.tables[row.lootTableId])throw new Error('Invalid monster reward');
    }
    private validateSave(s:EconomySave){
        if(!s||s.version!==1||!integer(s.revision)||!integer(s.gold)||!integer(s.yuanbao)||!integer(s.nextId)||s.nextId<1
            ||!integer(s.vip)||s.vip>10||!integer(s.stone)||s.stone<1||s.stone>8||!integer(s.experienceMilli)
            ||!integer(s.rng)||s.rng>0xffffffff||!integer(s.lastClock)||!Array.isArray(s.instances)||!s.equipped||!s.spawns||(s.bossCount!==undefined&&!integer(s.bossCount))||(s.bossDay!==undefined&&typeof s.bossDay!=='string'))throw new Error('Invalid save');
        if(s.spawnClockWall!==undefined&&(!integer(s.spawnClockWall)||s.spawnClockWall>s.lastClock))throw new Error('Invalid spawn clock');
        if((s.activePlayMs!==undefined&&(!integer(s.activePlayMs)||s.activePlayMs>MATURITY_MS))
            ||[s.receivedDragon,s.legacyLevel80,s.legacyWeapon10].some(flag=>flag!==undefined&&flag!==true))throw new Error('Invalid maturity progress');
        if(s.skillRulesVersion!==undefined&&s.skillRulesVersion!==2)throw new Error('Invalid skill version');
        if(s.pendingDefeat!==undefined&&s.pendingDefeat!==true)throw new Error('Invalid defeat state');
        if(s.redeemedGiftCodes!==undefined&&(!Array.isArray(s.redeemedGiftCodes)
            ||s.redeemedGiftCodes.some(code=>typeof code!=='string'||!code||code!==code.trim().toLowerCase())
            ||new Set(s.redeemedGiftCodes).size!==s.redeemedGiftCodes.length))throw new Error('Invalid gift code history');
        if(SKILLS.some(id=>!integer(s.skills?.[id])||s.skills[id]>(s.skillRulesVersion===2?4:10)))throw new Error('Invalid skills');
        if(s.enhancementRng!==undefined&&(!integer(s.enhancementRng)||s.enhancementRng<1||s.enhancementRng>0xffffffff))throw new Error('Invalid enhancement random state');
        if(s.dropBonusRng!==undefined&&(!integer(s.dropBonusRng)||s.dropBonusRng<1||s.dropBonusRng>0xffffffff))throw new Error('Invalid equipment bonus random state');
        if(s.weaponAffixRng!==undefined&&(!integer(s.weaponAffixRng)||s.weaponAffixRng<1||s.weaponAffixRng>0xffffffff))throw new Error('Invalid weapon affix random state');
        const ids=new Set<string>();
        for(const i of s.instances){
            if(typeof i.instanceId!=='string'||ids.has(i.instanceId)||!this.market.items.has(i.catalogId)
                ||!integer(i.enhancement)||typeof i.protected!=='boolean'||typeof i.locked!=='boolean'
                ||(i.shopPurchased!==undefined&&typeof i.shopPurchased!=='boolean')
                ||(i.naturalBonus!==undefined&&(i.shopPurchased||!validDropBonus(i.naturalBonus)))
                ||!integer(i.invested?.gold)||!integer(i.invested?.yuanbao)||!integer(i.credit?.gold)||!integer(i.credit?.yuanbao))throw new Error('Invalid equipment');
            if(i.weaponAffixes!==undefined){
                const item=this.market.items.get(i.catalogId);
                if(item.kind!=='weapon'||!validWeaponAffixes(i.weaponAffixes,item.tier,Object.keys(i.naturalBonus??{}).length))
                    throw new Error('Invalid weapon affixes');
            }
            ids.add(i.instanceId);
        }
        const worn=new Set<string>();
        for(const [slot,id] of Object.entries(s.equipped)){
            const item=s.instances.find(i=>i.instanceId===id),base=item&&this.catalog.find(c=>c.id===item.catalogId);
            if(!SLOTS.includes(slot as Slot)||!base||base.kind!==slot.replace(/Left|Right/,'')||worn.has(id))throw new Error('Invalid equipped slots');worn.add(id);
        }
        for(const row of Object.values(s.spawns))if(!integer(row.generation)||!integer(row.availableAt)
            ||(row.respawnMs!==undefined&&(!integer(row.respawnMs)||row.respawnMs===0))
            ||(row.deathPosition!==undefined&&(!Number.isFinite(row.deathPosition?.x)||!Number.isFinite(row.deathPosition?.y))))throw new Error('Invalid respawn');
    }
    private transaction<T>(mutate:(s:EconomySave)=>T,notify=true):T{
        if(this.storage.getItem(this.key)!==this.raw)throw new Error('存档已在另一窗口更新，请刷新后继续');
        const next=clone(this.state);
        if(this.pendingPlayMs)next.activePlayMs=this.activePlayMs;
        const result=mutate(next);
        if(this.rollbackClock||next.spawnClockWall!==undefined){
            next.lastClock=this.now();
            if(this.rollbackClock)next.spawnClockWall=this.lastWall;
            else delete next.spawnClockWall;
        }
        next.revision++;this.validateSave(next);
        const raw=JSON.stringify(next);
        try{this.storage.setItem(this.key,raw);}catch{throw new Error('存档写入失败，本次操作未生效');}
        this.state=next;this.raw=raw;this.pendingPlayMs=0;this.clockNeedsCheckpoint=false;if(notify)for(const fn of this.listeners)try{fn();}catch(error){console.error('Economy view refresh failed',error);}return result;
    }
    private spend(s:EconomySave,m:Money){
        if(!integer(m.gold)||!integer(m.yuanbao))throw new Error('费用无效');
        if(s.gold<m.gold)throw new Error('金币不足');if(s.yuanbao<m.yuanbao)throw new Error('钻石不足');
        s.gold-=m.gold;s.yuanbao-=m.yuanbao;
    }
    private assignWeaponAffixes(s:EconomySave,instance:EquipmentInstance){
        const item=this.market.items.get(instance.catalogId);
        if(item.kind!=='weapon'||instance.weaponAffixes!==undefined)return;
        const existingLines=Object.keys(instance.naturalBonus??{}).length;
        instance.weaponAffixes=rollWeaponAffixes(item.tier,()=>this.random(s,'weaponAffixRng'),existingLines);
    }
    private addInstance(s:EconomySave,id:string){
        if(!this.market.items.has(id))throw new Error('装备不存在');
        const instance:EquipmentInstance={instanceId:'eq-'+s.nextId++,catalogId:id,enhancement:0,locked:false,protected:false,invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0}};
        this.assignWeaponAffixes(s,instance);
        s.instances.push(instance);return instance;
    }
    get snapshot(){return clone(this.state);}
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
                s.experienceMilli=0;s.activePlayMs=0;delete s.receivedDragon;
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
    recordDefeat(){if(!this.pendingDefeat)this.transaction(s=>{s.pendingDefeat=true;});}
    finishTownRecovery(){if(this.pendingDefeat)this.transaction(s=>{delete s.pendingDefeat;});}
    spendRevival(){this.transaction(s=>{this.spend(s,{gold:0,yuanbao:REVIVAL_COST});delete s.pendingDefeat;});}
    spendTravel(cost:Money){return this.transaction(s=>{
        this.spend(s,cost);
        // A recovered town can retry clearing its marker with the next successful departure.
        delete s.pendingDefeat;
    });}
    spendTravelGold(amount:number){return this.spendTravel({gold:amount,yuanbao:0});}
    get vip(){return this.state.vip;}get stone(){return this.state.stone;}
    get activePlayMs(){return Math.min(MATURITY_MS,(this.state.activePlayMs??0)+Math.floor(this.pendingPlayMs));}
    get maturityRemaining(){const minutes=Math.ceil((MATURITY_MS-this.activePlayMs)/60000);return minutes ? '还需'+Math.floor(minutes/60)+'小时'+minutes%60+'分' : '';}
    get dragonProgress(){
        const ready=this.state.receivedDragon||(this.activePlayMs>=MATURITY_MS&&this.characterLevel>=75);
        return ready?'魔龙教主 · 天龙基础爆率 0.1%':['天龙基础爆率 0.1%','需75级',this.maturityRemaining].filter(Boolean).join(' · ');
    }
    addActivePlay(ms:number){
        if(!Number.isFinite(ms)||ms<=0||this.state.activePlayMs>=MATURITY_MS)return;
        this.pendingPlayMs+=ms;
        const reached=this.activePlayMs===MATURITY_MS;
        if(reached||this.pendingPlayMs>=30000)this.flushActivePlay(reached||Math.floor(this.state.activePlayMs/60000)!==Math.floor(this.activePlayMs/60000));
    }
    flushActivePlay(notify=false){if(this.pendingPlayMs>=1||this.clockNeedsCheckpoint)this.transaction(()=>{},notify);}
    get level80Hint(){return this.characterLevel===79&&!this.state.legacyLevel80&&this.maturityRemaining?'80级 · '+this.maturityRemaining:'';}
    get totalExperience(){
        const xp=Math.floor(this.state.experienceMilli/1000);
        return this.state.activePlayMs===undefined||this.state.legacyLevel80||this.activePlayMs>=MATURITY_MS?xp:Math.min(xp,LEVEL_80_XP-1);
    }
    get characterLevel(){const progression=new WarriorProgression();progression.grant(this.totalExperience);return progression.level;}
    get membershipBonus(){return this.config.membership[this.vip-1]||{attackSpeedBonusBps:0,experienceBonusBps:0,equipmentDropBonusBps:0,criticalRateBonusBps:0};}
    get nextMembership(){return this.config.membership[this.vip]||null;}
    get nextStone(){return this.config.bloodstones[this.stone]||null;}
    get stoneItem():EquipmentItem{
        const row=this.config.bloodstones[this.stone-1],item=this.stones.find(i=>i.id===row.itemId);
        return {...item,economyItem:true,attributes:{hpRegenMilli:row.hpRegenMilli}};
    }
    level(id:SkillId){return this.state.skills[id]||0;}
    skillRow(id:SkillId,level=this.level(id)){return this.config.skills.find(r=>r.skillId===id&&r.toLevel===level)||null;}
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
        const {attributes,breakdown,additional}=projectDropAttributes(bonus,instance.naturalBonus,level,this.config.enhancement,instance.weaponAffixes);
        return {...base,id:instance.instanceId,catalogId:base.id,economyItem:true,attack:attributes.attack??base.attack,attributes,
            locked:instance.locked,detail:{enhancementLevel:level,hasNaturalBonus:additional.length>0,breakdown,additional}} as EquipmentItem;
    }
    get ownedItems(){return this.state.instances.map(i=>this.projectInstance(i));}
    ownedItem(id:string){const i=this.state.instances.find(i=>i.instanceId===id);return i?this.projectInstance(i):null;}
    get equipped(){return {...this.state.equipped};}
    equip(slot:Slot,id:string|null){return this.transaction(s=>{
        if(!SLOTS.includes(slot))throw new Error('装备槽无效');
        if(!id){delete s.equipped[slot];return;}
        const i=this.instance(id,s),base=this.market.items.get(i.catalogId);
        if(base.kind!==slot.replace(/Left|Right/,''))throw new Error('装备类型不匹配');
        requireEquipmentLevel(base,this.characterLevel);
        for(const key of SLOTS)if(s.equipped[key]===id)delete s.equipped[key];s.equipped[slot]=id;
    });}
    isRecyclable(id:string){const i=this.state.instances.find(i=>i.instanceId===id);return !!i&&!i.locked&&!Object.values(this.state.equipped).includes(id);}
    recycleQuote(ids:readonly string[]):Money{
        return this.market.recycleQuote(ids,this.state.instances,Object.values(this.state.equipped));
    }
    recycle(ids:readonly string[]){return this.transaction(s=>{
        if(!ids.length)throw new Error('请先勾选装备');const quote=this.recycleQuote(ids);
        const selected=new Set(ids);
        s.instances=s.instances.filter(item=>!selected.has(item.instanceId));s.gold+=quote.gold;s.yuanbao+=quote.yuanbao;return quote;
    });}
    /** Listing and purchase use the same gold quote for each item. */
    shopQuote(id:string):Money{
        return this.market.shopQuote(id);
    }
    buyEquipment(id:string){return this.transaction(s=>{
        const quote=this.shopQuote(id);this.spend(s,quote);const item=this.addInstance(s,id);item.shopPurchased=true;return item.instanceId;
    });}
    enhancementQuote(id:string){
        const instance=this.instance(id),base=this.market.items.get(instance.catalogId);
        if(this.market.prices.get(base.id).attributePending)throw new Error('该装备属性待确认');
        const row=enhancementTerms(this.config.enhancement,base.tier,base.kind,instance.enhancement);
        const gated=base.kind==='weapon'&&row.toLevel>=10&&!this.state.legacyWeapon10;
        const requirement=gated&&(this.characterLevel<78||this.activePlayMs<MATURITY_MS)
            ? ['武器需78级',this.maturityRemaining].filter(Boolean).join(' · '):'';
        return {...row,requirement,fullGold:row.gold,fullYuanbao:row.yuanbao,gold:Math.max(0,row.gold-instance.credit.gold),yuanbao:Math.max(0,row.yuanbao-instance.credit.yuanbao),
            next:this.projectInstance(instance,instance.enhancement+1)};
    }
    enhance(id:string,expected=this.instance(id).enhancement){return this.transaction(s=>{
        const i=this.instance(id,s);if(i.enhancement!==expected)throw new Error('强化等级已变更');const q=this.enhancementQuote(id);
        if(q.requirement)throw new Error(q.requirement);
        this.spend(s,q);i.credit.gold=Math.max(0,i.credit.gold-q.fullGold);i.credit.yuanbao=Math.max(0,i.credit.yuanbao-q.fullYuanbao);
        const success=this.random(s,'enhancementRng')<q.successChance;
        i.invested.gold+=q.gold;i.invested.yuanbao+=q.yuanbao;i.enhancement=success?q.toLevel:q.failureLevel;
        return {success,fromLevel:q.fromLevel,toLevel:i.enhancement,gold:q.gold,yuanbao:q.yuanbao,successChance:q.successChance};
    });}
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
    private random(s:EconomySave,key:'rng'|'enhancementRng'|'dropBonusRng'|'weaponAffixRng'='rng'){
        const seedSalt=key==='weaponAffixRng'?0xc2b2ae35:key==='dropBonusRng'?0x85ebca6b:0x9e3779b9;
        let x=s[key]??((s.rng^seedSalt)>>>0);x=x||1;x^=x<<13;x^=x>>>17;x^=x<<5;s[key]=x>>>0||1;return s[key]/4294967296;
    }
    claimKill(key:string,generation:number,mapId:string,kind:string,equipmentBonusBps=0,deathPosition?:Readonly<Point>):RewardReceipt|null{
        const plan=this.rewardPlan(mapId,kind,key),now=this.now(),old=this.spawnState(key);
        if(!plan||old.generation!==generation||old.availableAt>now)return null;
        return this.transaction(s=>{
            const {boss,normal,drop,reward,isBoss,respawnMs}=plan;
            const randomInt=(a:number,b:number)=>a+Math.floor(this.random(s)*(b-a+1));
            const gold=reward?randomInt(reward.goldMin,reward.goldMax):
                boss?boss.gold:randomInt(normal.goldMin,normal.goldMax);
            const yuanbao=reward?(reward.yuanbaoChanceBps!==undefined&&this.random(s)>=reward.yuanbaoChanceBps/10000?0:randomInt(reward.yuanbaoMin,reward.yuanbaoMax)):boss?randomInt(boss.yuanbaoMin,boss.yuanbaoMax):0;
            const bonusBps=Math.max(0,equipmentBonusBps)+this.membershipBonus.equipmentDropBonusBps;
            const bonus=1+bonusBps/10000;
            let rolls=0;
            if(drop)rolls=this.random(s)<dropChance(drop.chanceBps,drop.bonusScope,bonusBps)?1:0;
                else if(boss)rolls=this.random(s)<Math.min(1,boss.extraEquipmentChanceBps/10000*bonus)?1:0;
                else rolls=this.random(s)<Math.min(1,normal.equipmentChanceBps/10000*bonus)?1:0;
            const items:string[]=[],weights=(boss||normal)?.equipmentTierWeights||[];
            const attributeChance=(this.config.dropAttributeChanceBps?.[isBoss?'boss':'normal']??0)/10000;
            const grantDrop=(id:string)=>{
                if(this.market.items.get(id).tier==='天龙'){
                    if(!s.receivedDragon&&(this.activePlayMs<MATURITY_MS||this.characterLevel<75))return;
                    s.receivedDragon=true;
                }
                const instance=this.addInstance(s,id);
                if(instance.weaponAffixes===undefined&&attributeChance>0&&this.random(s,'dropBonusRng')<attributeChance){
                    const base=baseItemAttributes(this.market.items.get(id),'classic');
                    const points=rollDropBonus(base,()=>1+Math.floor(this.random(s,'dropBonusRng')*MAX_DROP_BONUS_PERCENT));
                    if(points)instance.naturalBonus=points;
                }
                items.push(id);
            };
            for(let n=0;n<rolls;n++){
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
            const before=Math.floor(s.experienceMilli/1000),base=reward?.experience??LEGACY_MONSTER_ECONOMY.baseExperience[boss?'boss':'normal'];
            s.experienceMilli+=base*(10000+this.membershipBonus.experienceBonusBps)/10;
            s.gold+=gold;s.yuanbao+=yuanbao;s.lastClock=now;
            const spawn:SpawnReceipt={generation:generation+1,availableAt:now+respawnMs};
            if(isBoss){
                spawn.respawnMs=respawnMs;
                if(deathPosition)spawn.deathPosition={x:deathPosition.x,y:deathPosition.y};
            }
            s.spawns[key]=spawn;
            return {gold,yuanbao,items,experience:Math.floor(s.experienceMilli/1000)-before,boss:isBoss,respawnMs,eventId:key+':'+generation};
        });
    }
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
    destroy(){this.listeners.clear();}
}
