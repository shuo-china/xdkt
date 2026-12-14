import type { MapConfig, Point } from './Battle';
import { HERO_BASIC_ATTACK_REACH } from './HeroBasicAttack';
import { canPlayerStandAt, HERO_COLLISION_RADIUS, segmentFitsGrid } from './MapTerrain';
import { bossSpawnRadius, monsterFootprint } from './MonsterConfig';
import { bossMarkersConflict, expandedMapGeometry, LIVE_MARKER_CLEARANCE } from './MinimapGeometry';
import { bossViewObstructed } from './BossSightlines';

export const FIELD_ENTRANCE_CLEARANCE=7;
export const SPAWN_RETRY_MS=500;
type Body=Point & {radius:number};
type Boss=Body & {kind:string;alert:number};
type Ground=NonNullable<MapConfig['fieldSpawnGround']>;
const partitions=new WeakMap<Point[],ReturnType<Ground['partition']>>();
const directions=Array.from({length:16},(_,index)=>({
    x:Math.cos(index*Math.PI/8),y:Math.sin(index*Math.PI/8)
}));
const squared=(left:Point,right:Point)=>(left.x-right.x)**2+(left.y-right.y)**2;
const cost={
    stay:2048, normalRegion:1024, cooldown:512, foreground:256, shortMove:128,
    outerAdd:64, sameSide:16, liveCrown:8, occupied:4, imbalance:2, entranceMarker:1,
};

function sideCost(coordinate:number,negative:number,total:number,limit:number){
    const count=coordinate<0?negative:total-negative;
    if(count<limit)return total>0&&count===total?cost.imbalance:0;
    return count===total?cost.sameSide:cost.imbalance;
}

function siteStride(length:number){
    let stride=Math.max(1,Math.floor(length*.382));
    while(stride>1){
        let left=length,right=stride;
        while(right)[left,right]=[right,left%right];
        if(left===1)break;
        stride--;
    }
    return stride;
}

export function bossGuardRadius(radius:number,alert:number){
    return Math.ceil(alert+HERO_COLLISION_RADIUS+radius+HERO_BASIC_ATTACK_REACH);
}

export function bossRelocationDistance(ground:Ground,boss:Boss){
    return Math.max(ground.bossGap/2,bossSpawnRadius(boss.kind,boss.radius));
}

function clearSegment(map:MapConfig,from:Point,to:Point,radius:number){
    const dx=to.x-from.x,dy=to.y-from.y;
    for(const rock of map.obstacles){
        const along=Math.max(0,Math.min(1,((rock.x-from.x)*dx+(rock.y-from.y)*dy)/(dx*dx+dy*dy)));
        if((from.x+dx*along-rock.x)**2+(from.y+dy*along-rock.y)**2<(radius+rock.radius)**2)return false;
    }
    return !map.collisionGrid||segmentFitsGrid(map.collisionGrid,from,to);
}

export function bossMeleeApproach(map:MapConfig,parts:Body[]){
    const centre=parts[0],radius=HERO_COLLISION_RADIUS;
    const reach=centre.radius+radius+HERO_BASIC_ATTACK_REACH-.04;
    const ground=map.fieldSpawnGround.heroGround;
    for(const direction of directions){
        const pointAt=(length:number)=>({x:centre.x+direction.x*length,y:centre.y+direction.y*length});
        const stance=pointAt(reach),retreat=pointAt(reach+2);
        if(!ground.contains(stance,radius)||!ground.contains(retreat,radius)||
            !clearSegment(map,centre,stance,0)||!clearSegment(map,stance,retreat,radius))continue;
        let clear=true;
        const sweepRadius=Math.hypot(radius,.1);
        for(let step=0;step<=10;step++){
            const point=pointAt(reach+step*.2);
            if(!ground.contains(point,sweepRadius)||
                parts.some(part=>squared(part,point)<((part.radius+sweepRadius)*.82)**2)){
                clear=false;break;
            }
        }
        if(clear)return {stance,retreat};
    }
    return null;
}

function leavesNormalSpace(map:MapConfig,point:Point,outer:number,bosses:Boss[]){
    if(!map.normalSpawnRegions)return true;
    for(const area of new Set(map.normalSpawnRegions.values())){
        if(!area.sites.length||point.x<area.minX-outer||point.x>area.maxX+outer||
            point.y<area.minY-outer||point.y>area.maxY+outer)continue;
        if(!area.sites.some(site=>squared(point,site)>outer**2&&
            bosses.every(other=>squared(other,site)>(bossGuardRadius(other.radius,other.alert)+2)**2)))return false;
    }
    return true;
}

