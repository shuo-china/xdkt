const assert = require('node:assert/strict');
const {Battle, damage} = require('../assets/scripts/Battle.ts');
const {monsterTemplateForMap} = require('../assets/scripts/MonsterTemplates.ts');
const {applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const data = require('../assets/resources/data/original.json');
const catalog = require('../assets/resources/data/map-catalog.json');

// HP, attack minimum and maximum, attack interval in ms, deployed population.
const fields = {
    squareForest: {
        sheep: [24, 5, 7, 2550, 3],
        deer: [28, 5, 7, 2300, 5],
        orc: [70, 5, 8, 2250, 4],
        evilCentipede: [720, 8, 14, 2250, 2],
    },
    centipedeCave: {
        scorpion: [145, 8, 13, 2525, 11],
        steelFangSpiderNew: [260, 9, 13, 2275, 9],
        blackJawSpider: [420, 10, 14, 2280, 8],
        corpseKing: [2750, 13, 24, 2280, 3],
    },
    lostDesert: {
        redBoar: [550, 13, 20, 2290, 34],
        scorpionSnake: [770, 14, 20, 2150, 25],
        whiteBoar: [1050, 17, 23, 2260, 26],
        niumoKing: [6000, 22, 36, 2260, 4],
    },
    womaForestTemple: {
        womaWarlord: [1250, 20, 29, 2155, 31],
        niutoumo: [1500, 21, 31, 2160, 15],
        niumoGuard: [1750, 23, 32, 2170, 15],
        womaGuard: [2000, 25, 34, 2180, 23],
        womaLeader: [14000, 34, 54, 2180, 4],
    },
    womaTemple: {
        bloodZombie: [3000, 33, 48, 2360, 100],
        zumaStatue: [4400, 36, 51, 2315, 75],
        zumaGuardian: [6200, 38, 54, 2175, 75],
        huangquanLeader: [42000, 48, 77, 2175, 6],
    },
    demonDragonWasteland: {
        demonDragonBladesman: [12500, 57, 79, 2320, 73],
        demonDragonBruiser: [15500, 64, 89, 2255, 55],
        magicDragonLord: [120000, 72, 112, 2255, 5],
    },
    scorchingCanyon: {},
};

const ordinaryByMap = new Map();
const bosses = new Map();
let total = 0;
for (const definition of catalog.maps.filter(map => map.mode === 'field')) {
    const expected = fields[definition.id];
    const source = require('../assets/resources/' + definition.resource + '.json');
    const battle = new Battle(data, approvedDisplayMap(applyConfiguredMonsterSpawns(source)));
    const enemies = battle.units.filter(unit => unit.kind !== 'hero');
    const ordinary = [];
    ordinaryByMap.set(definition.id, ordinary);
    assert.deepEqual(new Set(enemies.map(unit => unit.kind)), new Set(Object.keys(expected)), definition.id);
    for (const [kind, [hp, min, max, interval, count]] of Object.entries(expected)) {
        const units = enemies.filter(unit => unit.kind === kind);
        assert.equal(units.length, count, kind);
        for (const unit of units) {
            assert.deepEqual([unit.hp, unit.maxHp, unit.attrs[3]], [hp, hp, min], kind);
            assert.deepEqual(unit.attackRange, [min, max], kind);
            assert.equal(unit.skill.delayTime + unit.skill.reloadTime, interval, kind);
        }
        const unit = units[0];
        const template = monsterTemplateForMap(definition.id, kind);
        const midAttack = (unit.attackRange[0] + unit.attackRange[1]) / 2;
        const hitInterval = sustainedHitInterval(definition.id, kind);
        assert.equal(hitInterval, (Math.ceil(interval / battle.stepMs) + 1) * battle.stepMs, kind);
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
            assert.equal(damage(unit, target, {dmg: 10000}, data.fightsettings, () => .99).amount, attack, kind);
        }
    }
    total += enemies.length;
}
assert.equal(total, 611);

function sustainedHitInterval(mapId, kind) {
    const arena = {id: mapId, width: 20, height: 20, seed: 31, obstacles: [], heroSpawn: {x: 0, y: 0},
        wolfSpawns: [], [kind + 'Spawns']: [{x: 1.15, y: 0}]};
    const battle = new Battle(data, arena);
    battle.hero.alert = 0;
    battle.hero.hp = battle.hero.maxHp = 10000;
    while (battle.time < 15000) battle.step();
    const hits = battle.events.filter(e => e.type === 'hit' && e.unit === 1 && e.target === 0);
    assert(hits.length >= 4, kind + ' sustained contact');
    const gaps = hits.slice(1).map((hit, i) => hit.time - hits[i].time);
    assert(gaps.every(gap => gap === gaps[0]), kind + ' steady hit interval');
    return gaps[0];
}

// Walk the travel tiers in order, including the transition from the last ordinary species
// in each map to the first species in the next one.
let previousMonster;
let previousBoss;
let previousMapDps = 0;
for (const id of Object.keys(fields)) {
    const ordinary = ordinaryByMap.get(id);
    if (!ordinary.length) continue;
    const boss = bosses.get(id);
    assert(boss, id + ' missing field boss');
    if (previousBoss) assert(boss.hp > previousBoss.hp && boss.midAttack > previousBoss.midAttack
        && boss.dps > previousBoss.dps, id + ' boss progression');
    previousBoss = boss;
    ordinary.sort((a, b) => a.hp - b.hp);
    const strongest = ordinary.reduce((a, b) => a.dps > b.dps ? a : b);
    assert.equal(boss.hitInterval, strongest.hitInterval, id + ' boss cadence');
    assert(boss.dps > strongest.dps, id + ' boss damage');
    const first = ordinary[0];
    const spread = Math.round(100 * (strongest.dps / first.dps - 1));
    assert(spread >= 15 && spread <= 26, id + ' within-map DPS spread: ' + spread);
    if (previousMonster) {
        const step = Math.round(100 * (first.dps / previousMonster.dps - 1));
        assert(step >= 26 && step <= 43, id + ' entry DPS increase: ' + step);
    }
    for (const monster of ordinary) {
        if (previousMonster) {
            // Sheep and deer share a hit range; the deer attacks more often.
            assert(monster.midAttack >= previousMonster.midAttack, monster.kind + ' attack midpoint');
            for (const key of ['hp', 'dps', 'experience', 'goldMin', 'goldMax', 'diamonds']) {
                assert(monster[key] > previousMonster[key], previousMonster.kind + ' -> ' + monster.kind + ' ' + key);
            }
        }
        previousMonster = monster;
    }
    const count = ordinary.reduce((sum, monster) => sum + monster.count, 0);
    const meanDps = ordinary.reduce((sum, monster) => sum + monster.count * monster.dps, 0) / count;
    if (previousMapDps) assert(meanDps > previousMapDps, id + ' population-weighted DPS progression');
    previousMapDps = meanDps;
}
assert.equal(previousMonster.midAttack, 76.5, 'final ordinary attack midpoint');
assert.equal(previousBoss.midAttack, 92, 'final boss attack midpoint');
console.log(`PASS ${total} field spawns, 24 species, hit ranges, sustained DPS within and across maps, boss cadence and closed canyon`);
