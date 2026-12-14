const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.QA_URL || 'http://127.0.0.1:9400/';
const output = path.join(process.env.MOBILE_QA_OUTPUT || path.resolve(__dirname, '../reports/mobile-web-performance/after'), 'loading.json');
const ready = (page, map) => page.waitForFunction(id =>
    window.__demoReady && window.__project?.game.map.id === id, map, { timeout: 60000 });

async function run() {
    const browser = await chromium.launch({ channel: 'chrome', headless: true,
        args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });
    const report = { issues: [] };
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
        await page.addInitScript(() => performance.setResourceTimingBufferSize(16000));
        report.traffic = {};
        async function traffic(step) {
            report.traffic[step] = await page.evaluate(() => {
                const rows = performance.getEntries().filter(r =>
                    ['navigation', 'resource'].includes(r.entryType) && r.name.startsWith(location.origin));
                const measured = window.measuredResources ||= new Set();
                const delta = rows.filter(r => {
                    const key = r.entryType+' '+r.startTime+' '+r.name;
                    if (measured.has(key)) return false;
                    measured.add(key);
                    return r.transferSize > 0;
                });
                return { requests: delta.length, bodyBytes: delta.reduce((n,r)=>n+r.encodedBodySize,0),
                    transferBytes: delta.reduce((n,r)=>n+r.transferSize,0) };
            });
        }
        page.on('pageerror', error => report.issues.push(error.message));
        page.on('console', msg => { if (msg.type() === 'error') report.issues.push(msg.text()); });
        // Hold one real native dependency on a cold boot. No entry can accept input yet.
        let releaseFile, sawFile;
        const held = new Promise(resolve => { releaseFile = resolve; });
        const started = new Promise(resolve => { sawFile = resolve; });
        await page.route('**/*.ttf', async route => { sawFile(); await held; await route.continue(); });
        await page.goto(base);
        await Promise.race([started, page.waitForFunction(() => window.__demoReady).then(() => { throw Error('Entered before preloading fonts'); })]);
        assert.equal(await page.evaluate(() => !!window.__demoReady || !!window.__project), false);
        releaseFile();
        await ready(page, 'mengzhong');
        await page.unroute('**/*.ttf');
        report.release = page.url();
        await traffic('enterTown');
        const lateRequests = [];
        let inGame = true;
        page.on('request', request => { if (inGame && /^https?:/.test(request.url())) lateRequests.push(request.url()); });
        await page.context().setOffline(true);
        report.popups = await page.evaluate(async () => {
            const g = __project.game, ui = g.popups, map = g.worldMap;
            const saved = JSON.stringify(Object.entries(localStorage).sort());
            if (ui.state.page || ui.phase !== 'ready' || map.isOpen || g.pauseController.active)
                throw Error('Invalid startup UI state');
            const slots = [...g.equipmentItems, ...g.equipmentStore.recoveryStones];
            const initialIcons = Object.keys(ui.skin.icons).length;
            if (initialIcons >= slots.length || ui.bestiary) throw Error('Hidden catalogue was loaded on entry');
            for (const page of ['equipment', 'backpack', 'skills', 'character', 'shop']) {
                g.openNavigationPage(page);
                if (ui.state.page !== page || !ui.root.activeInHierarchy) throw Error('Late navigation page ' + page);
                ui.close();
            }
            // Exercise the normal binding path with the network still disconnected.
            const {Node, Sprite} = await System.import('cc');
            const cell = new Node(), icon = cell.addComponent(Sprite);
            for (const item of slots) {
                await new Promise((resolve,reject) => {
                    const timer=setTimeout(()=>reject(Error('Missing offline icon '+item.id)),5000);
                    ui.skin.itemIcons.bind(icon,item,frame=>{
                        clearTimeout(timer);
                        if(icon.spriteFrame!==frame||!frame.texture?.isValid)reject(Error('Invalid offline icon '+item.id));
                        else resolve();
                    });
                });
            }
            cell.destroy();
            if (!ui.detailAssets.font) throw Error('Missing detail font');
            for (const [id, panel] of [['membership','membershipUpgrade'],['strengthen','enhancementPanel'],
                ['recycle','recyclePanel'],['bloodstone','bloodstoneUpgrade']]) {
                if(id==='recycle')ui.open('recycle');else ui.openTownFunction(id);
                if (!ui[panel].root.activeInHierarchy) throw Error('Late town panel ' + id);
                ui.close();
            }
            if (!map.open()) throw Error('World map unavailable at startup');
            const previews = map.catalog.regions.filter(r => r.visible && r.id !== map.catalog.current);
            for (const region of previews) {
                map.select(region.id);
                if (map.selected !== region.id || !map.destination.currentPreview?.texture?.isValid)
                    throw Error('Missing destination ' + region.id);
                map.clearSelection();
            }
            map.close();
            if (map.isOpen || g.pauseController.active || saved !== JSON.stringify(Object.entries(localStorage).sort()))
                throw Error('Opening interfaces changed the save or pause state');
            return { pages:5, services:4, initialIcons, icons:slots.length, destinations:previews.length };
        });

        await traffic('worldMapAndPreview');
        report.equipped = await page.evaluate(async () => {
            const g = __project.game, e = g.economy, inventory = g.equipmentStore;
            const result = {};
            // Fund the shop swaps and the remaining training used to exercise cold skill art.
            const training = e.config.skills.filter(row => row.skillId === 'gongsha' && row.fromLevel >= e.level('gongsha'));
            e.transaction(save => {
                save.experienceMilli = 1_000_000 * 1000;
                save.gold = 100_000;
                for (const row of training) {
                    save.gold += row.gold;
                    save.yuanbao += row.yuanbao;
                }
            });
            for (const kind of ['weapon', 'outfit']) {
                const current = inventory.get(kind);
                const options = g.equipmentItems.filter(item => item.kind === kind && ['入门', '成长'].includes(item.tier) && item.equipId !== current.equipId);
                options.sort((a, b) => e.shopQuote(a.id).gold - e.shopQuote(b.id).gold);
                const chosen = options[0], instance = e.buyEquipment(chosen.id);
                if (g.appearanceLoaded(kind, chosen.equipId)) throw Error('Expected a cold appearance');
                const original = g.loadAppearance.bind(g);
                g.loadAppearance = async () => { throw Error('Simulated appearance failure'); };
                let failed = false;
                try { await inventory.equip(kind, instance); } catch { failed = true; }
                finally { g.loadAppearance = original; }
                if (!failed || e.equipped[kind] !== current.id) throw Error('Failed equipment committed');
                const late = inventory.equip(kind, instance);
                await inventory.equip(kind, current.id);
                if (await late || e.equipped[kind] !== current.id) throw Error('Stale equipment committed');
                await inventory.equip(kind, instance);
                if (e.equipped[kind] !== instance || g[kind + 'Id'] !== chosen.equipId) throw Error('Swap failed');
                // Visit a third distinct appearance to exercise eviction while the current one is still in use.
                const third = g.equipmentItems.find(item => item.kind === kind && item.requiredLevel <= e.characterLevel
                    && item.equipId !== current.equipId && item.equipId !== chosen.equipId);
                const thirdInstance = e.transaction(save => e.addInstance(save, third.id).instanceId);
                await inventory.equip(kind, thirdInstance);
                if (Object.keys(kind === 'weapon' ? g.weaponTextures : g.outfitSkeletons).length > 2)
                    throw Error('Appearance cache exceeded its bound for ' + kind + ': ' + Object.keys(kind === 'weapon' ? g.weaponTextures : g.outfitSkeletons).join(',') + ' owners=' + [...g.appearanceArt[kind].keys()] + ' test=' + g.testing);
                result[kind] = g[kind + 'Id'];
            }
            // A max-rank proc guarantees the first swing exercises cold skill art.
            while (e.level('gongsha') < e.config.skillLevelCap) e.upgradeSkill('gongsha');
            return result;
        });
        await traffic('changeEquipment');
        inGame = false;
        await page.context().setOffline(false);
        await page.reload();
        await ready(page, 'mengzhong');
        inGame = true;
        await page.context().setOffline(true);
        assert.deepEqual(await page.evaluate(() => {
            const g = __project.game;
            if (Object.keys(g.weaponTextures).length !== 1 || Object.keys(g.outfitSkeletons).length !== 1)
                throw Error('Reload fetched unequipped appearances');
            return { weapon: g.weaponId, outfit: g.outfitId };
        }), report.equipped);

        await traffic('reloadEquipped');
        report.travel = await page.evaluate(async () => {
            const g = __project.game, cc = await System.import('cc'), manager = cc.assetManager;
            const original = manager.loadBundle, before = g.economy.wallet.gold;
            const cost = { gold: 500, yuanbao: 0 };
            manager.loadBundle = function(name, callback) {
                if (name === 'map-square-forest') return queueMicrotask(() => callback(Error('Simulated missing map bundle')));
                return original.apply(this, arguments);
            };
            let failed = false;
            try { await g.switchMap('squareForest', cost); } catch { failed = true; }
            finally { manager.loadBundle = original; }
            if (!failed || g.map.id !== 'mengzhong' || g.pauseController.active || g.economy.wallet.gold !== before)
                throw Error('Failed map entry changed the game or charged a fee');
            await g.switchMap('squareForest', cost);
            return { before, cost: cost.gold };
        });
        await ready(page, 'squareForest');
        report.travel.after = await page.evaluate(() => __project.game.economy.wallet.gold);
        assert.equal(report.travel.after, report.travel.before - report.travel.cost);
        await traffic('enterForest');

        report.slowStreaming = await page.evaluate(async () => {
            const g = __project.game, s = g.sharedMapScene;
            g.paused = true;
            const tick = () => new Promise(ok => requestAnimationFrame(ok));
            while (s.pending) await tick();
            const original = s.scope.load.bind(s.scope);
            let unblock;
            const gate = new Promise(ok => { unblock = ok; });
            s.scope.load = async (...args) => { await gate; return original(...args); };
            g.battle.hero.x = g.map.width * .44;
            g.battle.hero.y = g.map.height * .44;
            g.updateWorld(10);
            if (!s.pending || !s.waitingForView) throw Error('Camera outran its loaded neighbourhood');
            const x = -g.world.position.x, y = -g.world.position.y, b = s.resident;
            if (x - s.halfWidth < b.left * 256 || x + s.halfWidth > (b.right + 1) * 256 ||
                y - s.halfHeight < b.bottom * 256 || y + s.halfHeight > (b.top + 1) * 256)
                throw Error('Camera revealed an unloaded tile');
            // Reverse direction before the first window finishes.
            g.battle.hero.x *= -1; g.battle.hero.y *= -1; g.updateWorld(10);
            s.scope.load = original; unblock();
            while (s.pending || s.wanted !== s.committed) await tick();
            g.updateWorld(0);
            if (s.waitingForView) throw Error('Camera failed to resume');
            return 'retained covered view, reversed direction, resumed';
        });
        await traffic('forestMovement');
        report.firstAttack = await page.evaluate(async () => {
            const g = __project.game, b = g.battle, enemy = b.units.find(u => u.id && u.hp > 0);
            b.hero.x = enemy.x - .7; b.hero.y = enemy.y; b.setInput(0, 0);
            g.updateWorld(10);
            while (g.sharedMapScene.pending) await new Promise(ok => requestAnimationFrame(ok));
            for (let step = 0; step < 600; step++) {
                b.step();
                const attack = b.events.find(e => e.type === 'attack' && e.unit === b.hero.id);
                g.consumeEvents();
                if (!attack) continue;
                if (!attack.gongshaEnabled || !g.gongshaFx.some(f => f.sprite.spriteFrame?.texture?.isValid))
                    throw Error('First learned-skill attack lacked its texture');
                return { skill: 'gongsha', ticks: step + 1 };
            }
            throw Error('Hero did not attack');
        });
        await traffic('firstSkillAttack');
        assert.deepEqual(lateRequests, [], 'Gameplay requested HTTP after startup');
        report.gameplayHttpRequests = lateRequests.length;
        inGame = false;
        await page.context().setOffline(false);
        await page.goto(new URL('?map=monsterShowcase&test=1', base).href);
        await ready(page, 'monsterShowcase');
        report.debugCatalog = await page.evaluate(() => {
            const g = __project.game;
            if (g.map.scene || g.battle.units.length < 2 || Object.keys(g.weaponTextures).length !== g.weapons.length ||
                Object.keys(g.outfitSkeletons).length !== g.outfits.length) throw Error('Incomplete debug catalogue');
            return { weapons: g.weapons.length, outfits: g.outfits.length };
        });
        await page.goto(new URL('?map=attributeTrial', base).href);
        await ready(page, 'attributeTrial');
        assert.equal(await page.evaluate(() => __project.game.battle.attributeProfile), 'classic');
        report.atlases = await page.evaluate(async () => {
            const {resources,sp} = await System.import('cc');
            const rigs = resources.getDirWithPath('spine',sp.SkeletonData);
            const result = [];
            for (const {path} of rigs) {
                const asset = await new Promise((resolve,reject)=>resources.load(path,sp.SkeletonData,
                    (error,value)=>error?reject(error):resolve(value)));
                asset.addRef();
                try {
                    const pages = [...asset.atlasText.matchAll(/^([^\r\n]+\.(?:png|webp))\r?\nsize:\s*(\d+)\s*,\s*(\d+)/gm)];
                    if (!pages.length || pages.length!==asset.textureNames.length || !asset.getRuntimeData()?.animations.length)
                        throw Error('Incomplete skeleton data '+path);
                    for (const [,name,w,h] of pages) {
                        const texture = asset.textures[asset.textureNames.indexOf(name)];
                        if (texture?.width!==Number(w) || texture.height!==Number(h) || !texture.getGFXTexture())
                            throw Error('Missing atlas page '+path+' / '+name);
                    }
                    result.push({path,pages:pages.map(p=>p[1])});
                } finally { asset.decRef(); }
            }
            return result;
        });
        assert(report.atlases.length>0);
        if (process.env.EXPECTED_ATLASES) assert.equal(report.atlases.length,Number(process.env.EXPECTED_ATLASES));
        assert.deepEqual(report.issues, []);
        report.status = 'pass';
        console.log(JSON.stringify(report));
    } catch (error) {
        report.failure = String(error);
        throw error;
    } finally {
        fs.mkdirSync(path.dirname(output), { recursive: true });
        fs.writeFileSync(output, JSON.stringify(report, null, 2));
        await browser.close();
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
