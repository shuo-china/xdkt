const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
if (!require.extensions['.ts']) {
    require.extensions['.ts'] = (module, filename) => module._compile(
        ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
            compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020}
        }).outputText, filename);
}

const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {applyConfiguredMonsterSpawns, getSpawnRule} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {MONSTER_TEMPLATES} = require('../assets/scripts/MonsterTemplates.ts');
const {monsterFootprint, bossSpawnRadius} = require('../assets/scripts/MonsterConfig.ts');
const {bossMeleeApproach} = require('../assets/scripts/core/BossSpawn.ts');
const {canPlayerStandAt} = require('../assets/scripts/MapTerrain.ts');
const load = name => require('../assets/resources/data/' + name + '.json');
const fields = load('map-catalog').maps.filter(field => field.mode === 'field' && field.id !== 'bossHomeTomb' && field.enabled !== false);
const data = load('original');
const runs = 1000;

function inNarrowLane(map, boss) {
    const fits = (dx, dy) => canPlayerStandAt(map, boss.x + dx, boss.y + dy, .54);
    for (const [dx, dy] of [[1,0],[0,1],[Math.SQRT1_2,Math.SQRT1_2],[Math.SQRT1_2,-Math.SQRT1_2]]) {
        if (fits(3.5 * dx, 3.5 * dy) || fits(-3.5 * dx, -3.5 * dy)) continue;
        if ([1,2,3].every(step => fits(step * dy, -step * dx) && fits(-step * dy, step * dx))) return true;
    }
    return false;
}

function simulate(field) {
    const map = approvedDisplayMap(applyConfiguredMonsterSpawns(load(field.resource.slice(5))));
    const ground = map.fieldSpawnGround;
    const battle = new Battle(data, map);
    const slots = battle.units.slice(1).filter(unit => MONSTER_TEMPLATES[unit.kind].category === 'boss');
    const normalCount = battle.units.length - slots.length - 1;
    const partition = ground.heroGround.partition(ground.bossSites, slots.length * 2);
    assert.equal(partition.regions.filter(region => region.length).length, slots.length * 2);
    assert.equal(ground.bossGap, Math.max(16, Math.min(32, Math.round(.4 * Math.sqrt(ground.area / slots.length)))));
    const rule = getSpawnRule(map.id, slots[0].kind, slots[0].origin.spawnId);
    const stats = {map:field.id === 'lostDesert' ? '石墓' : field.name, id:map.id,
        boss:MONSTER_TEMPLATES[slots[0].kind].name, cooldownSeconds:rule.respawn.delayMs / 1000,
        runs, bosses:slots.length, normals:normalCount,
        regions:partition.regions.length, gap:ground.bossGap, minimum:Infinity, inner:0, checked:0,
        clean:0, narrow:0, repeat:0, withinHalfGap:0};
    for (let trial = 1; trial <= runs; trial++) {
        const seed = trial * 7919;
        battle.restart(map.heroSpawn, seed);
        const normals = battle.units.slice(1).filter(unit => MONSTER_TEMPLATES[unit.kind].category === 'normal');
        assert.equal(normals.length, normalCount);
        assert(normals.every(unit => unit.hp > 0), map.id + ' missed a normal at seed ' + seed);
        const inspect = () => {
            const bosses = slots.map(slot => battle.units[slot.id]);
            for (const boss of bosses) {
                const where = map.id + ' seed ' + seed + ' slot ' + boss.origin.spawnId;
                assert(boss.hp > 0 && distance(boss, map.heroSpawn) >= 7 && distance(boss, battle.hero) >= 7, where);
                const parts = monsterFootprint(boss.kind, boss);
                assert(parts.every(part => canPlayerStandAt(map, part.x, part.y, part.radius)), where);
                const melee = bossMeleeApproach(map, parts);
                assert(melee && distance(melee.stance, melee.retreat) >= 2 - 1e-6 &&
                    distance(boss, melee.stance) <= boss.radius + .54 + .6, where);
                const others = bosses.filter(other => other !== boss);
                assert(ground.heroGround.preservesPassage(parts, others.flatMap(other => monsterFootprint(other.kind, other))), where);
                for (const other of others) {
                    const gap = distance(boss, other);
                    stats.minimum = Math.min(stats.minimum, gap);
                    assert(gap >= Math.max(ground.bossGap,
                        bossSpawnRadius(boss.kind, boss.radius) + bossSpawnRadius(other.kind, other.radius)), where);
                }
                stats.inner = Math.ceil(normals[0].alert + .54 + boss.radius + .6);
                const adds = normals.filter(normal => Math.abs(normal.x-boss.x) <= stats.inner + 2 &&
                    distance(normal, boss) <= stats.inner + 2);
                assert(adds.length <= 1 && adds.every(normal => distance(normal, boss) >= stats.inner), where);
                if (!adds.length) stats.clean++;
                if (inNarrowLane(map, boss)) {
                    stats.narrow++;
                    stats.example ??= {seed, x:boss.x, y:boss.y, spawnId:boss.origin.spawnId};
                }
                stats.checked++;
            }
            return bosses;
        };
        const first = inspect();
        const attacker = {...battle.hero, attrs:{...battle.hero.attrs, 3:1000000}};
        for (const boss of first) battle.applyHit(attacker, boss, {dmg:1000000});
        assert(first.every(boss => boss.hp === 0));
        battle.time += 5000;
        battle.step();
        for (const [index, boss] of inspect().entries()) {
            assert.equal(boss.origin.spawnId, first[index].origin.spawnId);
            const moved = distance(boss, first[index]);
            if (moved === 0) stats.repeat++;
            if (moved < ground.bossGap / 2) stats.withinHalfGap++;
        }
    }
    assert.equal(stats.repeat, 0);
    assert.equal(stats.withinHalfGap, 0);
    assert(stats.clean >= .9 * stats.checked);
    console.log(JSON.stringify(stats));
    return stats;
}

const results = fields.map(simulate);
assert.equal(results.length, 7);
assert.equal(results.reduce((sum, result) => sum + result.bosses, 0), 27);
assert.equal(results.reduce((sum, result) => sum + result.normals, 0), 1129);
assert(results.some(result => result.narrow > 0));
if (process.env.BOSS_DISTRIBUTION_REPORT) {
    fs.writeFileSync(process.env.BOSS_DISTRIBUTION_REPORT, JSON.stringify(results, null, 2) + '\n');
}
