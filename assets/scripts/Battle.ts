import { MAP_MONSTER_SPAWNS } from './MapMonsterSpawns';
import { FIELD_ENTRANCE_CLEARANCE } from './FieldPopulation';
import { circleFitsGrid, mengzhongNpcFootprints, reachableGround, segmentFitsGrid } from './MapTerrain';
import type { fieldSpawnGround } from './MapTerrain';
import { MONSTER_TEMPLATES, monsterTemplateForMap } from './MonsterTemplates';
import { isStationaryMonster, monsterAttackDurationMs } from './MonsterConfig';
const MONSTER_BULLETS=Object.values(MONSTER_TEMPLATES).map(m=>m.bullet);
import { OriginalRandom } from './OriginalRandom';
import { ACTIVE_SKILLS, gongshaAttackBonus } from './SkillConfig';
import { HERO_ATTACK_ACTION_LOCK_MS, HERO_ATTACK_SECONDS, heroAttackPlaybackRate } from './HeroBasicAttack';
import { AttributeItem, AttributeProfile, AttributeRange, CharacterAttributes, HealthRecovery, physicalDamage, crystalPhysicalDamage, resolveAttributes } from './CharacterAttributes';
import { WarriorProgression, ProgressionSave, rollWarriorAttack, randomInt, crystalAttackIntervalMs } from './WarriorProgression';
import { rollLuckAttack } from './WeaponLuckRules';
import { ATTRIBUTE_TRIAL_SHEEP } from './AttributeTrial';
import type { EconomyStore, RewardReceipt } from './EconomyStore';
/** Engine-independent subset of the original FightModule. All distances are Unity world units. */
export interface Point { x: number; y: number; spawnId?:string }
export interface MapConfig {
    monsterSpawnSeed?:number;
    fieldSpawnGround?:ReturnType<typeof fieldSpawnGround>;
    areaSpawnKinds?:ReadonlyMap<string,string>;
    areaSpawnLocations?:Record<string,Point[]>;
}
export interface Obstacle extends Point { radius: number; kind: string }
export interface CollisionGrid {
    columns:number; rows:number; cellWidth:number; cellHeight:number;
    originX:number; originY:number; passable:string[];
}
export interface MapConfig { dragonMothSpawns?: Point[]; niutoumoSpawns?: Point[]; niumoGuardSpawns?: Point[]; corpseKingSpawns?: Point[]; blackJawSpiderSpawns?: Point[]; huangquanLeaderSpawns?:Point[]; scorpionSpawns?:Point[]; fireDragonGodSpawns?: Point[]; demonDragonBladesmanSpawns?: Point[]; womaLeaderSpawns?: Point[]; magicDragonLordSpawns?: Point[]; zumaLeaderSpawns?: Point[]; blackMaggotSpawns?: Point[]; centipedeSpawns?: Point[]; id?:string; name?:string; revision?:string; collisionGrid?:CollisionGrid; scene?:any }
export interface MapConfig { blackJawSpiderSpawns?: Point[]; demonDragonBladesmanSpawns?: Point[]; womaLeaderSpawns?: Point[]; magicDragonLordSpawns?: Point[]; zumaLeaderSpawns?: Point[]; blackMaggotSpawns?: Point[]; centipedeSpawns?: Point[]; sheepSpawns?: Point[]; giantWormSpawns?: Point[]; flowerKissSpiderSpawns?: Point[]; evilCentipedeSpawns?: Point[]; steelFangSpiderNewSpawns?: Point[]; niumoKingSpawns?: Point[]; redSnakeSpawns?: Point[]; chickenSpawns?: Point[]; deerSpawns?: Point[]; zumaStatueSpawns?: Point[]; orcSpawns?: Point[]; womaWarlordSpawns?: Point[]; womaGuardSpawns?: Point[]; womaWarriorSpawns?: Point[]; scarecrowSpawns?: Point[]; width: number; height: number; heroSpawn: Point; wolfSpawns: Point[]; redBoarSpawns?: Point[]; zumaGuardianSpawns?: Point[]; whiteBoarSpawns?: Point[]; blackBoarSpawns?: Point[]; scorpionSnakeSpawns?: Point[]; hookCatSpawns?: Point[]; demonDragonBruiserSpawns?: Point[]; bloodZombieSpawns?: Point[]; hongmoPigGuardSpawns?: Point[]; hongmoLeaderSpawns?: Point[]; obstacles: Obstacle[]; seed: number }
export type UnitKind = 'templeGuard' | 'giantScytheSpider' | 'fireLizard' | 'dragonMoth' | 'niumoGuard' | 'niutoumo' | 'corpseKing' | 'blackJawSpider' | 'huangquanLeader' | 'scorpion' | 'fireDragonGod' | 'demonDragonBladesman' | 'womaLeader' | 'magicDragonLord' | 'zumaLeader' | 'blackMaggot' | 'centipede' | 'sheep' | 'giantWorm' | 'flowerKissSpider' | 'evilCentipede' | 'steelFangSpiderNew' | 'niumoKing' | 'redSnake' | 'chicken' | 'deer' | 'zumaStatue' | 'orc' | 'womaWarlord' | 'womaGuard' | 'womaWarrior' | 'scarecrow' | 'hongmoPigGuard' | 'hongmoLeader' | 'bloodZombie' | 'hero' | 'wolf' | 'redBoar' | 'zumaGuardian' | 'whiteBoar' | 'blackBoar' | 'scorpionSnake' | 'hookCat' | 'demonDragonBruiser';
export type State = 'idle' | 'run' | 'attack' | 'die';
const MONSTER_KINDS:ReadonlySet<UnitKind>=new Set<UnitKind>([
    'fireLizard',
    'corpseKing','huangquanLeader','scorpion','fireDragonGod','zumaGuardian','zumaStatue',
    'demonDragonBladesman','templeGuard','womaLeader','magicDragonLord','zumaLeader','redBoar','blackBoar',
    'whiteBoar','blackMaggot','centipede','scorpionSnake','chicken','deer',
    'redSnake','blackJawSpider','steelFangSpiderNew','evilCentipede','flowerKissSpider','giantWorm',
    'sheep','wolf','hookCat','orc','scarecrow','womaWarlord',
    'womaGuard','womaWarrior','niumoKing','bloodZombie','demonDragonBruiser','giantScytheSpider','hongmoPigGuard',
    'niutoumo','niumoGuard','dragonMoth',
]);
type AttackModifiers=Pick<CharacterAttributes,'criticalRateBps'|'criticalDamageBps'|'monsterDamageBonusBps'>;
export interface Unit extends Point {
    id: number; kind: UnitKind; unitId: number; hp: number; maxHp: number;
    attrs: Record<number,number>; radius: number; hurtRadius: number; speed: number;
    state: State; origin: Point; facing: number; target: number; timer: number;
    searchTimer: number; castPhase: 'none'|'windup'|'reload'; skill: any; alert: number; chase: number;
    defenseRange?:AttributeRange; attackRange?:AttributeRange; castSpeedBps?:number;
    castIntervalMs?:number; lastAttackAt?:number; castAttack?:number; castModifiers?:AttackModifiers; nextAttackAt?:number; moveReadyAt?:number;
    experienceReward?:number; experienceGranted?:boolean;
    regeneration?:{rateMilli:number;clock:HealthRecovery};
    economyKey?:string;economyGeneration?:number;deathPosition?:Readonly<Point>;
}
export interface BattleEvent {reward?:RewardReceipt}
export type PreparedSwordAbility = 'kaitian'|'zhuri';
export type SwordAbility = 'cisha'|'liehuo'|PreparedSwordAbility;
export interface BattleEvent { type: 'spawn'|'attack'|'attack-release'|'attack-cancel'|'skill-ready'|'hit'|'death'|'end'|'experience'; unit: number; target?: number; amount?: number; critical?: boolean; time: number; result?: string; ability?: SwordAbility; direction?: Point; origin?: Point; range?: number; gongshaEnabled?: boolean; cishaEnabled?: boolean; level?:number; levelsGained?:number; experience?:number; requiredExperience?:number }
interface SwordStrike { ability: SwordAbility; origin: Point; direction: Point; cishaEnabled: boolean }
interface Detour {
    grid:CollisionGrid; radius:number; goal:number; target:Point; reach:number; start:number;
    queue:number[]; parent:Map<number,number>; head:number; path:number[]|null; retryAt:number;
    towardGoal?:number[];
}
interface AutoBattleSearch {
    retryAfter:WeakMap<Unit,number>;
    progress?:Point & {target:Unit; since:number};
}
const ROUTE_CELLS_PER_STEP=384;
const MONSTER_SPAWN_RADIUS=4;
const SPAWN_SAMPLES=32;
const GOLDEN_ANGLE=Math.PI*(3-Math.sqrt(5));
const CARDINAL_STEPS=[[1,0],[-1,0],[0,1],[0,-1]] as const;
const NO_MOVEMENT:Point={x:0,y:0};
const MIN_MOVE_DIRECTION=.0001;
interface Bullet { source: number; target: number; meta: any; age: number; checks: number; validChecks: number; hits: Set<number>; position: Point; sword?: SwordStrike; attack?:number; modifiers?:AttackModifiers }
export const distance = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
function inGladeView(viewer:Point,boss:Point){
    const dy=boss.y-viewer.y;
    return Math.abs(boss.x-viewer.x)<=4.5&&dy>=-4&&dy<=8.5;
}
export const clamp = (v:number,a:number,b:number) => Math.max(a,Math.min(v,b));
const div = (a:number,b:number) => Math.trunc(a/b);
/** Passive extension of the ordinary sword hit; it has no separate cast or cooldown. */
export const CISHA = { range:3.8, halfWidth:.65 } as const;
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
    private spawnKey(kind:string,p:Point){
        if(!p.spawnId)return [this.map.id,kind,p.x,p.y].join('|');
        if(this.map.areaSpawnKinds?.get(p.spawnId)!==kind &&
            !MAP_MONSTER_SPAWNS[this.map.id]?.some(row=>row.spawnId===p.spawnId&&row.monsterId===kind))
            throw new Error('Spawn identity does not belong to map/monster');
        return p.spawnId;
    }
    attachEconomy(store:EconomyStore,authoritativeMap:MapConfig,eligible=true){
        this.economy=store;this.economicSpawns.clear();
        if(eligible)for(const key of Object.keys(authoritativeMap))if(key.endsWith('Spawns')){
            const kind=key.slice(0,-6);for(const p of authoritativeMap[key]||[])this.economicSpawns.add(this.spawnKey(kind,p));
        }
        this.progression.setTotal(store.totalExperience);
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
        const difference=store.totalExperience-this.progression.totalExperience;
        const hp=this.hero.hp,maximum=this.hero.maxHp;
        const change=difference>0?this.progression.grant(difference):null;
        if(difference<0)this.progression.setTotal(store.totalExperience);
        this.applyEquipment(this.equippedItems);
        if(change?.levelsGained&&hp>0)this.hero.hp=Math.min(this.hero.maxHp,hp+Math.max(0,this.hero.maxHp-maximum));
        if(change)this.emit('experience',0,change);
    }
    private prepareEconomicUnit(u:Unit){
        if(!this.economy||u.kind==='hero')return;
        const key=this.spawnKey(u.kind,u.origin);if(!this.economicSpawns.has(key))return;
        const state=this.economy.spawnState(key);u.economyKey=key;u.economyGeneration=state.generation;
        const remaining=state.availableAt-this.economy.now();
        if(remaining>0){
            u.hp=0;u.state='die';u.castPhase='none';this.respawns.set(u.id,this.time);
            if(MONSTER_TEMPLATES[u.kind]?.category==='boss'){
                // Old saves have only the timer. Use the configured camp so the pin stays stable.
                const spawnId=u.origin.spawnId;
                u.deathPosition=state.deathPosition??(spawnId
                    ?this.map[u.kind+'Spawns']?.find((point:Point)=>point.spawnId===spawnId)
                    :u.origin);
            }
        }
    }
    attackRange=[30,30]; enabled={kaitian:true,zhuri:true,liehuo:true}; cooldowns={kaitian:0,zhuri:0,liehuo:0};
    private respawns=new Map<number,number>();
    private spawnRng:OriginalRandom;
    private attributes:CharacterAttributes;
    private recovery=new HealthRecovery();
    private detours=new WeakMap<Unit,Detour>();
    private routeStalls=new WeakMap<Unit,{blockedMs:number;avoidBodiesUntil:number}>();
    private obstacleGrid:CollisionGrid|null=null;
    private readonly townNpcFootprints:Obstacle[];
    private routeBudget=ROUTE_CELLS_PER_STEP;
    private hunt:AutoBattleSearch|null=null;
    private manualTarget:Unit|null=null;
    private navigationGround:ReturnType<typeof reachableGround>|null=null;
    private arrivalGround:ReturnType<typeof reachableGround>|null=null;
    private readonly fixedCampBodies:(Point & {radius:number})[];
    private waypoints:Point[]=[];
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
        // Compose with terrain obstacles without mutating loaded map data or the visual scene.
        this.townNpcFootprints=mengzhongNpcFootprints(map);
        if(this.townNpcFootprints.length)this.map={...map,obstacles:[...map.obstacles,...this.townNpcFootprints]};
        this.attributes=resolveAttributes([],attributeProfile,progression.level);this.attackRange=[...this.attributes.attackRange];
        this.stepMs=Number(data.fightsettings.logicalFrameInterval);this.searchMs=Number(data.fightsettings.AlterJudgmentInterval);
        this.fixedCampBodies=(map.fieldSpawnGround?MAP_MONSTER_SPAWNS[map.id]??[]:[])
            .filter(row=>row.populationMode==='fixed'||isStationaryMonster(row.monsterId))
            .map(row=>({...row.location,radius:monsterTemplateForMap(map.id,row.monsterId).radius}));
        this.restart(this.map.heroSpawn,this.map.monsterSpawnSeed);
    }
    get hero(){return this.units[0];}
    get navigationPath():readonly Point[]{return this.waypoints;}
    navigateTo(point:Point){
        const hero=this.hero;
        if(this.result!=='playing'||hero.hp<=0||!Number.isFinite(point.x)||!Number.isFinite(point.y))return;
        const halfWidth=this.map.width/2-hero.radius,halfHeight=this.map.height/2-hero.radius;
        const target={x:clamp(point.x,-halfWidth,halfWidth),y:clamp(point.y,-halfHeight,halfHeight)};
        const grid=this.routeGrid();
        const clear=(from:Point,to:Point)=>!grid||this.clearWalk(from,to,hero,grid,false);
        let path:Point[];
        if(clear(hero,target))path=[target];
        else{
            if(this.navigationGround?.radius!==hero.radius){
                const existing=this.map.fieldSpawnGround;
                this.navigationGround=existing?.radius===hero.radius?existing:
                    reachableGround({...this.map,collisionGrid:grid,heroSpawn:hero},hero.radius);
            }
            path=this.navigationGround.pathTo(hero,target,clear);
        }
        if(!path.length)return;
        this.setAutoBattle(false);
        this.releaseTargetLock();
        this.detours.delete(hero);this.routeStalls.delete(hero);
        this.waypoints=path;
    }
    private stopNavigation(){
        if(!this.waypoints.length)return;
        this.waypoints=[];
        this.detours.delete(this.hero);this.routeStalls.delete(this.hero);
    }
    private walkToWaypoint(hero:Unit,dt:number){
        const next=this.waypoints[0],remaining=distance(hero,next);
        const final=this.waypoints.length===1;
        const blocker=this.units.find(u=>u!==hero&&u.hp>0&&distance(u,next)<(hero.radius+u.radius)*.82);
        const touch=blocker?(hero.radius+blocker.radius)*.82:0;
        const gap=blocker?distance(hero,blocker):0;
        if(remaining<.04||(blocker&&(!final||gap<=touch+.12))){
            if(final)this.stopNavigation();
            else{this.waypoints.shift();this.detours.delete(hero);}
            hero.state='idle';
            return;
        }
        // Approach a body occupying the destination while keeping the original minimap target.
        const approach=blocker?{x:blocker.x+(hero.x-blocker.x)*(touch+.06)/gap,
            y:blocker.y+(hero.y-blocker.y)*(touch+.06)/gap}:next;
        const direction=this.mapDirection(hero,approach,0,dt);
        this.move(hero,direction,Math.min(dt,Math.hypot(direction.x,direction.y)*1000/hero.speed));
    }
    get autoBattleEnabled(){return this.hunt!==null;}
    get lockedTarget(){
        const target=this.manualTarget;
        return target&&target.hp>0&&this.units[target.id]===target?target:null;
    }
    lockTarget(target:Unit){
        const hero=this.hero;
        if(this.result!=='playing'||hero.hp<=0||target===hero||target.hp<=0||this.units[target.id]!==target)return;
        this.stopNavigation();
        if(hero.target!==target.id||(hero.castPhase!=='none'&&!this.inRange(hero,target)))this.resetHeroTarget();
        else if(this.hunt&&!this.manualTarget){
            this.detours.delete(hero);this.routeStalls.delete(hero);
        }
        // A manual lock can leave a canceled swing immediately. Keep the next attack deadline.
        if(hero.castPhase==='none')hero.moveReadyAt=0;
        this.manualTarget=target;
        hero.target=target.id;
    }
    releaseTargetLock(){
        if(!this.manualTarget)return;
        this.manualTarget=null;
        this.resetHeroTarget();
        this.hero.searchTimer=this.searchMs;
    }
    private resetHeroTarget(){
        const hero=this.hero;
        this.interrupt(hero);
        hero.target=-1;
        hero.searchTimer=0;
        this.detours.delete(hero);this.routeStalls.delete(hero);
    }
    setAutoBattle(enabled:boolean){
        if(enabled===this.autoBattleEnabled)return;
        const hero=this.hero;
        if(enabled&&(this.result!=='playing'||hero.hp<=0))return;
        if(enabled){
            this.releaseTargetLock();
            this.stopNavigation();
        }
        this.hunt=enabled?{retryAfter:new WeakMap()}:null;
        this.detours.delete(hero);this.routeStalls.delete(hero);
        hero.searchTimer=enabled?this.searchMs:0;
        const target=this.units[hero.target];
        if(!enabled&&!this.lockedTarget&&hero.hp>0&&target&&distance(hero,target)>hero.alert){
            this.interrupt(hero);hero.target=-1;
        }
    }
    private headingDegrees=0;
    get heroHeading(){return this.headingDegrees;}
    subscribeProgression(listener:(save:ProgressionSave)=>void){this.progressionListeners.add(listener);return ()=>{this.progressionListeners.delete(listener);};}
    applyEquipment(items:AttributeItem[]){
        this.equippedItems=items.filter(Boolean).map(item=>({...item,attributes:item.attributes?{...item.attributes}:undefined}));
        const bonus=this.economy?.membershipBonus;
        const value=resolveAttributes(this.equippedItems,this.attributeProfile,this.progression.level,!!this.economy&&this.attributeProfile==='legacy',bonus?.attackSpeedBonusBps);
        if(bonus){
            if(this.attributeProfile==='legacy'){
                value.attackIntervalMs=crystalAttackIntervalMs(this.progression.level,value.attackSpeedPoints)*10000/value.attackSpeedBps;
                value.attackSpeedBps=10000000/value.attackIntervalMs;
            }
            value.dropRateBonusBps+=bonus.equipmentDropBonusBps;
            value.monsterDamageBonusBps+=this.economy.bestiaryBonusBps??0;
            value.moveSpeedBonusBps=bonus.moveSpeedBonusBps;
            value.criticalRateBps=Math.min(10000,value.criticalRateBps+bonus.criticalRateBonusBps);
        }
        this.applyAttributes(value);
    }
    grantExperience(amount:number){
        if(this.attributeProfile!=='classic')return null;
        const change=this.progression.grant(amount);if(!change)return null;
        if(change.levelsGained){
            const hp=this.hero.hp,maximum=this.hero.maxHp;
            this.applyEquipment(this.equippedItems);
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
        const h=this.hero;
        h.speed=h.attrs[5]/100*(10000+value.moveSpeedBonusBps)/10000;
        if(this.attributeProfile!=='classic'&&!this.economy)return;
        h.maxHp=value.maxHp;h.hp=Math.min(h.hp,h.maxHp);h.defenseRange=[...value.defenseRange];
        if(this.economy&&this.attributeProfile==='legacy')h.attrs[22]=Math.floor((value.defenseRange[0]+value.defenseRange[1])/2);
        h.attrs[4]=value.maxHp;h.attrs[6]=value.attackSpeedBps-10000;
        if(h.hp<=0||h.hp===h.maxHp)this.recovery.reset();
    }
    /** Terrain cells plus small placed town NPC footprints. */
    canOccupy(x:number,y:number,radius=0):boolean {
        return circleFitsGrid(this.map.collisionGrid,x,y,radius)
            &&this.townNpcFootprints.every(npc=>Math.hypot(x-npc.x,y-npc.y)+1e-7>=npc.radius+radius);
    }
    private isStarterGladeBoss(u:Unit){
        return this.map.id==='squareForest'&&MONSTER_TEMPLATES[u.kind]?.category==='boss'&&distance(u.origin,this.map.heroSpawn)<=10;
    }
    private getArrivalGround(){
        const radius=this.hero.radius;
        return this.arrivalGround??=(this.map.fieldSpawnGround?.radius===radius
            ?this.map.fieldSpawnGround:reachableGround(this.map,radius));
    }
    randomArrivalPoint(random:()=>number=Math.random,economy=this.economy):Point {
        const {map,hero}=this;
        const ground=this.getArrivalGround();
        const monsters=this.units.slice(1);
        // Only the starter glade has an encounter visible from the map entrance.
        const starterBoss=monsters.find(u=>this.isStarterGladeBoss(u));
        const showGlade=starterBoss&&starterBoss.hp>0&&(!economy||!starterBoss.origin.spawnId
            ||economy.spawnState(starterBoss.origin.spawnId).availableAt<=economy.now());
        const canArrive=(point:Point,radius:number,monsterBuffer:number)=>{
            if(!ground.contains(point,radius))return false;
            return !monsters.some(monster=>{
                let clearance=radius+monster.radius+monsterBuffer;
                // The starter glade is in view from the entrance. Leave its boss idle on arrival.
                if(map.id==='squareForest'&&MONSTER_TEMPLATES[monster.kind]?.category==='boss')
                    clearance=Math.max(clearance,monster.alert+.35);
                return distance(point,monster)<clearance;
            });
        };
        // Prefer a safe view of the living starter boss within the usual randomized centre.
        let firstSafe:Point|undefined;
        // A scattered camp can leave only a small part of the opening view clear.
        const attempts=showGlade?512:64;
        for(const extent of [.22,.34]){
            for(let attempt=0;attempt<attempts;attempt++){
                const point={x:(random()-random())*map.width*extent,y:(random()-random())*map.height*extent};
                if(!canArrive(point,hero.radius+.35,2))continue;
                if(!showGlade||inGladeView(point,starterBoss))return point;
                firstSafe??=point;
            }
            if(showGlade&&canArrive(map.heroSpawn,hero.radius+.35,2)&&inGladeView(map.heroSpawn,starterBoss))return {...map.heroSpawn};
            if(firstSafe)return firstSafe;
        }
        if(canArrive(map.heroSpawn,hero.radius,0))return {...map.heroSpawn};
        throw new Error('地图暂无可用落点');
    }
    useRandomScroll(random=Math.random){
        const {destination,commit}=this.prepareRandomScroll(random);
        commit();
        return destination;
    }
    prepareRandomScroll(random=Math.random){
        const {hero,economy,map}=this;
        if(this.result!=='playing'||hero.hp<=0||!economy)throw new Error('当前无法使用随机卷轴');
        if(!economy.randomScrolls)throw new Error('随机卷轴不足');
        const ground=this.getArrivalGround(), radius=hero.radius+.35;
        // Reserve space for the portrait camera, including its upward offset from the hero.
        const limitX=map.width/2-Math.min(11,map.width/3);
        const limitY=map.height/2-Math.min(18,map.height/3);
        const living=this.units.slice(1).filter(unit=>unit.hp>0);
        let destination:Point|undefined;
        for(let attempt=0;attempt<128&&ground.count;attempt++){
            const point=ground.point(Math.floor(random()*ground.count));
            if(Math.abs(point.x)>limitX||Math.abs(point.y)>limitY)continue;
            if(map.fieldSpawnGround&&map.fieldSpawnGround.distanceToExterior(point)<5)continue;
            if(distance(hero,point)<3||!ground.contains(point,radius))continue;
            if(living.some(unit=>distance(unit,point)<Math.max(radius+unit.radius+2,
                MONSTER_TEMPLATES[unit.kind]?.category==='boss'?unit.alert+.35:0)))continue;
            destination=point;
            break;
        }
        if(!destination)throw new Error('地图暂无可用落点');

        let committed=false;
        return {destination,commit:()=>{
            if(committed||this.hero!==hero||this.result!=='playing'||hero.hp<=0)throw new Error('当前无法使用随机卷轴');
            // Commit the inventory change before moving the living hero in the same battle.
            economy.useRandomScroll();
            committed=true;
            this.setInput(0,0);
            this.stopNavigation();
            this.manualTarget=null;
            this.resetHeroTarget();
            hero.searchTimer=this.searchMs;
            if(this.hunt)this.hunt={retryAfter:new WeakMap()};
            hero.x=destination.x;hero.y=destination.y;
        }};
    }
    private routeGrid(includeOpenGround=false):CollisionGrid|null {
        if(this.map.collisionGrid)return this.map.collisionGrid;
        if(!includeOpenGround&&!this.map.obstacles.length)return null;
        if(!this.obstacleGrid){
            const columns=Math.ceil(this.map.width*2),rows=Math.ceil(this.map.height*2);
            this.obstacleGrid={columns,rows,originX:-this.map.width/2,originY:this.map.height/2,
                cellWidth:this.map.width/columns,cellHeight:this.map.height/rows,passable:Array(rows).fill('1'.repeat(columns))};
        }
        return this.obstacleGrid;
    }
    private routeStandable(p:Point,u:Unit,avoidBodies:boolean){
        if(!this.canOccupy(p.x,p.y,u.radius)||Math.abs(p.x)+u.radius>this.map.width/2||Math.abs(p.y)+u.radius>this.map.height/2)return false;
        if(this.map.obstacles.some(o=>distance(o,p)<o.radius+u.radius))return false;
        return !avoidBodies||!this.units.some(other=>other!==u&&other.hp>0&&distance(p,other)<(other.radius+u.radius)*.82);
    }
    private clearWalk(from:Point,to:Point,u:Unit,g:CollisionGrid,avoidBodies:boolean){
        const dx=to.x-from.x,dy=to.y-from.y;
        const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)*3/Math.min(g.cellWidth,g.cellHeight)));
        for(let i=1;i<=steps;i++)if(!this.routeStandable({x:from.x+dx*i/steps,y:from.y+dy*i/steps},u,avoidBodies))return false;
        return true;
    }
    private clearNavigationWalk(from:Point,to:Point,u:Unit,g:CollisionGrid){
        const dx=to.x-from.x,dy=to.y-from.y,lengthSquared=dx*dx+dy*dy;
        for(const other of this.units){
            if(other===u||other.hp<=0)continue;
            const x=from.x-other.x,y=from.y-other.y;
            const nearest=lengthSquared?clamp(-(x*dx+y*dy)/lengthSquared,0,1):0;
            // If a moving monster is already touching the hero, allow a step away from it.
            if(from===u&&nearest===0&&lengthSquared)continue;
            const radius=(other.radius+u.radius)*.82;
            if((x+nearest*dx)**2+(y+nearest*dy)**2<radius*radius-1e-8)return false;
        }
        return this.clearWalk(from,to,u,g,false);
    }
    private monsterSpawnPoint(unit:Unit,initial:boolean):Point|null {
        if(isStationaryMonster(unit.kind)){
            const home=unit.origin;
            return this.canOccupy(home.x,home.y,unit.radius)&&!this.units.some(other=>other!==unit&&other.hp>0&&distance(other,home)<unit.radius+other.radius)?{...home}:null;
        }
        // Fixed encounter slots keep their authored camps instead of sampling the whole field.
        const fixed=unit.origin.spawnId&&MAP_MONSTER_SPAWNS[this.map.id]?.some(row=>row.spawnId===unit.origin.spawnId&&row.monsterId===unit.kind&&row.populationMode==='fixed');
        if(fixed){
            const home=unit.origin;
            if(initial&&distance(home,this.map.heroSpawn)<FIELD_ENTRANCE_CLEARANCE)return null;
            if(!this.canOccupy(home.x,home.y,unit.radius)||this.map.fieldSpawnGround&&!this.map.fieldSpawnGround.contains(home,unit.radius))return null;
            return this.units.some(other=>other!==unit&&other.hp>0&&distance(other,home)<unit.radius+other.radius)?null:{...home};
        }
        if(this.map.fieldSpawnGround)return this.fieldSpawnPoint(unit,initial);
        const anchor=unit.origin,entrance=this.map.heroSpawn,grid=this.routeGrid();
        const openingBoss=initial&&this.isStarterGladeBoss(unit);
        const entranceClearance=openingBoss ? unit.alert+.35 : Math.min(FIELD_ENTRANCE_CLEARANCE,distance(anchor,entrance));
        const available=(p:Point)=>{
            if(initial&&(distance(p,entrance)<entranceClearance||(openingBoss&&!inGladeView(entrance,p))))return false;
            return !this.units.some(other=>other.hp>0&&other!==unit&&distance(p,other)<unit.radius+other.radius);
        };
        const angle=this.spawnRng.sample()*2*Math.PI,area=this.spawnRng.sample();
        for(let i=0;i<SPAWN_SAMPLES;i++){
            const heading=angle+i*GOLDEN_ANGLE;
            const radius=MONSTER_SPAWN_RADIUS*Math.sqrt((area+i/SPAWN_SAMPLES)%1);
            const p={x:anchor.x+Math.cos(heading)*radius,y:anchor.y+Math.sin(heading)*radius};
            if(this.routeStandable(p,unit,false)&&available(p)&&(!grid||this.clearWalk(anchor,p,unit,grid,false)))return p;
        }
        if(!this.routeStandable(anchor,unit,false))return null;
        return available(anchor)?anchor:this.searchSpawnPocket(unit,grid,available);
    }
    private fieldSpawnPoint(unit:Unit,initial:boolean):Point|null {
        const ground=this.map.fieldSpawnGround;
        const boss=MONSTER_TEMPLATES[unit.kind].category==='boss';
        const sites=boss?ground.bossSites:ground.normalSites;
        if(!sites.length)return null;
        // The preview and the loaded scene must score the same opening layout.
        const player=initial?this.map.heroSpawn:this.hero;
        const bodyClearance=unit.radius+this.hero.radius+.35;
        const clearance=Math.max(FIELD_ENTRANCE_CLEARANCE,unit.radius+this.hero.radius+2,unit.alert+.35);
        const score=(p:Point,playerClearance:number)=>{
            if(distance(p,player)<playerClearance||!ground.contains(p,unit.radius))return -1;
            // Keep authored encounter slots available when other species are placed first.
            if(this.fixedCampBodies.some(home=>distance(p,home)<unit.radius+home.radius))return -1;
            let gap=initial?Infinity:distance(p,unit.origin);
            for(const other of this.units){
                if(other===this.hero||other===unit||other.hp<=0)continue;
                const space=Math.hypot(p.x-other.x,p.y-other.y)-unit.radius-other.radius;
                if(space<0)return -1;
                gap=Math.min(gap,space);
            }
            return gap;
        };
        let best:Point|null=null,bestGap=-1;
        for(let i=0;i<8;i++){
            const point=sites[Math.floor(this.spawnRng.sample()*sites.length)],gap=score(point,clearance);
            if(gap>bestGap){best=point;bestGap=gap;}
        }
        if(best&&distance(best,this.hero)>=bodyClearance)return best;
        const start=Math.floor(this.spawnRng.sample()*sites.length);
        let nearby:Point|null=null;
        for(let i=0;i<sites.length;i++){
            const point=sites[(start+i)%sites.length];
            if(distance(point,this.hero)<bodyClearance||score(point,bodyClearance)<0)continue;
            if(distance(point,player)>=clearance)return point;
            nearby??=point;
        }
        return nearby;
    }
    private placeMonster(unit:Unit,position:Point){
        unit.x=position.x;unit.y=position.y;
        if(this.map.fieldSpawnGround){
            unit.origin.x=position.x;unit.origin.y=position.y;
        }
    }
    /** A camp in a narrow bend can have walkable exits that radial samples miss. */
    private searchSpawnPocket(unit:Unit,grid:CollisionGrid|null,available:(p:Point)=>boolean):Point|null {
        const spacing=clamp(Math.min(grid?.cellWidth??.5,grid?.cellHeight??.5),.25,.5);
        const reach=Math.floor(MONSTER_SPAWN_RADIUS/spacing),width=reach*2+1;
        const index=(x:number,y:number)=>(y+reach)*width+x+reach;
        const point=(x:number,y:number)=>({x:unit.origin.x+x*spacing,y:unit.origin.y+y*spacing});
        const queue:Array<[number,number]>=[[0,0]],seen=new Set([index(0,0)]);
        let chosen:Point|null=null,free=0;
        for(let head=0;head<queue.length;head++){
            const [x,y]=queue[head],from=point(x,y);
            for(const [dx,dy] of CARDINAL_STEPS){
                const nx=x+dx,ny=y+dy,id=index(nx,ny);
                if(nx*nx+ny*ny>reach*reach||seen.has(id))continue;
                const p=point(nx,ny);
                const walkable=grid ? this.clearWalk(from,p,unit,grid,false) : this.routeStandable(p,unit,false);
                if(!walkable)continue;
                seen.add(id);queue.push([nx,ny]);
                if(available(p)){
                    free++;
                    if(this.spawnRng.sample()<1/free)chosen=p;
                }
            }
        }
        return chosen;
    }
    private cellCenter(id:number,g:CollisionGrid):Point {
        return {x:g.originX+(id%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(id/g.columns)+.5)*g.cellHeight};
    }
    private mapDirection(u:Unit,target:Point,reach=0,navigationDt?:number,hunting=false):Point {
        const navigating=navigationDt!==undefined;
        const avoidBodies=(this.routeStalls.get(u)?.avoidBodiesUntil||0)>this.time;
        const direct={x:target.x-u.x,y:target.y-u.y},g=this.routeGrid(navigating||(hunting&&avoidBodies));
        if(!g)return direct;
        const navigationClear=navigating?(from:Point,to:Point)=>this.clearNavigationWalk(from,to,u,g):undefined;
        const huntClear=hunting?(from:Point,to:Point)=>avoidBodies
            ?this.clearNavigationWalk(from,to,u,g):this.clearWalk(from,to,u,g,false):undefined;
        let search=this.detours.get(u);
        if(navigationClear){
            if(search){
                if(navigationClear(u,target)){this.detours.delete(u);return direct;}
            }else if(navigationDt!==undefined){
                const step=Math.min(1,u.speed*navigationDt/(1000*distance(u,target)));
                if(navigationClear(u,{x:u.x+direct.x*step,y:u.y+direct.y*step}))return direct;
            }
        }else if(huntClear?huntClear(u,target):this.clearWalk(u,target,u,g,avoidBodies))return direct;
        const cell=(p:Point)=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth);
        const start=cell(u),goal=cell(target);
        if(!search||search.grid!==g||search.radius!==u.radius||search.reach!==reach||
            (search.goal!==goal&&distance(search.target,target)>reach/2)||
            (search.path===null&&search.start!==start)||(search.retryAt&&this.time>=search.retryAt)){
            search={grid:g,radius:u.radius,start,goal,target:{x:target.x,y:target.y},reach,
                queue:[start],parent:new Map([[start,-1]]),head:0,path:null,retryAt:0};
            if(navigating||(u===this.hero&&this.hunt))search.towardGoal=[];
            this.detours.set(u,search);
        }
        if(search.retryAt)return NO_MOVEMENT;
        if(!search.path)this.findDetourCell(search,u,avoidBodies,navigationClear,huntClear);
        const path=search.path;
        if(!path)return NO_MOVEMENT;
        if(huntClear){
            // Crossing a cell boundary doesn't mean the hero can already turn the corner.
            if(path.length&&distance(u,this.cellCenter(path[path.length-1],g))<MIN_MOVE_DIRECTION)path.pop();
            const lookAhead=Math.ceil(u.speed*this.stepMs/(1000*Math.min(g.cellWidth,g.cellHeight)));
            for(let i=Math.max(0,path.length-1-lookAhead);i<path.length;i++){
                const next=this.cellCenter(path[i],g);
                if(!huntClear(u,next))continue;
                path.length=i+1;
                return {x:next.x-u.x,y:next.y-u.y};
            }
            this.detours.delete(u);
            return NO_MOVEMENT;
        }
        if(navigationClear){
            if(path.length&&distance(u,this.cellCenter(path[path.length-1],g))<.04)path.pop();
            if(path.length){
                const next=this.cellCenter(path[path.length-1],g);
                if(navigationClear(u,next))return {x:next.x-u.x,y:next.y-u.y};
            }
            this.detours.delete(u);
            return NO_MOVEMENT;
        }
        if(path[path.length-1]===start)path.pop();
        const here=this.cellCenter(start,g);
        if(!path.length){this.detours.delete(u);return {x:here.x-u.x,y:here.y-u.y};}
        let next=this.cellCenter(path[path.length-1],g);
        if(distance(next,here)>Math.max(g.cellWidth,g.cellHeight)+1e-6){this.detours.delete(u);return NO_MOVEMENT;}
        // Enter the centre before turning a tight corner from an off-centre position.
        if(!this.clearWalk(u,next,u,g,avoidBodies))next=here;
        return {x:next.x-u.x,y:next.y-u.y};
    }
    private findDetourCell(search:Detour,u:Unit,avoidBodies:boolean,navigationClear?:(a:Point,b:Point)=>boolean,
        huntClear?:(a:Point,b:Point)=>boolean){
        const {grid:g,start,goal,target,reach,queue,parent}=search;
        const origin=this.cellCenter(start,g),margin=search.towardGoal?Infinity:Math.max(u.chase,reach)+Math.max(g.cellWidth,g.cellHeight);
        const canWalk=navigationClear??huntClear,canUseStartCenter=huntClear?.(u,origin);
        const left=Math.min(origin.x,target.x)-margin,right=Math.max(origin.x,target.x)+margin;
        const bottom=Math.min(origin.y,target.y)-margin,top=Math.max(origin.y,target.y)+margin;
        // A stationary target can take several ticks to route around a large wall.
        let allowance=Math.min(96,this.routeBudget);
        while((search.head<queue.length||search.towardGoal?.length)&&allowance>0){
            allowance--;this.routeBudget--;
            const id=search.towardGoal?.pop()??queue[search.head++];
            const point=canWalk&&id===start?u:this.cellCenter(id,g);
            const remaining=distance(point,target),near=remaining<=Math.hypot(g.cellWidth,g.cellHeight);
            const atDestination=navigationClear?near&&navigationClear(point,target):reach>0
                ?remaining<=reach&&this.clearAttack(point,target)
                :id===goal||(near&&this.clearWalk(point,target,u,g,avoidBodies));
            if(atDestination){
                search.path=[];
                for(let n=id;n!==start;n=parent.get(n)!)search.path.push(n);
                if(huntClear&&search.path.length&&!huntClear(u,this.cellCenter(search.path[search.path.length-1],g)))
                    search.path.push(start);
                search.parent.clear();search.queue.length=0;if(search.towardGoal)search.towardGoal.length=0;return;
            }
            const row=Math.floor(id/g.columns),col=id%g.columns;
            for(const [dc,dr] of CARDINAL_STEPS){
                const c=col+dc,r=row+dr,n=r*g.columns+c;
                if(c<0||c>=g.columns||r<0||r>=g.rows||parent.has(n)||g.passable[r][c]!=='1')continue;
                const p=this.cellCenter(n,g);
                if(p.x<left||p.x>right||p.y<bottom||p.y>top)continue;
                if(canWalk){
                    if(!canWalk(point,p)&&!(id===start&&canUseStartCenter&&canWalk(origin,p)))continue;
                }else if(!this.routeStandable(p,u,avoidBodies))continue;
                parent.set(n,id);
                // Explore approaching cells first on long hunts; keep the others for routes around walls.
                if(search.towardGoal&&distance(p,target)<remaining)search.towardGoal.push(n);
                else queue.push(n);
            }
        }
        if(search.head===queue.length&&!search.towardGoal?.length)search.retryAt=this.time+this.searchMs;
    }
    private followRoute(u:Unit,target:Point,dt:number,reach=0,hunting=false){
        const direction=this.mapDirection(u,target,reach,undefined,hunting),x=u.x,y=u.y;
        const remaining=Math.hypot(direction.x,direction.y);
        const moveDt=hunting?Math.min(dt,remaining*1000/u.speed):dt;
        this.move(u,direction,moveDt);
        const moved=Math.hypot(u.x-x,u.y-y);
        if(hunting&&moved<.00001)u.state='idle';
        const progress=hunting&&remaining>0?((u.x-x)*direction.x+(u.y-y)*direction.y)/remaining:moved;
        const stalled=remaining>0&&progress<u.speed*moveDt/10000;
        let watch=this.routeStalls.get(u);
        if(!watch&&!stalled)return;
        if(!watch){watch={blockedMs:0,avoidBodiesUntil:0};this.routeStalls.set(u,watch);}
        watch.blockedMs=stalled?watch.blockedMs+dt:0;
        if(watch.blockedMs>=this.searchMs){
            // Keep avoiding the blocking bodies through this hunt, including while the route is being planned.
            watch.blockedMs=0;watch.avoidBodiesUntil=hunting?Infinity:this.time+2*this.searchMs;this.detours.delete(u);
        }
    }
    get enemyCount(){return this.units.length-1;}
    /** Persisted spawns use the economy clock, local encounters use simulation time. */
    respawnRemainingMs(unit:Unit){
        if(unit.economyKey&&this.economy){
            const deadline=this.economy.spawnState(unit.economyKey).availableAt;
            return Math.max(0,deadline-this.economy.now());
        }
        return Math.max(0,(this.respawns.get(unit.id)??this.time)-this.time);
    }
    get nextBossRespawnMs(){
        if(!this.economy)return 0;let remaining=0;
        for(const unit of this.units)if(unit.hp<=0&&unit.economyKey&&this.economy.rewardPlan(this.map.id,unit.kind)?.isBoss){
            const wait=this.respawnRemainingMs(unit);if(wait&&(!remaining||wait<remaining))remaining=wait;
        }
        return remaining;
    }
    get liehuoReady(){return this.liehuoReadyUntil>this.time;}
    get liehuoReadyMs(){return Math.max(0,this.liehuoReadyUntil-this.time);}
    get liehuoCooldown(){return Math.max(0,this.liehuoCooldownUntil-this.time);}
    get swordVfxReady(){return this.preparedSwordUntil>this.time?this.preparedSword:null;}
    get swordVfxReadyMs(){return Math.max(0,this.preparedSwordUntil-this.time);}
    private random=()=>this.rng.sample();
    restart(heroSpawn=this.map.heroSpawn,spawnSeed=this.map.fieldSpawnGround?Math.floor(Math.random()*0x80000000):this.map.monsterSpawnSeed){
        this.stopNavigation();
        this.setAutoBattle(false);
        this.manualTarget=null;
        this.recovery.reset();
        this.respawns.clear();this.cooldowns={kaitian:0,zhuri:0,liehuo:0};this.rng=new OriginalRandom(this.map.seed);this.time=0;this.kills=0;this.result='playing';this.input={x:0,y:0};this.events=[];this.bullets=[];
        // Keep the subtractive generator's seed in its positive initialization range.
        this.spawnRng=new OriginalRandom((spawnSeed??this.map.seed)&0x7ffffff);
        this.swordStrike=null;this.liehuoReadyUntil=0;this.liehuoCooldownUntil=0;
        this.preparedSword=null;this.preparedSwordUntil=0;
        this.units=[this.create(0,'hero',heroSpawn)];
        this.headingDegrees=0;
        if(this.attributeProfile==='classic'){this.applyAttributes(this.attributes);this.hero.hp=this.hero.maxHp;}
        for(const kind of MONSTER_KINDS)
            for(const point of this.map[kind+'Spawns']||[]){
                const unit=this.create(this.units.length,kind,point);
                if(this.map.monsterSpawnSeed!==undefined){
                    const position=this.monsterSpawnPoint(unit,true);
                    if(position)this.placeMonster(unit,position);
                    else {unit.hp=0;unit.state='die';this.respawns.set(unit.id,this.time);}
                }
                this.units.push(unit);
            }
        if(this.economy){
            // All slots participate in the opening layout before restoring their saved cooldowns.
            for(const unit of this.units)this.prepareEconomicUnit(unit);
            this.refreshEconomy();this.hero.hp=this.hero.maxHp;
        }
    }
    reviveInPlace(){
        const hero=this.hero;
        if(this.result!=='defeat'||hero.hp>0)throw new Error('人物当前可以行动');
        if(!this.economy)throw new Error('当前场景仅支持回城');
        this.economy.spendRevival();
        this.interrupt(hero);
        this.recovery.reset();
        hero.moveReadyAt=0;
        hero.searchTimer=0;
        hero.target=-1;
        hero.hp=hero.maxHp;
        this.result='playing';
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
        const monster=monsterTemplateForMap(this.map.id,kind);
        const reference=monster?.rollAttack?{hp:monster.hp,attack:monster.attackRange,intervalMs:monster.attackIntervalMs}:null;
        if(monster){attrs[4]=monster.hp;attrs[3]=monster.attackRange[0];attrs[5]=monster.speed*100;attrs[6]=0;}
        if(reference){attrs[4]=reference.hp;attrs[3]=reference.attack[0];}
        if(this.attributeProfile==='classic'){
            if(kind==='hero'){attrs[4]=this.attributes.maxHp;attrs[3]=this.attributes.attackRange[0];}
            else if(this.map.id==='attributeTrial'&&kind==='sheep'){
                attrs[4]=ATTRIBUTE_TRIAL_SHEEP.hp;attrs[3]=ATTRIBUTE_TRIAL_SHEEP.attack[0];attrs[8]=0;attrs[10]=5000;
            }
        }
        if(isStationaryMonster(kind))attrs[5]=0;
        const trialSheep=this.attributeProfile==='classic'&&this.map.id==='attributeTrial'&&kind==='sheep';
        const result:Unit={id,kind,unitId:monster?monster.unitId:unitId,x:p.x,y:p.y,origin:{...p},hp:attrs[4],maxHp:attrs[4],attrs,
            radius:monster?monster.radius:meta.volume/100,hurtRadius:monster?monster.hurtRadius:meta.damage_volume/100,speed:attrs[5]/100,
            state:'idle',facing:kind==='hero'?1:-1,target:-1,timer:0,searchTimer:0,castPhase:'none',
            skill:trialSheep?{...monster.skill,delayTime:ATTRIBUTE_TRIAL_SHEEP.delayTime,reloadTime:ATTRIBUTE_TRIAL_SHEEP.reloadTime}:monster?{...monster.skill,reloadTime:Math.max(0,monster.attackIntervalMs-monster.skill.delayTime)}:this.data.skill.find((v:any)=>v.id===meta.skill),
            ...(reference?{attackRange:[...reference.attack] as AttributeRange}:{}),
            ...(monster?.defenseRange?{defenseRange:[...monster.defenseRange] as AttributeRange}:{}),
            ...(monster?.regenPerSecond?{regeneration:{rateMilli:monster.regenPerSecond*1000,clock:new HealthRecovery()}}:{}),
            ...(trialSheep?{attackRange:[...ATTRIBUTE_TRIAL_SHEEP.attack] as AttributeRange,defenseRange:[...ATTRIBUTE_TRIAL_SHEEP.defense] as AttributeRange,experienceReward:ATTRIBUTE_TRIAL_SHEEP.experience,experienceGranted:false}:{}),
            alert:kind==='hero'?Number(this.data.fightsettings.playerAlterRange.split('|')[0])/100:this.data.monster[0].alert_range/100,
            chase:kind==='hero'?6:this.data.monster[0].chase_range/100};
        return result;
    }
    setInput(x:number,y:number){
        const n=Math.hypot(x,y);
        if(n>.05)this.stopNavigation();
        if(this.hunt&&n>.05)this.setAutoBattle(false);
        this.input=n>1?{x:x/n,y:y/n}:{x,y};
    }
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
    private rollSwordPassive(id:'gongsha'|'cisha'){
        // Standalone previews use on/off switches in place of learned ranks.
        const chance=this.economy ? (this.economy.skillRow(id)?.triggerChanceBps ?? 0) : 10000;
        return chance===10000 || (chance>0 && this.random()*10000<chance);
    }
    private applyCisha(source:Unit,primaryTarget:number,strike:SwordStrike,meta:any){
        for(const target of this.units){
            if(target.kind==='hero'||target.id===primaryTarget||target.hp<=0)continue;
            const dx=target.x-strike.origin.x,dy=target.y-strike.origin.y;
            const along=dx*strike.direction.x+dy*strike.direction.y,side=Math.abs(dx*strike.direction.y-dy*strike.direction.x);
            if(along<=0||along>CISHA.range+target.hurtRadius||side>CISHA.halfWidth+target.hurtRadius)continue;
            if(!this.clearAttack(strike.origin,target))continue;
            this.applyHit(source,target,meta,'cisha');
        }
    }
    private emit(type:BattleEvent['type'],unit:number,extra:Partial<BattleEvent>={}){this.events.push({type,unit,time:this.time,...extra});}
    private nextAbility():SwordAbility {return (['kaitian','zhuri','liehuo'] as const).find(id=>this.enabled[id]&&this.cooldowns[id]<=this.time)||'cisha';}
    private attackDistance(a:Unit,b:Unit,ability?:SwordAbility){
        if(a.kind==='hero'){
            const selected=ability||this.swordStrike?.ability||this.nextAbility();
            if(selected==='kaitian'||selected==='zhuri')return this.activeSkills[selected].range+b.hurtRadius;
        }
        return a.radius+b.radius+a.skill.range/100;
    }
    private clearAttack(from:Point,to:Point):boolean {
        const {collisionGrid,obstacles}=this.map;
        if(collisionGrid&&!segmentFitsGrid(collisionGrid,from,to))return false;
        if(!obstacles.length)return true;
        const dx=to.x-from.x, dy=to.y-from.y, lengthSquared=dx*dx+dy*dy||1;
        return obstacles.every(obstacle=>{
            const x=obstacle.x-from.x, y=obstacle.y-from.y;
            const t=clamp((x*dx+y*dy)/lengthSquared,0,1);
            return (x-dx*t)**2+(y-dy*t)**2>=obstacle.radius**2;
        });
    }
    private inRange(a:Unit,b:Unit,ability?:SwordAbility){
        return distance(a,b)<=this.attackDistance(a,b,ability)&&this.clearAttack(a,b);
    }
    private interrupt(u:Unit){
        if(u.kind==='hero'&&this.swordStrike){this.emit('attack-cancel',u.id,{ability:this.swordStrike.ability});this.swordStrike=null;}
        u.castPhase='none';u.timer=0;u.state='idle';
    }
    private scan(u:Unit){
        if(u.kind==='hero'&&this.hunt){this.scanForAutoBattle(u,this.hunt);return;}
        const current=this.units[u.target];
        // FightDefaultAISystem.Search: retain a living in-range target before nearest selection.
        if(current&&current.hp>0&&distance(u,current)<=u.alert)return;
        if(u.kind!=='hero'){
            const hero=this.hero;
            u.target=hero.hp>0&&distance(u,hero)<=u.alert?hero.id:-1;
            return;
        }
        const candidates=this.units.filter(v=>v.hp>0&&(v.kind==='hero')!==(u.kind==='hero')&&distance(u,v)<=u.alert);
        candidates.sort((a,b)=>distance(u,a)-distance(u,b)||a.id-b.id);u.target=candidates[0]?.id??-1;
    }
    private scanForAutoBattle(hero:Unit,hunt:AutoBattleSearch){
        const current=this.units[hero.target];
        let best=current?.hp>0?current:undefined;
        if(best){
            const progress=hunt.progress,route=this.detours.get(hero);
            const inRange=this.inRange(hero,best);
            if(!progress||progress.target!==best||inRange||distance(hero,progress)>.4){
                hunt.progress={x:hero.x,y:hero.y,target:best,since:this.time};
            }else if(route?.retryAt||this.time-progress.since>=6000){
                // Let a long search for the last living monster finish across multiple frames.
                const planning=route&&!route.path&&!route.retryAt;
                if(!planning||this.units.some(u=>u!==hero&&u!==best&&u.hp>0&&(hunt.retryAfter.get(u)??0)<=this.time)){
                    hunt.retryAfter.set(best,this.time+15000);best=undefined;
                }
            }
            if(best&&distance(hero,best)<=hero.alert)return;
        }
        // Hold a distant destination unless another enemy enters the normal combat radius.
        let nearest=best?hero.alert:Infinity;
        for(const enemy of this.units){
            if(enemy===hero||enemy.hp<=0||(hunt.retryAfter.get(enemy)??0)>this.time)continue;
            const range=distance(hero,enemy);
            if(range<nearest){best=enemy;nearest=range;}
        }
        if(best!==current){
            this.detours.delete(hero);this.routeStalls.delete(hero);
            hunt.progress=best?{x:hero.x,y:hero.y,target:best,since:this.time}:undefined;
        }
        hero.target=best?.id??-1;
    }
    private move(u:Unit,dir:Point,dt:number){
        if(isStationaryMonster(u.kind)){u.state='idle';return;}
        const n=Math.hypot(dir.x,dir.y);if(n<MIN_MOVE_DIRECTION){u.state='idle';return;}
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
        const previousX=u.x,previousY=u.y;
        u.x=clamp(x,-this.map.width/2+u.radius,this.map.width/2-u.radius);u.y=clamp(y,-this.map.height/2+u.radius,this.map.height/2-u.radius);
        if(u.kind==='hero'&&Math.hypot(u.x-previousX,u.y-previousY)>.00001)
            this.headingDegrees=Math.atan2(u.y-previousY,u.x-previousX)*180/Math.PI;
        if(Math.abs(dx)>.001)u.facing=dx>0?1:-1;u.state='run';
    }
    private startAttack(u:Unit,target:Unit,carry=0){
        const economicHero=this.attributeProfile==='legacy'&&!!this.economy&&u.kind==='hero';
        if(u.kind==='hero'&&u.nextAttackAt!==undefined&&this.time+1e-7<u.nextAttackAt){u.state='idle';return;}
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
        if(economicHero){
            u.castIntervalMs=this.attributes.attackIntervalMs;
            // Preserve fractional deadlines only during continuous attacks. Never bank idle catch-up attacks.
            const previous=u.nextAttackAt;
            const scheduled=previous!==undefined&&this.time-previous<this.stepMs+1e-7?previous:this.time;
            u.nextAttackAt=scheduled+u.castIntervalMs;u.lastAttackAt=this.time;
            u.castSpeedBps=(u.skill.delayTime+u.skill.reloadTime)*10000/u.castIntervalMs;
            u.timer=u.skill.delayTime*10000/u.castSpeedBps;
        }
        if(u.kind==='hero'){
            const swingMs=HERO_ATTACK_SECONDS*1000/heroAttackPlaybackRate(u.castSpeedBps);
            u.moveReadyAt=this.time+Math.max(HERO_ATTACK_ACTION_LOCK_MS,swingMs);
            if(!timed&&!economicHero){
                const reloadMs=Math.trunc(u.skill.reloadTime/(1+(u.attrs[6]||0)/10000));
                u.nextAttackAt=this.time+u.timer+reloadMs;
            }
            const dx=target.x-u.x,dy=target.y-u.y,len=Math.hypot(dx,dy);
            if(len>.00001)this.headingDegrees=Math.atan2(dy,dx)*180/Math.PI;
            const ability=this.nextAbility();
            u.attrs[3]=this.attributeProfile==='classic'?rollWarriorAttack(this.attackRange,this.random):rollLuckAttack(this.attackRange,this.economy?.equippedAttackLuck??0,this.random);
            // The ordinary swing occupies the cisha slot. Lock both procs and attack power at windup.
            const ordinary=ability==='cisha';
            const gongsha=ordinary&&this.gongshaEnabled&&this.rollSwordPassive('gongsha');
            const cisha=ordinary&&this.cishaEnabled&&this.rollSwordPassive('cisha');
            u.castAttack=u.attrs[3]+(gongsha?gongshaAttackBonus(this.economy?.level('gongsha')??1):0);
            const {criticalRateBps,criticalDamageBps,monsterDamageBonusBps}=this.attributes;
            u.castModifiers={criticalRateBps,criticalDamageBps,monsterDamageBonusBps};
            if(ability==='liehuo')this.liehuoReadyUntil=0;
            if(ability==='kaitian'||ability==='zhuri'){this.preparedSword=null;this.preparedSwordUntil=0;}
            this.swordStrike={ability,origin:{x:u.x,y:u.y},direction:len>1e-5?{x:dx/len,y:dy/len}:{x:u.facing,y:0},cishaEnabled:cisha};
            this.emit('attack',u.id,{target:target.id,...this.swordStrike,gongshaEnabled:gongsha,range:ability==='liehuo'?u.skill.range/100+u.radius+target.radius:ability==='cisha'?CISHA.range:this.activeSkills[ability].range});
        }else{
            u.moveReadyAt=this.time+monsterAttackDurationMs(u.kind,u.timer);
            if(u.attackRange){u.attrs[3]=u.attackRange[0]+randomInt(u.attackRange[1]-u.attackRange[0]+1,this.random);u.castAttack=u.attrs[3];}
            this.emit('attack',u.id,{target:target.id});
        }
    }
    private updateCast(u:Unit,dt:number){
        if(this.attributeProfile==='legacy'&&this.economy&&u.kind==='hero'){this.updateEconomicHeroCast(u,dt);return;}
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
                    sword:u.kind==='hero'&&id===10001001?this.swordStrike:undefined,attack:u.kind==='hero'?u.castAttack:undefined,modifiers:u.castModifiers});
            }
            if(u.kind==='hero'){this.emit('attack-release',u.id,{ability:this.swordStrike?.ability});if(this.swordStrike&&this.swordStrike.ability!=='cisha')this.cooldowns[this.swordStrike.ability]=this.time+this.activeSkills[this.swordStrike.ability].cooldownMs;this.swordStrike=null;}
            u.castPhase='reload';u.timer=Math.trunc(u.skill.reloadTime/(1+(u.attrs[6]||0)/10000));
        }else{this.interrupt(u);}
    }
    /** Formal combat uses a persistent attack deadline, independent of movement and animation reload. */
    private updateEconomicHeroCast(u:Unit,dt:number){
        const target=this.units[u.target];
        if(!target||target.hp<=0||!this.inRange(u,target)){this.interrupt(u);return;}
        if(u.castPhase==='reload'){if(this.time+1e-7>=u.nextAttackAt)this.startAttack(u,target);return;}
        u.timer-=dt;if(u.timer>1e-7)return;
        for(const id of u.skill.bullets){const original=MONSTER_BULLETS.find(b=>b.id===id)||this.data.bullet.find((v:any)=>v.id===id);
            const meta=id===10001001?{...original,dmg:10000}:original;
            this.bullets.push({source:u.id,target:target.id,meta,age:0,checks:0,validChecks:0,hits:new Set(),
                position:meta.decType===2?{x:target.x,y:target.y}:{x:u.x,y:u.y},sword:id===10001001?this.swordStrike:undefined,attack:u.castAttack,modifiers:u.castModifiers});
        }
        this.emit('attack-release',u.id,{ability:this.swordStrike?.ability});
        if(this.swordStrike&&this.swordStrike.ability!=='cisha')this.cooldowns[this.swordStrike.ability]=this.time+this.activeSkills[this.swordStrike.ability].cooldownMs;
        this.swordStrike=null;u.castPhase='reload';u.timer=0;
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
                position:meta.decType===2?{x:target.x,y:target.y}:{x:u.x,y:u.y},sword:u.kind==='hero'&&id===10001001?this.swordStrike:undefined,attack:u.castAttack,modifiers:u.castModifiers});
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
        const hero=u.kind==='hero';
        const controlling=hero&&(this.waypoints.length>0||Math.hypot(this.input.x,this.input.y)>.05);
        const locked=hero?this.lockedTarget:null;
        if(hero&&this.manualTarget&&!locked)this.releaseTargetLock();
        // Acquire the next target during recovery. Movement and the next swing keep their own deadlines.
        if(hero&&this.hunt&&!locked&&!controlling&&u.target>=0&&this.units[u.target]?.hp<=0){
            this.interrupt(u);
            u.searchTimer=0;
            this.scanForAutoBattle(u,this.hunt);
        }
        if(this.time<(u.moveReadyAt??0)){
            // A missed hit can end the cast, but the attacker stays planted through recovery.
            if(u.castPhase==='windup'||(u.castPhase==='reload'&&!controlling))this.updateCast(u,dt);
            u.state='attack';
            return;
        }
        if(controlling&&u.castPhase==='windup'){this.updateCast(u,dt);return;}
        if(controlling){
            if(u.castPhase!=='none')this.interrupt(u);
            u.target=-1;
            if(this.waypoints.length)this.walkToWaypoint(u,dt);
            else this.move(u,this.input,dt);
            return;
        }
        const wasCasting=u.castPhase!=='none';
        if(wasCasting){
            this.updateCast(u,dt);
            // Once the swing ends, a monster can pursue during its cooldown.
            if(u.kind==='hero'||u.castPhase==='windup')return;
        }
        u.searchTimer+=dt;
        // Check an active pursuit before moving. Idle monsters use the usual detection interval.
        if(locked)u.target=locked.id;
        else if(u.searchTimer>=this.searchMs||(!hero&&u.target>=0)){
            u.searchTimer%=this.searchMs;
            this.scan(u);
        }
        const target=this.units[u.target];
        if(!target||target.hp<=0){u.target=-1;u.state='idle';return;}
        if(isStationaryMonster(u.kind)){
            if(Math.abs(target.x-u.x)>.001)u.facing=target.x>u.x?1:-1;
            if(!wasCasting&&this.inRange(u,target))this.startAttack(u,target);
            else if(u.castPhase==='none')u.state='idle';
            return;
        }
        if(!this.inRange(u,target))this.followRoute(u,target,dt,this.attackDistance(u,target),hero&&!!this.hunt&&!locked);
        else if(!wasCasting)this.startAttack(u,target);
        else if(u.state==='run')u.state='idle';
    }
    private hit(bullet:Bullet,target:Unit){
        const original=this.units[bullet.source],strike=bullet.sword;
        const source=bullet.attack===undefined?original:{...original,attrs:{...original.attrs,3:bullet.attack},castModifiers:bullet.modifiers};
        if(strike&&strike.ability!=='cisha'){
            const config=this.activeSkills[strike.ability];
            if(strike.ability==='liehuo')this.applyHit(source,target,{dmg:config.multiplier},strike.ability);
            else for(const enemy of this.units){
                if(enemy.kind==='hero'||enemy.hp<=0)continue;
                const dx=enemy.x-strike.origin.x,dy=enemy.y-strike.origin.y;
                const along=dx*strike.direction.x+dy*strike.direction.y,side=Math.abs(dx*strike.direction.y-dy*strike.direction.x);
                if(along>=0&&along<=config.range+enemy.hurtRadius&&side<=.26+enemy.hurtRadius&&this.clearAttack(strike.origin,enemy))
                    this.applyHit(source,enemy,{dmg:config.multiplier},strike.ability);
            }
        }else{
            this.applyHit(source,target,bullet.meta);
            if(strike?.cishaEnabled)this.applyCisha(source,target.id,strike,bullet.meta);
        }
        bullet.sword=undefined;
    }
    private applyHit(source:Unit,target:Unit,meta:any,ability?:SwordAbility){
        if(target.hp<=0)return;
        const hit=this.attributeProfile==='classic'
            ?physicalDamage(source.attrs[3],target.defenseRange||[0,0],meta.dmg,this.random)
            :this.economy?crystalPhysicalDamage(source.attrs[3],target.defenseRange||[target.attrs[22]||0,target.attrs[22]||0],meta.dmg,this.random)
            :damage(source,target,meta,this.data.fightsettings,this.random);
        if(this.map.id==='monsterShowcase'&&target.kind==='hero')hit.amount=0;
        const modifiers=source.castModifiers;
        if(source.kind==='hero'&&hit.amount>0&&modifiers){
            if(modifiers.criticalRateBps>0&&this.random()*10000<modifiers.criticalRateBps){
                hit.amount=Math.floor(hit.amount*modifiers.criticalDamageBps/10000);
                hit.critical=true;
            }
            if(modifiers.monsterDamageBonusBps>0&&MONSTER_KINDS.has(target.kind))
                hit.amount=Math.floor(hit.amount*(10000+modifiers.monsterDamageBonusBps)/10000);
        }
        target.hp=Math.max(0,target.hp-hit.amount);this.emit('hit',source.id,{target:target.id,...hit,...(ability?{ability}:{})});
        if(!target.hp){
            const deathPosition=MONSTER_TEMPLATES[target.kind]?.category==='boss'?{x:target.x,y:target.y}:undefined;
            let reward:RewardReceipt|null=null;
            if(this.economy&&source.kind==='hero'&&target.economyKey){
                try{reward=this.economy.claimKill(target.economyKey,target.economyGeneration,this.map.id,target.kind,
                    Math.max(0,this.attributes.dropRateBonusBps-this.economy.membershipBonus.equipmentDropBonusBps),deathPosition);this.refreshEconomy();}
                catch(error){target.hp=1;this.economyError=String(error);return;}
            }
            if(deathPosition)target.deathPosition=deathPosition;
            target.state='die';target.castPhase='none';target.target=-1;this.emit('death',target.id,{...(reward?{reward}:{})});
            if(target===this.manualTarget)this.releaseTargetLock();
            if(target.kind!=='hero'){
                this.kills++;this.respawns.set(target.id,target.economyKey?this.time:this.time+5000);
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
        this.routeBudget=ROUTE_CELLS_PER_STEP;
        this.time+=this.stepMs;
        for(const [id,tryAt] of this.respawns){
            const old=this.units[id];
            if(this.time<tryAt||this.respawnRemainingMs(old)>0)continue;
            const position=this.monsterSpawnPoint(old,false);
            if(!position){this.respawns.set(id,this.time+this.searchMs);continue;}
            const unit=this.create(id,old.kind,old.origin);
            this.placeMonster(unit,position);this.units[id]=unit;
            this.respawns.delete(id);this.prepareEconomicUnit(unit);
            if(unit.hp>0)this.emit('spawn',id);
        }
        for(const u of this.units){
            if(u.regeneration)u.hp=u.regeneration.clock.update(u.hp,u.maxHp,u.regeneration.rateMilli,this.stepMs);
            this.updateUnit(u,this.stepMs);
        }
        this.bullets=this.bullets.filter(b=>this.updateBullet(b,this.stepMs));
        if(this.attributeProfile==='classic'||this.economy)this.hero.hp=this.recovery.update(this.hero.hp,this.hero.maxHp,this.attributes.hpRegenMilli,this.stepMs);
        if(this.hero.hp<=0){this.result='defeat';this.stopNavigation();this.setAutoBattle(false);this.releaseTargetLock();}
        if(this.result!=='playing'){this.input={x:0,y:0};this.bullets=[];this.swordStrike=null;this.liehuoReadyUntil=0;this.preparedSword=null;this.preparedSwordUntil=0;this.emit('end',0,{result:this.result});}
    }
    snapshot(){return {time:this.time,result:this.result,kills:this.kills,...(this.attributeProfile==='classic'?{progression:this.progression.snapshot()}:{}),liehuo:{ready:this.liehuoReady,readyMs:this.liehuoReadyMs,cooldownMs:this.liehuoCooldown},swordVfx:{ready:this.swordVfxReady,readyMs:this.swordVfxReadyMs},units:this.units.map(u=>({id:u.id,kind:u.kind,x:u.x,y:u.y,hp:u.hp,maxHp:u.maxHp,state:u.state,target:u.target}))};}
}
