const fs = require('fs');
const ts = require('typescript');
const assert = require('node:assert/strict');

require.extensions['.ts'] = (m, f) =>
    m._compile(
        ts.transpileModule(fs.readFileSync(f, 'utf8'), {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        }).outputText,
        f
    );

const {
    EconomyStore,
    ECONOMY_KEY,
    WAREHOUSE_CAPACITY,
    buildEconomyDeltaPatch,
} = require('../assets/scripts/EconomyStore.ts');
const { EquipmentRecycleModel } = require('../assets/scripts/EquipmentRecycleModel.ts');
const { EquipmentEnhancementModel } = require('../assets/scripts/EquipmentEnhancementModel.ts');
const { RECYCLE_TIERS } = require('../assets/scripts/EquipmentRecycleModel.ts');

const rawConfig = require('../assets/resources/data/economy-config.json');
const catalog = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;

function fixture(edit) {
    let now = Date.parse('2026-12-09T06:00:00Z');
    let raw = null;
    const storage = {
        getItem: () => raw,
        setItem: (_k, v) => {
            raw = v;
        },
    };
    const create = () => new EconomyStore(rawConfig, catalog, stones, storage, {}, ECONOMY_KEY, () => now);
    let store = create();
    if (edit) {
        const s = store.snapshot;
        edit(s);
        raw = JSON.stringify(s);
        store = create();
    }
    return { store, storage, reload: create, raw: () => raw };
}

function addInstance(s, item, opts = {}) {
    const inst = {
        instanceId: 'eq-' + s.nextId++,
        catalogId: item.id,
        enhancement: opts.enhancement ?? 0,
        protected: false,
        locked: opts.locked ?? false,
        credit: { gold: 0, yuanbao: 0 },
        invested: opts.invested ?? { gold: 0, yuanbao: 0 },
        equipmentAffixes: [],
        ...(opts.weaponLuck ? { weaponLuck: opts.weaponLuck } : {}),
        ...(opts.shopPurchased ? { shopPurchased: true } : {}),
    };
    s.instances.push(inst);
    return inst;
}

const byTier = tier => catalog.find(i => i.tier === tier);
const weaponByTier = tier => catalog.find(i => i.tier === tier && i.kind === 'weapon');
const starterRing = catalog.find(i => i.tier === '入门' && i.kind !== 'weapon' && i.kind !== 'outfit') || byTier('入门');

