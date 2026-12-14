const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

require.extensions['.ts'] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, file);
const load = Module._load;
let OnlineSaveSession;
try {
    // Only the announcement renderer imports Cocos. This test exercises the real session and store.
    Module._load = function(id, ...args) { return id === 'cc' ? {} : load.call(this, id, ...args); };
    ({ OnlineSaveSession } = require('../assets/scripts/OnlineSaveSession.ts'));
} finally { Module._load = load; }
const { EconomyStore, buildEconomyDeltaPatch } = require('../assets/scripts/EconomyStore.ts');
const config = require('../assets/resources/data/economy-config.json');
const gear = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const records = new Map();
const storage = { getItem: k => records.get(k) ?? null, setItem: (k, v) => records.set(k, v) };
const economy = new EconomyStore(config, gear, stones, storage);
const session = new OnlineSaveSession({ browser: storage, validate() {} });
session.store = storage;
session.setEconomySyncHandler(s => economy.applyAuthoritativeSnapshot(s));
session.setEconomyDeltaHandler(d => economy.applyAuthoritativeDelta(d));
const before = economy.snapshot;
economy.grantVerifiedGiftReward('order-test', { gold: 100, yuanbao: 8 });
const after = economy.snapshot;
const delta = buildEconomyDeltaPatch(before, after);
economy.applyAuthoritativeSnapshot(before);
session.applyAuthoritativeEconomyDelta(delta, 12);
session.applyAuthoritativeEconomy(before, 11);
assert.deepEqual(economy.snapshot, after);

session.applyAuthoritativeEconomy(after, 13, { mapId: 'squareForest', posX: 6, posY: 7 });
session.applyAuthoritativeEconomy(before, 11, { mapId: 'mengzhong', posX: 0, posY: 0 });
assert.deepEqual([session.savedMapId, session.savedPosX, session.savedPosY], ['squareForest', 6, 7]);
// Preference-only ACK is newer than the next asset-bearing message.
session.saveRevision = 16;
const newer = { ...after, revision: after.revision + 1, gold: after.gold + 10 };
session.applyAuthoritativeEconomy(newer, 15);
assert.equal(economy.snapshot.gold, newer.gold);
session.applyAuthoritativeEconomyDelta(delta, 12);
assert.equal(economy.snapshot.gold, newer.gold);
const skipped = { ...newer, revision: newer.revision + 2, gold: newer.gold + 17 };
session.applyAuthoritativeEconomyDelta({ ...delta, baseRevision: newer.revision + 1, revision: skipped.revision }, 17);
assert.equal(economy.snapshot.gold, newer.gold);
session.applyAuthoritativeEconomy(skipped, 17);
assert.equal(economy.snapshot.gold, skipped.gold);
console.log('PASS stale snapshots and deltas, map rollback, preference ACK and gap recovery');

async function checkDeferredPreferenceSave(action, rejected) {
    const travel = new OnlineSaveSession({browser:storage, validate() {}});
    const combatRecord = JSON.stringify({autoBattle:true});
    travel.store = {currentRaw:'updated save', getItem:() => combatRecord};
    travel.active = true;
    travel.savedMapId = 'squareForest';
    travel.syncedRaw = 'previous save';
    travel.isBrowserOnline = () => true;
    const uploads = [];
    travel.pushViaHttp = async payload => { uploads.push(payload); return {saveRevision:3}; };
    travel.sendActionViaHttp = async () => {
        if (rejected) throw new Error('麻痹中，无法回城');
        return {mapId:'mengzhong', saveRevision:2, result:{}};
    };
    try {
        travel.onLocalStoreMutated();
        const response = travel.executeRoleAction(action, {targetMapId:'mengzhong'});
        if (rejected) await assert.rejects(response, /麻痹中，无法回城/);
        else await response;
        await new Promise(resolve => setTimeout(resolve, 10));
        assert.deepEqual(uploads.map(p => [p.mapId, p.combatRecord]),
            [[rejected ? 'squareForest' : 'mengzhong', combatRecord]]);
        assert.equal(travel.syncedRaw, travel.store.currentRaw);
    } finally {
        clearTimeout(travel.throttleTimer);
        clearTimeout(travel.warnTimer);
    }
}
Promise.all(['travel', 'finish_town_recovery'].flatMap(action =>
    [true, false].map(rejected => checkDeferredPreferenceSave(action, rejected))
)).then(() => console.log('PASS queued combat preferences uploaded after accepted and rejected town actions'))
    .catch(error => { console.error(error); process.exitCode = 1; });
