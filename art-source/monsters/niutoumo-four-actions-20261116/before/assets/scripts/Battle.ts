import { JEV_MONSTER_STATS } from './JevMonsterStats';
import { MONSTERS, MONSTER_BULLETS } from './MonsterConfig';
import { OriginalRandom } from './OriginalRandom';
import { ACTIVE_SKILLS } from './SkillConfig';
import { AttributeItem, AttributeProfile, AttributeRange, CharacterAttributes, HealthRecovery, physicalDamage, resolveAttributes } from './CharacterAttributes';
import { WarriorProgression, ProgressionSave, rollWarriorAttack, randomInt } from './WarriorProgression';
import { ATTRIBUTE_TRIAL_SHEEP } from './AttributeTrial';
import type { EconomyStore, RewardReceipt } from './EconomyStore';
import { cumulativeExperience } from './WarriorProgression';
/** Engine-independent subset of the original FightModule. All distances are Unity world units. */
export interface Point { x: number; y: number }
export interface Obstacle extends Point { radius: number; kind: string }
export interface CollisionGrid {
    columns:number; rows:number; cellWidth:number; cellHeight:number;
    originX:number; originY:number; passable:string[];
}
export interface MapConfig { corpseKingSpawns?: Point[]; blackJawSpiderSpawns?: Point[]; huangquanLeaderSpawns?:Point[]; scorpionSpawns?:Point[]; fireDragonGodSpawns?: Point[]; demonDragonBladesmanSpawns?: Point[]; womaLeaderSpawns?: Point[]; magicDragonLordSpawns?: Point[]; zumaLeaderSpawns?: Point[]; blackMaggotSpawns?: Point[]; centipedeSpawns?: Point[]; id?:string; name?:string; revision?:string; collisionGrid?:CollisionGrid; scene?:any }
export interface MapConfig { blackJawSpiderSpawns?: Point[]; demonDragonBladesmanSpawns?: Point[]; womaLeaderSpawns?: Point[]; magicDragonLordSpawns?: Point[]; zumaLeaderSpawns?: Point[]; blackMaggotSpawns?: Point[]; centipedeSpawns?: Point[]; sheepSpawns?: Point[]; giantWormSpawns?: Point[]; flowerKissSpiderSpawns?: Point[]; evilCentipedeSpawns?: Point[]; steelFangSpiderNewSpawns?: Point[]; niumoKingSpawns?: Point[]; redSnakeSpawns?: Point[]; chickenSpawns?: Point[]; deerSpawns?: Point[]; zumaStatueSpawns?: Point[]; orcSpawns?: Point[]; womaWarlordSpawns?: Point[]; womaGuardSpawns?: Point[]; womaWarriorSpawns?: Point[]; scarecrowSpawns?: Point[]; width: number; height: number; heroSpawn: Point; wolfSpawns: Point[]; redBoarSpawns?: Point[]; zumaGuardianSpawns?: Point[]; whiteBoarSpawns?: Point[]; blackBoarSpawns?: Point[]; scorpionSnakeSpawns?: Point[]; hookCatSpawns?: Point[]; demonDragonBruiserSpawns?: Point[]; bloodZombieSpawns?: Point[]; hongmoPigGuardSpawns?: Point[]; hongmoLeaderSpawns?: Point[]; obstacles: Obstacle[]; seed: number }
export type UnitKind = 'corpseKing' | 'blackJawSpider' | 'huangquanLeader' | 'scorpion' | 'fireDragonGod' | 'demonDragonBladesman' | 'womaLeader' | 'magicDragonLord' | 'zumaLeader' | 'blackMaggot' | 'centipede' | 'sheep' | 'giantWorm' | 'flowerKissSpider' | 'evilCentipede' | 'steelFangSpiderNew' | 'niumoKing' | 'redSnake' | 'chicken' | 'deer' | 'zumaStatue' | 'orc' | 'womaWarlord' | 'womaGuard' | 'womaWarrior' | 'scarecrow' | 'hongmoPigGuard' | 'hongmoLeader' | 'bloodZombie' | 'hero' | 'wolf' | 'redBoar' | 'zumaGuardian' | 'whiteBoar' | 'blackBoar' | 'scorpionSnake' | 'hookCat' | 'demonDragonBruiser';
export type State = 'idle' | 'run' | 'attack' | 'return' | 'die';
export interface Unit extends Point {
    id: number; kind: UnitKind; unitId: number; hp: number; maxHp: number;
    attrs: Record<number,number>; radius: number; hurtRadius: number; speed: number;
    state: State; origin: Point; facing: number; target: number; timer: number;
    searchTimer: number; castPhase: 'none'|'windup'|'reload'; skill: any; alert: number; chase: number;
    defenseRange?:AttributeRange; attackRange?:AttributeRange; castSpeedBps?:number;
    castIntervalMs?:number; lastAttackAt?:number; castAttack?:number;
    experienceReward?:number; experienceGranted?:boolean;
    economyKey?:string;economyGeneration?:number;
}
export interface BattleEvent {reward?:RewardReceipt}
export type PreparedSwordAbility = 'kaitian'|'zhuri';
export type SwordAbility = 'cisha'|'liehuo'|PreparedSwordAbility;
export interface BattleEvent { type: 'spawn'|'attack'|'attack-release'|'attack-cancel'|'skill-ready'|'hit'|'death'|'end'|'experience'; unit: number; target?: number; amount?: number; critical?: boolean; time: number; result?: string; ability?: SwordAbility; direction?: Point; origin?: Point; range?: number; gongshaEnabled?: boolean; cishaEnabled?: boolean; level?:number; levelsGained?:number; experience?:number; requiredExperience?:number }
interface SwordStrike { ability: SwordAbility; origin: Point; direction: Point; cishaEnabled: boolean }
interface Bullet { source: number; target: number; meta: any; age: number; checks: number; validChecks: number; hits: Set<number>; position: Point; sword?: SwordStrike; attack?:number }
export const distance = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
export const clamp = (v:number,a:number,b:number) => Math.max(a,Math.min(v,b));
const div = (a:number,b:number) => Math.trunc(a/b);
/** Passive extension of the ordinary sword hit; it has no separate cast or cooldown. */
export const CISHA = { range:3.8, halfWidth:.26, farDistance:1.5, farDamage:18000 } as const;
/** Classic FlamingSword: arm one upcoming normal swing. Crystal's initial tier is 1.4x with a 10s window. */
export const LIEHUO = { cooldownMs:10000, readyMs:10000, damageMultiplier:14000 } as const;
// The two new skills currently change the next normal swing's VFX only.
// Preserve the existing hit contract until their combat values are explicitly configured.
export const SWORD_VFX_READY_MS = 10000;
/** C# long divisions truncate after every factor (FightDataCalculate.CalBulletDamage). */
export function damage(source:Unit,target:Unit,bullet:any,settings:any,roll:()=>number): {amount:number;critical:boolean} {
    const a=(n:number)=>source.attrs[n]||0, b=(n:number)=>target.attrs[n]||0;
    const up=Math.max(0,a(18)+a(25)), down=Math.max(0,b(19)+b(26));
    const blocked=Math.floor(roll()*10000) < div(b(16)*10000,10000+a(17));
    const p=(settings.FightDefParameter||'3000|250|20|40000').split('|').map(Number);
    const defence=b(22)>0?10000-div(p[0]*clamp(10000-div(p[1]*(10000-p[2]*(b(22)-a(57))+p[3]),10000),0,10000),10000):10000;
    let n=div(a(3)*bullet.dmg,10000);
    for(const ratio of [div((10000+up)*10000,10000+down),defence,10000,10000,10000,10000,10000,div((10000+a(41))*10000,10000+b(42)),blocked?5000:10000]) n=div(n*ratio,10000);
    return {amount:Math.max(1,n),critical:false};
}

