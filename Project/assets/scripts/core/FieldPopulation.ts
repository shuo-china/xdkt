import type { MapConfig, Point } from './Battle';
import type { MapMonsterSpawn } from './MapMonsterSpawns';
import { isStationaryMonster } from './MonsterConfig';
import { bossGuardRadius, FIELD_ENTRANCE_CLEARANCE } from './BossSpawn';
export { FIELD_ENTRANCE_CLEARANCE, pickBossSpawn } from './BossSpawn';
import { MONSTER_TEMPLATES } from './MonsterTemplates';
import { OriginalRandom } from './OriginalRandom';
import { fieldSpawnGround, reachableGround } from './MapTerrain';

// Reachable square world units per ordinary monster.
const AREA_PER_MONSTER = 145;
const HERO_RADIUS = .54;

interface SpawnRegion {
    sites: Point[];
    minX: number; maxX: number; minY: number; maxY: number;
}
type SpawnBody = Point & {radius:number};

function region(sites:Point[]):SpawnRegion {
    const area:SpawnRegion={sites,minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    for(const p of sites){
        area.minX=Math.min(area.minX,p.x);area.maxX=Math.max(area.maxX,p.x);
        area.minY=Math.min(area.minY,p.y);area.maxY=Math.max(area.maxY,p.y);
    }
    return area;
}

// A short straight walk between two nearby sites, including the body clearance
// between grid centres. Used for starter meadows and for occasional neighbours.
function shortWalk(map:MapConfig,a:Point,b:Point,radius:number){
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)/.5);
    for(let i=1;i<steps;i++){
        const t=i/steps;
        if(!map.fieldSpawnGround.contains({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},radius))return false;
    }
    return true;
}

export function assignNormalSpawnRegions(map:MapConfig, rows:MapMonsterSpawn[]){
    const slots=new Map<string,SpawnRegion>();
    const ground=map.fieldSpawnGround;
    if(!ground)return slots;
    const sites=ground.normalSites.filter(p=>Math.hypot(p.x-map.heroSpawn.x,p.y-map.heroSpawn.y)>=FIELD_ENTRANCE_CLEARANCE);
    const camps=new Map(rows.filter(r=>r.populationMode==='starterMeadow').map(r=>[r.spawnId,r]));
    const ordinary:Point[]=[];
    for(const kind of new Set(rows.map(r=>r.monsterId))){
        if(MONSTER_TEMPLATES[kind].category!=='normal')continue;
        for(const slot of map[kind+'Spawns'] as Point[]){
            const camp=camps.get(slot.spawnId);
            if(!camp){ordinary.push(slot);continue;}
            const radius=MONSTER_TEMPLATES[kind].radius;
            const meadow=ground.contains(camp.location,radius)?sites.filter(p=>
                Math.hypot(p.x-camp.location.x,p.y-camp.location.y)<=4.5 && shortWalk(map,camp.location,p,radius)): [];
            slots.set(slot.spawnId,region(meadow));
        }
    }
    // Give the stone tomb's long farming routes a wider replenishment area.
    const slotsPerRegion=map.id==='lostDesert'?10:8;
    const areas=ground.partitionSites(sites,Math.max(1,Math.round(ordinary.length/slotsPerRegion))).map(region);
    if(!areas.length){
        for(const slot of ordinary)slots.set(slot.spawnId,region([]));
        return slots;
    }
    const allocations=areas.map(()=>0);
    // Allocate interleaved regions for each species, proportional to legal ground.
    for(const slot of ordinary){
        let chosen=0;
        for(let i=1;i<areas.length;i++){
            if((allocations[i]+.5)/areas[i].sites.length<(allocations[chosen]+.5)/areas[chosen].sites.length)chosen=i;
        }
        slots.set(slot.spawnId,areas[chosen]);allocations[chosen]++;
    }
    return slots;
}

