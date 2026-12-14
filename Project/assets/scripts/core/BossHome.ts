import type { MapConfig, Point } from './Battle';
import { canPlayerStandAt, fieldSpawnGround, HERO_COLLISION_RADIUS, reachableGround } from './MapTerrain';
import { monsterFootprint } from './MonsterConfig';

export const BOSS_HOME_ID = 'bossHomeTomb';
export const BOSS_HOME_FARE = {gold:0, yuanbao:100} as const;
export const BOSS_HOME_KINDS = [
    'evilCentipede', 'corpseKing', 'niumoKing', 'womaLeader',
    'zumaLeader', 'huangquanLeader', 'magicDragonLord', 'fireDragonGod',
] as const;

export function isHomeBoss(kind:string):kind is typeof BOSS_HOME_KINDS[number] {
    return (BOSS_HOME_KINDS as readonly string[]).includes(kind);
}

// One permanent station per kind. Its save key is independent of any field anchor or artwork edit.
export function bossHomeSpawnId(kind:string) {
    if(!isHomeBoss(kind))throw new Error('Unknown BOSS home station: '+kind);
    return BOSS_HOME_ID+'|'+kind+'|fixed';
}

export function configureBossHome(map:MapConfig):MapConfig {
    const result={...map};
    for(const key of Object.keys(map)){
        if(key.endsWith('Spawns') && map[key]?.length && !isHomeBoss(key.slice(0,-6)))
            throw new Error('Unexpected BOSS home station: '+key);
    }
    for(const kind of BOSS_HOME_KINDS){
        const key=kind+'Spawns', points:Point[]=map[key];
        if(points?.length!==1 || !Number.isFinite(points[0].x) || !Number.isFinite(points[0].y))
            throw new Error('Invalid BOSS home station: '+kind);
        result[key]=[{...points[0],spawnId:bossHomeSpawnId(kind)}];
    }
    // Keep the field scroll's connected landing and edge-clearance rules without populating random camps.
    const reachable=reachableGround(map,HERO_COLLISION_RADIUS);
    result.fieldSpawnGround=fieldSpawnGround(map,reachable,HERO_COLLISION_RADIUS);
    return result;
}

type Body = Point & {radius:number};
export function fixedBossReturn(map:MapConfig, boss:Body & {kind:string;origin:Point}, occupied:readonly Body[]):Point|null {
    const parts=monsterFootprint(boss.kind,{...boss.origin,radius:boss.radius});
    return parts.every(p=>canPlayerStandAt(map,p.x,p.y,p.radius) &&
        occupied.every(body=>Math.hypot(body.x-p.x,body.y-p.y)>=body.radius+p.radius))
        ? {...boss.origin} : null;
}
