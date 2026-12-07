import type { MapConfig, Point } from './Battle';
import type { MapMonsterSpawn } from './MapMonsterSpawns';
import { MONSTER_TEMPLATES } from './MonsterTemplates';
import { OriginalRandom } from './OriginalRandom';
import { fieldSpawnGround, reachableGround } from './MapTerrain';

// Reachable square world units per ordinary monster.
const AREA_PER_MONSTER = 215;
const HERO_RADIUS = .54;
export const FIELD_ENTRANCE_CLEARANCE = 7;

export function populateField(map:MapConfig, anchors:MapMonsterSpawn[], balanced=false) {
    const normal = anchors.filter(a => MONSTER_TEMPLATES[a.monsterId].category === 'normal');
    if (!anchors.length) return;
    const radius = Math.max(HERO_RADIUS, ...normal.map(a => MONSTER_TEMPLATES[a.monsterId].radius));
    const ground = reachableGround(map,radius);
    const largestBody = Math.max(radius, ...anchors.map(a => MONSTER_TEMPLATES[a.monsterId].radius));
    map.fieldSpawnGround = fieldSpawnGround(map,ground,largestBody);
    if (!normal.length) return;
    // Former stand-alone encounters still contribute to the map's total density.
    const supplemental = normal.filter(a => a.populationMode === 'supplemental').length;
    const baseline = Math.round(ground.area/AREA_PER_MONSTER) + supplemental;
    // Add ordinary slots only; keep the starter trial at its original density.
    const target = baseline + (map.id === 'squareForest' ? 0 : Math.round(baseline * .15));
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
    const bosses=anchors.filter(a => MONSTER_TEMPLATES[a.monsterId].category==='boss');
    const occupied=bosses.filter(a => !a.populationSpacing).map(a => a.location);
    // Extra boss camps need room without moving all the existing ordinary monsters.
    const extraCamps=bosses.filter(a => a.populationSpacing==='clearanceOnly').map(a => a.location);
    for (const [kind,share] of species) {
        const kept=share.anchors.slice(0,share.allocated);
        map[kind+'Spawns']=kept;
        occupied.push(...kept);
    }
    if (!additions.length) return;
    const minimumGapSquared=(radius+Math.max(...anchors.map(a => MONSTER_TEMPLATES[a.monsterId].radius))+1)**2;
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
