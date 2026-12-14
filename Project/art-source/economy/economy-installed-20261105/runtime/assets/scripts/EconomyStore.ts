import { itemAttributeBonus } from './CharacterAttributes';
import type { EquipmentItem, SkillId } from './ProjectUIState';
import type { Slot } from './Equipment';

export const ECONOMY_KEY='project.economy.v1';
const SKILLS:SkillId[]=['gongsha','cisha','liehuo','kaitian','zhuri'];
const SLOTS:Slot[]=['weapon','outfit','necklace','braceletLeft','braceletRight','ringLeft','ringRight'];
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const integer=(n:any)=>Number.isSafeInteger(n)&&n>=0;
export interface Money {gold:number;yuanbao:number}
export interface EquipmentInstance {
    instanceId:string;catalogId:string;enhancement:number;locked:boolean;protected:boolean;
    invested:Money;credit:Money;
}
export interface EconomySave extends Money {
    version:1;revision:number;nextId:number;rng:number;vip:number;stone:number;
    skills:Record<SkillId,number>;instances:EquipmentInstance[];equipped:Partial<Record<Slot,string>>;
    spawns:Record<string,{generation:number;availableAt:number}>;
    bossDay:string;bossCount:number;experienceMilli:number;lastClock:number;
}
export interface EconomyStorage {getItem(key:string):string|null;setItem(key:string,value:string):void}
export interface RewardReceipt extends Money {items:string[];experience:number;boss:boolean;limited:boolean;respawnMs:number;eventId:string}

