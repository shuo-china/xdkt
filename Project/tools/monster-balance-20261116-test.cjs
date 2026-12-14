const assert = require('node:assert/strict');
const {Battle} = require('../assets/scripts/Battle.ts');
const {crystalPhysicalDamage}=require('../assets/scripts/CharacterAttributes.ts');
const {monsterAttackDurationMs}=require('../assets/scripts/MonsterConfig.ts');
const {monsterTemplateForMap} = require('../assets/scripts/MonsterTemplates.ts');
const {applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const data = require('../assets/resources/data/original.json');
const catalog = require('../assets/resources/data/map-catalog.json');

const reference=structuredClone(require('./fixtures/balance-r9.json').monsters);
for(const [id,attack] of Object.entries({niumoKing:[25,35],womaWarlord:[19,27],niutoumo:[20,28],niumoGuard:[21,30],womaGuard:[23,31]}))reference[id].attack=attack;
for(const [id,hp] of Object.entries({fireLizard:2400,templeGuard:2650,giantScytheSpider:2950}))reference[id].hp=hp;
const population={"sheep": 6, "deer": 8, "orc": 5, "evilCentipede": 2, "scorpion": 19, "steelFangSpiderNew": 15, "blackJawSpider": 15, "corpseKing": 3, "redBoar": 60, "scorpionSnake": 45, "whiteBoar": 45, "niumoKing": 4, "womaWarlord": 54, "niutoumo": 27, "niumoGuard": 27, "womaGuard": 41, "womaLeader": 4, "bloodZombie": 178, "zumaStatue": 134, "zumaGuardian": 133, "zumaLeader": 5, "demonDragonBladesman": 78, "dragonMoth": 77, "demonDragonBruiser": 77, "magicDragonLord": 5, "templeGuard": 28, "fireLizard": 29, "giantScytheSpider": 28, "fireDragonGod": 4};
const fields={};
for(const [id,m] of Object.entries(reference))
    (fields[m.map]??={})[id]=[m.hp,...m.attack,m.attackMs,population[id]];
const ordinaryByMap = new Map();
const bosses = new Map();
let total = 0;
for (const definition of catalog.maps.filter(map => map.mode === 'field' && map.id !== 'bossHomeTomb')) {
    const expected = fields[definition.id];
    const source = require('../assets/resources/' + definition.resource + '.json');
    const battle = new Battle(data, approvedDisplayMap(applyConfiguredMonsterSpawns(source)));
    const enemies = battle.units.filter(unit => unit.kind !== 'hero');
    const ordinary = [];
    ordinaryByMap.set(definition.id, ordinary);
    assert.deepEqual(new Set(enemies.map(unit => unit.kind)), new Set(Object.keys(expected)), definition.id);
    for (const [kind, [hp, min, max, interval, count]] of Object.entries(expected)) {
        const units = enemies.filter(unit => unit.kind === kind);
        const template = monsterTemplateForMap(definition.id, kind);
        assert.equal(units.length, count, kind);
        for (const unit of units) {
            assert.deepEqual([unit.hp, unit.maxHp, unit.attrs[3]], [hp, hp, min], kind);
            assert.deepEqual(unit.attackRange, [min, max], kind);
            assert.deepEqual(unit.defenseRange, reference[kind].defense, kind + ' physical defense');
            assert.equal((unit.regeneration?.rateMilli??0)/1000,reference[kind].regen,kind);
            assert.equal(unit.skill.delayTime + unit.skill.reloadTime, interval, kind);
        }
        const unit = units[0];
        const midAttack = (unit.attackRange[0] + unit.attackRange[1]) / 2;
        const hitInterval = sustainedHitInterval(definition.id, kind);
        const windupFrames = Math.ceil(unit.skill.delayTime / battle.stepMs);
        const reloadFrames = Math.ceil(unit.skill.reloadTime / battle.stepMs);
        const lockMs=monsterAttackDurationMs(kind,unit.skill.delayTime);
        const lockFrames=Math.ceil(lockMs/battle.stepMs);
        assert.equal(hitInterval,Math.max(lockFrames,windupFrames+reloadFrames+1)*battle.stepMs,kind);
        const dps = midAttack * 1000 / hitInterval;
        if (template.category === 'boss') {
            bosses.set(definition.id, {kind, hp: unit.maxHp, midAttack, hitInterval, dps});
        }
        if (template.category === 'normal') {
            const {experience, goldMin, goldMax, yuanbaoChanceBps, yuanbaoMin, yuanbaoMax} = template.reward;
            ordinary.push({kind, hp: unit.maxHp, midAttack, count: units.length, hitInterval, dps,
                experience, goldMin, goldMax, diamonds: yuanbaoChanceBps / 10000 * (yuanbaoMin + yuanbaoMax) / 2});
        }
        const target = {...battle.hero, attrs: {}};
        for (const [roll, attack] of [[0, min], [.999999, max]]) {
            battle.random = () => roll;
            battle.startAttack(unit, target);
            assert.equal(unit.castAttack, attack, kind);
            assert.equal(crystalPhysicalDamage(unit.castAttack,[0,0],10000,()=>.99).amount,attack,kind);
        }
    }
    total += enemies.length;
}
assert.equal(total, 1156);

function sustainedHitInterval(mapId, kind) {
    const arena = {id: mapId, width: 20, height: 20, seed: 31, obstacles: [], heroSpawn: {x: 0, y: 0},
        wolfSpawns: [], [kind + 'Spawns']: [{x: 1.15, y: 0}]};
    for(const id of Object.keys(reference))arena[id+'Spawns']??=[];
    const battle = new Battle(data, arena);
    assert.equal(battle.units[1].kind,kind);
    battle.hero.alert = 0;
    battle.hero.hp = battle.hero.maxHp = 10000;
    while (battle.time < 15000) battle.step();
    const hits = battle.events.filter(e => e.type === 'hit' && e.unit === 1 && e.target === 0);
    assert(hits.length >= 4, kind + ' sustained contact');
    const gaps = hits.slice(1).map((hit, i) => hit.time - hits[i].time);
    assert(gaps.every(gap => gap === gaps[0]), kind + ' steady hit interval');
    return gaps[0];
}

for(const [map,ordinary] of ordinaryByMap){
    const boss=bosses.get(map);
    assert(boss&&ordinary.length,map);
    assert(boss.hp>Math.max(...ordinary.map(m=>m.hp)),map+' boss health');
}
assert.equal(bosses.size,7);
assert.equal(bosses.get('scorchingCanyon').hitInterval,2200);
console.log('PASS',total,'deployed monsters, 29 combat profiles, 7 bosses and fixed-step hit timing');
