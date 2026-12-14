const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const assert = require('node:assert/strict');

if (!require.extensions['.ts']) {
    require.extensions['.ts'] = (m, f) =>
        m._compile(
            ts.transpileModule(fs.readFileSync(f, 'utf8'), {
                compilerOptions: {
                    module: ts.ModuleKind.CommonJS,
                    target: ts.ScriptTarget.ES2020,
                },
            }).outputText,
            f
        );
}

const { Battle, distance } = require('../assets/scripts/Battle.ts');
const {
    HERO_COLLISION_RADIUS,
    PLAYER_COLLISION_DIAMETER,
    PLAYER_SPAWN_CLEARANCE,
    canPlayerStandAt,
    mengzhongNpcFootprints,
    resolveNonOverlappingPlayerSpawn,
} = require('../assets/scripts/MapTerrain.ts');

const combatData = require('../assets/resources/data/original.json');
const mengzhong = require('../assets/resources/data/maps/mengzhong.json');

// 1. 16 players entering mengzhong at the exact same spawn point (0, -1.6) must never overlap
{
    const npcFootprints = mengzhongNpcFootprints(mengzhong);
    const placed = [];
    for (let i = 0; i < 16; i++) {
        const res = resolveNonOverlappingPlayerSpawn(mengzhong, mengzhong.heroSpawn, placed, {
            radius: HERO_COLLISION_RADIUS,
            extraObstacles: npcFootprints,
        });
        if (i === 0) {
            assert.equal(res.adjusted, false);
            assert.equal(res.x, mengzhong.heroSpawn.x);
            assert.equal(res.y, mengzhong.heroSpawn.y);
        } else {
            assert.equal(res.adjusted, true, `Player ${i + 1} should shift off occupied spawn`);
        }
        assert.equal(
            canPlayerStandAt(mengzhong, res.x, res.y, HERO_COLLISION_RADIUS, npcFootprints),
            true,
            `Player ${i + 1} spawn (${res.x}, ${res.y}) must fit terrain and NPC footprints`
        );
        for (let j = 0; j < placed.length; j++) {
            const gap = Math.hypot(res.x - placed[j].x, res.y - placed[j].y);
            assert.ok(
                gap >= PLAYER_SPAWN_CLEARANCE - 1e-4,
                `Players ${i + 1} and ${j + 1} too close on spawn: ${gap}`
            );
        }
        placed.push({ id: i + 1, x: res.x, y: res.y, radius: HERO_COLLISION_RADIUS });
    }
}

// 2. Direct joystick/keyboard movement into a stationary remote player cannot overlap
{
    const battle = new Battle(combatData, mengzhong);
    const remote = { id: 2001, x: 2.0, y: -1.6, radius: HERO_COLLISION_RADIUS };
    battle.setRemotePlayerBodiesProvider(() => [remote]);
    battle.relocateHero({ x: 0, y: -1.6 });

    battle.setInput(1, 0);
    for (let tick = 0; tick < 80; tick++) {
        battle.step();
        const gap = distance(battle.hero, remote);
        assert.ok(
            gap >= PLAYER_COLLISION_DIAMETER - 1e-4,
            `Hero penetrated remote player collider on tick ${tick}: gap=${gap}`
        );
    }
    // Stopped cleanly right against the left side of the remote player
    const stoppedGap = distance(battle.hero, remote);
    assert.ok(stoppedGap >= PLAYER_COLLISION_DIAMETER - 1e-4 && stoppedGap < PLAYER_COLLISION_DIAMETER + 0.15);
}

// 3. Wall + player & two-player narrow gap must never allow tunneling
{
    const battle = new Battle(combatData, mengzhong);
    // Two remote players standing 0.90 units apart (< 1.08 hero diameter) form an impassable human wall
    const gateA = { id: 3001, x: 2.0, y: -1.15, radius: HERO_COLLISION_RADIUS };
    const gateB = { id: 3002, x: 2.0, y: -2.05, radius: HERO_COLLISION_RADIUS };
    battle.setRemotePlayerBodiesProvider(() => [gateA, gateB]);
    battle.relocateHero({ x: 0, y: -1.6 });

    battle.setInput(1, 0);
    for (let tick = 0; tick < 90; tick++) {
        battle.step();
        assert.ok(distance(battle.hero, gateA) >= PLAYER_COLLISION_DIAMETER - 1e-4);
        assert.ok(distance(battle.hero, gateB) >= PLAYER_COLLISION_DIAMETER - 1e-4);
    }
    assert.ok(battle.hero.x < 1.3, `Hero must not squeeze through narrow 0.90 gap, got x=${battle.hero.x}`);
}

// 4. navigateTo onto an occupied player spot approaches cleanly and stops without overlapping
{
    const battle = new Battle(combatData, mengzhong);
    const remote = { id: 4001, x: 3.0, y: -1.6, radius: HERO_COLLISION_RADIUS };
    battle.setRemotePlayerBodiesProvider(() => [remote]);
    battle.relocateHero({ x: 0, y: -1.6 });

    battle.navigateTo({ x: 3.0, y: -1.6 });
    for (let tick = 0; tick < 120; tick++) {
        battle.step();
        assert.ok(distance(battle.hero, remote) >= PLAYER_COLLISION_DIAMETER - 1e-4);
    }
    assert.equal(battle.hero.state, 'idle');
    assert.equal(battle.navigationPath.length, 0);
    assert.ok(distance(battle.hero, remote) < PLAYER_COLLISION_DIAMETER + 0.25);
}

// 5. navigateTo a destination directly behind a remote player detours around their body
{
    const battle = new Battle(combatData, mengzhong);
    const remote = { id: 5001, x: 2.2, y: -1.6, radius: HERO_COLLISION_RADIUS };
    battle.setRemotePlayerBodiesProvider(() => [remote]);
    battle.relocateHero({ x: 0, y: -1.6 });

    const goal = { x: 4.6, y: -1.6 };
    battle.navigateTo(goal);
    let minGap = Infinity;
    for (let tick = 0; tick < 200; tick++) {
        battle.step();
        minGap = Math.min(minGap, distance(battle.hero, remote));
        if (battle.navigationPath.length === 0) break;
    }
    assert.ok(minGap >= PLAYER_COLLISION_DIAMETER - 1e-3, `Detour violated player collider: minGap=${minGap}`);
    assert.ok(distance(battle.hero, goal) < 0.15, `Hero did not reach destination behind player: (${battle.hero.x}, ${battle.hero.y})`);
}

console.log('PASS: multiplayer spawn non-overlap, direct collision, narrow-gap block, and navigation detour');
