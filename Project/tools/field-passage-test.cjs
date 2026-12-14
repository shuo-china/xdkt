const assert = require('node:assert/strict');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {applyConfiguredMonsterSpawns}=require('../assets/scripts/MapMonsterSpawns.ts');
const original = require('../assets/resources/data/original.json');
const dragon = require('../assets/resources/data/maps/demon-dragon-wasteland.json');
const desert = require('../assets/resources/data/maps/lost-desert.json');

// Crossing the gap directly matters here. Both approaches are also reachable by a long detour.
function checkPassage(map, a, b, rockFaces) {
    const terrain = new Battle(original,map);
    for (const face of rockFaces) {
        assert.equal(terrain.canOccupy(face.x,face.y,terrain.hero.radius),false,map.name+' rock face');
    }
    for (const [from,to] of [[a,b],[b,a]]) {
        const dx=to.x-from.x, dy=to.y-from.y, length=Math.hypot(dx,dy);
        for (const offset of [-.25,0,.25]) {
            const battle = new Battle(original,map);
            const hero = battle.hero;
            // Isolate the terrain from wandering monster bodies.
            battle.units = [hero];
            const ox=-dy/length*offset, oy=dx/length*offset;
            Object.assign(hero,{x:from.x+ox,y:from.y+oy});
            const goal={x:to.x+ox,y:to.y+oy};
            assert.ok(battle.canOccupy(hero.x,hero.y,hero.radius),map.name+' approach');
            battle.setInput(dx,dy);
            const stride=hero.speed*battle.stepMs/1000;
            const budget=Math.ceil(length/stride)+1;
            for (let tick=0; tick<budget && distance(hero,goal)>stride; tick++) {
                battle.step();
                assert.ok(battle.canOccupy(hero.x,hero.y,hero.radius),map.name+' clipped wall');
            }
            assert.ok(distance(hero,goal)<=stride,`${map.name} blocked from ${JSON.stringify(from)} at offset ${offset}`);
        }
    }
}
checkPassage(dragon, {x:-78.5,y:1}, {x:-69.5,y:8.25}, [{x:-75,y:6}, {x:-71,y:2.4}]);
checkPassage(desert, {x:-71.75,y:-2}, {x:-71.75,y:5.5}, [{x:-75.15,y:1.96}, {x:-69.82,y:2.03}]);

for (const map of [dragon,desert]) {
    const configured=applyConfiguredMonsterSpawns(map);
    for (const [kind,locations] of Object.entries(map.areaSpawnLocations)) {
        const slots=new Map(configured[kind+'Spawns'].map(p=>[p.spawnId,p]));
        // The balanced dragon roster retires the former surplus area slots.
        const areaSlots=[...slots.keys()].filter(id=>id.includes('|area|'));
        const retained=map===dragon?locations.slice(0,areaSlots.length):locations;
        retained.forEach(({x,y},i)=>{
            const id=[map.id,kind,'area',i].join('|');
            if(map===dragon&&kind==='demonDragonBladesman'&&[8,47,51,54,61,63].includes(i)){
                // A former moth camp or newly active area slot now participates in population clearance.
                const replacement=slots.get(id);
                assert(replacement&&configured.fieldSpawnGround.contains(replacement),id);
                return;
            }
            assert.deepEqual(slots.get(id),{x,y,spawnId:id});
        });
    }
}
// If a later map edit invalidates a retained spot, the slot still uses the normal placement rules.
const kind='redBoar', id=desert.id+'|'+kind+'|area|0';
const locations=desert.areaSpawnLocations;
const invalid={x:-75.15,y:1.96};
const changed=applyConfiguredMonsterSpawns({...desert,areaSpawnLocations:{...locations,[kind]:[invalid,...locations[kind].slice(1)]}});
const replacement=changed[kind+'Spawns'].find(p=>p.spawnId===id);
const check=new Battle(original,changed);
assert.ok(replacement && check.canOccupy(replacement.x,replacement.y,check.hero.radius));
assert.ok(distance(replacement,invalid)>1);
console.log('PASS: both field passages, off-centre approaches, rock faces, retained spawns and fallback placement');
