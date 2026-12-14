const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
if (!require.extensions['.ts']) {
    const ts = require('typescript');
    require.extensions['.ts'] = (mod,file) => mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{
        compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
    }).outputText,file);
}
const {
    PlayerSaveStorage, PlayerSaveError, PLAYER_SAVE_KEY: main,
    PLAYER_SAVE_BACKUP: backup, PLAYER_SAVE_BEFORE_UPGRADE: checkpoint,
} = require('../assets/scripts/PlayerSaveStorage.ts');
const { EconomyStore, ECONOMY_KEY } = require('../assets/scripts/EconomyStore.ts');
const { InventoryStore } = require('../assets/scripts/InventoryStore.ts');
const config = require('../assets/resources/data/economy-config.json');
const items = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const bagKey = 'project.inventory.v1';
const newEconomy = storage => new EconomyStore(config, items, stones, storage, {}, ECONOMY_KEY, () => 1700000000000);
const newBag = storage => new InventoryStore([{id: 'potion', name: '药水', kind: 'material'}], new Set(), bagKey, storage);
const openLaunchFormat = storage => new PlayerSaveStorage(storage, []);

function device(initial = []) {
    const data = new Map(initial);
    return {
        data, reads: [], denied: null,
        getItem(key) { this.reads.push(key); return data.get(key) ?? null; },
        setItem(key, value) {
            if (this.denied === key) throw new Error('Storage quota exceeded');
            data.set(key, value);
        },
    };
}

// Frozen at launch. Every later production reader must resume this progressed character.
{
    const launch = fs.readFileSync(path.join(__dirname,'fixtures/player-save-v1.json'),'utf8').trimEnd();
    const d = device([[main,launch],[backup,launch]]);
    const current = new PlayerSaveStorage(d);
    const e = newEconomy(current);
    const s = e.snapshot;
    assert.deepEqual(e.wallet, {gold:6566,yuanbao:31});
    const {cumulativeExperience,experienceRequired}=require('../assets/scripts/WarriorProgression.ts');
    // The launch save had 261/300 of level 3. Preserve that progress, not its old raw XP total.
    assert.deepEqual([e.characterLevel,e.totalExperience,e.vip,e.stone,e.level('gongsha'),e.pendingDefeat],
        [3,cumulativeExperience(3)+Math.floor(261*experienceRequired(3)/300),1,2,2,true]);
    assert.equal(s.instances.find(i=>i.instanceId===s.equipped.weapon).enhancement,1);
    assert.equal(s.instances.filter(i=>i.instanceId===s.equipped.outfit).length,1);
    assert.deepEqual(s.spawns, {'forest-spawn':{generation:1,availableAt:1700000008000},
        'temple-boss':{generation:1,availableAt:1700001800000}});
    assert.equal(newBag(current).count('potion'),4);
    assert.equal(JSON.parse(current.getItem('project.combat')).enabled.cisha,false);
    current.finishMigration();
    assert.deepEqual(newEconomy(new PlayerSaveStorage(d)).snapshot,s);
}

const historical = [
    [ECONOMY_KEY, '{truncated legacy'], [bagKey, '{"version":1,"quantities":{"potion":500}}'],
    ['project.qa.economy.v1', 'qa'], ['project.combat', '{"enabled":{"cisha":false}}'],
    ['project.equipment', '{"outfit":"test-outfit"}'],
    ['project.player.save', 'provisional funded player'], ['project.player.save.backup', 'provisional backup'],
];
const disk = device(historical);
const baseline = openLaunchFormat(disk);
const player = newEconomy(baseline);
assert.deepEqual(player.wallet, {gold: 0, yuanbao: 0});
assert.deepEqual([player.characterLevel,player.vip,player.stone,player.totalExperience], [1,0,1,0]);
const unlearned = {gongsha:0,cisha:0,liehuo:0,kaitian:0,zhuri:0};
assert.deepEqual(player.snapshot.skills,unlearned);
assert.deepEqual(newEconomy(openLaunchFormat(disk)).snapshot.skills,unlearned);
assert.throws(()=>player.upgradeSkill('gongsha'),/角色5级解锁/);
assert.throws(()=>player.upgradeSkill('cisha'),/角色20级解锁/);
assert.deepEqual(player.snapshot.skills,unlearned);
assert.deepEqual(player.snapshot.instances.map(i=>[i.catalogId,i.enhancement]),
    [['weapon-wood-sword-192-width2-20261028',0],['outfit-cloth-male-items-8x-20261030',0]]);
assert.equal(player.stoneItem.id,'recovery-stone-tier-01-20261104');
assert.throws(()=>player.upgradeStone(),/金币不足/);
assert.equal(newBag(baseline).count('potion'), 0);
const level20=require('../assets/scripts/WarriorProgression.ts').cumulativeExperience(20);
const killsToLearn=Math.ceil(level20/player.rewardPlan('womaForestTemple','womaLeader').reward.experience);
for(let i=0;i<killsToLearn;i++)assert.ok(player.claimKill('temple-boss-'+i, 0, 'womaForestTemple', 'womaLeader'));
assert.ok(player.characterLevel>=20);
player.upgradeStone();
player.enhance(player.equipped.weapon);
assert.ok(player.claimKill('forest-spawn', 0, 'squareForest', 'deer'));
const diamondsBeforeMembership = player.wallet.yuanbao;
player.upgradeMembership();
assert.equal(diamondsBeforeMembership - player.wallet.yuanbao, 12);
assert.equal(player.upgradeSkill('cisha'),1);
assert.deepEqual(player.snapshot.skills,{...unlearned,cisha:1});
assert.equal(player.vip, 1);
assert.ok(player.characterLevel > 1);
player.recordDefeat();
assert.ok(newBag(baseline).add('potion', 4));
const combat = '{"enabled":{"cisha":false}}';
baseline.setItem('project.combat', combat);
baseline.finishMigration();
assert.ok(historical.every(([k,v]) => !disk.reads.includes(k) && disk.data.get(k) === v));
const original = disk.data.get(main);
const playerState = player.snapshot;
assert.equal(disk.data.get(backup), original);
assert.equal(JSON.parse(original).version, 1);
assert.deepEqual(newEconomy(openLaunchFormat(disk)).snapshot, playerState);

