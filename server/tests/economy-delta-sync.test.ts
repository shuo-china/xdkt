import assert from 'node:assert/strict';
import {
    buildEconomyDeltaPatch,
    ECONOMY_KEY,
    EconomyStorage,
    EconomyStore,
    isDeltaV1Compatible,
    sanitizeEconomySaveForClient,
} from '../../Project/assets/scripts/EconomyStore';
import {
    economyConfig,
    equipmentItems,
    recoveryStones,
} from '../src/services/roleValidator';

function createMemoryStorage(): EconomyStorage {
    const map = new Map<string, string>();
    return {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => {
            map.set(k, v);
        },
    };
}

function makeStores() {
    const serverStorage = createMemoryStorage();
    const server = new EconomyStore(economyConfig, equipmentItems, recoveryStones, serverStorage);

    const clientStorage = createMemoryStorage();
    clientStorage.setItem(ECONOMY_KEY, JSON.stringify(sanitizeEconomySaveForClient(server.snapshot)));
    const client = new EconomyStore(economyConfig, equipmentItems, recoveryStones, clientStorage);

    const syncStep = (label: string, fn: () => void, expectV1Compatible = false) => {
        const before = server.snapshot;
        fn();
        const after = server.snapshot;
        const delta = buildEconomyDeltaPatch(before, after);
        assert.equal(
            isDeltaV1Compatible(delta),
            expectV1Compatible,
            `${label}: unexpected isDeltaV1Compatible=${isDeltaV1Compatible(delta)}`
        );
        const sequential = client.applyAuthoritativeDelta(delta, true);
        assert.equal(sequential, true, `${label}: expected sequential delta`);
        assert.deepStrictEqual(
            sanitizeEconomySaveForClient(client.snapshot),
            sanitizeEconomySaveForClient(after),
            `${label}: client state must match server state after delta`
        );
    };

    return { server, client, syncStep };
}