/** Local-character transactions persist currency, instances, progression and spawn receipts together. */
export class EconomyStore {
    private state:EconomySave;private raw:string|null;private listeners=new Set<()=>void>();
    constructor(readonly config:any,readonly catalog:EquipmentItem[],readonly stones:EquipmentItem[],
        private storage:EconomyStorage,legacyEquipment:any={},readonly key=ECONOMY_KEY,private clock=()=>Date.now()){
        this.validateConfig();this.raw=storage.getItem(key);
        if(this.raw!==null){
            try{this.state=JSON.parse(this.raw);this.validateSave(this.state);}catch{throw new Error('经济存档无法读取，已保留原存档；请恢复备份后重试');}
        }else{
            const now=this.clock();
            this.state={version:1,revision:0,nextId:1,rng:(now>>>0)||1,gold:config.initialGrant.gold,yuanbao:config.initialGrant.yuanbao,
                vip:0,stone:1,skills:{gongsha:1,cisha:0,liehuo:0,kaitian:0,zhuri:0},instances:[],equipped:{},spawns:{},
                bossDay:this.day(now),bossCount:0,experienceMilli:0,lastClock:now};
            for(const slot of SLOTS){
                const kind=slot.replace(/Left|Right/,''),item=catalog.find(i=>i.id===legacyEquipment?.[slot]&&i.kind===kind)
                    ||((slot==='weapon'||slot==='outfit')?catalog.find(i=>i.kind===kind):null);
                if(item){const instance=this.addInstance(this.state,item.id,true);this.state.equipped[slot]=instance.instanceId;}
            }
            this.validateSave(this.state);this.raw=JSON.stringify(this.state);storage.setItem(key,this.raw);
        }
    }
    private validateConfig(){
        const c=this.config;if(c.version!==1||c.skills.length!==50||c.membership.length!==10||c.bloodstones.length!==8)throw new Error('经济配置版本不正确');
        for(const section of ['skills','membership','bloodstones','recycle','enhancement'])for(const row of c[section]){
            if(!integer(row.gold)||!integer(row.yuanbao))throw new Error('经济费用必须为非负整数');
        }
        if(c.recycle.length!==this.catalog.length||this.catalog.some(i=>!c.recycle.some(r=>r.itemId===i.id)))throw new Error('装备价格与目录不一致');
        for(const row of [...c.normalMonsterRewards,...c.bosses])if(Math.abs(row.equipmentTierWeights.reduce((a:number,b:number)=>a+b,0)-100)>1e-7)throw new Error('掉落权重总和必须为100');
        for(const tier of c.tierOrder)if(!this.catalog.some(i=>i.tier===tier&&c.recycle.some(r=>r.itemId===i.id&&r.randomDropEligible)))throw new Error('掉落品级缺少装备');
    }
    private validateSave(s:EconomySave){
        if(!s||s.version!==1||!integer(s.revision)||!integer(s.gold)||!integer(s.yuanbao)||!integer(s.nextId)||s.nextId<1
            ||!integer(s.vip)||s.vip>10||!integer(s.stone)||s.stone<1||s.stone>8||!integer(s.experienceMilli)
            ||!integer(s.rng)||s.rng>0xffffffff||!integer(s.lastClock)||!Array.isArray(s.instances)||!s.equipped||!s.spawns||!integer(s.bossCount)||typeof s.bossDay!=='string')throw new Error('Invalid save');
        if(SKILLS.some(id=>!integer(s.skills?.[id])||s.skills[id]>10)||s.skills.gongsha<1)throw new Error('Invalid skills');
        const ids=new Set<string>();
        for(const i of s.instances){
            if(typeof i.instanceId!=='string'||ids.has(i.instanceId)||!this.catalog.some(c=>c.id===i.catalogId)
                ||!integer(i.enhancement)||i.enhancement>10||typeof i.protected!=='boolean'||typeof i.locked!=='boolean'
                ||!integer(i.invested?.gold)||!integer(i.invested?.yuanbao)||!integer(i.credit?.gold)||!integer(i.credit?.yuanbao))throw new Error('Invalid equipment');
            ids.add(i.instanceId);
        }
        const worn=new Set<string>();
        for(const [slot,id] of Object.entries(s.equipped)){
            const item=s.instances.find(i=>i.instanceId===id),base=item&&this.catalog.find(c=>c.id===item.catalogId);
            if(!SLOTS.includes(slot as Slot)||!base||base.kind!==slot.replace(/Left|Right/,'')||worn.has(id))throw new Error('Invalid equipped slots');worn.add(id);
        }
        for(const row of Object.values(s.spawns))if(!integer(row.generation)||!integer(row.availableAt))throw new Error('Invalid respawn');
    }
    private transaction<T>(mutate:(s:EconomySave)=>T):T{
        if(this.storage.getItem(this.key)!==this.raw)throw new Error('存档已在另一窗口更新，请刷新后继续');
        const next=clone(this.state),result=mutate(next);next.revision++;this.validateSave(next);
        const raw=JSON.stringify(next);
        try{this.storage.setItem(this.key,raw);}catch{throw new Error('存档写入失败，本次操作未生效');}
        this.state=next;this.raw=raw;for(const fn of this.listeners)try{fn();}catch(error){console.error('Economy view refresh failed',error);}return result;
    }
    private spend(s:EconomySave,m:Money){
        if(!integer(m.gold)||!integer(m.yuanbao))throw new Error('费用无效');
        if(s.gold<m.gold)throw new Error('金币不足');if(s.yuanbao<m.yuanbao)throw new Error('元宝不足');
        s.gold-=m.gold;s.yuanbao-=m.yuanbao;
    }
    private addInstance(s:EconomySave,id:string,protectedItem=false){
        if(!this.catalog.some(i=>i.id===id))throw new Error('装备不存在');
        const instance:EquipmentInstance={instanceId:'eq-'+s.nextId++,catalogId:id,enhancement:0,locked:false,protected:protectedItem,invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0}};
        s.instances.push(instance);return instance;
    }
    get snapshot(){return clone(this.state);}
    get wallet():Money{return {gold:this.state.gold,yuanbao:this.state.yuanbao};}
    get vip(){return this.state.vip;}get stone(){return this.state.stone;}
    get totalExperience(){return Math.floor(this.state.experienceMilli/1000);}
    get membershipBonus(){return this.config.membership[this.vip-1]||{attackBonusBps:0,defenseBonusBps:0,experienceBonusBps:0,equipmentDropBonusBps:0};}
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
        if(row.prerequisiteSkillId&&this.level(row.prerequisiteSkillId)<row.prerequisiteSkillLevel){
            const previous=this.config.skills.find(r=>r.skillId===row.prerequisiteSkillId);return previous.name+'达到'+row.prerequisiteSkillLevel+'级';
        }
        if(this.wallet.gold<row.gold)return '金币不足';if(this.wallet.yuanbao<row.yuanbao)return '元宝不足';return '';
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
        const base=this.catalog.find(i=>i.id===instance.catalogId),bonus=itemAttributeBonus(base,'classic');
        const row=this.config.enhancement.find(r=>r.tier===base.tier&&r.kind===base.kind&&r.toLevel===level);
        const bonusBps=row?.totalAttributeBonusBps||0,attributes=clone(bonus),breakdown:any={};
        for(const key of ['attack','defense','maxHp'] as const){
            const value=bonus[key];if(value===undefined)continue;
            // Final equipment values are integers in both UI and combat (user decision 2026-11-05).
            const scale=(v:number)=>Math.floor((v*(10000+bonusBps)+5000)/10000);
            (attributes as any)[key]=Array.isArray(value)?value.map(scale):scale(value);
            breakdown[key]={base:clone(value),natural:Array.isArray(value)?[0,0]:0,exceptionalCurrent:Array.isArray(value)?[0,0]:0};
        }
        return {...base,id:instance.instanceId,catalogId:base.id,economyItem:true,attack:attributes.attack??base.attack,attributes,
            locked:instance.locked,protected:instance.protected,detail:{enhancementLevel:level,breakdown}} as EquipmentItem;
    }
    get ownedItems(){return this.state.instances.map(i=>this.projectInstance(i));}
    ownedItem(id:string){const i=this.state.instances.find(i=>i.instanceId===id);return i?this.projectInstance(i):null;}
    get equipped(){return {...this.state.equipped};}
    equip(slot:Slot,id:string|null){return this.transaction(s=>{
        if(!SLOTS.includes(slot))throw new Error('装备槽无效');
        if(!id){if(slot==='weapon'||slot==='outfit')throw new Error('武器和衣服需要选择替换装备');delete s.equipped[slot];return;}
        const i=this.instance(id,s),base=this.catalog.find(c=>c.id===i.catalogId);
        if(base.kind!==slot.replace(/Left|Right/,''))throw new Error('装备类型不匹配');
        for(const key of SLOTS)if(s.equipped[key]===id)delete s.equipped[key];s.equipped[slot]=id;
    });}
    isRecyclable(id:string){const i=this.state.instances.find(i=>i.instanceId===id);return !!i&&!i.protected&&!i.locked&&!Object.values(this.state.equipped).includes(id);}
    recycleQuote(ids:readonly string[]):Money{
        if(new Set(ids).size!==ids.length)throw new Error('回收清单包含重复装备');const result={gold:0,yuanbao:0};
        for(const id of ids){if(!this.isRecyclable(id))throw new Error('装备已佩戴、锁定或受保护');
            const row=this.config.recycle.find(r=>r.itemId===this.instance(id).catalogId);if(!row)throw new Error('回收价格未配置');result.gold+=row.gold;result.yuanbao+=row.yuanbao;}
        return result;
    }
    recycle(ids:readonly string[],confirmEnhanced=false){return this.transaction(s=>{
        if(!ids.length)throw new Error('请先勾选装备');const quote=this.recycleQuote(ids);
        if(ids.some(id=>this.instance(id).enhancement>0)&&(!confirmEnhanced||ids.length!==1))throw new Error('强化装备需逐件确认，强化费用不返还');
        s.instances=s.instances.filter(i=>!ids.includes(i.instanceId));s.gold+=quote.gold;s.yuanbao+=quote.yuanbao;return quote;
    });}
    enhancementQuote(id:string){
        const instance=this.instance(id),base=this.catalog.find(i=>i.id===instance.catalogId);
        if(this.config.recycle.find(r=>r.itemId===base.id)?.attributePending)throw new Error('该装备属性待确认');
        const row=this.config.enhancement.find(r=>r.tier===base.tier&&r.kind===base.kind&&r.fromLevel===instance.enhancement);
        if(!row)return null;
        return {...row,gold:Math.max(0,row.gold-instance.credit.gold),yuanbao:Math.max(0,row.yuanbao-instance.credit.yuanbao),
            next:this.projectInstance(instance,instance.enhancement+1)};
    }
    enhance(id:string,expected=this.instance(id).enhancement){return this.transaction(s=>{
        const i=this.instance(id,s);if(i.enhancement!==expected)throw new Error('强化等级已变更');const q=this.enhancementQuote(id);if(!q)throw new Error('装备已满级');
        const full=this.config.enhancement.find(r=>r.tier===q.tier&&r.kind===q.kind&&r.toLevel===q.toLevel);
        this.spend(s,q);i.credit.gold=Math.max(0,i.credit.gold-full.gold);i.credit.yuanbao=Math.max(0,i.credit.yuanbao-full.yuanbao);
        i.invested.gold+=q.gold;i.invested.yuanbao+=q.yuanbao;return ++i.enhancement;
    });}
    transferQuote(sourceId:string,targetId:string){
        if(sourceId===targetId)throw new Error('请选择另一件装备');const source=this.instance(sourceId),target=this.instance(targetId);
        const from=this.catalog.find(i=>i.id===source.catalogId),to=this.catalog.find(i=>i.id===target.catalogId);
        if(from.kind!==to.kind||target.enhancement!==0||source.enhancement===0)throw new Error('只能转移到同类未强化装备');
        if(this.config.recycle.find(r=>r.itemId===to.id)?.attributePending)throw new Error('目标属性待确认');
        const rows=this.config.enhancement.filter(r=>r.kind===to.kind&&r.tier===to.tier&&r.toLevel<=source.enhancement);
        const required={gold:rows.reduce((n,r)=>n+r.gold,0),yuanbao:rows.reduce((n,r)=>n+r.yuanbao,0)};
        const funds={gold:source.invested.gold+target.credit.gold,yuanbao:source.invested.yuanbao+target.credit.yuanbao};
        return {level:source.enhancement,gold:this.config.transfer.goldFee+Math.max(0,required.gold-funds.gold),yuanbao:Math.max(0,required.yuanbao-funds.yuanbao),
            credit:{gold:Math.max(0,funds.gold-required.gold),yuanbao:Math.max(0,funds.yuanbao-required.yuanbao)},
            invested:{gold:Math.max(funds.gold,required.gold),yuanbao:Math.max(funds.yuanbao,required.yuanbao)}};
    }
    transfer(sourceId:string,targetId:string){return this.transaction(s=>{
        const quote=this.transferQuote(sourceId,targetId);this.spend(s,quote);const from=this.instance(sourceId,s),to=this.instance(targetId,s);
        from.enhancement=0;from.invested={gold:0,yuanbao:0};from.credit={gold:0,yuanbao:0};
        to.enhancement=quote.level;to.credit=quote.credit;to.invested=quote.invested;return quote;
    });}
    day(now:number){return new Date(now+8*3600000).toISOString().slice(0,10);}
    now(){return Math.max(this.clock(),this.state.lastClock);}
    spawnState(key:string){return {...(this.state.spawns[key]||{generation:0,availableAt:0})};}
    rewardPlan(mapId:string,kind:string){
        const boss=this.config.bosses.find(b=>b.enabled&&b.id===this.config.bossBindings[kind]&&b.currentDeployedMapId===mapId);
        const normal=this.config.normalMonsterRewards.find(r=>r.mapId===mapId);
        if(!normal)return null;return {boss,normal,respawnMs:boss?boss.respawnMinutes*60000:normal.proposedRespawnMs};
    }
    private random(s:EconomySave){let x=s.rng;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0||1;return s.rng/4294967296;}
    claimKill(key:string,generation:number,mapId:string,kind:string,equipmentBonusBps=0):RewardReceipt|null{
        const plan=this.rewardPlan(mapId,kind),now=this.now(),old=this.spawnState(key);
        if(!plan||old.generation!==generation||old.availableAt>now)return null;
        return this.transaction(s=>{
            const {boss,normal,respawnMs}=plan,day=this.day(now);if(day>s.bossDay){s.bossDay=day;s.bossCount=0;}
            const limited=!!boss&&s.bossCount>=this.config.bossRewardLimit.fullRewardCountPerCharacterPerDay;
            const randomInt=(a:number,b:number)=>a+Math.floor(this.random(s)*(b-a+1));
            const gold=boss?Math.floor(boss.gold*(limited?0.2:1)):randomInt(normal.goldMin,normal.goldMax);
            const yuanbao=boss&&!limited?randomInt(boss.yuanbaoMin,boss.yuanbaoMax):0;
            const bonus=1+(Math.max(0,equipmentBonusBps)+this.membershipBonus.equipmentDropBonusBps)/10000;
            let rolls=0;
            if(!limited){if(boss)rolls=boss.guaranteedEquipmentRolls+(this.random(s)<Math.min(1,boss.extraEquipmentChanceBps/10000*bonus)?1:0);
                else rolls=this.random(s)<Math.min(1,normal.equipmentChanceBps/10000*bonus)?1:0;}
            const items:string[]=[],weights=(boss||normal).equipmentTierWeights;
            for(let n=0;n<rolls;n++){
                let r=this.random(s)*100,tier=this.config.tierOrder[weights.length-1];
                for(let j=0;j<weights.length;j++){r-=weights[j];if(r<0){tier=this.config.tierOrder[j];break;}}
                const choices=this.catalog.filter(i=>i.tier===tier&&this.config.recycle.some(p=>p.itemId===i.id&&p.randomDropEligible));
                if(!choices.length)throw new Error('掉落配置缺少装备');const item=choices[Math.floor(this.random(s)*choices.length)];
                this.addInstance(s,item.id);items.push(item.id);
            }
            const before=Math.floor(s.experienceMilli/1000),base=this.config.baseExperience[boss?'boss':'normal'];
            s.experienceMilli+=base*(10000+this.membershipBonus.experienceBonusBps)/10;
            s.gold+=gold;s.yuanbao+=yuanbao;s.lastClock=now;if(boss&&!limited)s.bossCount++;
            s.spawns[key]={generation:generation+1,availableAt:now+respawnMs};
            return {gold,yuanbao,items,experience:Math.floor(s.experienceMilli/1000)-before,boss:!!boss,limited,respawnMs,eventId:key+':'+generation};
        });
    }
    get remainingBossRewards(){const count=this.day(this.now())>this.state.bossDay?0:this.state.bossCount;return Math.max(0,this.config.bossRewardLimit.fullRewardCountPerCharacterPerDay-count);}
    subscribe(fn:()=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
    destroy(){this.listeners.clear();}
}
