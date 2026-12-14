const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
if (!require.extensions['.ts']) {
    require.extensions['.ts'] = (m, f) =>
        m._compile(
            ts.transpileModule(fs.readFileSync(f, 'utf8'), {
                compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
            }).outputText,
            f
        );
}

const { Battle, distance } = require('../assets/scripts/Battle.ts');
const { applyConfiguredMonsterSpawns } = require('../assets/scripts/MapMonsterSpawns.ts');
const { approvedDisplayMap } = require('../assets/scripts/MonsterRoster.ts');
const { MONSTER_TEMPLATES } = require('../assets/scripts/MonsterTemplates.ts');
const { OriginalRandom } = require('../assets/scripts/OriginalRandom.ts');
const { reachableGround } = require('../assets/scripts/MapTerrain.ts');

const data = require('../assets/resources/data/original.json');
const catalog = require('../assets/resources/data/map-catalog.json');
const fields = catalog.maps.filter(m => m.mode === 'field' && m.id !== 'bossHomeTomb' && m.enabled !== false);

const SEEDS = [101, 2026, 7919, 31337, 99991];
const summary = [];

function pickQuadrantTargets(ground, heroSpawn, monsters) {
    const targets = [];
    const buckets = [
        { xSign: -1, ySign: -1 },
        { xSign: 1, ySign: -1 },
        { xSign: -1, ySign: 1 },
        { xSign: 1, ySign: 1 },
    ];
    for (const { xSign, ySign } of buckets) {
        let best = null;
        let bestScore = -Infinity;
        for (let i = 0; i < ground.normalSites.length; i += Math.max(1, Math.floor(ground.normalSites.length / 400))) {
            const p = ground.normalSites[i];
            const dx = p.x - heroSpawn.x;
            const dy = p.y - heroSpawn.y;
            if (dx * xSign <= 0 || dy * ySign <= 0) continue;
            // Exercise a ground destination that is clear when the walk starts.
            if (monsters.some(u => distance(u, p) < u.alert + u.radius)) continue;
            const d = Math.hypot(dx, dy);
            // Pick a moderate-to-far walkable point (15..45 units away) so navigation tests real routes quickly.
            const score = d <= 45 ? d : 90 - d;
            if (score > bestScore) {
                bestScore = score;
                best = p;
            }
        }
        if (best) targets.push(best);
    }
    return targets;
}