// 1. Deposit, withdraw, persistence, attribute/lock/enhancement/luck preservation, and backpack/recycle/PK isolation
{
    const tianlongWeapon = weaponByTier('天龙');
    const starterWeapon = weaponByTier('入门');
    assert.ok(tianlongWeapon && starterWeapon && starterRing);

    let storedWeaponId = '';
    let starterItemId = '';
    let bagItemId = '';

    const f = fixture(s => {
        s.gold = 1000000;
        s.yuanbao = 10000;
        storedWeaponId = addInstance(s, tianlongWeapon, { enhancement: 5, weaponLuck: 4, locked: true }).instanceId;
        starterItemId = addInstance(s, starterWeapon, { enhancement: 0, locked: false }).instanceId;
        bagItemId = addInstance(s, starterRing, { enhancement: 0, locked: false }).instanceId;
    });
    const store = f.store;

    assert.equal(store.warehouseCapacity, 60);
    assert.equal(WAREHOUSE_CAPACITY, 60);
    assert.equal(store.warehouseCount, 0);
    assert.equal(store.warehouseItems.length, 0);

    // Equipped item cannot be deposited directly
    const wornWeaponId = store.equipped.weapon;
    assert.ok(wornWeaponId);
    assert.throws(() => store.depositToWarehouse(wornWeaponId), /已穿戴装备请先卸下后再存入仓库/);

    // Deposit enhanced/locked weapon + plain starter weapon
    assert.deepEqual(store.depositToWarehouse(storedWeaponId), { instanceId: storedWeaponId, warehouseCount: 1 });
    assert.deepEqual(store.depositToWarehouse(starterItemId), { instanceId: starterItemId, warehouseCount: 2 });

    // Double deposit rejected
    assert.throws(() => store.depositToWarehouse(storedWeaponId), /已在仓库/);

    // Warehouse items are hidden from ownedItems (backpack/equipment/enhance/recycle) and pkDroppableItems
    assert.equal(store.ownedItems.some(i => i.id === storedWeaponId || i.id === starterItemId), false);
    assert.equal(store.ownedItems.some(i => i.id === bagItemId), true);
    assert.equal(store.pkDroppableItems.some(i => i.id === storedWeaponId || i.id === starterItemId), false);
    assert.equal(store.pkDroppableItems.some(i => i.id === bagItemId), true);
    assert.equal(store.pkDroppableItems.some(i => i.id === wornWeaponId), true);

    // UI models also exclude warehouse items
    const recycleModel = new EquipmentRecycleModel();
    recycleModel.setItems(store.ownedItems, Object.values(store.equipped));
    assert.equal(recycleModel.items.some(i => i.id === storedWeaponId || i.id === starterItemId), false);
    assert.equal(recycleModel.items.some(i => i.id === bagItemId), true);
    // Even if warehouseItems were passed directly into EquipmentRecycleModel, stored flag blocks them
    recycleModel.setItems([...store.ownedItems, ...store.warehouseItems], Object.values(store.equipped));
    assert.equal(recycleModel.items.some(i => i.id === storedWeaponId || i.id === starterItemId), false);

    const enhanceModel = new EquipmentEnhancementModel();
    enhanceModel.setItems(store.ownedItems);
    assert.equal(enhanceModel.items.some(i => i.id === storedWeaponId || i.id === starterItemId), false);

    // Warehouse items cannot be equipped, enhanced, or have luck improved while stored
    assert.throws(() => store.equip('weapon', starterItemId), /仓库中的装备请先取出后再穿戴/);
    assert.throws(() => store.enhancementQuote(starterItemId), /仓库中的装备请先取出后再强化/);
    assert.throws(() => store.enhance(starterItemId), /仓库中的装备请先取出后再强化/);
    assert.throws(() => store.improveWeaponLuck(starterItemId, 0), /仓库中的装备请先取出后再提升幸运/);

    // Warehouse items CANNOT be recycled manually
    assert.equal(store.isRecyclable(starterItemId), false);
    assert.equal(store.isRecyclable(storedWeaponId), false);
    assert.throws(() => store.recycle([starterItemId]), /仓库装备不可回收/);
    assert.throws(() => store.recycleQuote([starterItemId]), /仓库装备不可回收/);

    // Warehouse items CANNOT be auto-recycled when saving auto-recycle settings
    const autoSettings = { enabled: true, tiers: ['入门', '成长', '沃玛', '祖玛', '赤月', '雷霆', '战神', '王者', '天龙'] };
    assert.equal(store.autoRecycleCount(autoSettings), 1); // Only bagItemId, NOT starterItemId!
    const autoResult = store.saveAutoRecycle(autoSettings);
    assert.equal(autoResult.count, 1);
    assert.equal(store.ownedItems.some(i => i.id === bagItemId), false);
    assert.equal(store.warehouseCount, 2);
    assert.equal(store.warehouseItems.some(i => i.id === starterItemId), true);
    assert.equal(store.warehouseItems.some(i => i.id === storedWeaponId), true);

    // Reload persistence check
    const reloaded = f.reload();
    assert.equal(reloaded.warehouseCount, 2);
    const persistedTianlong = reloaded.warehouseItems.find(i => i.id === storedWeaponId);
    assert.ok(persistedTianlong);
    assert.equal(persistedTianlong.stored, true);
    assert.equal(persistedTianlong.locked, true);
    assert.equal(persistedTianlong.detail.enhancementLevel, 5);
    assert.equal(persistedTianlong.weaponLuck, 4);

    // Withdraw back to backpack restores visibility and preserves all state
    assert.deepEqual(reloaded.withdrawFromWarehouse(storedWeaponId), { instanceId: storedWeaponId, warehouseCount: 1 });
    assert.throws(() => reloaded.withdrawFromWarehouse(storedWeaponId), /仓库中不存在该装备/);
    const withdrawn = reloaded.ownedItems.find(i => i.id === storedWeaponId);
    assert.ok(withdrawn);
    assert.equal(withdrawn.stored, undefined);
    assert.equal(withdrawn.locked, true);
    assert.equal(withdrawn.detail.enhancementLevel, 5);
    assert.equal(withdrawn.weaponLuck, 4);
    assert.equal(reloaded.pkDroppableItems.some(i => i.id === storedWeaponId), true);
}

