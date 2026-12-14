const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
}).outputText, file);
const {EconomyStore} = require('../assets/scripts/EconomyStore.ts');
const {cumulativeExperience} = require('../assets/scripts/WarriorProgression.ts');
const {SKILL_LIST_PREVIEW} = require('../assets/scripts/SkillListPreview.ts');
const config = require('../assets/resources/data/economy-config.json');
const catalog = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;

const learningPrices = [["gongsha", 5, 50, 0], ["cisha", 20, 800, 8], ["liehuo", 35, 5000, 50], ["kaitian", 48, 20000, 200], ["zhuri", 60, 40000, 400]];
const upgradePrices = {"gongsha": [[50, 0], [100, 0], [200, 2], [400, 4]], "cisha": [[800, 8], [1600, 16], [3200, 32], [6400, 64]], "liehuo": [[5000, 50], [10000, 100], [20000, 200], [40000, 400]], "kaitian": [[20000, 200], [40000, 400], [80000, 800], [160000, 1600]], "zhuri": [[40000, 400], [80000, 800], [160000, 1600], [320000, 3200]]};
assert.deepEqual(SKILL_LIST_PREVIEW.map(skill => skill.id), learningPrices.map(([id]) => id));
for (const preview of SKILL_LIST_PREVIEW) {
    const next = config.skills.find(row => row.skillId === preview.id && row.fromLevel === preview.level);
    assert.deepEqual([preview.gold, preview.books], [next?.gold, next?.yuanbao], preview.name);
    if (preview.unlockLevel) assert.equal(preview.unlockLevel, next.requiredCharacterLevel);
}
for (const [id, characterLevel, learningGold, learningDiamonds] of learningPrices) {
    let raw = null;
    const storage = {getItem: () => raw, setItem: (_, value) => { raw = value; }};
    const reopen = () => new EconomyStore(config, catalog, stones, storage);
    let store = reopen();
    store.transaction(save => { save.experienceMilli = cumulativeExperience(characterLevel) * 1000; });
    const first = store.nextSkill(id);
    assert.deepEqual([first.requiredCharacterLevel, first.gold, first.yuanbao], [characterLevel, learningGold, learningDiamonds], id);

    for (let level = 0; level < config.skillLevelCap; level++) {
        const {fromLevel, gold, yuanbao} = store.nextSkill(id);
        assert.equal(fromLevel, level);
        assert.deepEqual([gold, yuanbao], upgradePrices[id][level], id);
        const shortfalls = [[{gold: gold - 1, yuanbao}, /金币不足/]];
        if (yuanbao > 0) shortfalls.push([{gold, yuanbao: yuanbao - 1}, /钻石不足/]);
        for (const [balance, reason] of shortfalls) {
            store.transaction(save => Object.assign(save, balance));
            const before = store.snapshot, saved = raw;
            assert.throws(() => store.upgradeSkill(id, level), reason);
            assert.deepEqual(store.snapshot, before);
            assert.equal(raw, saved);
        }
        store.transaction(save => Object.assign(save, {gold, yuanbao}));
        assert.equal(store.upgradeSkill(id, level), level + 1);
        assert.deepEqual(store.wallet, {gold: 0, yuanbao: 0});
        const after = store.snapshot;
        store = reopen();
        assert.deepEqual(store.snapshot, after);
    }
    assert.equal(store.nextSkill(id), null);
    if (id === 'cisha') assert.equal(store.level('gongsha'), 0);
}
let legacyRaw = null;
const legacyStore = new EconomyStore(config, catalog, stones, {getItem: () => legacyRaw, setItem: (_, value) => { legacyRaw = value; }});
legacyStore.transaction(save => { save.skills.cisha = 1; save.gold = 36000; save.yuanbao = 25; });
assert.equal(legacyStore.level('gongsha'), 0);
assert.equal(legacyStore.upgradeSkill('cisha'), 2);
console.log('PASS all 20 skill prices, single-currency shortfalls, exact payments and persisted ranks');