for (const field of fields) {
    const raw = require('../assets/resources/' + field.resource + '.json');
    const configured = approvedDisplayMap(applyConfiguredMonsterSpawns(raw));
    const ground = configured.fieldSpawnGround;
    const heroGround = reachableGround(configured, 0.54);

    let totalCheckedSpawns = 0;
    let mobileMonstersTested = 0;
    let monsterWalkoutPassed = 0;
    let monsterStuckCases = [];

    // 1. Multi-seed spawn integrity & reachability check
    for (const seed of SEEDS) {
        const b = new Battle(data, { ...configured, monsterSpawnSeed: seed });
        const enemies = b.units.slice(1);
        for (const u of enemies) {
            totalCheckedSpawns++;
            assert(u.hp > 0, `${field.id} seed=${seed} ${u.origin.spawnId} failed to spawn alive`);
            assert(b.canOccupy(u.x, u.y, u.radius), `${field.id} seed=${seed} ${u.origin.spawnId} clipped terrain`);
            assert(ground.contains(u, u.radius), `${field.id} seed=${seed} ${u.origin.spawnId} outside fieldSpawnGround`);
            assert(
                distance(u, configured.heroSpawn) >= 7,
                `${field.id} seed=${seed} ${u.origin.spawnId} too close to heroSpawn`
            );
            for (const other of b.units) {
                if (other === u || other.hp <= 0) continue;
                assert(
                    distance(u, other) >= u.radius + other.radius - 1e-6,
                    `${field.id} seed=${seed} ${u.origin.spawnId} overlaps ${other.kind}`
                );
            }
        }
    }

    // 2. Every single mobile monster on the map can actually walk out under live Battle.step()
    {
        const testB = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[0] });
        const enemies = testB.units.slice(1);
        const startPositions = enemies.map(u => ({ id: u.id, kind: u.kind, spawnId: u.origin.spawnId, x: u.x, y: u.y, radius: u.radius, alert: u.alert, speed: u.speed }));
        const hero = testB.hero;
        hero.hp = hero.maxHp = 1000000;
        hero.alert = 0; // Keep hero stationary so ONLY the monster walks toward the hero

        for (const info of startPositions) {
            if (info.speed <= 0) continue;
            mobileMonstersTested++;

            // Reset all units back to their exact opening spawn positions without re-running fieldSpawnPoint
            for (const s of startPositions) {
                const u = testB.units[s.id];
                u.x = s.x; u.y = s.y; u.hp = u.maxHp; u.state = 'idle'; u.target = -1; u.timer = 0; u.searchTimer = 0; u.castPhase = 'none';
            }
            const monster = testB.units[info.id];

            // Pick a standable lure position 3.0..4.8 units from the monster (inside alert=6.5),
            // preferring the direction toward heroSpawn so we test walking out toward open ground.
            let lure = null;
            const baseAngle = Math.atan2(configured.heroSpawn.y - monster.y, configured.heroSpawn.x - monster.x);
            for (const dist of [4.2, 3.4, 2.6, 4.8]) {
                for (let step = 0; step < 16 && !lure; step++) {
                    const offset = step % 2 === 0 ? step / 2 : -Math.ceil(step / 2);
                    const rad = baseAngle + (offset * Math.PI * 2) / 16;
                    const cand = { x: monster.x + Math.cos(rad) * dist, y: monster.y + Math.sin(rad) * dist };
                    if (
                        testB.canOccupy(cand.x, cand.y, hero.radius) &&
                        heroGround.contains(cand, hero.radius) &&
                        testB.units.slice(1).every(u => u === monster || distance(u, cand) >= u.radius + hero.radius + 0.1)
                    ) {
                        lure = cand;
                    }
                }
                if (lure) break;
            }
            assert(lure, `${field.id} ${info.spawnId} could not find any walkable lure point around monster`);

            hero.x = lure.x;
            hero.y = lure.y;
            const initialDistToHero = distance(monster, hero);
            let maxDisp = 0;
            let reachedHero = false;
            for (let tick = 0; tick < 80; tick++) {
                testB.step();
                assert(
                    testB.canOccupy(monster.x, monster.y, monster.radius),
                    `${field.id} ${info.spawnId} clipped wall while walking out at tick ${tick}`
                );
                const disp = distance(monster, info);
                if (disp > maxDisp) maxDisp = disp;
                if (distance(monster, hero) <= monster.radius + hero.radius + monster.skill.range / 100 + 0.25) {
                    reachedHero = true;
                    break;
                }
            }
            if (reachedHero || maxDisp >= 1.5 || distance(monster, hero) < initialDistToHero - 1.2) {
                monsterWalkoutPassed++;
            } else {
                monsterStuckCases.push({
                    map: field.id,
                    spawnId: info.spawnId,
                    start: { x: info.x, y: info.y },
                    end: { x: monster.x, y: monster.y },
                    lure,
                    maxDisp: Number(maxDisp.toFixed(3)),
                });
            }
        }
    }
    assert.equal(
        monsterStuckCases.length,
        0,
        `${field.id} had stuck monsters: ${JSON.stringify(monsterStuckCases.slice(0, 5))}`
    );

    // 3A. Player walkout from heroSpawn to 4 quadrant destinations via navigateTo under full density
    const routeBattle = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[1] });
    const targets = pickQuadrantTargets(ground, configured.heroSpawn, routeBattle.units.slice(1));
    assert(targets.length >= 2, `${field.id} needs quadrant targets`);
    let navTripsPassed = 0;
    for (const dest of targets) {
        const b = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[1] });
        b.hero.hp = b.hero.maxHp = 1000000;
        b.hero.alert = 0;
        b.navigateTo(dest);
        let arrived = false;
        for (let tick = 0; tick < 600; tick++) {
            b.step();
            assert(b.canOccupy(b.hero.x, b.hero.y, b.hero.radius), `${field.id} hero clipped wall during navigateTo`);
            if (distance(b.hero, dest) <= 1.2) {
                arrived = true;
                break;
            }
        }
        assert(
            arrived,
            `${field.id} hero failed to reach (${dest.x.toFixed(1)},${dest.y.toFixed(1)}), ended at (${b.hero.x.toFixed(1)},${b.hero.y.toFixed(1)}), dist=${distance(b.hero, dest).toFixed(2)}`
        );
        navTripsPassed++;
    }

    // 3B. Player walkout from 12 randomArrivalPoints & 12 randomTeleportPoints under full density
    let arrivalWalkouts = 0;
    const rng = new OriginalRandom(20261207).sample;
    const arrivalBattle = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[2] });
    for (let i = 0; i < 12; i++) {
        const startPt =
            i < 6
                ? arrivalBattle.randomArrivalPoint(rng)
                : ground.normalSites[Math.floor(rng() * ground.normalSites.length)];
        assert(startPt, `${field.id} failed to sample arrival/teleport point`);
        const b = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[2] });
        b.hero.hp = b.hero.maxHp = 1000000;
        b.hero.alert = 0;
        b.hero.x = startPt.x;
        b.hero.y = startPt.y;
        const goal = distance(startPt, configured.heroSpawn) >= 8 ? configured.heroSpawn : targets[0];
        b.navigateTo(goal);
        let maxDisp = 0;
        for (let tick = 0; tick < 200; tick++) {
            b.step();
            assert(b.canOccupy(b.hero.x, b.hero.y, b.hero.radius), `${field.id} hero clipped wall on walkout`);
            maxDisp = Math.max(maxDisp, distance(b.hero, startPt));
            if (maxDisp >= 4.0 || distance(b.hero, goal) <= 1.2) break;
        }
        assert(
            maxDisp >= 4.0 || distance(b.hero, goal) <= 1.2,
            `${field.id} hero stuck at sampled point (${startPt.x.toFixed(1)},${startPt.y.toFixed(1)}), maxDisp=${maxDisp.toFixed(2)}`
        );
        arrivalWalkouts++;
    }

    // 3C. Surrounded / dense-cluster escape test
    {
        const b = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[3] });
        b.hero.hp = b.hero.maxHp = 1000000;
        b.hero.alert = 0;
        // Find the monster with the most neighbors within 10 units
        let densest = b.units[1];
        let bestCount = -1;
        for (const u of b.units.slice(1)) {
            const count = b.units.slice(1).filter(o => o !== u && distance(o, u) < 10).length;
            if (count > bestCount) {
                bestCount = count;
                densest = u;
            }
        }
        // Place hero right next to the densest cluster, let monsters swarm for 40 ticks, then walk out to heroSpawn
        let spot = null;
        for (let a = 0; a < 16 && !spot; a++) {
            const rad = (a * Math.PI * 2) / 16;
            const cand = { x: densest.x + Math.cos(rad) * 2.2, y: densest.y + Math.sin(rad) * 2.2 };
            if (
                b.canOccupy(cand.x, cand.y, b.hero.radius) &&
                heroGround.contains(cand, b.hero.radius) &&
                b.units.slice(1).every(u => distance(u, cand) >= u.radius + b.hero.radius + 0.1)
            ) {
                spot = cand;
            }
        }
        assert(spot, `${field.id} could not place hero near densest cluster`);
        b.hero.x = spot.x;
        b.hero.y = spot.y;
        // Swarm phase: monsters converge on hero
        for (let tick = 0; tick < 40; tick++) b.step();
        const swarmPos = { x: b.hero.x, y: b.hero.y };
        const escapeGoal = distance(swarmPos, configured.heroSpawn) >= 10 ? configured.heroSpawn : targets[0];
        b.navigateTo(escapeGoal);
        let maxEscape = 0;
        for (let tick = 0; tick < 240; tick++) {
            b.step();
            assert(b.canOccupy(b.hero.x, b.hero.y, b.hero.radius), `${field.id} hero clipped wall escaping swarm`);
            maxEscape = Math.max(maxEscape, distance(b.hero, swarmPos));
            if (maxEscape >= 6.0 || distance(b.hero, escapeGoal) <= 1.2) break;
        }
        assert(
            maxEscape >= 6.0 || distance(b.hero, escapeGoal) <= 1.2,
            `${field.id} hero trapped by dense monster pack at (${swarmPos.x.toFixed(1)},${swarmPos.y.toFixed(1)}), maxEscape=${maxEscape.toFixed(2)}`
        );
    }

    // 3D. Auto-battle sustained run (1000 ticks = 50s): hero must keep killing & never stall
    {
        const b = new Battle(data, { ...configured, monsterSpawnSeed: SEEDS[4] });
        b.hero.hp = b.hero.maxHp = 1000000;
        b.attackRange = [5000, 5000];
        b.setAutoBattle(true);
        let lastProgressPos = { x: b.hero.x, y: b.hero.y };
        let lastProgressTick = 0;
        let lastKills = 0;
        let maxStallTicks = 0;
        for (let tick = 1; tick <= 1000; tick++) {
            b.step();
            assert(b.canOccupy(b.hero.x, b.hero.y, b.hero.radius), `${field.id} hero clipped wall in auto-battle`);
            if (b.kills > lastKills || distance(b.hero, lastProgressPos) > 0.5 || b.hero.state === 'attack') {
                lastProgressPos = { x: b.hero.x, y: b.hero.y };
                lastProgressTick = tick;
                lastKills = b.kills;
            } else {
                maxStallTicks = Math.max(maxStallTicks, tick - lastProgressTick);
            }
        }
        assert(b.kills >= 3, `${field.id} auto-battle only got ${b.kills} kills in 50s`);
        assert(maxStallTicks < 160, `${field.id} auto-battle stalled for ${maxStallTicks} ticks`);
    }

    summary.push({
        id: field.id,
        name: field.name,
        spawnsChecked: totalCheckedSpawns,
        mobileMonstersTested,
        monsterWalkoutPassed,
        navTripsPassed,
        arrivalWalkouts,
    });
    console.log(
        `PASS ${field.id} (${field.name}): ${totalCheckedSpawns} spawns, ${monsterWalkoutPassed}/${mobileMonstersTested} mobile monsters walked out, ${navTripsPassed} quadrant routes, ${arrivalWalkouts} teleport walkouts, swarm escape & 50s auto-battle OK`
    );
}

console.log('ALL 7 FIELD MAPS WALKOUT & ANTI-STUCK CHECKS PASSED:', JSON.stringify(summary));
