/** Engine-independent subset of the original FightModule. All distances are Unity world units. */
export interface Point { x: number; y: number }
export interface Obstacle extends Point { radius: number; kind: string }
export interface CollisionGrid {
    columns:number; rows:number; cellWidth:number; cellHeight:number;
    originX:number; originY:number; passable:string[];
}
export interface MapConfig { id?:string; name?:string; revision?:string; collisionGrid?:CollisionGrid; scene?:any; safeZone?:boolean; previewSpawns?:Point[] }
export interface MapConfig { niumoKingSpawns?: Point[]; redSnakeSpawns?: Point[]; chickenSpawns?: Point[]; deerSpawns?: Point[]; zumaStatueSpawns?: Point[]; orcSpawns?: Point[]; womaWarriorSpawns?: Point[]; scarecrowSpawns?: Point[]; width: number; height: number; heroSpawn: Point; wolfSpawns: Point[]; redBoarSpawns?: Point[]; zumaGuardianSpawns?: Point[]; whiteBoarSpawns?: Point[]; blackBoarSpawns?: Point[]; scorpionSnakeSpawns?: Point[]; hookCatSpawns?: Point[]; demonDragonBruiserSpawns?: Point[]; bloodZombieSpawns?: Point[]; hongmoPigGuardSpawns?: Point[]; hongmoLeaderSpawns?: Point[]; obstacles: Obstacle[]; seed: number }
export type UnitKind = 'niumoKing' | 'redSnake' | 'chicken' | 'deer' | 'zumaStatue' | 'orc' | 'womaWarrior' | 'scarecrow' | 'hongmoPigGuard' | 'hongmoLeader' | 'bloodZombie' | 'hero' | 'wolf' | 'redBoar' | 'zumaGuardian' | 'whiteBoar' | 'blackBoar' | 'scorpionSnake' | 'hookCat' | 'demonDragonBruiser';
export type State = 'idle' | 'run' | 'attack' | 'return' | 'die';
export interface Unit extends Point {
    id: number; kind: UnitKind; unitId: number; hp: number; maxHp: number;
    attrs: Record<number,number>; radius: number; hurtRadius: number; speed: number;
    state: State; origin: Point; facing: number; target: number; timer: number;
    searchTimer: number; castPhase: 'none'|'windup'|'reload'; skill: any; alert: number; chase: number;
}
export type PreparedSwordAbility = 'kaitian'|'zhuri';
export type SwordAbility = 'cisha'|'liehuo'|PreparedSwordAbility;
export type SwordSkill = 'basic'|'gongsha'|SwordAbility;
export type SkillLevel = 0|1|2|3|4; // 0 = unlearned (ordinary attacks remain available).
export const SWORD_SKILLS:readonly SwordSkill[] = ['basic','gongsha','cisha','liehuo','kaitian','zhuri'];
export const MAX_SKILL_LEVEL = 4;
/** Basis points. Project balance inspired by Mir; not claimed as official server values. */
export const SWORD_LEVELS = {
    basic:   [0,0,500,1000,1500],
    gongsha: [0,1000,2000,3000,4000],
    cisha:   [0,1000,2000,3000,4000],
    liehuo:  [0,14000,18000,22000,26000],
    kaitian: [0,18000,22000,26000,30000],
    zhuri:   [0,20000,24000,28000,32000],
    gongshaChance: [0,2500,5000,7500,10000],
} as const;
export const ACTIVE_SWORD_RULES = {
    liehuo: {cooldownMs:10000,readyMs:10000,range:0,halfWidth:0},
    kaitian:{cooldownMs:12000,readyMs:10000,range:4.8,halfWidth:.32},
    zhuri:  {cooldownMs:20000,readyMs:10000,range:6,halfWidth:.38},
} as const;
export type AttackPlan = Readonly<
    {kind:'basic'; basicLevel:SkillLevel; cishaLevel:SkillLevel; gongshaLevel:SkillLevel; gongshaTriggered:boolean; multiplier:number} |
    {kind:'active'; skill:'liehuo'|PreparedSwordAbility; level:SkillLevel; multiplier:number}