async function run() {
    const { server, client, syncStep } = makeStores();

    // 1. Gift code redemption (gold, yuanbao, redeemedGiftCodes)
    syncStep('grantVerifiedGiftReward', () => {
        server.grantVerifiedGiftReward('delta-test-code', { gold: 500_000, yuanbao: 50_000 });
    });
    assert.deepEqual(client.snapshot.redeemedGiftCodes, ['delta-test-code']);

    // 2. Buy equipment (appendInstances + gold)
    const starterWeapon = equipmentItems.find(i => i.kind === 'weapon' && i.tier === '入门');
    const starterOutfit = equipmentItems.find(i => i.kind === 'outfit' && i.tier === '入门');
    assert.ok(starterWeapon && starterOutfit, 'starter items must exist');
    let boughtWeapon1 = '';
    let boughtWeapon2 = '';
    let boughtOutfit1 = '';
    syncStep('buyEquipment weapon 1', () => {
        boughtWeapon1 = server.buyEquipment(starterWeapon.id);
    }, true);
    syncStep('buyEquipment weapon 2', () => {
        boughtWeapon2 = server.buyEquipment(starterWeapon.id);
    }, true);
    syncStep('buyEquipment outfit 1', () => {
        boughtOutfit1 = server.buyEquipment(starterOutfit.id);
    }, true);
    assert.ok(client.ownedItem(boughtWeapon1), 'client should own bought weapon 1');

    // 3. Equip and unequip (equipped)
    syncStep('equip bought weapon', () => {
        server.equip('weapon', boughtWeapon1);
    });
    assert.equal(client.equipped.weapon, boughtWeapon1);
    syncStep('unequip weapon', () => {
        server.equip('weapon', null);
    });
    assert.equal(client.equipped.weapon, undefined);

    // 4. Lock / unlock equipment (updatedInstances -> locked)
    syncStep('lock equipment', () => {
        server.setEquipmentLocked(boughtWeapon1, true);
    });
    assert.equal(client.ownedItem(boughtWeapon1)?.locked, true);
    syncStep('unlock equipment', () => {
        server.setEquipmentLocked(boughtWeapon1, false);
    });
    assert.equal(client.ownedItem(boughtWeapon1)?.locked, false);

    // 5. Enhance weapon (updatedInstances -> enhancement, invested, credit)
    syncStep('enhance weapon', () => {
        server.enhance(boughtWeapon1, 0);
    });
    assert.equal(
        client.ownedItem(boughtWeapon1)?.detail?.enhancementLevel,
        server.ownedItem(boughtWeapon1)?.detail?.enhancementLevel
    );

    // 6. Improve weapon luck (updatedInstances -> weaponLuck)
    syncStep('improve weapon luck', () => {
        server.improveWeaponLuck(boughtWeapon1, 0);
    });
    assert.equal(
        client.ownedItem(boughtWeapon1)?.weaponLuck,
        server.ownedItem(boughtWeapon1)?.weaponLuck
    );

    // 7. Manual recycle (removedInstanceIds + gold)
    syncStep('manual recycle', () => {
        server.recycle([boughtWeapon2]);
    });
    assert.equal(client.ownedItem(boughtWeapon2), null, 'recycled item must be removed from client');

    // 8. Save auto recycle (autoRecycle + removedInstanceIds)
    syncStep('saveAutoRecycle', () => {
        server.saveAutoRecycle({ enabled: true, tiers: ['入门'] });
    });
    assert.deepEqual(client.autoRecycle, { enabled: true, tiers: ['入门'], keepExceptional: true });
    assert.equal(
        client.ownedItem(boughtOutfit1),
        null,
        'auto-recycled item must be removed from client'
    );
    syncStep('disable exceptional protection', () => {
        server.saveAutoRecycle({ ...server.autoRecycle, keepExceptional: false });
    });
    assert.equal(client.autoRecycle.keepExceptional, false);
    syncStep('restore exceptional protection', () => {
        server.saveAutoRecycle({ ...server.autoRecycle, keepExceptional: true });
    });
    assert.equal(client.autoRecycle.keepExceptional, true);

    // 9. Upgrade VIP
    syncStep('upgradeMembership', () => {
        server.upgradeMembership(server.vip);
    });
    assert.equal(client.vip, server.vip);

    // 10. Upgrade Bloodstone
    syncStep('upgradeStone', () => {
        server.upgradeStone(server.stone);
    });
    assert.equal(client.stone, server.stone);

    // 11. Upgrade Skill (skillsPatch)
    {
        const skillServerStorage = createMemoryStorage();
        const skillServer = new EconomyStore(economyConfig, equipmentItems, recoveryStones, skillServerStorage);
        skillServer.grantVerifiedGiftReward('skill-test-code', { gold: 500_000, yuanbao: 50_000 });
        const rawWithXp = JSON.parse(skillServerStorage.getItem(ECONOMY_KEY)!);
        rawWithXp.experienceMilli = 50_000_000;
        skillServerStorage.setItem(ECONOMY_KEY, JSON.stringify(rawWithXp));
        const leveledServer = new EconomyStore(economyConfig, equipmentItems, recoveryStones, skillServerStorage);
        const skillClientStorage = createMemoryStorage();
        skillClientStorage.setItem(
            ECONOMY_KEY,
            JSON.stringify(sanitizeEconomySaveForClient(leveledServer.snapshot))
        );
        const leveledClient = new EconomyStore(economyConfig, equipmentItems, recoveryStones, skillClientStorage);

        const before = leveledServer.snapshot;
        leveledServer.upgradeSkill('gongsha', 0);
        const after = leveledServer.snapshot;
        const delta = buildEconomyDeltaPatch(before, after);
        assert.equal(leveledClient.applyAuthoritativeDelta(delta, true), true);
        assert.equal(leveledClient.level('gongsha'), 1);
        assert.deepStrictEqual(
            sanitizeEconomySaveForClient(leveledClient.snapshot),
            sanitizeEconomySaveForClient(after)
        );
    }

    // 12. Random scrolls (buy & use)
    syncStep('buyRandomScrolls', () => {
        server.buyRandomScrolls(5);
    });
    assert.equal(client.randomScrolls, 5);
    syncStep('useRandomScroll', () => {
        server.useRandomScroll();
    });
    assert.equal(client.randomScrolls, 4);

    // 13. Defeat & recovery / revival
    syncStep('recordDefeat', () => {
        server.recordDefeat();
    }, true);
    assert.equal(client.pendingDefeat, true);
    syncStep('spendRevival', () => {
        server.spendRevival();
    }, true);
    assert.equal(client.pendingDefeat, false);

    // 13. Non-sequential delta referencing an unknown equipped instance must return false (triggering role.pull) instead of throwing
    let gapWeaponId = '';
    server.buyEquipment(starterWeapon.id); // skipped revision
    const beforeEquipGap = server.snapshot;
    gapWeaponId = beforeEquipGap.instances[beforeEquipGap.instances.length - 1].instanceId;
    server.equip('weapon', gapWeaponId);
    const gapDelta = buildEconomyDeltaPatch(beforeEquipGap, server.snapshot);
    const gapResult = client.applyAuthoritativeDelta(gapDelta, true);
    assert.equal(gapResult, false, 'non-sequential delta with missing instance must return false for full pull');

    console.log('economy-delta-sync.test.ts: ALL PASSED');
}

run().catch(err => {
    console.error(err);
    process.exit(1);
});
