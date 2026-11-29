const assert=require('node:assert/strict');
const {stages,dependencies,measureDuel}=require('./boss-defeat-time-test.cjs');
const deps=dependencies();
const {MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts');
const {monsterTemplateForMap}=require('../assets/scripts/MonsterTemplates.ts');

// A fresh warrior can open on sheep. By level six, the same wooden sword can handle an orc.
const starter={map:'squareForest',level:1,plus:0,stone:1,vip:0,rank:0,gear:['木剑','布衣']};
for (const [build,kind,minWins,maxWins] of [
    [starter,'sheep',58,64], [starter,'orc',0,6], [{...starter,level:6},'orc',57,64],
]) {
    const r=measureDuel(deps,build,kind,64);
    assert(r.wins>=minWins&&r.wins<=maxWins,kind+' level '+build.level+' wins '+r.wins);
}

// Later fields are designed for a warrior who has upgraded equipment obtained along the route.
for (const stage of stages) {
    const normal=[...new Set(MAP_MONSTER_SPAWNS[stage.map].map(r=>r.monsterId))]
        .map(kind=>monsterTemplateForMap(stage.map,kind)).filter(t=>t.category==='normal').sort((a,b)=>a.hp-b.hp);
    const results=normal.map(t=>measureDuel(deps,stage,t.id,64));
    for (const r of results) assert(r.wins>=.9*r.samples,stage.map+' '+r.kind+' insufficient solo survivability');
    assert(results.at(-1).medianSeconds>=results[0].medianSeconds,stage.map+' encounter order');
}
console.log('PASS starter sheep and orc survival, all 18 field species with wearable stage loadouts');
