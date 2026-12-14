const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.QA_URL || 'http://127.0.0.1:9400/';
const output = process.env.MOBILE_QA_OUTPUT;
const baseline = process.argv.includes('--baseline');
const townUuid = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/resources/data/maps/mengzhong.json.meta'), 'utf8')).uuid;

async function ready(page, map) {
    await page.waitForFunction(id => window.__demoReady && window.__project?.game.map.id === id &&
        window.__project.game.economyReady && document.querySelector('#taptap-startup').hidden,
    map, { timeout: 90000 });
}

async function tapNode(page, name) {
    const point = await page.evaluate(name => {
        const g = window.__project.game;
        const node = g.hud.getComponentsInChildren('cc.UITransform').find(t => t.node.name === name && t.node.activeInHierarchy);
        if (!node) throw Error('Missing ' + name);
        const {x, y} = node.getBoundingBoxToWorld().center;
        const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x, y, z: 0});
        const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
        return [rect.left + screen.x * rect.width / canvas.width, rect.top + (1 - screen.y / canvas.height) * rect.height];
    }, name);
    await page.touchscreen.tap(...point);
}

async function check(browser, defeated) {
    const context = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, deviceScaleFactor: 2});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        await page.addInitScript(uuid => {
            const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
            const blocked = new WeakSet();
            window.townProbe = { attempts: 0, document: Math.random() };
            XMLHttpRequest.prototype.open = function(method, url, ...args) {
                if (String(url).startsWith('blob:') && String(url).includes(uuid)) blocked.add(this);
                return open.call(this, method, url, ...args);
            };
            XMLHttpRequest.prototype.send = function(...args) {
                if (blocked.has(this)) { window.townProbe.attempts++; return; }
                return send.apply(this, args);
            };
        }, townUuid);
        await page.goto(new URL('?map=squareForest', base).href);
        await ready(page, 'squareForest');
        const before = await page.evaluate(defeated => {
            const g = window.__project.game, e = g.economy;
            e.transaction(s => { s.gold = 12345; s.yuanbao = 67; });
            if (defeated) {
                g.battle.hero.hp = 0;
                g.battle.result = 'defeat';
                g.showDeathRecovery();
                if (!e.pendingDefeat) throw Error('Missing defeat marker');
            }
            const save = e.snapshot;
            delete save.pendingDefeat;
            if (defeated) save.revision++; // The town commits exactly one recovery transaction.
            return { save, document: townProbe.document };
        }, defeated);
        await context.setOffline(true);
        await tapNode(page, defeated ? 'DeathReturnToTown' : 'ReturnToTown');
        if (baseline) {
            await page.waitForFunction(() => townProbe.attempts > 0);
            await page.waitForTimeout(1800);
            const state = await page.evaluate(() => ({
                text: document.querySelector('.loading-status').textContent,
                percent: document.querySelector('progress').value, map: __project.game.map.id,
                attempts: townProbe.attempts, paused: __project.game.pauseController.active,
            }));
            assert.deepEqual(state, {text:'正在准备传送…', percent:0, map:'squareForest', attempts:1, paused:true});
            return state;
        }
        await ready(page, 'mengzhong');
        const after = await page.evaluate(() => {
            const g = __project.game;
            return {save:g.economy.snapshot, document:townProbe.document, attempts:townProbe.attempts,
                alive:g.battle.hero.hp > 0, playable:!g.pauseController.inputBlocked && !g.paused};
        });
        assert.deepEqual(after, {...before, attempts:0, alive:true, playable:true});
        assert.deepEqual(errors, []);
        await context.setOffline(false);
        await page.reload();
        await ready(page, 'mengzhong');
        assert.deepEqual(await page.evaluate(() => __project.game.economy.snapshot), before.save);
        return {offlineReturn:true, blockedTransportUnused:true, sameDocument:true, savedProgressVerified:true};
    } finally {
        await context.close();
    }
}