export class Battle {
    economy:EconomyStore|null=null;economyError='';
    economyPreferences={gongsha:true,cisha:true,liehuo:true,kaitian:true,zhuri:true};
    private economicSpawns=new Set<string>();
    private resolvedSkills:any=null;
    private get activeSkills(){return this.resolvedSkills||ACTIVE_SKILLS;}
    private spawnKey(kind:string,p:Point){return [this.map.id,kind,p.x,p.y].join('|');}
    attachEconomy(store:EconomyStore,authoritativeMap:MapConfig,eligible=true){
        this.economy=store;this.economicSpawns.clear();
        if(eligible)for(const key of Object.keys(authoritativeMap))if(key.endsWith('Spawns')){
            const kind=key.slice(0,-6);for(const p of authoritativeMap[key]||[])this.economicSpawns.add(this.spawnKey(kind,p));
        }
        this.progression.grant(Math.max(0,store.totalExperience-cumulativeExperience(this.progression.level)-this.progression.experience));
        this.refreshEconomy();this.hero.hp=this.hero.maxHp;
        for(const u of this.units)if(u.kind!=='hero')this.prepareEconomicUnit(u);
    }
    refreshEconomy(){
        if(!this.economy)return;
        const store=this.economy;
        for(const id of ['kaitian','zhuri','liehuo'] as const)this.enabled[id]=store.level(id)>0&&this.economyPreferences[id];
        this.gongshaEnabled=store.level('gongsha')>0&&this.economyPreferences.gongsha;
        this.cishaEnabled=store.level('cisha')>0&&this.economyPreferences.cisha;
        this.resolvedSkills={};for(const id of ['kaitian','zhuri','liehuo'] as const){
            const row=store.skillRow(id);this.resolvedSkills[id]={...ACTIVE_SKILLS[id],multiplier:row?.damageMultiplierBps||ACTIVE_SKILLS[id].multiplier,cooldownMs:row?.cooldownMs||ACTIVE_SKILLS[id].cooldownMs};
        }
        const difference=store.totalExperience-cumulativeExperience(this.progression.level)-this.progression.experience;
        const hp=this.hero.hp,maximum=this.hero.maxHp;
        const change=difference>0?this.progression.grant(difference):null;
        this.applyEquipment(this.equippedItems);
        if(change?.levelsGained&&hp>0)this.hero.hp=Math.min(this.hero.maxHp,hp+Math.max(0,this.hero.maxHp-maximum));
        if(change)this.emit('experience',0,change);
    }
    private prepareEconomicUnit(u:Unit){
        if(!this.economy||u.kind==='hero')return;
        const key=this.spawnKey(u.kind,u.origin);if(!this.economicSpawns.has(key))return;
        const state=this.economy.spawnState(key);u.economyKey=key;u.economyGeneration=state.generation;
        const remaining=state.availableAt-this.economy.now();
        if(remaining>0){u.hp=0;u.state='die';u.castPhase='none';this.respawns.set(u.id,this.time+remaining);}
    }
    attackRange=[30,30]; enabled={kaitian:true,zhuri:true,liehuo:true}; cooldowns={kaitian:0,zhuri:0,liehuo:0};
    private respawns=new Map<number,number>();
    private attributes:CharacterAttributes;
    private recovery=new HealthRecovery();
    private equippedItems:AttributeItem[]=[];
    private progressionListeners=new Set<(save:ProgressionSave)=>void>();