// 2. Capacity limit (60 slots) & save validation invariants
{
    const addedIds = [];
    const f = fixture(s => {
        for (let n = 0; n < 61; n++) {
            addedIds.push(addInstance(s, starterRing).instanceId);
        }
    });
    const store = f.store;
    for (let n = 0; n < 60; n++) {
        store.depositToWarehouse(addedIds[n]);
    }
    assert.equal(store.warehouseCount, 60);
    assert.throws(() => store.depositToWarehouse(addedIds[60]), /仓库已满（60\/60）/);

    // Withdraw 1 frees a slot
    store.withdrawFromWarehouse(addedIds[0]);
    assert.equal(store.warehouseCount, 59);
    store.depositToWarehouse(addedIds[60]);
    assert.equal(store.warehouseCount, 60);

    // Tampered save with 61 stored items fails validateSave
    assert.throws(() => {
        const s = store.snapshot;
        s.instances.find(i => i.instanceId === addedIds[0]).stored = true;
        const badStorage = { getItem: () => JSON.stringify(s), setItem: () => {} };
        new EconomyStore(rawConfig, catalog, stones, badStorage, {}, ECONOMY_KEY);
    }, /经济存档无法读取/);

    // Tampered save with equipped item marked stored fails validateSave
    assert.throws(() => {
        const s = store.snapshot;
        const wornId = s.equipped.weapon;
        s.instances.find(i => i.instanceId === addedIds[1]).stored = undefined;
        delete s.instances.find(i => i.instanceId === addedIds[1]).stored;
        delete s.instances.find(i => i.instanceId === addedIds[1]).storedOrder;
        s.instances.find(i => i.instanceId === wornId).stored = true;
        const badStorage = { getItem: () => JSON.stringify(s), setItem: () => {} };
        new EconomyStore(rawConfig, catalog, stones, badStorage, {}, ECONOMY_KEY);
    }, /经济存档无法读取/);
}

// 3. Sort ordering + authoritative delta synchronization
{
    const wIntro = weaponByTier('入门');
    const wZuma = weaponByTier('祖玛');
    const wWangzhe = weaponByTier('王者');
    const wTianlong = weaponByTier('天龙');
    const ids = {};

    const serverFix = fixture(s => {
        ids.intro = addInstance(s, wIntro).instanceId;
        ids.zuma0 = addInstance(s, wZuma, { enhancement: 0 }).instanceId;
        ids.zuma5 = addInstance(s, wZuma, { enhancement: 5 }).instanceId;
        ids.wangzhe = addInstance(s, wWangzhe, { enhancement: 2, weaponLuck: 3 }).instanceId;
        ids.tianlong = addInstance(s, wTianlong, { enhancement: 1 }).instanceId;
    });
    const clientRawStart = serverFix.raw();
    const clientStorage = {
        raw: clientRawStart,
        getItem() { return this.raw; },
        setItem(_k, v) { this.raw = v; },
    };
    const clientStore = new EconomyStore(rawConfig, catalog, stones, clientStorage, {}, ECONOMY_KEY);
    const serverStore = serverFix.store;

    const applyViaDelta = fn => {
        const before = serverStore.snapshot;
        fn(serverStore);
        const after = serverStore.snapshot;
        const delta = buildEconomyDeltaPatch(before, after);
        assert.equal(clientStore.applyAuthoritativeDelta(delta), true);
    };

    // Deposit in unsorted order and sync via delta
    for (const id of [ids.intro, ids.zuma0, ids.wangzhe, ids.zuma5, ids.tianlong]) {
        applyViaDelta(s => s.depositToWarehouse(id));
    }
    assert.deepEqual(
        clientStore.warehouseItems.map(i => i.id),
        [ids.intro, ids.zuma0, ids.wangzhe, ids.zuma5, ids.tianlong]
    );

    // Sort warehouse on server and sync via delta
    applyViaDelta(s => s.sortWarehouse());
    const expectedOrder = [ids.tianlong, ids.wangzhe, ids.zuma5, ids.zuma0, ids.intro];
    assert.deepEqual(serverStore.warehouseItems.map(i => i.id), expectedOrder);
    assert.deepEqual(clientStore.warehouseItems.map(i => i.id), expectedOrder);

    // Withdraw via delta
    applyViaDelta(s => s.withdrawFromWarehouse(ids.wangzhe));
    assert.deepEqual(
        clientStore.warehouseItems.map(i => i.id),
        [ids.tianlong, ids.zuma5, ids.zuma0, ids.intro]
    );
    assert.equal(clientStore.ownedItems.some(i => i.id === ids.wangzhe), true);
}

console.log('warehouse-test.cjs: all assertions passed');
