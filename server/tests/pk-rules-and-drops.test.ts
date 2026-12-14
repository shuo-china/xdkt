import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
    buildEconomyDeltaPatch,
    EconomyStore,
    EquipmentInstance,
} from '../../Project/assets/scripts/EconomyStore';
import { PlayerSaveStorage } from '../../Project/assets/scripts/PlayerSaveStorage';
import {
    canAttackPlayer,
    computePkDecay,
    getDeathDropRule,
    isLawfulPkTarget,
    PK_DECAY_INTERVAL_MS,
    PK_GRAY_DURATION_MS,
    resolvePkBannerState,
    resolvePkNameColor,
    rollDeathDropSelection,
} from '../../Project/assets/scripts/PkRules';
import { GAME_DATA_ROOT } from '../src/utils/paths';

function loadJson(relPath: string): any {
    return JSON.parse(
        fs.readFileSync(path.join(GAME_DATA_ROOT, relPath), 'utf8').replace(/^\uFEFF/, '')
    );
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

function testNameColorPriorityAndLawfulTarget() {
    const now = 1_000_000;

    // White default
    assert.equal(resolvePkNameColor(0, 0, now), 'white');
    assert.equal(isLawfulPkTarget(0, 0, now), true);

    // White attacks lawful -> Gray for 30s
    assert.equal(PK_GRAY_DURATION_MS, 30_000);
    const grayUntil = now + PK_GRAY_DURATION_MS;
    assert.equal(resolvePkNameColor(0, grayUntil, now), 'gray');
    assert.equal(isLawfulPkTarget(0, grayUntil, now), false);
    assert.equal(resolvePkNameColor(0, grayUntil, grayUntil), 'white');

    // White (0 <= pk < 100)
    assert.equal(resolvePkNameColor(1, 0, now), 'white');
    assert.equal(resolvePkNameColor(99, 0, now), 'white');
    assert.equal(isLawfulPkTarget(99, 0, now), true);

    // Yellow (100 <= pk < 200)
    assert.equal(resolvePkNameColor(100, 0, now), 'yellow');
    assert.equal(resolvePkNameColor(199, 0, now), 'yellow');
    assert.equal(isLawfulPkTarget(100, 0, now), true);

    // Gray overrides Yellow while grayUntilMs is active, and reverts to Yellow once expired
    assert.equal(resolvePkNameColor(100, grayUntil, now), 'gray');
    assert.equal(resolvePkNameColor(199, grayUntil, now), 'gray');
    assert.equal(isLawfulPkTarget(100, grayUntil, now), false);
    assert.equal(resolvePkNameColor(100, grayUntil, grayUntil), 'yellow');
    assert.equal(isLawfulPkTarget(100, grayUntil, grayUntil), true);

    for (const color of ['white', 'yellow', 'gray', 'red'] as const) {
        assert.equal(canAttackPlayer('peace', color), false);
        assert.equal(canAttackPlayer('all', color), true);
        assert.equal(canAttackPlayer('justice', color), color === 'gray' || color === 'red');
    }
    assert.equal(canAttackPlayer('justice', resolvePkNameColor(199, grayUntil, grayUntil - 1)), true);
    assert.equal(canAttackPlayer('justice', resolvePkNameColor(199, grayUntil, grayUntil)), false);

    // Red (>= 200) overrides Gray
    assert.equal(resolvePkNameColor(200, grayUntil, now), 'red');
    assert.equal(resolvePkNameColor(450, 0, now), 'red');
    assert.equal(isLawfulPkTarget(200, 0, now), false);
}

function testPkBannerDuringGrayName() {
    assert.equal(resolvePkBannerState(0, 'gray'), null);
    assert.equal(resolvePkBannerState(1, 'gray'), 'white');
    assert.equal(resolvePkBannerState(99, 'gray'), 'white');
    assert.equal(resolvePkBannerState(100, 'gray'), 'yellow');
}

function testPkDecayTenSecondsPerPoint() {
    const t0 = 10_000;
    assert.equal(PK_DECAY_INTERVAL_MS, 10_000);

    // Just before the first full interval.
    const r0 = computePkDecay(100, t0, t0 + 9_999);
    assert.equal(r0.decayed, 0);
    assert.equal(r0.pkPoints, 100);
    assert.equal(r0.lastDecayAt, t0);

    assert.equal(computePkDecay(100, t0, t0 + 10_000).pkPoints, 99);

    // Three full intervals, with 500ms carried forward.
    const r1 = computePkDecay(100, t0, t0 + 30_500);
    assert.equal(r1.decayed, 3);
    assert.equal(r1.pkPoints, 97);
    assert.equal(r1.lastDecayAt, t0 + 30_000);

    // Full decay of 100 points.
    const r2 = computePkDecay(100, t0, t0 + 1_000_000);
    assert.equal(r2.decayed, 100);
    assert.equal(r2.pkPoints, 0);

    // Over-decay clamps at 0
    const r3 = computePkDecay(5, t0, t0 + 999_000);
    assert.equal(r3.decayed, 5);
    assert.equal(r3.pkPoints, 0);
}

function testDropRulesAndExemptions() {
    // Exact rule matrix
    assert.deepEqual(getDeathDropRule(0, 'player'), {
        equippedChance: 0.02,
        equippedCap: 1,
        bagChance: 0.06,
        bagCap: 2,
    });
    assert.deepEqual(getDeathDropRule(1, 'player'), {
        equippedChance: 0.02,
        equippedCap: 1,
        bagChance: 0.06,
        bagCap: 2,
    });
    assert.deepEqual(getDeathDropRule(99, 'player'), {
        equippedChance: 0.02,
        equippedCap: 1,
        bagChance: 0.06,
        bagCap: 2,
    });
    assert.deepEqual(getDeathDropRule(99, 'monster'), {
        equippedChance: 0,
        equippedCap: 0,
        bagChance: 0,
        bagCap: 0,
    });
    assert.deepEqual(getDeathDropRule(100, 'player'), {
        equippedChance: 0.04,
        equippedCap: 1,
        bagChance: 0.12,
        bagCap: 3,
    });
    assert.deepEqual(getDeathDropRule(150, 'monster'), {
        equippedChance: 0,
        equippedCap: 0,
        bagChance: 0,
        bagCap: 0,
    });
    assert.deepEqual(getDeathDropRule(200, 'player'), {
        equippedChance: 0.08,
        equippedCap: 2,
        bagChance: 0.24,
        bagCap: Number.POSITIVE_INFINITY,
    });
    assert.deepEqual(getDeathDropRule(500, 'monster'), {
        equippedChance: 0.08,
        equippedCap: 2,
        bagChance: 0.24,
        bagCap: Number.POSITIVE_INFINITY,
    });

    const equipped = [
        { instanceId: 'eq-1', catalogId: 'w1', kind: 'weapon' },
        { instanceId: 'eq-2', catalogId: 'a1', kind: 'outfit' },
        { instanceId: 'eq-3', catalogId: 'r1', kind: 'ring' },
        { instanceId: 'eq-bs', catalogId: 'bs1', kind: 'bloodstone' },
    ];
    const bag = [
        { instanceId: 'b-1', catalogId: 'w2', kind: 'weapon' },
        { instanceId: 'b-2', catalogId: 'a2', kind: 'outfit' },
        { instanceId: 'b-3', catalogId: 'r2', kind: 'ring' },
        { instanceId: 'b-4', catalogId: 'n2', kind: 'necklace' },
        { instanceId: 'b-stored', catalogId: 'w3', kind: 'weapon', stored: true },
        { instanceId: 'b-bs', catalogId: 'bs2', kind: 'bloodstone' },
    ];

    // Force every roll to hit (random() === 0)
    const alwaysHit = () => 0;
    const white = rollDeathDropSelection(equipped, bag, 0, 'player', alwaysHit);
    assert.equal(white.equippedIds.length, 1);
    assert.equal(white.bagIds.length, 2);
    assert.ok(!white.equippedIds.includes('eq-bs'));
    assert.ok(!white.bagIds.includes('b-stored'));
    assert.ok(!white.bagIds.includes('b-bs'));

    const yellow = rollDeathDropSelection(equipped, bag, 120, 'player', alwaysHit);
    assert.equal(yellow.equippedIds.length, 1);
    assert.equal(yellow.bagIds.length, 3);

    const redPlayer = rollDeathDropSelection(equipped, bag, 200, 'player', alwaysHit);
    assert.equal(redPlayer.equippedIds.length, 2);
    assert.equal(redPlayer.bagIds.length, 4); // unlimited, excluding stored & bloodstone

    const redMonster = rollDeathDropSelection(equipped, bag, 200, 'monster', alwaysHit);
    assert.equal(redMonster.equippedIds.length, 2);
    assert.equal(redMonster.bagIds.length, 4);

    // Monte Carlo sanity check for red-name 8% equipped & 24% bag
    const rng = makeRng(20261209);
    const singleEq = [{ instanceId: 'eq-1', catalogId: 'w1', kind: 'weapon' }];
    const singleBag = [{ instanceId: 'b-1', catalogId: 'w2', kind: 'weapon' }];
    const trials = 20_000;
    let eqHits = 0;
    let bagHits = 0;
    for (let i = 0; i < trials; i++) {
        const res = rollDeathDropSelection(singleEq, singleBag, 200, 'player', rng);
        if (res.equippedIds.length) eqHits++;
        if (res.bagIds.length) bagHits++;
    }
    assert.ok(Math.abs(eqHits / trials - 0.08) < 0.008, `Expected ~8%, got ${eqHits / trials}`);
    assert.ok(Math.abs(bagHits / trials - 0.24) < 0.015, `Expected ~24%, got ${bagHits / trials}`);
}

function testEconomyStorePkAndTransfer() {
    const economyConfig = loadJson('economy-config.json');
    const backpackCatalog = loadJson('backpack-catalog.json');
    const recoveryStones = loadJson('recovery-stones.json');

    const makeStore = () => {
        const map = new Map<string, string>();
        const storage = new PlayerSaveStorage({
            getItem: k => map.get(k) ?? null,
            setItem: (k, v) => {
                map.set(k, v);
            },
        });
        return new EconomyStore(economyConfig, backpackCatalog.items, recoveryStones, storage);
    };

    const victim = makeStore();
    const killer = makeStore();

    // Verify PK points delta sync
    const beforeVictim = victim.snapshot;
    victim.setPkPoints(200);
    assert.equal(victim.pkPoints, 200);
    const delta = buildEconomyDeltaPatch(beforeVictim, victim.snapshot);
    assert.equal(delta.pkPoints, 200);

    // Give victim a purchased weapon, equip it, lock it, and also have another bag item
    const weaponCatalog = backpackCatalog.items.find((i: any) => i.kind === 'weapon');
    const ringCatalog = backpackCatalog.items.find((i: any) => i.kind === 'ring');
    assert.ok(weaponCatalog && ringCatalog);

    const wInst: EquipmentInstance = {
        instanceId: 'eq-victim-w',
        catalogId: weaponCatalog.id,
        enhancement: 3,
        locked: true,
        protected: false,
        invested: { gold: 0, yuanbao: 0 },
        credit: { gold: 0, yuanbao: 0 },
        equipmentAffixes: [],
        weaponLuck: 2,
    };
    const rInst: EquipmentInstance = {
        instanceId: 'eq-victim-r',
        catalogId: ringCatalog.id,
        enhancement: 0,
        locked: true,
        protected: false,
        invested: { gold: 0, yuanbao: 0 },
        credit: { gold: 0, yuanbao: 0 },
        equipmentAffixes: [],
    };
    const snap = victim.snapshot;
    snap.instances.push(wInst, rInst);
    snap.equipped.weapon = wInst.instanceId;
    victim.applyAuthoritativeSnapshot(snap);

    const extracted = victim.extractDeathDrops([wInst.instanceId], [rInst.instanceId]);
    assert.equal(extracted.dropped.length, 2);
    assert.equal(victim.pendingDefeat, true);
    assert.equal(victim.equipped.weapon, undefined);
    assert.ok(!victim.snapshot.instances.some(i => i.instanceId === wInst.instanceId));
    assert.ok(!victim.snapshot.instances.some(i => i.instanceId === rInst.instanceId));

    // Transfer to killer
    const killerBefore = killer.snapshot;
    const received = killer.receiveTransferredItems(extracted.dropped.map(d => d.instance));
    assert.equal(received.length, 2);
    const transferredWeapon = received.find(i => i.catalogId === weaponCatalog.id)!;
    assert.equal(transferredWeapon.enhancement, 3);
    assert.equal(transferredWeapon.weaponLuck, 2);
    assert.equal(transferredWeapon.locked, false); // Unlocked for new owner
    assert.notEqual(transferredWeapon.instanceId, wInst.instanceId);

    // Verify delta applies cleanly on another client mirror
    const killerMirror = makeStore();
    killerMirror.applyAuthoritativeSnapshot(killerBefore);
    const killerDelta = buildEconomyDeltaPatch(killerBefore, killer.snapshot);
    assert.equal(killerMirror.applyAuthoritativeDelta(killerDelta), true);
    assert.ok(
        killerMirror.snapshot.instances.some(i => i.instanceId === transferredWeapon.instanceId)
    );
}

testNameColorPriorityAndLawfulTarget();
testPkBannerDuringGrayName();
testPkDecayTenSecondsPerPoint();
testDropRulesAndExemptions();
testEconomyStorePkAndTransfer();
console.log('ALL PK RULES AND DEATH DROP TESTS PASSED!');
