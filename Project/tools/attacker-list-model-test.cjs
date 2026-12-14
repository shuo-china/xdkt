const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ts = require('typescript');

const modelPath = path.resolve(__dirname, '../assets/scripts/AttackerListModel.ts');
const source = fs.readFileSync(modelPath, 'utf8');
const transpiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const mod = { exports: {} };
const fn = vm.runInThisContext(`(function(module, exports){ ${transpiled}\n})`);
fn(mod, mod.exports);
const { AttackerListModel, MAX_ATTACKER_ENTRIES, ATTACKER_EXPIRE_MS } = mod.exports;

assert.strictEqual(MAX_ATTACKER_ENTRIES, 3, 'max attacker entries must be 3');
assert.strictEqual(ATTACKER_EXPIRE_MS, 10_000, 'attacker expiry must be 10s');

const model = new AttackerListModel();
assert.strictEqual(model.entries.length, 0);

// 1. Add 3 attackers in order -> most recent must be at index 0
for (let i = 1; i <= 3; i++) {
    model.recordAttack({ userId: i, nickname: `玩家${i}`, level: 30 + i, hp: 80, maxHp: 100 }, i * 1000);
}
assert.deepStrictEqual(
    model.entries.map(e => e.userId),
    [3, 2, 1],
    'most recent attacker must appear on top'
);

// 2. Existing attacker hits again -> promoted to index 0, no duplicates
model.recordAttack({ userId: 2, nickname: '玩家2', level: 32, hp: 65, maxHp: 100 }, 4000);
assert.deepStrictEqual(
    model.entries.map(e => e.userId),
    [2, 3, 1],
    're-attacking player must be promoted to top without duplication'
);
assert.strictEqual(model.entries[0].hp, 65);

// 3. 4th distinct attacker hits -> evicts oldest (userId 1)
model.recordAttack({ userId: 4, nickname: '一二三四五六', level: 48, hp: 90, maxHp: 120 }, 5000);
assert.deepStrictEqual(
    model.entries.map(e => e.userId),
    [4, 2, 3],
    '4th attacker must evict the oldest bottom entry'
);
assert.strictEqual(model.entries.length, 3);
assert.strictEqual(model.has(1), false);

// 4. Sync HP & level updates in-place without changing order
model.syncPlayer(2, { hp: 30, maxHp: 100, level: 36 });
assert.deepStrictEqual(model.entries.map(e => e.userId), [4, 2, 3]);
assert.strictEqual(model.entries[1].hp, 30);
assert.strictEqual(model.entries[1].level, 36);

// 5. Death or hp<=0 removes player
model.syncPlayer(3, { hp: 0, maxHp: 100 });
assert.deepStrictEqual(model.entries.map(e => e.userId), [4, 2]);
model.syncPlayer(2, { dead: true });
assert.deepStrictEqual(model.entries.map(e => e.userId), [4]);

// 6. Leave removes player
model.recordAttack({ userId: 5, nickname: '玩家5', level: 35, hp: 100, maxHp: 100 }, 6000);
assert.deepStrictEqual(model.entries.map(e => e.userId), [5, 4]);
model.removePlayer(4);
assert.deepStrictEqual(model.entries.map(e => e.userId), [5]);

// 7. 10s timeout removes unlocked attackers while keeping locked target alive
model.recordAttack({ userId: 10, nickname: 'A', level: 40, hp: 100, maxHp: 100 }, 10_000);
model.recordAttack({ userId: 11, nickname: 'B', level: 41, hp: 100, maxHp: 100 }, 12_000);
// At t=19999, userId 10 is 9999ms old -> still alive; 6 & 5 (7000/5000ms) expire
model.pruneExpired(19_999, null);
assert.deepStrictEqual(model.entries.map(e => e.userId), [11, 10]);
// At t=20000, userId 10 reaches 10000ms -> kept alive if locked
model.pruneExpired(20_000, 10);
assert.deepStrictEqual(model.entries.map(e => e.userId), [11, 10], 'locked target must not expire');
// At t=22000, userId 11 reaches 10000ms and is unlocked -> pruned, while locked 10 stays
model.pruneExpired(22_000, 10);
assert.deepStrictEqual(model.entries.map(e => e.userId), [10], 'unlocked expired target pruned, locked target kept');
// Once 10 is unlocked -> pruned immediately
model.pruneExpired(22_001, null);
assert.strictEqual(model.entries.length, 0, 'previously expired target pruned once unlocked');

// 8. Clear resets queue
model.recordAttack({ userId: 12, nickname: 'C', level: 42, hp: 100, maxHp: 100 }, 30_000);
model.clear();
assert.strictEqual(model.entries.length, 0);

console.log('attacker-list-model-test PASS');
