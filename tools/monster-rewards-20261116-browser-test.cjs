const fs = require('node:fs');
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const ts = require('typescript');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020},
}).outputText, f);

const {monsterTemplateForMap} = require('../assets/scripts/MonsterTemplates.ts');
const {createMonsterLoot} = require('../assets/scripts/MonsterLootTables.ts');
const {getSpawnRule, applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const catalog = require('../assets/resources/data/map-catalog.json');
const bag = require('../assets/resources/data/backpack-catalog.json').items;
const config = require('../assets/resources/data/economy-config.json');
const loot = createMonsterLoot(bag);
const fields = catalog.maps.filter(map => map.mode === 'field' && map.enabled !== false);

function sourceRows(definition) {
    const source = require('../assets/resources/' + definition.resource + '.json');
    const map = approvedDisplayMap(applyConfiguredMonsterSpawns(source));
    return Object.entries(map).filter(([key, entries]) => key.endsWith('Spawns') && entries.length).map(([key, entries]) => {
        const id = key.slice(0, -'Spawns'.length);
        const template = monsterTemplateForMap(map.id, id);
        const row = template.reward, drop = loot.tables[row.lootTableId];
        const topGroup = Object.keys(drop.weights).at(-1);
        const pool = Object.keys(drop.weights).flatMap(group => loot.groups[group]).filter(id => config.recycle.some(r => r.itemId === id && r.randomDropEligible));
        const items = loot.groups[topGroup].filter(id => config.recycle.some(r => r.itemId === id && r.randomDropEligible));
        const item = id === 'magicDragonLord' ? bag.find(i => i.name === '天龙圣剑').id : items.at(-1);
        assert(items.includes(item), id);
        const winners = [pool.find(id => id !== item), item].sort((a,b)=>pool.indexOf(a)-pool.indexOf(b));
        if(drop.lowerBand)winners.push(loot.groups[drop.lowerBand.group].find(id => config.recycle.some(r => r.itemId === id && r.randomDropEligible)));
        return {
            id, count: entries.length, hp: template.hp, attack: template.attackRange,
            interval: template.attackIntervalMs, respawn: getSpawnRule(map.id, id).respawn.delayMs,
            boss: template.category === 'boss', reward: row, chance: drop.chanceBps, weights: drop.weights,
            lowerBand: drop.lowerBand??null, pool, winners,
        };
    }).sort((a, b) => a.id.localeCompare(b.id));
}

function account() {
    const e = window.__project.game.economy;
    return {wallet: e.wallet, xp: e.totalExperience, instances: e.snapshot.instances, spawns: e.snapshot.spawns};
}

function killAndInspect(rows) {
    const game = window.__project.game, b = game.battle, e = game.economy;
    game.enabled = false;
    game.pauseController.set('qa', true);
    const enemies = b.units.filter(unit => unit.kind !== 'hero');
    const keys = new Set(enemies.map(u => u.economyKey));
    if (keys.size !== enemies.length || keys.has(undefined)) throw Error('Missing or duplicate spawn identity');
    const results = rows.map(row => {
        const units = enemies.filter(u => u.kind === row.id);
        if (!units.length) throw Error('Missing ' + row.id);
        const {id, count, hp, attack, interval, respawn, boss, reward, chance, weights, lowerBand} = row;
        const expected = {id, count, hp, attack, interval, respawn, boss, reward, chance, weights, lowerBand};
        for (const u of units) {
            const plan = e.rewardPlan(game.map.id, u.kind, u.economyKey);
            const actual = {id: u.kind, count: units.length, hp: u.maxHp, attack: u.attackRange,
                interval: u.skill.delayTime + u.skill.reloadTime, respawn: plan.respawnMs, boss: plan.isBoss,
                reward: plan.reward, chance: plan.drop.chanceBps, weights: plan.drop.weights, lowerBand: plan.drop.lowerBand??null};
            if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(u.economyKey + ' ' + JSON.stringify(actual));
        }
        const target = units.find(u => u.hp > 0), key = target.economyKey, generation = target.economyGeneration;
        // Force two original hits and a supplemental hit when the monster has a lower band.
        const rolls = boss ? [0, 0] : [0, 0, 0];
        rolls.push(...row.pool.map(id => row.winners.includes(id) ? 0 : .999999));
        if(lowerBand)rolls.push(0);
        const random = e.random;
        e.random = (_state, stream) => {
            if (stream) return .999999;
            if (!rolls.length) throw Error('Unexpected reward roll for ' + id);
            return rolls.shift();
        };
        try {
            b.events.length = 0;
            const lethalAttack = target.maxHp + (target.defenseRange?.[1] ?? 0);
            b.applyHit({...b.hero, attrs: {...b.hero.attrs, 3: lethalAttack}}, target, {dmg: 10000});
            const receipt = b.events.find(v => v.type === 'death' && v.unit === target.id)?.reward;
            if (!receipt || rolls.length || e.claimKill(key, generation, game.map.id, id) !== null) {
                throw Error('Kill settlement failed for ' + key + ' ' + b.economyError);
            }
            game.consumeEvents();
            const effects = game.equipmentDrops;
            effects.update(.6,false,false);
            const landed = effects.active.slice(-row.winners.length);
            if (landed.length !== row.winners.length || landed.some((d,i) => d.item.id !== receipt.items[i] ||
                !d.root.activeInHierarchy || Math.abs(d.root.position.x-d.end.x)>.001) ||
                Math.abs(landed[0].end.x-landed[1].end.x)<1) throw Error('Overlapping or missing drops for '+id);
            effects.update(2,false,false);
            const pickups=effects.pickups.slice(-row.winners.length).map(p=>p.id);
            if(JSON.stringify(pickups)!==JSON.stringify(receipt.items))throw Error('Pickup mismatch for '+id);
            return {...expected, key, generation, receipt};
        } finally { e.random = random; }
    });
    return {population: enemies.length, rows: results};
}

async function ready(page, id) {
    await page.waitForFunction(map => window.__demoReady && window.__project?.game?.map?.id === map, id, {timeout: 90000});
    await page.evaluate(() => {
        window.__project.game.enabled = false;
        window.__project.game.pauseController.set('qa', true);
    });
}

async function main() {
    const browser = await chromium.launch({channel: 'chrome', headless: true});
    let entry = new URL(process.argv[2] || 'http://127.0.0.1:9400/');
    const report = {release: null, maps: [], errors: [], warnings: []};
    try {
        for (const map of fields) {
            const rows = sourceRows(map);
            const context = await browser.newContext({viewport: {width: 390, height: 844}});
            try {
                const page = await context.newPage();
                page.on('pageerror', error => report.errors.push(error.message));
                page.on('console', msg => {
                    if (msg.type() === 'error') report.errors.push(msg.text());
                    if (msg.type() === 'warning') report.warnings.push(msg.text());
                });
                const url = new URL(entry);
                url.searchParams.set('map', map.id);
                const response = await page.goto(url.href, {waitUntil: 'domcontentloaded'});
                assert(response?.ok(), map.id + ' entry returned ' + response?.status());
                await ready(page, map.id);
                entry = new URL('.', page.url());
                const version = entry.pathname.match(/\/v\/([^/]+)/)?.[1] || null;
                if (report.maps.length) assert.equal(version, report.release, 'release changed during verification');
                report.release = version;
                await page.evaluate(() => window.__project.game.equipmentDrops.prepareDropArt());
                const before = await page.evaluate(account);
                const result = await page.evaluate(killAndInspect, rows);
                assert.equal(result.population, rows.reduce((sum, row) => sum + row.count, 0), map.id);
                const after = await page.evaluate(account);
                let gold = 0, diamonds = 0, xp = 0;
                for (const [index, actual] of result.rows.entries()) {
                    const row = rows[index];
                    assert.deepEqual(actual.receipt, {gold: row.reward.goldMin, yuanbao: row.reward.yuanbaoMin,
                        items: row.winners, experience: row.reward.experience, boss: row.boss, respawnMs: row.respawn,
                        eventId: actual.key + ':' + actual.generation}, row.id);
                    gold += actual.receipt.gold;
                    diamonds += actual.receipt.yuanbao;
                    xp += actual.receipt.experience;
                }
                assert.deepEqual(after.wallet, {gold: before.wallet.gold + gold, yuanbao: before.wallet.yuanbao + diamonds});
                assert.equal(after.xp - before.xp, xp);
                assert.deepEqual(after.instances.slice(before.instances.length).map(i=>i.catalogId), result.rows.flatMap(r=>r.receipt.items));
                await page.reload({waitUntil: 'domcontentloaded'});
                await ready(page, map.id);
                assert.deepEqual(await page.evaluate(account), after, map.id + ' persisted wallet, equipment, XP and timers');
                const bossKey = result.rows.find(r => r.boss).key;
                assert.equal(await page.evaluate(key => window.__project.game.battle.units.find(u => u.economyKey === key).hp, bossKey), 0);
                report.maps.push({id: map.id, name: map.name, ...result, persisted: true});
                console.log('PASS', map.name, result.population, 'spawns,', rows.length, 'kills, payouts and reload');
            } finally { await context.close(); }
        }
        assert.deepEqual(report.errors, []);
        if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(report, null, 2));
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
