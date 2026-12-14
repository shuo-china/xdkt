import { MapConfig, Point, UnitKind } from './Battle';

export type MonsterId = Exclude<UnitKind, 'hero'> | 'mixed';
export interface MonsterOption { id: MonsterId; name: string; skeleton?: string; spawnKey?: string; previewOnly?: boolean }

/** Keep the source map immutable when generating another monster roster. */
export function copyMonsterMap(base: MapConfig): MapConfig {
    const result: MapConfig={...base,heroSpawn:{...base.heroSpawn},obstacles:base.obstacles.map(o=>({...o}))};
    for(const key of Object.keys(base)){
        const value=(base as any)[key];
        if(key.endsWith('Spawns')&&Array.isArray(value))(result as any)[key]=value.map((p:Point)=>({...p}));
    }
    return result;
}

/** Generate the chosen kind at the existing camp's positions and retain its count. */
export function mapForMonster(base: MapConfig, option: MonsterOption): MapConfig {
    const result=copyMonsterMap(base);
    if(option.id==='mixed'||(option.previewOnly&&!option.spawnKey))return result;
    if(!option.spawnKey||!option.spawnKey.endsWith('Spawns')||!option.skeleton)throw new Error('Incomplete monster option: '+option.id);
    const positions:Point[]=[];
    for(const key of Object.keys(base)){
        const value=(base as any)[key];
        if(key.endsWith('Spawns')&&Array.isArray(value)){
            // Single-kind debug rosters are not persistent world spawns.
            positions.push(...value.map((p:Point)=>({x:p.x,y:p.y})));
            (result as any)[key]=[];
        }
    }
    (result as any)[option.spawnKey]=positions;
    return result;
}

/** The game and the monster test share this roster. */
export const APPROVED_DISPLAY_MONSTERS:readonly string[]=['fireLizard','templeGuard','giantScytheSpider','deer','evilCentipede','sheep','scorpionSnake','redBoar','whiteBoar','magicDragonLord','womaLeader','demonDragonBladesman','zumaGuardian','zumaStatue','orc','niumoKing','bloodZombie','demonDragonBruiser','scorpion','zumaLeader','womaGuard','womaWarlord','steelFangSpiderNew','blackJawSpider','corpseKing','niutoumo','niumoGuard','dragonMoth'];

/** Filter a copy, preserving authoritative map positions and all saved data. */
export function approvedDisplayMap(base:MapConfig):MapConfig {
    const result=copyMonsterMap(base);
    for(const key of Object.keys(result)){
        if(base.id==='scorchingCanyon'&&key==='fireDragonGodSpawns')continue;
        if(base.id==='bossHomeTomb'&&(key==='fireDragonGodSpawns'||key==='huangquanLeaderSpawns'))continue;
        if(key.endsWith('Spawns')&&Array.isArray((result as any)[key])
            &&!APPROVED_DISPLAY_MONSTERS.includes(key.slice(0,-6)))(result as any)[key]=[];
    }
    return result;
}