    units: Unit[]=[]; events: BattleEvent[]=[]; result: 'playing'|'victory'|'defeat'='playing';
    gongshaEnabled=true; cishaEnabled=true;
    time=0; kills=0; input:Point={x:0,y:0}; private bullets:Bullet[]=[]; private rng:OriginalRandom;
    private swordStrike:SwordStrike|null=null;
    private liehuoReadyUntil=0; private liehuoCooldownUntil=0;
    private preparedSword:PreparedSwordAbility|null=null;private preparedSwordUntil=0;
    readonly stepMs:number; readonly searchMs:number;
    constructor(public data:any,public map:MapConfig,public readonly attributeProfile:AttributeProfile='legacy',public readonly progression=new WarriorProgression()) {
        this.attributes=resolveAttributes([],attributeProfile,progression.level);this.attackRange=[...this.attributes.attackRange];
        this.stepMs=Number(data.fightsettings.logicalFrameInterval);this.searchMs=Number(data.fightsettings.AlterJudgmentInterval);
        this.restart();
    }
    get hero(){return this.units[0];}
    subscribeProgression(listener:(save:ProgressionSave)=>void){this.progressionListeners.add(listener);return ()=>{this.progressionListeners.delete(listener);};}
    applyEquipment(items:AttributeItem[]){
        this.equippedItems=items.filter(Boolean).map(item=>({...item,attributes:item.attributes?{...item.attributes}:undefined}));
        const value=resolveAttributes(this.equippedItems,this.attributeProfile,this.progression.level,!!this.economy&&this.attributeProfile==='legacy');
        if(this.economy){const bonus=this.economy.membershipBonus;
            if(this.attributeProfile==='classic'){
                value.attackIntervalMs=value.attackIntervalMs*10000/(10000+bonus.attackSpeedBonusBps);
                value.attackSpeedBps=10000000/value.attackIntervalMs;
            }else value.attackSpeedBps=Math.min(20000,value.attackSpeedBps+bonus.attackSpeedBonusBps);
            value.dropRateBonusBps+=bonus.equipmentDropBonusBps;
        }
        this.applyAttributes(value);
    }
    grantExperience(amount:number){
        if(this.attributeProfile!=='classic')return null;
        const change=this.progression.grant(amount);if(!change)return null;
        if(change.levelsGained){
            const hp=this.hero.hp,maximum=this.hero.maxHp;
            this.applyAttributes(resolveAttributes(this.equippedItems,this.attributeProfile,this.progression.level));
            if(hp>0)this.hero.hp=Math.min(this.hero.maxHp,hp+Math.max(0,this.hero.maxHp-maximum));
            if(this.hero.hp===this.hero.maxHp)this.recovery.reset();
        }
        this.emit('experience',0,change);
        for(const listener of this.progressionListeners)listener(this.progression.snapshot());
        return change;
    }
    get characterAttributes():CharacterAttributes {
        const a=this.hero.attrs;
        return {...this.attributes,maxHp:this.hero.maxHp,attackRange:[this.attackRange[0],this.attackRange[1]],
            defenseRange:this.attributeProfile==='classic'||this.economy?[...this.attributes.defenseRange]:[a[22]||0,a[22]||0],
            attackSpeedBps:this.attributeProfile==='classic'?this.attributes.attackSpeedBps:10000+(a[6]||0)};
    }
    applyAttributes(value:CharacterAttributes){
        this.attributes={...value,attackRange:[...value.attackRange],defenseRange:[...value.defenseRange]};
        this.attackRange=[...value.attackRange];
        if(this.attributeProfile!=='classic'&&!this.economy)return;
        const h=this.hero;h.maxHp=value.maxHp;h.hp=Math.min(h.hp,h.maxHp);h.defenseRange=[...value.defenseRange];
        if(this.economy&&this.attributeProfile==='legacy')h.attrs[22]=Math.floor((value.defenseRange[0]+value.defenseRange[1])/2);
        h.attrs[4]=value.maxHp;h.attrs[6]=value.attackSpeedBps-10000;
        if(h.hp<=0||h.hp===h.maxHp)this.recovery.reset();
    }
    /** Original map cells stay authoritative; art does not determine collisions. */
    canOccupy(x:number,y:number,radius=0):boolean {
        const g=this.map.collisionGrid;if(!g)return true;
        const left=Math.floor((x-radius-g.originX)/g.cellWidth),right=Math.floor((x+radius-g.originX)/g.cellWidth);
        const top=Math.floor((g.originY-y-radius)/g.cellHeight),bottom=Math.floor((g.originY-y+radius)/g.cellHeight);
        for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
            if(row>=0&&row<g.rows&&col>=0&&col<g.columns&&g.passable[row]?.[col]==='1')continue;
            if(radius===0)return false;
            const minX=g.originX+col*g.cellWidth,maxY=g.originY-row*g.cellHeight;
            const nearX=clamp(x,minX,minX+g.cellWidth),nearY=clamp(y,maxY-g.cellHeight,maxY);
            if((x-nearX)**2+(y-nearY)**2<radius*radius-1e-9)return false;
        }
        return true;
    }
    private mapDirection(u:Unit,target:Point):Point {
        const direct={x:target.x-u.x,y:target.y-u.y},g=this.map.collisionGrid;if(!g)return direct;
        const distance=Math.hypot(direct.x,direct.y),steps=Math.max(1,Math.ceil(distance/Math.min(g.cellWidth,g.cellHeight)*3));
        let clear=true;
        for(let i=1;i<=steps;i++)if(!this.canOccupy(u.x+direct.x*i/steps,u.y+direct.y*i/steps,u.radius)){clear=false;break;}
        if(clear)return direct;
        const cell=(p:Point)=>({c:Math.floor((p.x-g.originX)/g.cellWidth),r:Math.floor((g.originY-p.y)/g.cellHeight)});
        const start=cell(u),goal=cell(target),startId=start.r*g.columns+start.c,goalId=goal.r*g.columns+goal.c;
        const queue=[startId],parent=new Map<number,number>([[startId,-1]]);
        for(let i=0;i<queue.length;i++){
            const id=queue[i];if(id===goalId)break;const row=Math.floor(id/g.columns),col=id%g.columns;
            for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
                const c=col+dc,r=row+dr,n=r*g.columns+c;if(c<0||c>=g.columns||r<0||r>=g.rows||parent.has(n)||g.passable[r][c]!=='1')continue;
                const x=g.originX+(c+.5)*g.cellWidth,y=g.originY-(r+.5)*g.cellHeight;
                if(!this.canOccupy(x,y,u.radius))continue;parent.set(n,id);queue.push(n);
            }
        }
        if(!parent.has(goalId))return direct;
        let next=goalId;while(parent.get(next)!==startId&&parent.get(next)!==-1)next=parent.get(next);
        const c=next%g.columns,r=Math.floor(next/g.columns);
        return {x:g.originX+(c+.5)*g.cellWidth-u.x,y:g.originY-(r+.5)*g.cellHeight-u.y};
    }
    get enemyCount(){return this.units.length-1;}
    get nextBossRespawnMs(){
        if(!this.economy)return 0;let remaining=0;
        for(const unit of this.units)if(unit.hp<=0&&unit.economyKey&&this.economy.rewardPlan(this.map.id,unit.kind)?.isBoss){
            const wait=Math.max(0,this.economy.spawnState(unit.economyKey).availableAt-this.economy.now());if(wait&&(!remaining||wait<remaining))remaining=wait;
        }
        return remaining;
    }
    get liehuoReady(){return this.liehuoReadyUntil>this.time;}
    get liehuoReadyMs(){return Math.max(0,this.liehuoReadyUntil-this.time);}
    get liehuoCooldown(){return Math.max(0,this.liehuoCooldownUntil-this.time);}
    get swordVfxReady(){return this.preparedSwordUntil>this.time?this.preparedSword:null;}
    get swordVfxReadyMs(){return Math.max(0,this.preparedSwordUntil-this.time);}
    private random=()=>this.rng.sample();
    restart(){
        this.recovery.reset();
        this.respawns.clear();this.cooldowns={kaitian:0,zhuri:0,liehuo:0};this.rng=new OriginalRandom(this.map.seed);this.time=0;this.kills=0;this.result='playing';this.input={x:0,y:0};this.events=[];this.bullets=[];
        this.swordStrike=null;this.liehuoReadyUntil=0;this.liehuoCooldownUntil=0;
        this.preparedSword=null;this.preparedSwordUntil=0;
        this.units=[this.create(0,'hero',this.map.heroSpawn)];
        if(this.attributeProfile==='classic'){this.applyAttributes(this.attributes);this.hero.hp=this.hero.maxHp;}
        for(const kind of ['corpseKing','huangquanLeader','scorpion','fireDragonGod','zumaGuardian','zumaStatue','demonDragonBladesman','womaLeader','magicDragonLord','zumaLeader','redBoar','blackBoar','whiteBoar','blackMaggot','centipede','scorpionSnake','chicken','deer','redSnake','blackJawSpider','steelFangSpiderNew','evilCentipede','flowerKissSpider','giantWorm','sheep','wolf','hookCat','orc','scarecrow','womaWarlord','womaGuard','womaWarrior','niumoKing','bloodZombie','demonDragonBruiser','hongmoPigGuard'] as const)
            for(const point of this.map[kind+'Spawns']||[])this.units.push(this.create(this.units.length,kind,point));
        if(this.economy){this.refreshEconomy();this.hero.hp=this.hero.maxHp;}
    }
    private create(id:number,kind:UnitKind,p:Point):Unit {
        const unitId=kind==='hero'?10001:60020, meta=this.data.unit.find((v:any)=>v.id===unitId);
        const development=this.data.development.find((v:any)=>v.id===meta.developingID),attrs:Record<number,number>={};
        for(let i=1;i<=7;i++){const a=development['attr_'+i];if(a)attrs[a[0]]=a[1];}
        if(kind==='hero'){
            const lv=this.data.hero_level[0];for(let i=1;i<=7;i++){const a=lv['attr_'+i];if(a)attrs[a[0]]=a[1];}
        }else{
            for(const entry of this.data.monster[0].monster_attr.split(',')){const [k,v]=entry.split('|').map(Number);attrs[k]=v;}
        }
        const monster=MONSTERS[kind];
        const reference=JEV_MONSTER_STATS[kind];
        if(monster){attrs[4]=monster.hp;attrs[3]=monster.attack;attrs[5]=monster.speed*100;attrs[6]=0;}
        if(reference){attrs[4]=reference.hp;attrs[3]=reference.attack[0];}
        if(this.attributeProfile==='classic'){
            if(kind==='hero'){attrs[4]=this.attributes.maxHp;attrs[3]=this.attributes.attackRange[0];}
            else if(this.map.id==='attributeTrial'&&kind==='sheep'){
                attrs[4]=ATTRIBUTE_TRIAL_SHEEP.hp;attrs[3]=ATTRIBUTE_TRIAL_SHEEP.attack[0];attrs[8]=0;attrs[10]=5000;
            }
        }
        const trialSheep=this.attributeProfile==='classic'&&this.map.id==='attributeTrial'&&kind==='sheep';
        const result:Unit={id,kind,unitId:monster?monster.unitId:unitId,x:p.x,y:p.y,origin:{...p},hp:attrs[4],maxHp:attrs[4],attrs,
            radius:monster?monster.radius:meta.volume/100,hurtRadius:monster?monster.hurtRadius:meta.damage_volume/100,speed:attrs[5]/100,
            state:'idle',facing:kind==='hero'?1:-1,target:-1,timer:0,searchTimer:0,castPhase:'none',
            skill:trialSheep?{...monster.skill,delayTime:ATTRIBUTE_TRIAL_SHEEP.delayTime,reloadTime:ATTRIBUTE_TRIAL_SHEEP.reloadTime}:monster?{...monster.skill,...(reference?{reloadTime:Math.max(0,reference.intervalMs-monster.skill.delayTime)}:{})}:this.data.skill.find((v:any)=>v.id===meta.skill),
            ...(reference?{attackRange:[...reference.attack] as AttributeRange}:{}),
            ...(trialSheep?{attackRange:[...ATTRIBUTE_TRIAL_SHEEP.attack] as AttributeRange,defenseRange:[...ATTRIBUTE_TRIAL_SHEEP.defense] as AttributeRange,experienceReward:ATTRIBUTE_TRIAL_SHEEP.experience,experienceGranted:false}:{}),
            alert:kind==='hero'?Number(this.data.fightsettings.playerAlterRange.split('|')[0])/100:this.data.monster[0].alert_range/100,
            chase:kind==='hero'?6:this.data.monster[0].chase_range/100};
        this.prepareEconomicUnit(result);return result;
    }
    setInput(x:number,y:number){const n=Math.hypot(x,y);this.input=n>1?{x:x/n,y:y/n}:{x,y};}
    requestLiehuo():boolean {
        if(this.economy&&!this.economy.level('liehuo'))return false;
        if(this.result!=='playing'||this.hero.hp<=0||this.liehuoReady||this.liehuoCooldown>0)return false;
        this.preparedSword=null;this.preparedSwordUntil=0;
        this.liehuoReadyUntil=this.time+LIEHUO.readyMs;this.liehuoCooldownUntil=this.time+LIEHUO.cooldownMs;
        this.emit('skill-ready',this.hero.id,{ability:'liehuo'});return true;
    }
    requestSwordVfx(ability:PreparedSwordAbility):boolean {
        if(this.economy&&!this.economy.level(ability))return false;
        if((ability!=='kaitian'&&ability!=='zhuri')||this.result!=='playing'||this.hero.hp<=0||this.swordVfxReady===ability)return false;
        this.liehuoReadyUntil=0;this.preparedSword=ability;this.preparedSwordUntil=this.time+SWORD_VFX_READY_MS;
        this.emit('skill-ready',this.hero.id,{ability});return true;
    }
    private applyCisha(source:Unit,primaryTarget:number,strike:SwordStrike){
        if(!strike.cishaEnabled)return;
        for(const target of this.units){
            // The primary target already took its ordinary hit. Only the distant sword light pierces.
            if(target.kind==='hero'||target.id===primaryTarget||target.hp<=0)continue;
            const dx=target.x-strike.origin.x,dy=target.y-strike.origin.y;
            const along=dx*strike.direction.x+dy*strike.direction.y,side=Math.abs(dx*strike.direction.y-dy*strike.direction.x);
            if(along<CISHA.farDistance||along>CISHA.range+target.hurtRadius||side>CISHA.halfWidth+target.hurtRadius)continue;
            this.applyHit(source,target,{dmg:this.economy?.skillRow('cisha')?.damageMultiplierBps||CISHA.farDamage},strike.ability);
        }
    }
    private emit(type:BattleEvent['type'],unit:number,extra:Partial<BattleEvent>={}){this.events.push({type,unit,time:this.time,...extra});}
    private nextAbility():SwordAbility {return (['kaitian','zhuri','liehuo'] as const).find(id=>this.enabled[id]&&this.cooldowns[id]<=this.time)||'cisha';}
    private inRange(a:Unit,b:Unit,ability?:SwordAbility){
        if(a.kind==='hero'){
            const selected=ability||this.swordStrike?.ability||this.nextAbility();
            if(selected==='kaitian'||selected==='zhuri')return distance(a,b)<=this.activeSkills[selected].range+b.hurtRadius;
        }
        return distance(a,b)-a.radius-b.radius<=a.skill.range/100;
    }
    private interrupt(u:Unit){
        if(u.kind==='hero'&&this.swordStrike){this.emit('attack-cancel',u.id,{ability:this.swordStrike.ability});this.swordStrike=null;}
        u.castPhase='none';u.timer=0;u.state='idle';
    }
    private scan(u:Unit){
        const current=this.units[u.target];
        // FightDefaultAISystem.Search: retain a living in-range target before nearest selection.
        if(current&&current.hp>0&&distance(u,current)<=u.alert)return;
        const candidates=this.units.filter(v=>v.hp>0&&(v.kind==='hero')!==(u.kind==='hero')&&distance(u,v)<=u.alert);
        candidates.sort((a,b)=>distance(u,a)-distance(u,b)||a.id-b.id);u.target=candidates[0]?.id??-1;
    }
    private move(u:Unit,dir:Point,dt:number){
        const n=Math.hypot(dir.x,dir.y);if(n<.0001){u.state='idle';return;}
        const speed=u.speed*dt/1000,dx=dir.x/n*speed,dy=dir.y/n*speed;
        let x=clamp(u.x+dx,-this.map.width/2+u.radius,this.map.width/2-u.radius);
        let y=clamp(u.y+dy,-this.map.height/2+u.radius,this.map.height/2-u.radius);
        for(const ob of this.map.obstacles){
            const d=Math.hypot(x-ob.x,y-ob.y),r=ob.radius+u.radius;
            if(d<r){const nx=d>1e-5?(x-ob.x)/d:1,ny=d>1e-5?(y-ob.y)/d:0;x=ob.x+nx*r;y=ob.y+ny*r;}
        }
        // Sliding separation keeps pursuing monsters from occupying the same point.
        for(const other of this.units){if(other===u||other.hp<=0)continue;
            const d=Math.hypot(x-other.x,y-other.y),r=(u.radius+other.radius)*.82;
            if(d<r&&d>1e-5){x=other.x+(x-other.x)*r/d;y=other.y+(y-other.y)*r/d;}
        }
        if(this.map.collisionGrid&&!this.canOccupy(x,y,u.radius)){
            if(this.canOccupy(x,u.y,u.radius))y=u.y;
            else if(this.canOccupy(u.x,y,u.radius))x=u.x;
            else{x=u.x;y=u.y;}
        }
        u.x=clamp(x,-this.map.width/2+u.radius,this.map.width/2-u.radius);u.y=clamp(y,-this.map.height/2+u.radius,this.map.height/2-u.radius);
        if(Math.abs(dx)>.001)u.facing=dx>0?1:-1;u.state='run';
    }
    private startAttack(u:Unit,target:Unit,carry=0){
        const timed=this.attributeProfile==='classic'&&(u.kind==='hero'||u.experienceReward!==undefined);
        if(timed&&u.lastAttackAt!==undefined){
            const elapsed=this.time-u.lastAttackAt;
            if(u.kind==='hero'?elapsed<=u.castIntervalMs:elapsed<u.castIntervalMs){u.state='idle';return;}
        }
        u.facing=target.x>=u.x?1:-1;u.state='attack';u.castPhase='windup';
        u.timer=Math.floor(u.skill.delayTime/(1+(u.attrs[6]||0)/10000));
        if(timed){
            u.castIntervalMs=u.kind==='hero'?this.attributes.attackIntervalMs:ATTRIBUTE_TRIAL_SHEEP.delayTime+ATTRIBUTE_TRIAL_SHEEP.reloadTime;
            u.lastAttackAt=this.time;u.castSpeedBps=(u.skill.delayTime+u.skill.reloadTime)*10000/u.castIntervalMs;
            u.timer=u.skill.delayTime*10000/u.castSpeedBps;
        }
        if(u.kind==='hero'){
            const dx=target.x-u.x,dy=target.y-u.y,len=Math.hypot(dx,dy);
            const ability=this.nextAbility();
            u.attrs[3]=this.attributeProfile==='classic'?rollWarriorAttack(this.attackRange,this.random):this.attackRange[0]+Math.floor(this.random()*(this.attackRange[1]-this.attackRange[0]+1));
            if(timed)u.castAttack=u.attrs[3];
            if(ability==='liehuo')this.liehuoReadyUntil=0;
            if(ability==='kaitian'||ability==='zhuri'){this.preparedSword=null;this.preparedSwordUntil=0;}
            this.swordStrike={ability,origin:{x:u.x,y:u.y},direction:len>1e-5?{x:dx/len,y:dy/len}:{x:u.facing,y:0},cishaEnabled:this.cishaEnabled};
            this.emit('attack',u.id,{target:target.id,...this.swordStrike,gongshaEnabled:this.gongshaEnabled,range:ability==='liehuo'?u.skill.range/100+u.radius+target.radius:ability==='cisha'?CISHA.range:this.activeSkills[ability].range});
        }else{
            if(u.attackRange){u.attrs[3]=u.attackRange[0]+randomInt(u.attackRange[1]-u.attackRange[0]+1,this.random);u.castAttack=u.attrs[3];}
            this.emit('attack',u.id,{target:target.id});
        }
    }
    private updateCast(u:Unit,dt:number){
        if(this.attributeProfile==='classic'&&(u.kind==='hero'||u.experienceReward!==undefined)){this.updateClassicCast(u,dt);return;}
        u.timer-=dt;if(u.timer>0)return;
        const target=this.units[u.target];
        if(u.castPhase==='windup'){
            if(!target||target.hp<=0||!this.inRange(u,target)){this.interrupt(u);return;}
            for(const id of u.skill.bullets){const original=MONSTER_BULLETS.find(b=>b.id===id)||this.data.bullet.find((v:any)=>v.id===id);
                // Only ordinary hero swings: retain each named skill's authored multiplier.
                const meta=u.kind==='hero'&&id===10001001?{...original,dmg:10000}:original;
                this.bullets.push({source:u.id,target:target.id,meta,age:0,checks:0,validChecks:0,hits:new Set(),
                    position:meta.decType===2?{x:target.x,y:target.y}:{x:u.x,y:u.y},
                    sword:u.kind==='hero'&&id===10001001?this.swordStrike:undefined});
            }
            if(u.kind==='hero'){this.emit('attack-release',u.id,{ability:this.swordStrike?.ability});if(this.swordStrike&&this.swordStrike.ability!=='cisha')this.cooldowns[this.swordStrike.ability]=this.time+this.activeSkills[this.swordStrike.ability].cooldownMs;this.swordStrike=null;}
            u.castPhase='reload';u.timer=Math.trunc(u.skill.reloadTime/(1+(u.attrs[6]||0)/10000));
        }else{this.interrupt(u);}
    }
    /** Absolute gates survive movement/cancellation. Only the hero uses the source's strict > comparison. */
    private updateClassicCast(u:Unit,dt:number){
        u.timer-=dt;
        const target=this.units[u.target];
        if(!target||target.hp<=0||!this.inRange(u,target)){this.interrupt(u);return;}
        if(u.castPhase==='reload'){
            const elapsed=this.time-u.lastAttackAt;
            if(u.kind==='hero'?elapsed>u.castIntervalMs:elapsed>=u.castIntervalMs)this.startAttack(u,target);
            return;
        }
        if(u.timer>0)return;
        const carry=u.timer;
        for(const id of u.skill.bullets){
            const original=MONSTER_BULLETS.find(b=>b.id===id)||this.data.bullet.find((v:any)=>v.id===id);
            const meta=id===10001001?{...original,dmg:10000}:u.experienceReward!==undefined?{...original,dmg:ATTRIBUTE_TRIAL_SHEEP.damageBps}:original;
            this.bullets.push({source:u.id,target:target.id,meta,age:0,checks:0,validChecks:0,hits:new Set(),
                position:meta.decType===2?{x:target.x,y:target.y}:{x:u.x,y:u.y},sword:u.kind==='hero'&&id===10001001?this.swordStrike:undefined,attack:u.castAttack});
        }
        this.emit('attack-release',u.id,{ability:u.kind==='hero'?this.swordStrike?.ability:undefined});
        if(u.kind==='hero'){
            if(this.swordStrike&&this.swordStrike.ability!=='cisha')this.cooldowns[this.swordStrike.ability]=this.time+this.activeSkills[this.swordStrike.ability].cooldownMs;
            this.swordStrike=null;
        }
        u.castPhase='reload';u.timer=u.skill.reloadTime*10000/u.castSpeedBps+carry;
    }
    private updateUnit(u:Unit,dt:number){
        if(u.hp<=0)return;
        const controlling=u.kind==='hero'&&Math.hypot(this.input.x,this.input.y)>.05;
        if(controlling){if(u.castPhase!=='none')this.interrupt(u);u.target=-1;this.move(u,this.input,dt);return;}
        if(u.kind!=='hero'&&distance(u,u.origin)>=u.chase){this.interrupt(u);u.target=-1;u.state='return';}
        if(u.state==='return'){
            if(distance(u,u.origin)<.15){u.x=u.origin.x;u.y=u.origin.y;u.state='idle';
                if(this.data.monster[0].OutRangeRecaver===1)u.hp=u.maxHp;
            }else{this.move(u,{x:u.origin.x-u.x,y:u.origin.y-u.y},dt);u.state='return';}return;
        }
        if(u.castPhase!=='none'){this.updateCast(u,dt);return;}
        u.searchTimer+=dt;
        if(u.searchTimer>=this.searchMs){u.searchTimer%=this.searchMs;this.scan(u);}
        const target=this.units[u.target];
        if(!target||target.hp<=0){u.target=-1;u.state='idle';return;}
        if(this.inRange(u,target))this.startAttack(u,target);
        else this.move(u,this.mapDirection(u,target),dt);
    }
    private hit(bullet:Bullet,target:Unit){
        const original=this.units[bullet.source],source=bullet.attack===undefined?original:{...original,attrs:{...original.attrs,3:bullet.attack}},strike=bullet.sword;
        if(strike&&strike.ability!=='cisha'){
            const config=this.activeSkills[strike.ability];
            if(strike.ability==='liehuo')this.applyHit(source,target,{dmg:config.multiplier},strike.ability);
            else for(const enemy of this.units){
                if(enemy.kind==='hero'||enemy.hp<=0)continue;
                const dx=enemy.x-strike.origin.x,dy=enemy.y-strike.origin.y;
                const along=dx*strike.direction.x+dy*strike.direction.y,side=Math.abs(dx*strike.direction.y-dy*strike.direction.x);
                if(along>=0&&along<=config.range+enemy.hurtRadius&&side<=.26+enemy.hurtRadius)this.applyHit(source,enemy,{dmg:config.multiplier},strike.ability);
            }
        }else{const multiplier=this.economy&&source.kind==='hero'&&this.gongshaEnabled?this.economy.skillRow('gongsha').damageMultiplierBps/10000:1;
            this.applyHit(source,target,{...bullet.meta,dmg:Math.floor(bullet.meta.dmg*multiplier)});if(strike)this.applyCisha(source,target.id,strike);}
        bullet.sword=undefined;
    }
    private applyHit(source:Unit,target:Unit,meta:any,ability?:SwordAbility){
        if(target.hp<=0)return;
        // The legacy damage formula consumes one defense number. For equipped heroes,
        // sample the configured range per hit; do not alter the target's stored attributes.
        let damageTarget=target;
        if(this.attributeProfile==='legacy'&&this.economy&&target.kind==='hero'&&target.defenseRange){
            const range=target.defenseRange;
            const defense=range[0]===range[1]?range[0]:range[0]+randomInt(range[1]-range[0]+1,this.random);
            damageTarget={...target,attrs:{...target.attrs,22:defense}};
        }
        const hit=this.attributeProfile==='classic'
            ?physicalDamage(source.attrs[3],target.defenseRange||[0,0],meta.dmg,this.random)
            :damage(source,damageTarget,meta,this.data.fightsettings,this.random);
        if(this.map.id==='monsterShowcase'&&target.kind==='hero')hit.amount=0;
        target.hp=Math.max(0,target.hp-hit.amount);this.emit('hit',source.id,{target:target.id,...hit,...(ability?{ability}:{})});
        if(!target.hp){
            let reward:RewardReceipt|null=null;
            if(this.economy&&source.kind==='hero'&&target.economyKey){
                try{reward=this.economy.claimKill(target.economyKey,target.economyGeneration,this.map.id,target.kind,
                    Math.max(0,this.attributes.dropRateBonusBps-this.economy.membershipBonus.equipmentDropBonusBps));this.refreshEconomy();}
                catch(error){target.hp=1;this.economyError=String(error);return;}
            }
            target.state='die';target.castPhase='none';target.target=-1;this.emit('death',target.id,{...(reward?{reward}:{})});
            if(target.kind!=='hero'){
                this.kills++;this.respawns.set(target.id,this.time+(reward?.respawnMs||5000));
                if(source.kind==='hero'&&!target.experienceGranted&&target.experienceReward){
                    target.experienceGranted=true;this.grantExperience(target.experienceReward);
                }
            }
        }
    }
    private updateBullet(b:Bullet,dt:number):boolean {
        const source=this.units[b.source],target=this.units[b.target],m=b.meta;
        if(source.hp<=0||target.hp<=0){if(b.sword)this.emit('attack-cancel',source.id,{ability:b.sword.ability});return false;}
        b.age+=dt;const elapsed=b.age-(m.delayTime||0);if(elapsed<0)return true;
        const checks=Math.floor(elapsed/(m.decTime||this.stepMs))+(m.decOnCreation!==1?1:0);
        if(checks>b.checks){b.checks++;
            const valid=m.decType===1?this.inRange(source,target,b.sword?.ability):distance(b.position,target)<=(m.decParams[0]/100+target.hurtRadius);
            if(valid&&(!b.hits.has(target.id)||m.decTime>0)){
                b.hits.add(target.id);this.hit(b,target);b.validChecks++;
                if(m.decLimit>0&&b.validChecks>=m.decLimit)return false;
            }
            // Demo override: the warrior keeps only the first strike, even if that check misses.
            if(source.unitId===10001&&m.id===10001001){if(b.sword)this.emit('attack-cancel',source.id,{ability:b.sword.ability});return false;}
        }
        return elapsed<(m.lifeTime||0);
    }
    step(){
        if(this.result!=='playing')return;
        this.time+=this.stepMs;
        for(const [id,at] of this.respawns){const old=this.units[id];
            if(old.economyKey&&this.economy?this.economy.now()<this.economy.spawnState(old.economyKey).availableAt:this.time<at)continue;
            if(this.units.some(u=>u.hp>0&&distance(u,old.origin)<u.radius+old.radius))continue;
            this.units[id]=this.create(id,old.kind,old.origin);this.respawns.delete(id);this.emit('spawn',id);
        }
        for(const u of this.units)this.updateUnit(u,this.stepMs);
        this.bullets=this.bullets.filter(b=>this.updateBullet(b,this.stepMs));
        if(this.attributeProfile==='classic'||this.economy)this.hero.hp=this.recovery.update(this.hero.hp,this.hero.maxHp,this.attributes.hpRegenMilli,this.stepMs);
        if(this.hero.hp<=0)this.result='defeat';
        if(this.result!=='playing'){this.input={x:0,y:0};this.bullets=[];this.swordStrike=null;this.liehuoReadyUntil=0;this.preparedSword=null;this.preparedSwordUntil=0;this.emit('end',0,{result:this.result});}
    }
    snapshot(){return {time:this.time,result:this.result,kills:this.kills,...(this.attributeProfile==='classic'?{progression:this.progression.snapshot()}:{}),liehuo:{ready:this.liehuoReady,readyMs:this.liehuoReadyMs,cooldownMs:this.liehuoCooldown},swordVfx:{ready:this.swordVfxReady,readyMs:this.swordVfxReadyMs},units:this.units.map(u=>({id:u.id,kind:u.kind,x:u.x,y:u.y,hp:u.hp,maxHp:u.maxHp,state:u.state,target:u.target}))};}
}