>;
export interface BattleEvent { type: 'attack'|'attack-cancel'|'skill-ready'|'hit'|'death'|'end'; unit: number; target?: number; amount?: number; critical?: boolean; time: number; result?: string; ability?: SwordAbility; direction?: Point; origin?: Point; range?: number; gongshaEnabled?: boolean; cishaEnabled?: boolean; attackId?:number; plan?:AttackPlan }
interface SwordStrike { attackId:number; plan:AttackPlan; ability?:SwordAbility; origin:Point; direction:Point; sourceAttrs:Record<number,number>; baseDamage:number; range:number; halfWidth:number; hits:Set<number> }
interface Bullet { source: number; target: number; meta: any; age: number; checks: number; validChecks: number; hits: Set<number>; position: Point; sword?: SwordStrike }
export const distance = (a: Point,b: Point) => Math.hypot(a.x-b.x,a.y-b.y);
export const clamp = (v:number,a:number,b:number) => Math.max(a,Math.min(v,b));
const div = (a:number,b:number) => Math.trunc(a/b);
/** Passive extension of the ordinary sword hit; it has no separate cast or cooldown. */
export const CISHA = { range:3.8, halfWidth:.26 } as const;
/** Compatibility view of level-one FlamingSword; the attack plan owns the actual level multiplier. */
export const LIEHUO = { ...ACTIVE_SWORD_RULES.liehuo, damageMultiplier:SWORD_LEVELS.liehuo[1] } as const;
// Keep the existing ten-second preparation window; active skills now have independent damage.
export const SWORD_VFX_READY_MS = 10000;
/** Generated Ogre swing: frame 16/30 at 4/3 playback reaches the existing 400ms hit. */
export const RED_BOAR = { unitId:610110, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610110,range:110,delayTime:400,reloadTime:800,bullets:[61011001]},
    bullet:{id:61011001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Preview balance matches the boar; only the new hammer's impact phase differs. */
export const ZUMA_GUARDIAN = { unitId:610062, hp:150, attack:8, speed:1.55, radius:.55, hurtRadius:.58,
    skill:{id:610062,range:110,delayTime:500,reloadTime:700,bullets:[61006201]},
    bullet:{id:61006201,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Bull King uses the Troll's single-handed polearm swing; contact at 400ms. */
export const NIUMO_KING = { unitId:610207, hp:150, attack:8, speed:1.55, radius:.65, hurtRadius:.68,
    skill:{id:610207,range:110,delayTime:400,reloadTime:800,bullets:[61020701]},
    bullet:{id:61020701,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Independent white-boar appearance; preserve the replaced spawn's balance. */
export const WHITE_BOAR = { unitId:610112, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610112,range:110,delayTime:400,reloadTime:800,bullets:[61011201]},
    bullet:{id:61011201,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Ogre's frame-16 sweep reaches the existing 400ms hit at 4/3 playback. */
export const DEMON_DRAGON_BRUISER = { unitId:610211, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610211,range:110,delayTime:400,reloadTime:800,bullets:[61021101]},
    bullet:{id:61021101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Native Ogre club frame 16/30 at track speed 4/3 reaches impact at 400ms. */
export const BLACK_BOAR = { unitId:610111, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610111,range:110,delayTime:400,reloadTime:800,bullets:[61011101]},
    bullet:{id:61011101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Original Scorpion tail strike at frame 18/30, played at 1.5x for 400ms impact. */
export const RED_SNAKE = { unitId:610036, hp:150, attack:8, speed:1.55, radius:.42, hurtRadius:.46,
    skill:{id:610036,range:110,delayTime:400,reloadTime:800,bullets:[61003601]},
    bullet:{id:61003601,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** Original Scorpion tail strike at frame 18/30, played at 1.5x for 400ms impact. */
export const SCORPION_SNAKE = { unitId:610130, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610130,range:110,delayTime:400,reloadTime:800,bullets:[61013001]},
    bullet:{id:61013001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;
/** DaJiao claw contact at 17/30s maps to the replaced spawn's 400ms hit. */
export const HOOK_CAT = { unitId:610025, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610025,range:110,delayTime:400,reloadTime:800,bullets:[61002501]},
    bullet:{id:61002501,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Chimpanzee fist impact at frame 16/30, played at 4/3 for 400ms. */
export const BLOOD_ZOMBIE = { unitId:610116, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610116,range:110,delayTime:400,reloadTime:800,bullets:[61011601]},
    bullet:{id:61011601,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Pig Guard's native axe contact maps to the replaced spawn's 400ms hit. */
export const HONGMO_PIG_GUARD = { unitId:610103, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610103,range:110,delayTime:400,reloadTime:800,bullets:[61010301]},
    bullet:{id:61010301,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** The claw's 65% sweep at 13/6 playback reaches the existing 400ms hit. */
export const HONGMO_LEADER = { unitId:610122, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610122,range:110,delayTime:400,reloadTime:800,bullets:[61012201]},
    bullet:{id:61012201,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** C# long divisions truncate after every factor (FightDataCalculate.CalBulletDamage). */
export function damage(source:Unit,target:Unit,bullet:any,settings:any,roll:()=>number): {amount:number;critical:boolean} {
    const a=(n:number)=>source.attrs[n]||0, b=(n:number)=>target.attrs[n]||0;
    const up=Math.max(0,a(18)+a(25)), down=Math.max(0,b(19)+b(26));
    const critical=roll()*10000 < div(a(8)*10000,10000+b(9));
    const crit=critical?div((10000+a(10))*10000,10000+b(11)):10000;
    const blocked=roll()*10000 < div(b(16)*10000,10000+a(17));
    const p=(settings.FightDefParameter||'3000|250|20|40000').split('|').map(Number);
    const defence=b(22)>0?10000-div(p[0]*clamp(10000-div(p[1]*(10000-p[2]*(b(22)-a(57))+p[3]),10000),0,10000),10000):10000;
    let n=div(a(3)*bullet.dmg,10000);
    for(const ratio of [div((10000+up)*10000,10000+down),crit,defence,10000,10000,10000,10000,10000,div((10000+a(41))*10000,10000+b(42)),blocked?5000:10000]) n=div(n*ratio,10000);
    return {amount:Math.max(1,n),critical};
}

/** Native FSZ frame 10/30 at 5/6 speed reaches the existing 400ms impact. */
export const SCARECROW = { unitId:610027, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610027,range:110,delayTime:400,reloadTime:800,bullets:[61002701]},
    bullet:{id:61002701,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Native Chimpanzee arm contact at frame 16/30 maps to the existing 400ms hit. */
export const WOMA_WARRIOR = { unitId:610030, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610030,range:110,delayTime:400,reloadTime:800,bullets:[61003001]},
    bullet:{id:61003001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Cannibal frame 16/30 reaches the existing 400ms hit at 4/3 speed. */
export const ORC = { unitId:610100, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610100,range:110,delayTime:400,reloadTime:800,bullets:[61010001]},
    bullet:{id:61010001,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Troll polearm contact at frame 16/30, played at 4/3 for the existing 400ms hit. */
export const ZUMA_STATUE = { unitId:610061, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610061,range:110,delayTime:400,reloadTime:800,bullets:[61006101]},
    bullet:{id:61006101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Native milu frame 10/30 reaches the existing 400ms hit at 5/6 playback. */
export const DEER = { unitId:610161, hp:150, attack:8, speed:1.55, radius:.52, hurtRadius:.56,
    skill:{id:610161,range:110,delayTime:400,reloadTime:800,bullets:[61016101]},
    bullet:{id:61016101,dmg:5000,decType:1,decTime:0,decOnCreation:0,decLimit:1,lifeTime:0} } as const;

/** Rooster peck at 0.3s plays at 0.75x to reach the existing 400ms hit. */
export const CHICKEN = { ...WHITE_BOAR, unitId:610160, hp:5, attack:1, speed:1/1.4, radius:.32, hurtRadius:.35,
    skill:{...WHITE_BOAR.skill,id:610160,reloadTime:2600,bullets:[61016001]},
    bullet:{...WHITE_BOAR.bullet,id:61016001} } as const;

export class Battle {
    units: Unit[]=[]; events: BattleEvent[]=[]; result: 'playing'|'victory'|'defeat'='playing';
    gongshaEnabled=true; cishaEnabled=true;
    private levels:Record<SwordSkill,SkillLevel>={basic:1,gongsha:1,cisha:1,liehuo:1,kaitian:1,zhuri:1};
    private nextAttackId=0;
    private activeCooldownUntil={kaitian:0,zhuri:0};
    time=0; kills=0; input:Point={x:0,y:0}; private bullets:Bullet[]=[]; private seed:number;
    private swordStrike:SwordStrike|null=null;
    private liehuoReadyUntil=0; private liehuoCooldownUntil=0;
    private preparedSword:PreparedSwordAbility|null=null;private preparedSwordUntil=0;
    readonly stepMs:number; readonly searchMs:number;
    constructor(public data:any,public map:MapConfig) {
        this.stepMs=Number(data.fightsettings.logicalFrameInterval);this.searchMs=Number(data.fightsettings.AlterJudgmentInterval);
        this.restart();
    }
    get hero(){return this.units[0];}
    get skillLevels():Readonly<Record<SwordSkill,SkillLevel>>{return Object.freeze({...this.levels});}
    setSkillLevel(skill:SwordSkill,level:number):boolean {
        if(SWORD_SKILLS.indexOf(skill)<0||!Number.isInteger(level)||level<0||level>MAX_SKILL_LEVEL)return false;
        this.levels[skill]=level as SkillLevel;
        // A committed swing keeps its snapshot. Unlearning only clears a pending preparation.
        if(level===0){if(skill==='liehuo')this.liehuoReadyUntil=0;if(this.preparedSword===skill){this.preparedSword=null;this.preparedSwordUntil=0;}}
        return true;
    }
    skillCooldown(skill:'liehuo'|PreparedSwordAbility){return skill==='liehuo'?this.liehuoCooldown:Math.max(0,this.activeCooldownUntil[skill]-this.time);}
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
    get enemyCount(){return (this.map.niumoKingSpawns?.length||0)+(this.map.redSnakeSpawns?.length||0)+(this.map.chickenSpawns?.length||0)+(this.map.deerSpawns?.length||0)+(this.map.zumaStatueSpawns?.length||0)+(this.map.orcSpawns?.length||0)+(this.map.womaWarriorSpawns?.length||0)+(this.map.scarecrowSpawns?.length||0)+(this.map.hongmoPigGuardSpawns?.length||0)+(this.map.hongmoLeaderSpawns?.length||0)+(this.map.bloodZombieSpawns?.length||0)+this.map.wolfSpawns.length+(this.map.redBoarSpawns?.length||0)+(this.map.zumaGuardianSpawns?.length||0)+(this.map.whiteBoarSpawns?.length||0)+(this.map.blackBoarSpawns?.length||0)+(this.map.scorpionSnakeSpawns?.length||0)+(this.map.hookCatSpawns?.length||0)+(this.map.demonDragonBruiserSpawns?.length||0);}
    get liehuoReady(){return this.liehuoReadyUntil>this.time;}
    get liehuoReadyMs(){return Math.max(0,this.liehuoReadyUntil-this.time);}
    get liehuoCooldown(){return Math.max(0,this.liehuoCooldownUntil-this.time);}
    get swordVfxReady(){return this.preparedSwordUntil>this.time?this.preparedSword:null;}
    get swordVfxReadyMs(){return Math.max(0,this.preparedSwordUntil-this.time);}
    private random=()=>{this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;};
    restart(){
        this.seed=this.map.seed;this.time=0;this.kills=0;this.result='playing';this.input={x:0,y:0};this.events=[];this.bullets=[];
        this.nextAttackId=0;this.activeCooldownUntil={kaitian:0,zhuri:0};
        this.swordStrike=null;this.liehuoReadyUntil=0;this.liehuoCooldownUntil=0;
        this.preparedSword=null;this.preparedSwordUntil=0;
        this.units=[this.create(0,'hero',this.map.heroSpawn),...this.map.wolfSpawns.map((p,i)=>this.create(i+1,'wolf',p)),
            ...(this.map.redBoarSpawns||[]).map((p,i)=>this.create(this.map.wolfSpawns.length+i+1,'redBoar',p)),
            ...(this.map.zumaGuardianSpawns||[]).map((p,i)=>this.create(this.map.wolfSpawns.length+(this.map.redBoarSpawns?.length||0)+i+1,'zumaGuardian',p)),
            ...(this.map.whiteBoarSpawns||[]).map((p,i)=>this.create(this.map.wolfSpawns.length+(this.map.redBoarSpawns?.length||0)+(this.map.zumaGuardianSpawns?.length||0)+i+1,'whiteBoar',p)),
            ...(this.map.blackBoarSpawns||[]).map((p,i)=>this.create(this.map.wolfSpawns.length+(this.map.redBoarSpawns?.length||0)+(this.map.zumaGuardianSpawns?.length||0)+(this.map.whiteBoarSpawns?.length||0)+i+1,'blackBoar',p)),
            ...(this.map.scorpionSnakeSpawns||[]).map((p,i)=>this.create(this.map.wolfSpawns.length+(this.map.redBoarSpawns?.length||0)+(this.map.zumaGuardianSpawns?.length||0)+(this.map.whiteBoarSpawns?.length||0)+(this.map.blackBoarSpawns?.length||0)+i+1,'scorpionSnake',p)),
            ...(this.map.hookCatSpawns||[]).map((p,i)=>this.create(this.map.wolfSpawns.length+(this.map.redBoarSpawns?.length||0)+(this.map.zumaGuardianSpawns?.length||0)+(this.map.whiteBoarSpawns?.length||0)+(this.map.blackBoarSpawns?.length||0)+(this.map.scorpionSnakeSpawns?.length||0)+i+1,'hookCat',p))];
        const nextId=this.units.length;
        this.units.push(...(this.map.demonDragonBruiserSpawns||[]).map((p,i)=>this.create(nextId+i,'demonDragonBruiser',p)));
        this.units=this.units.concat((this.map.bloodZombieSpawns||[]).map((p,i)=>this.create(this.units.length+i,'bloodZombie',p)));
        this.units=this.units.concat((this.map.hongmoPigGuardSpawns||[]).map((p,i)=>this.create(this.units.length+i,'hongmoPigGuard',p)));
        this.units=this.units.concat((this.map.hongmoLeaderSpawns||[]).map((p,i)=>this.create(this.units.length+i,'hongmoLeader',p)));
        this.units=this.units.concat((this.map.scarecrowSpawns||[]).map((p,i)=>this.create(this.units.length+i,'scarecrow',p)));
        this.units=this.units.concat((this.map.womaWarriorSpawns||[]).map((p,i)=>this.create(this.units.length+i,'womaWarrior',p)));
        this.units=this.units.concat((this.map.orcSpawns||[]).map((p,i)=>this.create(this.units.length+i,'orc',p)));
        this.units=this.units.concat((this.map.zumaStatueSpawns||[]).map((p,i)=>this.create(this.units.length+i,'zumaStatue',p)));
        this.units=this.units.concat((this.map.deerSpawns||[]).map((p,i)=>this.create(this.units.length+i,'deer',p)));
        this.units=this.units.concat((this.map.chickenSpawns||[]).map((p,i)=>this.create(this.units.length+i,'chicken',p)));
        this.units=this.units.concat((this.map.redSnakeSpawns||[]).map((p,i)=>this.create(this.units.length+i,'redSnake',p)));
        this.units=this.units.concat((this.map.niumoKingSpawns||[]).map((p,i)=>this.create(this.units.length+i,'niumoKing',p)));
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
        const monster=kind==='niumoKing'?NIUMO_KING:kind==='redSnake'?RED_SNAKE:kind==='chicken'?CHICKEN:kind==='deer'?DEER:kind==='zumaStatue'?ZUMA_STATUE:kind==='orc'?ORC:kind==='womaWarrior'?WOMA_WARRIOR:kind==='scarecrow'?SCARECROW:kind==='hongmoPigGuard'?HONGMO_PIG_GUARD:kind==='hongmoLeader'?HONGMO_LEADER:kind==='bloodZombie'?BLOOD_ZOMBIE:kind==='demonDragonBruiser'?DEMON_DRAGON_BRUISER:kind==='redBoar'?RED_BOAR:kind==='zumaGuardian'?ZUMA_GUARDIAN:kind==='whiteBoar'?WHITE_BOAR:kind==='blackBoar'?BLACK_BOAR:kind==='scorpionSnake'?SCORPION_SNAKE:kind==='hookCat'?HOOK_CAT:undefined;
        if(monster){attrs[4]=monster.hp;attrs[3]=monster.attack;attrs[5]=monster.speed*100;attrs[6]=0;}
        return {id,kind,unitId:monster?monster.unitId:unitId,x:p.x,y:p.y,origin:{...p},hp:attrs[4],maxHp:attrs[4],attrs,
            radius:monster?monster.radius:meta.volume/100,hurtRadius:monster?monster.hurtRadius:meta.damage_volume/100,speed:attrs[5]/100,
            state:'idle',facing:kind==='hero'?1:-1,target:-1,timer:0,searchTimer:0,castPhase:'none',
            skill:monster?monster.skill:this.data.skill.find((v:any)=>v.id===meta.skill),
            alert:kind==='hero'?Number(this.data.fightsettings.playerAlterRange.split('|')[0])/100:this.data.monster[0].alert_range/100,
            chase:kind==='hero'?6:this.data.monster[0].chase_range/100};
    }
    setInput(x:number,y:number){const n=Math.hypot(x,y);this.input=n>1?{x:x/n,y:y/n}:{x,y};}
    requestLiehuo():boolean {
        if(this.result!=='playing'||this.hero.hp<=0||!this.levels.liehuo||this.liehuoReady||this.liehuoCooldown>0)return false;
        this.preparedSword=null;this.preparedSwordUntil=0;
        this.liehuoReadyUntil=this.time+LIEHUO.readyMs;this.liehuoCooldownUntil=this.time+LIEHUO.cooldownMs;
        this.emit('skill-ready',this.hero.id,{ability:'liehuo'});return true;
    }
    /** Legacy preview/test API. This now requests a real independent skill, not a visual-only swing. */
    requestSwordVfx(ability:PreparedSwordAbility):boolean {return this.requestSwordSkill(ability);}
    requestSwordSkill(ability:PreparedSwordAbility):boolean {
        if((ability!=='kaitian'&&ability!=='zhuri')||this.result!=='playing'||this.hero.hp<=0||!this.levels[ability]||this.skillCooldown(ability)>0||this.swordVfxReady===ability)return false;
        this.liehuoReadyUntil=0;this.preparedSword=ability;this.preparedSwordUntil=this.time+SWORD_VFX_READY_MS;
        this.activeCooldownUntil[ability]=this.time+ACTIVE_SWORD_RULES[ability].cooldownMs;
        this.emit('skill-ready',this.hero.id,{ability});return true;
    }
    private createAttackPlan():AttackPlan {
        const active=this.swordVfxReady||(this.liehuoReady?'liehuo':null);
        if(active){
            const level=this.levels[active];
            if(active==='liehuo')this.liehuoReadyUntil=0;
            else{this.preparedSword=null;this.preparedSwordUntil=0;}
            return Object.freeze({kind:'active',skill:active,level,multiplier:SWORD_LEVELS[active][level]});
        }
        const basicLevel=this.levels.basic,cishaLevel=this.cishaEnabled?this.levels.cisha:0,gongshaLevel=this.gongshaEnabled?this.levels.gongsha:0;
        const chance=SWORD_LEVELS.gongshaChance[gongshaLevel];
        const gongshaTriggered=chance===10000||(chance>0&&this.random()*10000<chance);
        return Object.freeze({kind:'basic',basicLevel,cishaLevel,gongshaLevel,gongshaTriggered,
            multiplier:10000+SWORD_LEVELS.basic[basicLevel]+SWORD_LEVELS.cisha[cishaLevel]+(gongshaTriggered?SWORD_LEVELS.gongsha[gongshaLevel]:0)});
    }
    private inSwordLine(target:Unit,strike:SwordStrike){
        const dx=target.x-strike.origin.x,dy=target.y-strike.origin.y;
        const along=dx*strike.direction.x+dy*strike.direction.y,side=Math.abs(dx*strike.direction.y-dy*strike.direction.x);
        return along>=0&&along<=strike.range+target.hurtRadius&&side<=strike.halfWidth+target.hurtRadius;
    }
    private resolveSword(source:Unit,primary:Unit,strike:SwordStrike){
        const snapshot={...source,attrs:strike.sourceAttrs};
        const targets=strike.range>0?this.units.filter(u=>u.kind!=='hero'&&u.hp>0&&this.inSwordLine(u,strike)):[primary];
        for(const target of targets){
            if(strike.hits.has(target.id)||target.hp<=0)continue;
            strike.hits.add(target.id);
            this.applyHit(snapshot,target,{dmg:div(strike.baseDamage*strike.plan.multiplier,10000)},strike.ability,strike);
        }
    }
    private emit(type:BattleEvent['type'],unit:number,extra:Partial<BattleEvent>={}){this.events.push({type,unit,time:this.time,...extra});}
    private inRange(a:Unit,b:Unit){
        if(a.kind==='hero'){
            if(this.swordStrike)return this.swordStrike.range>0?this.inSwordLine(b,this.swordStrike):distance(a,b)-a.radius-b.radius<=a.skill.range/100;
            const active=this.swordVfxReady||(this.liehuoReady?'liehuo':null);
            const range=active?ACTIVE_SWORD_RULES[active].range:this.cishaEnabled&&this.levels.cisha>0?CISHA.range:0;
            if(range>0)return distance(a,b)<=range+b.hurtRadius;
        }
        return distance(a,b)-a.radius-b.radius<=a.skill.range/100;
    }
    private interrupt(u:Unit){
        if(u.kind==='hero'&&this.swordStrike){this.emit('attack-cancel',u.id,{ability:this.swordStrike.ability});this.swordStrike=null;}
        u.castPhase='none';u.timer=0;u.state='idle';
    }
    private scan(u:Unit){
        const active=u.kind==='hero'?(this.swordVfxReady||(this.liehuoReady?'liehuo':null)):null;
        const reach=u.kind==='hero'?(active?ACTIVE_SWORD_RULES[active].range:this.cishaEnabled&&this.levels.cisha>0?CISHA.range:0):0;
        const candidates=this.units.filter(v=>v.hp>0&&(v.kind==='hero')!==(u.kind==='hero')&&distance(u,v)<=(u.alert>0?Math.max(u.alert,reach>0?reach+v.hurtRadius:0):0));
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
    private startAttack(u:Unit,target:Unit){
        u.facing=target.x>=u.x?1:-1;u.state='attack';u.castPhase='windup';
        u.timer=Math.floor(u.skill.delayTime/(1+(u.attrs[6]||0)/10000));
        if(u.kind==='hero'){
            const dx=target.x-u.x,dy=target.y-u.y,len=Math.hypot(dx,dy);
            const plan=this.createAttackPlan(),cishaEnabled=plan.kind==='basic'&&plan.cishaLevel>0;
            const ability:SwordAbility|undefined=plan.kind==='active'?plan.skill:cishaEnabled?'cisha':undefined;
            const geometry=plan.kind==='active'?ACTIVE_SWORD_RULES[plan.skill]:cishaEnabled?CISHA:{range:0,halfWidth:0};
            const strike:SwordStrike={attackId:++this.nextAttackId,plan,ability,origin:{x:u.x,y:u.y},
                direction:len>1e-5?{x:dx/len,y:dy/len}:{x:u.facing,y:0},sourceAttrs:{...u.attrs},
                baseDamage:this.data.bullet.find((v:any)=>v.id===10001001).dmg,range:geometry.range,halfWidth:geometry.halfWidth,hits:new Set()};
            this.swordStrike=strike;
            this.emit('attack',u.id,{target:target.id,attackId:strike.attackId,plan,ability,origin:{...strike.origin},direction:{...strike.direction},
                gongshaEnabled:plan.kind==='basic'&&plan.gongshaTriggered,cishaEnabled,range:strike.range||u.skill.range/100+u.radius+target.radius});
        }else this.emit('attack',u.id,{target:target.id});
    }
    private updateCast(u:Unit,dt:number){
        u.timer-=dt;if(u.timer>0)return;
        const target=this.units[u.target];
        if(u.castPhase==='windup'){
            if(!target||target.hp<=0||!this.inRange(u,target)){this.interrupt(u);return;}
            for(const id of u.skill.bullets){const meta=id===NIUMO_KING.bullet.id?NIUMO_KING.bullet:id===RED_SNAKE.bullet.id?RED_SNAKE.bullet:id===CHICKEN.bullet.id?CHICKEN.bullet:id===DEER.bullet.id?DEER.bullet:id===ZUMA_STATUE.bullet.id?ZUMA_STATUE.bullet:id===ORC.bullet.id?ORC.bullet:id===WOMA_WARRIOR.bullet.id?WOMA_WARRIOR.bullet:id===SCARECROW.bullet.id?SCARECROW.bullet:id===BLOOD_ZOMBIE.bullet.id?BLOOD_ZOMBIE.bullet:id===DEMON_DRAGON_BRUISER.bullet.id?DEMON_DRAGON_BRUISER.bullet:id===RED_BOAR.bullet.id?RED_BOAR.bullet:id===ZUMA_GUARDIAN.bullet.id?ZUMA_GUARDIAN.bullet:id===WHITE_BOAR.bullet.id?WHITE_BOAR.bullet:id===BLACK_BOAR.bullet.id?BLACK_BOAR.bullet:id===SCORPION_SNAKE.bullet.id?SCORPION_SNAKE.bullet:id===HONGMO_PIG_GUARD.bullet.id?HONGMO_PIG_GUARD.bullet:id===HONGMO_LEADER.bullet.id?HONGMO_LEADER.bullet:id===HOOK_CAT.bullet.id?HOOK_CAT.bullet:this.data.bullet.find((v:any)=>v.id===id);
                this.bullets.push({source:u.id,target:target.id,meta,age:0,checks:0,validChecks:0,hits:new Set(),
                    position:meta.decType===2?{x:target.x,y:target.y}:{x:u.x,y:u.y},
                    sword:u.kind==='hero'&&id===10001001?this.swordStrike:undefined});
            }
            if(u.kind==='hero')this.swordStrike=null;
            u.castPhase='reload';u.timer=Math.trunc(u.skill.reloadTime/(1+(u.attrs[6]||0)/10000));
        }else{this.interrupt(u);}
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
        const source=this.units[bullet.source],strike=bullet.sword;
        if(strike)this.resolveSword(source,target,strike);
        else this.applyHit(source,target,bullet.meta);
        bullet.sword=undefined;
    }
    private applyHit(source:Unit,target:Unit,meta:any,ability?:SwordAbility,strike?:SwordStrike){
        if(target.hp<=0)return;
        const hit=damage(source,target,meta,this.data.fightsettings,this.random);
        target.hp=Math.max(0,target.hp-hit.amount);this.emit('hit',source.id,{target:target.id,...hit,...(ability?{ability}:{}),...(strike?{attackId:strike.attackId,plan:strike.plan}:{})});
        if(!target.hp){target.state='die';target.castPhase='none';target.target=-1;this.emit('death',target.id);
            if(target.kind!=='hero')this.kills++;
        }
    }
    private updateBullet(b:Bullet,dt:number):boolean {
        const source=this.units[b.source],target=this.units[b.target],m=b.meta;
        if(source.hp<=0||target.hp<=0){if(b.sword)this.emit('attack-cancel',source.id,{ability:b.sword.ability});return false;}
        b.age+=dt;const elapsed=b.age-(m.delayTime||0);if(elapsed<0)return true;
        const checks=Math.floor(elapsed/(m.decTime||this.stepMs))+(m.decOnCreation!==1?1:0);
        if(checks>b.checks){b.checks++;
            const valid=b.sword?(b.sword.range>0?this.inSwordLine(target,b.sword):distance(source,target)-source.radius-target.radius<=source.skill.range/100):m.decType===1?this.inRange(source,target):distance(b.position,target)<=(m.decParams[0]/100+target.hurtRadius);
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
        for(const u of this.units)this.updateUnit(u,this.stepMs);
        this.bullets=this.bullets.filter(b=>this.updateBullet(b,this.stepMs));
        if(this.hero.hp<=0)this.result='defeat';else if(this.kills===this.enemyCount&&!(this.map.safeZone&&this.enemyCount===0))this.result='victory';
        if(this.result!=='playing'){this.input={x:0,y:0};this.bullets=[];this.swordStrike=null;this.liehuoReadyUntil=0;this.preparedSword=null;this.preparedSwordUntil=0;this.emit('end',0,{result:this.result});}
    }
    snapshot(){return {time:this.time,result:this.result,kills:this.kills,skillLevels:this.skillLevels,liehuo:{ready:this.liehuoReady,readyMs:this.liehuoReadyMs,cooldownMs:this.liehuoCooldown},swordVfx:{ready:this.swordVfxReady,readyMs:this.swordVfxReadyMs},cooldowns:{kaitian:this.skillCooldown('kaitian'),zhuri:this.skillCooldown('zhuri')},units:this.units.map(u=>({id:u.id,kind:u.kind,x:u.x,y:u.y,hp:u.hp,maxHp:u.maxHp,state:u.state,target:u.target}))};}
}