for (const missingOrBroken of [null, original.slice(0,-3)]) {
    const restore = device(disk.data);
    if (missingOrBroken === null) restore.data.delete(main);
    else restore.data.set(main, missingOrBroken);
    const loaded = openLaunchFormat(restore);
    assert.deepEqual(newEconomy(loaded).snapshot, playerState);
    assert.equal(newBag(loaded).count('potion'), 4);
    assert.equal(restore.data.get(main), original);
    assert.equal(restore.data.get(backup), original);
}
{
    const damaged = device([[main, 'broken'], [backup, 'also broken']]);
    const before = [...damaged.data];
    assert.throws(() => openLaunchFormat(damaged), PlayerSaveError);
    assert.deepEqual([...damaged.data], before);
}
{
    const d = device(disk.data);
    const ledger = newEconomy(openLaunchFormat(d));
    d.denied = main;
    assert.throws(() => ledger.spendTravelGold(1), /写入失败/);
    assert.deepEqual(ledger.snapshot, playerState);
    assert.equal(d.data.get(main), original);
    d.denied = backup;
    ledger.spendTravelGold(1);
    assert.equal(d.data.get(backup), original);
    const latest = d.data.get(main);
    assert.notEqual(latest, original);
    d.denied = null;
    assert.deepEqual(newEconomy(openLaunchFormat(d)).snapshot, ledger.snapshot);
    assert.equal(d.data.get(backup), latest);
}
const migrations = [
    records => ({...records, 'settings.audio': '{"level":4}'}),
    records => {
        const { ['settings.audio']: oldAudio, ...other } = records;
        return {...other, 'settings.volume': String(JSON.parse(oldAudio).level * 25)};
    },
];
for (const failed of [
    [() => { throw new Error('invalid source'); }],
    [() => ({bad: 9})],
]) {
    const d = device(disk.data);
    assert.throws(() => new PlayerSaveStorage(d, failed), PlayerSaveError);
    assert.deepEqual([...d.data], [...disk.data]);
}
for (const [key, read] of [[ECONOMY_KEY, newEconomy], [bagKey, newBag]]) {
    for (const convert of [records => ({...records, [key]: '{}'}), records => {
        const { [key]: omitted, ...remaining } = records;
        return remaining;
    }]) {
        const d = device(disk.data);
        const invalid = new PlayerSaveStorage(d, [convert]);
        assert.throws(() => read(invalid), PlayerSaveError);
        assert.deepEqual([...d.data], [...disk.data]);
    }
}
{
    const d = device();
    openLaunchFormat(d).setItem('project.combat',combat);
    const before = [...d.data];
    assert.throws(() => newEconomy(openLaunchFormat(d)), /角色进度缺失/);
    assert.deepEqual([...d.data],before);
}
for (const denied of [main, checkpoint]) {
    const d = device(disk.data);
    const staged = new PlayerSaveStorage(d, migrations);
    d.denied = denied;
    assert.throws(() => staged.finishMigration(), PlayerSaveError);
    assert.equal(d.data.get(main), original);
    assert.equal(d.data.get(backup), original);
    d.denied = null;
    staged.finishMigration();
    assert.equal(d.data.get(checkpoint), original);
    assert.equal(JSON.parse(d.data.get(main)).version, 3);
}
{
    const d = device(disk.data);
    const oldTab = openLaunchFormat(d);
    const update = new PlayerSaveStorage(d, migrations);
    assert.equal(update.getItem('settings.volume'), '100');
    assert.equal(update.getItem('settings.audio'), null);
    assert.equal(update.getItem('project.combat'), combat);
    assert.deepEqual(newEconomy(update).snapshot, playerState);
    assert.equal(newBag(update).count('potion'), 4);
    update.setItem('settings.vibration', 'true');
    assert.deepEqual([...d.data], [...disk.data]);
    update.finishMigration();
    const latest = d.data.get(main);
    assert.equal(JSON.parse(latest).version, 3);
    assert.equal(d.data.get(checkpoint), original);
    assert.equal(d.data.get(backup), latest);
    assert.throws(() => oldTab.setItem('settings.volume', '0'), PlayerSaveError);
    assert.throws(() => openLaunchFormat(d), /较新/);
    assert.equal(d.data.get(main), latest);
    const neverRerun = () => { throw new Error('migration repeated'); };
    assert.deepEqual(newEconomy(new PlayerSaveStorage(d, [neverRerun, neverRerun])).snapshot, playerState);
    assert.equal(d.data.get(main), latest);
    d.data.set(main, original);
    assert.throws(() => openLaunchFormat(d), /较新/);
    assert.equal(d.data.get(backup), latest);
    new PlayerSaveStorage(d, migrations);
    assert.equal(d.data.get(main), latest);
    d.data.set(main, 'broken'); d.data.set(backup, 'broken');
    const fromCheckpoint = new PlayerSaveStorage(d, migrations);
    assert.deepEqual(newEconomy(fromCheckpoint).snapshot, playerState);
    fromCheckpoint.finishMigration();
    assert.equal(d.data.get(main), d.data.get(backup));
    assert.equal(d.data.get(checkpoint), original);
}
console.log('PASS: public save baseline, business records, checked migrations, interrupted writes, recovery and old-client protection');