async function checkMissingCallbacks(browser) {
    const context = await browser.newContext({viewport:{width:390,height:844}, hasTouch:true});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
        // An embedded player can have neither persistent storage nor writable browser history.
        // Recovery must stay in this document, where its live save still exists.
        await page.addInitScript(() => {
            const deny = () => { throw new DOMException('Unavailable', 'SecurityError'); };
            Object.defineProperty(window, 'localStorage', {get:deny});
            Object.defineProperty(window, 'sessionStorage', {get:deny});
            history.replaceState = deny;
        });
        await page.goto(new URL('?map=squareForest', base).href);
        await ready(page, 'squareForest');
        const expected = await page.evaluate(async () => {
            const cc = await System.import('cc'), game = __project.game;
            game.economy.transaction(s => { s.gold = 8321; s.yuanbao = 54; });
            game.battle.hero.hp = 0;
            game.battle.result = 'defeat';
            game.showDeathRecovery();
            const original = cc.resources.load;
            const probe = window.callbackProbe = {calls:0, late:[], game};
            cc.resources.load = function(resource, ...args) {
                if (resource === 'data/maps/mengzhong' && ++probe.calls <= 3) {
                    const done = args[args.length - 1];
                    probe.late.push(() => new Promise((resolve, reject) => {
                        original.call(this, resource, ...args.slice(0, -1), (error, asset) => {
                            done(error, asset);
                            if (error) reject(error); else resolve();
                        });
                    }));
                    return;
                }
                return original.call(this, resource, ...args);
            };
            const snapshot = game.economy.snapshot;
            delete snapshot.pendingDefeat;
            snapshot.revision++;
            return snapshot;
        });
        await tapNode(page, 'DeathReturnToTown');
        await page.waitForFunction(() => callbackProbe.calls === 2 &&
            document.querySelector('.loading-status').textContent === '正在重试回城…', null, {timeout:30000});
        await page.waitForFunction(() => callbackProbe.calls === 2 && document.querySelector('#taptap-startup').hidden &&
            !callbackProbe.game.deathRecovery.returning, null, {timeout:30000});
        assert.equal(await page.evaluate(() => __project.game === callbackProbe.game &&
            !__project.game.switchingMap && __project.game.deathRecovery.root.active && __project.game.economy.pendingDefeat), true);
        await tapNode(page, 'DeathReturnToTown');
        // Let the first attempt time out once more. The automatic retry will receive the real asset.
        await ready(page, 'mengzhong');
        await page.evaluate(async () => {
            const game = __project.game;
            await Promise.all(callbackProbe.late.map(deliver => deliver()));
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            if (game !== __project.game || game.map.id !== 'mengzhong' || game.pauseController.inputBlocked)
                throw Error('A stale callback changed the recovered scene');
        });
        assert.equal(await page.evaluate(() => callbackProbe.calls), 4);
        assert.deepEqual(await page.evaluate(() => __project.game.economy.snapshot), expected);
        assert.deepEqual(errors, []);
        return {automaticRetry:true, manualRetry:true, lateCallbacks:3, volatileSaveVerified:true};
    } finally { await context.close(); }
}

async function checkUnreadableTownCache(browser) {
    const page = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true});
    try {
        await page.goto(new URL('?map=squareForest', base).href);
        await ready(page, 'squareForest');
        const document = await page.evaluate(uuid => {
            const read = Response.prototype.json, fetchFile = window.fetch.bind(window);
            const probe = window.cacheProbe = {stalled:false, downloads:[], document:Math.random()};
            Response.prototype.json = function(...args) {
                if (!this.url && !probe.stalled) {
                    probe.stalled = true;
                    return new Promise(() => {});
                }
                return read.apply(this, args);
            };
            window.fetch = (url, options) => {
                if (String(url).includes(uuid)) probe.downloads.push(options.cache);
                return fetchFile(url, options);
            };
            return probe.document;
        }, townUuid);
        await tapNode(page, 'ReturnToTown');
        await ready(page, 'mengzhong');
        assert.deepEqual(await page.evaluate(() => cacheProbe), {stalled:true, downloads:['reload'], document});
        return {stalledLocalRead:true, refreshedTownFileOnce:true, sameDocument:true};
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--no-proxy-server','--enable-unsafe-swiftshader']});
    try {
        const results = {};
        for (const [name, defeated] of [['field', false], ['defeat', true]]) {
            results[name] = await check(browser, defeated);
            console.log(name, results[name]);
        }
        if (!baseline) {
            results.unreadableTownCache = await checkUnreadableTownCache(browser);
            console.log('unreadableTownCache', results.unreadableTownCache);
            results.missingCallbacks = await checkMissingCallbacks(browser);
            console.log('missingCallbacks', results.missingCallbacks);
        }
        if (output) {
            fs.mkdirSync(output, {recursive:true});
            fs.writeFileSync(path.join(output, 'return-to-town.json'), JSON.stringify(results, null, 2));
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