export function pickBossSpawn(map:MapConfig,boss:Boss,normals:(Body & {alert?:number})[],bosses:Boss[],players:Point[],
        random:()=>number,previous?:Point,death?:Point,cooldowns:readonly Point[]=[]):Point|null{
    const ground=map.fieldSpawnGround;
    if(!ground?.bossSites.length||!ground.bossCount)return null;
    let partition=partitions.get(ground.bossSites);
    if(!partition){
        partition=ground.heroGround.partition(ground.bossSites,2*ground.bossCount);
        partitions.set(ground.bossSites,partition);
    }
    const {regions,regionOf}=partition;
    const occupied=new Set(bosses.map(regionOf));
    const zones=regions.map((sites,index)=>({sites,occupied:occupied.has(index),
        start:Math.floor(random()*sites.length),stride:siteStride(sites.length)}));
    for(let index=zones.length-1;index>0;index--){
        const swap=Math.floor(random()*(index+1));
        [zones[index],zones[swap]]=[zones[swap],zones[index]];
    }
    const extent=bossSpawnRadius(boss.kind,boss.radius);
    const gaps=bosses.map(other=>Math.max(ground.bossGap,extent+bossSpawnRadius(other.kind,other.radius))**2);
    const blockers=bosses.flatMap(other=>monsterFootprint(other.kind,other));
    const alert=normals.reduce((maximum,normal)=>Math.max(maximum,normal.alert??boss.alert),0);
    const inner=bossGuardRadius(boss.radius,normals.length?alert:boss.alert),outer=inner+2;
    const moveSquared=bossRelocationDistance(ground,boss)**2;
    const view=expandedMapGeometry(map);
    const left=bosses.filter(other=>other.x<0).length, bottom=bosses.filter(other=>other.y<0).length;
    const half=Math.ceil(ground.bossCount/2);
    const largest=Math.max(...zones.map(zone=>zone.sites.length));
    let best:Point|null=null,bestRank=Infinity;
    for(let offset=0;offset<largest;offset++){
        for(const zone of zones){
            if(offset>=zone.sites.length)continue;
            const point=zone.sites[(zone.start+offset*zone.stride)%zone.sites.length];
            if(squared(point,map.heroSpawn)<FIELD_ENTRANCE_CLEARANCE**2||
                players.some(player=>squared(point,player)<FIELD_ENTRANCE_CLEARANCE**2)||
                bosses.some((other,index)=>squared(point,other)<gaps[index]))continue;
            let nearby=0;
            for(const normal of normals){
                if(Math.abs(normal.x-point.x)>outer||Math.abs(normal.y-point.y)>outer)continue;
                const gap=squared(point,normal);
                if(gap<inner**2){nearby=2;break;}
                if(gap<=outer**2&&++nearby>1)break;
            }
            if(nearby>1)continue;
            const moved=Math.min(previous?squared(point,previous):Infinity,death?squared(point,death):Infinity);
            let rank=(moved<.0001?cost.stay:0)+nearby*cost.outerAdd+(moved<moveSquared?cost.shortMove:0)+
                (zone.occupied?cost.occupied:0)+sideCost(point.x,left,bosses.length,half)+sideCost(point.y,bottom,bosses.length,half);
            if(rank>=bestRank)continue;
            if(cooldowns.some(site=>bossMarkersConflict(view,site,point)))rank+=cost.cooldown;
            if(bosses.some(other=>bossMarkersConflict(view,other,point)))rank+=cost.liveCrown;
            if(bossMarkersConflict(view,map.heroSpawn,point,LIVE_MARKER_CLEARANCE))rank+=cost.entranceMarker;
            if(rank>=bestRank)continue;
            if(!previous&&!leavesNormalSpace(map,point,outer,bosses))rank+=cost.normalRegion;
            if(rank>=bestRank)continue;
            const parts=monsterFootprint(boss.kind,{...point,radius:boss.radius});
            if(!parts.every(part=>canPlayerStandAt(map,part.x,part.y,part.radius)))continue;
            const approach=bossMeleeApproach(map,parts);
            if(!approach)continue;
            if(bossViewObstructed(map,parts,approach.stance))rank+=cost.foreground;
            if(rank>=bestRank||!ground.heroGround.preservesPassage(parts,blockers))continue;
            if(!rank)return point;
            best=point;bestRank=rank;
        }
    }
    return best;
}
