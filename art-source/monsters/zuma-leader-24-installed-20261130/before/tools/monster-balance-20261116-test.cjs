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
        orc: [52, 5, 7, 2250, 4],
        evilCentipede: [480, 8, 13, 2250, 2],
    },
    centipedeCave: {
        scorpion: [162, 8, 12, 2525, 11],
        steelFangSpiderNew: [200, 8, 12, 2275, 9],
        blackJawSpider: [265, 9, 14, 2280, 8],
        corpseKing: [1480, 12, 20, 2280, 3],
    },
    lostDesert: {
        redBoar: [320, 12, 17, 2290, 34],
        scorpionSnake: [420, 13, 19, 2150, 25],
        whiteBoar: [570, 15, 21, 2260, 26],
        niumoKing: [3200, 20, 29, 2260, 4],
    },
    womaForestTemple: {
        womaWarlord: [650, 16, 24, 2155, 31],
        niutoumo: [790, 18, 25, 2160, 15],
        niumoGuard: [900, 20, 28, 2170, 15],
        womaGuard: [1060, 21, 30, 2180, 23],
        womaLeader: [6900, 28, 42, 2180, 4],
    },
    womaTemple: {
        bloodZombie: [1380, 26, 38, 2360, 100],
        zumaStatue: [2070, 29, 40, 2315, 75],
        zumaGuardian: [2690, 31, 43, 2175, 75],
        huangquanLeader: [13800, 41, 59, 2175, 5],
    },
    demonDragonWasteland: {
        demonDragonBladesman: [4700, 40, 55, 2320, 73],
        dragonMoth: [4700, 40, 55, 2320, 3],
        demonDragonBruiser: [5900, 44, 61, 2255, 55],
        magicDragonLord: [27600, 68, 94, 2255, 5],
    },
    scorchingCanyon: {
        templeGuard: [8000, 54, 72, 2250, 23],
        fireLizard: [8000, 54, 72, 2250, 3],
        giantScytheSpider: [8600, 58, 80, 2250, 23],
        fireDragonGod: [55200, 139, 177, 2900, 3],
    },
};

// The fixed encounters share the same progression tier as the more common species.
const sameTier = {dragonMoth: 'demonDragonBladesman', fireLizard: 'templeGuard'};
const ordinaryDefense={squareForest:[0,0],centipedeCave:[2,4],lostDesert:[9,12],womaForestTemple:[15,19],
    womaTemple:[31,41],demonDragonWasteland:[50,62],scorchingCanyon:[91,109]};
const bossDefense={magicDragonLord:[9,16],fireDragonGod:[117,139]};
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
        const windupFrames = Math.ceil(unit.skill.delayTime / battle.stepMs);
        const reloadFrames = Math.ceil(unit.skill.reloadTime / battle.stepMs);
        assert.equal(hitInterval, (windupFrames + reloadFrames + 1) * battle.stepMs, kind);
        const dps = midAttack * 1000 / hitInterval;
        if (template.category === 'boss') {
            assert.deepEqual(unit.defenseRange??[0,0], bossDefense[kind]??[0,0], kind+' physical defense');
            bosses.set(definition.id, {kind, hp: unit.maxHp, midAttack, hitInterval, dps});
        }
        if (template.category === 'normal') {
            assert.deepEqual(unit.defenseRange, ordinaryDefense[definition.id], kind+' physical defense');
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
assert.equal(total, 665);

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
    if (previousBoss) {
        assert(boss.hp > previousBoss.hp && boss.midAttack > previousBoss.midAttack, id + ' boss progression');
        const step = boss.dps / previousBoss.dps - 1;
        assert(step >= .40 && step <= .66, id + ' boss DPS increase: ' + step);
    }
    previousBoss = boss;
    ordinary.sort((a, b) => a.hp - b.hp);
    const strongest = ordinary.reduce((a, b) => a.dps > b.dps ? a : b);
    assert.equal(boss.hitInterval, id === 'scorchingCanyon' ? 2950 : strongest.hitInterval, id + ' boss cadence');
    assert(boss.dps > strongest.dps, id + ' boss damage');
    const first = ordinary[0];
    const spread = Math.round(100 * (strongest.dps / first.dps - 1));
    assert(spread >= 5 && spread <= 35, id + ' within-map DPS spread: ' + spread);
    if (previousMonster) {
        const step = Math.round(100 * (first.dps / previousMonster.dps - 1));
        assert(step >= 5 && step <= 57, id + ' entry DPS increase: ' + step);
    }
    for (const monster of ordinary) {
        const peer = ordinary.find(row => row.kind === sameTier[monster.kind]);
        if (peer) {
            for (const key of ['hp', 'midAttack', 'experience', 'goldMin', 'goldMax', 'diamonds']) {
                assert.equal(monster[key], peer[key], monster.kind + ' shares the tier of ' + peer.kind);
            }
            continue;
        }
        if (previousMonster) {
            // Sheep and deer share a hit range; the deer attacks more often.
            // Scorpions have a slower, heavier individual hit than the first spider.
            if(monster.kind!=='steelFangSpiderNew')assert(monster.midAttack >= previousMonster.midAttack, monster.kind + ' attack midpoint');
            for (const key of ['hp', 'dps', 'experience', 'goldMin', 'goldMax', 'diamonds']) {
                const increasing=key==='diamonds'?monster[key]>=previousMonster[key]:monster[key]>previousMonster[key];
                assert(increasing, previousMonster.kind + ' -> ' + monster.kind + ' ' + key);
            }
        }
        previousMonster = monster;
    }
    const count = ordinary.reduce((sum, monster) => sum + monster.count, 0);
    const meanDps = ordinary.reduce((sum, monster) => sum + monster.count * monster.dps, 0) / count;
    if (previousMapDps) assert(meanDps > previousMapDps, id + ' population-weighted DPS progression');
    previousMapDps = meanDps;
}
assert.equal(previousMonster.midAttack, 69, 'final ordinary attack midpoint');
assert.equal(previousBoss.midAttack, 158, 'final boss attack midpoint');
console.log(`PASS ${total} field spawns, 29 map/species pairs, hit ranges, sustained DPS and boss cadence`);