export function pickNormalSpawn(map:MapConfig,spawnId:string,radius:number,alert:number,monsters:SpawnBody[],
        players:SpawnBody[],reserved:SpawnBody[],random:()=>number,previous?:Point,death?:Point):Point|null {
    const area=map.normalSpawnRegions?.get(spawnId)??(!spawnId&&map.fieldSpawnGround?region(map.fieldSpawnGround.normalSites):undefined);
    if(!area?.sites.length)return null;
    const nearby=monsters.filter(m=>m.x>=area.minX-10-m.radius && m.x<=area.maxX+10+m.radius &&
        m.y>=area.minY-10-m.radius && m.y<=area.maxY+10+m.radius);
    const paired=random()<.11;
    const playerClearance=Math.max(alert+.35,previous && map.id==='lostDesert'?12:FIELD_ENTRANCE_CLEARANCE);
    const {sites}=area;
    const start=Math.floor(random()*sites.length);
    const guards=reserved.map(boss=>{
        const inner=bossGuardRadius(boss.radius,alert),outer=inner+2;
        const occupied=monsters.some(other=>(boss.x-other.x)**2+(boss.y-other.y)**2<=outer**2);
        return {boss,inner,outer,occupied};
    });
    let fallback:Point|null=null, bestRank=-1;
    // First try independent samples; exhaust the region before relaxing spacing.
    for(let i=0;i<48+sites.length;i++){
        const p=sites[i<48?Math.floor(random()*sites.length):(start+i-48)%sites.length];
        if(players.some(b=>Math.hypot(p.x-b.x,p.y-b.y)<b.radius+radius+2))continue;
        let fringe=false;
        if(guards.some(({boss,inner,outer,occupied})=>{
            const gap=(boss.x-p.x)**2+(boss.y-p.y)**2;
            if(gap>outer**2)return false;
            fringe=true;
            return occupied||gap<inner**2;
        }))continue;
        let closest=Infinity, neighbours=0, buddy:SpawnBody|undefined;
        for(const other of nearby){
            const gap=Math.hypot(p.x-other.x,p.y-other.y);
            if(gap<radius+other.radius){closest=-1;break;}
            if(gap<=5){neighbours++;buddy=other;}
            closest=Math.min(closest,gap);
        }
        if(closest<0)continue;
        const moved=(!previous||Math.hypot(p.x-previous.x,p.y-previous.y)>=4) &&
            (!death||Math.hypot(p.x-death.x,p.y-death.y)>=4);
        const single=neighbours===0;
        const pair=paired && neighbours===1 && closest>=3 &&
            !nearby.some(other=>other!==buddy && Math.hypot(other.x-buddy.x,other.y-buddy.y)<=5) &&
            shortWalk(map,p,buddy,radius);
        const clearOfPlayers=players.every(b=>Math.hypot(p.x-b.x,p.y-b.y)>=playerClearance);
        if(!fringe && clearOfPlayers && moved && (pair || (!paired && single)))return p;
        const rank=(fringe?0:16)+(moved?8:0)+(clearOfPlayers?4:0)+(single?2:neighbours===1?1:0);
        if(rank>bestRank){bestRank=rank;fallback=p;}
        // An empty region cannot provide a partner.
        if(!fringe && paired && !nearby.length && moved && clearOfPlayers)return p;
    }
    return fallback;
}

export function populateField(map:MapConfig, anchors:MapMonsterSpawn[], balanced=false) {
    if (!anchors.length) return;
    const normal = anchors.filter(a => MONSTER_TEMPLATES[a.monsterId].category === 'normal');
    const bosses = anchors.filter(a => MONSTER_TEMPLATES[a.monsterId].category === 'boss');
    const radius = Math.max(HERO_RADIUS, ...normal.map(a => MONSTER_TEMPLATES[a.monsterId].radius));
    const ground = reachableGround(map,radius);
    // Stationary bosses need fighting space at the spawn site. Approach corridors only need to fit moving bodies.
    const mobileAnchors = anchors.filter(a => !isStationaryMonster(a.monsterId));
    const largestBody = Math.max(radius, ...mobileAnchors.map(a => MONSTER_TEMPLATES[a.monsterId].radius));
    const smallestBoss = Math.min(...bosses.map(a => MONSTER_TEMPLATES[a.monsterId].radius));
    map.fieldSpawnGround = fieldSpawnGround(map,ground,largestBody,smallestBoss,bosses.length);
    if (!normal.length) return;
    // Former stand-alone encounters still contribute to the map's total density.
    const supplemental = normal.filter(a => a.populationMode === 'supplemental').length;
    const baseline = Math.round(ground.area/AREA_PER_MONSTER) + supplemental;
    // Add ordinary slots only; keep the starter trial gentler than mid/late-game fields.
    const byArea = baseline + (map.id === 'squareForest' ? 0 : Math.round(baseline * .2));
    const target = Math.min(byArea, map.normalMonsterLimit ?? byArea);
    const species = new Map<string,{weight:number; allocated:number; anchors:Point[]; generated:number}>();
    for (const a of normal) {
        const share=species.get(a.monsterId) ?? {weight:0,allocated:0,anchors:[],generated:0};
        share.weight++;
        if (ground.contains(a.location,MONSTER_TEMPLATES[a.monsterId].radius)) share.anchors.push({...a.location,spawnId:a.spawnId});
        species.set(a.monsterId,share);
    }
    const additions:string[]=[];
    for (let total=1; total<=target; total++) {
        // Award each slot to the species furthest below its share.
        let kind='', deficit=-Infinity;
        for (const [name,share] of species) {
            const targetShare=balanced ? total/species.size : total*share.weight/normal.length;
            const shortfall=targetShare-share.allocated;
            if (shortfall>deficit) {kind=name; deficit=shortfall;}
        }
        const share=species.get(kind)!;
        if (++share.allocated>share.anchors.length) additions.push(kind);
    }
    const occupied=bosses.filter(a => !a.populationSpacing).map(a => a.location);
    // Extra boss camps need room without moving all the existing ordinary monsters.
    const extraCamps=bosses.filter(a => a.populationSpacing==='clearanceOnly').map(a => a.location);
    for (const [kind,share] of species) {
        const kept=share.anchors.slice(0,share.allocated);
        map[kind+'Spawns']=kept;
        occupied.push(...kept);
    }
    if (!additions.length) return;
    const minimumGapSquared=(radius+Math.max(...mobileAnchors.map(a => MONSTER_TEMPLATES[a.monsterId].radius))+1)**2;
    const clearance=(p:Point)=>{
        if ((p.x-map.heroSpawn.x)**2+(p.y-map.heroSpawn.y)**2 < FIELD_ENTRANCE_CLEARANCE**2) return 0;
        if (extraCamps.some(c => (c.x-p.x)**2+(c.y-p.y)**2 < minimumGapSquared)) return 0;
        let gap=Infinity;
        for (const other of occupied) gap=Math.min(gap,(other.x-p.x)**2+(other.y-p.y)**2);
        return gap;
    };
    const rng=new OriginalRandom(map.seed);
    const generated=new Map<string,string>();
    for (const kind of additions) {
        const share=species.get(kind)!;
        // A local terrain edit can change flood-fill order across the entire field.
        // Keep an existing slot at its authored location while it still fits the live map.
        const existing=map.areaSpawnLocations?.[kind]?.[share.generated];
        let point:Point|undefined;
        if (existing && ground.contains(existing,MONSTER_TEMPLATES[kind].radius) && clearance(existing)>=minimumGapSquared) {
            point=existing;
        } else {
            // Among uniform samples, favour the largest unoccupied gap, including the outer map.
            let bestGap=0;
            for (let attempt=0; attempt<32; attempt++) {
                const p=ground.point(Math.floor(rng.sample()*ground.count));
                const gap=clearance(p);
                if (gap>bestGap && gap>=minimumGapSquared) {point=p; bestGap=gap;}
            }
        }
        // A cramped field may have a legal position outside the random sample.
        if (!point) for (let i=0; i<ground.count; i++) {
            const candidate=ground.point(i);
            if (clearance(candidate)>=minimumGapSquared) {point=candidate; break;}
        }
        if (!point) break;
        const spawnId=[map.id,kind,'area',share.generated++].join('|');
        map[kind+'Spawns'].push({...point,spawnId});
        generated.set(spawnId,kind);
        occupied.push(point);
    }
    map.areaSpawnKinds=generated;
}
