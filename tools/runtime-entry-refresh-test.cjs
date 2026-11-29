const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.PROJECT_URL || 'http://127.0.0.1:9400/';
const ready = (page, map) => page.waitForFunction(id =>
    window.__demoReady && window.__project?.game.map.id === id, map, { timeout: 90000 });

async function check(browser, width, height) {
    const context = await browser.newContext({ viewport: { width, height } });
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(base);
        await ready(page, 'mengzhong');
        assert.equal(await page.getByRole('button', { name: '重置资源', includeHidden: true }).count(), 0);
        assert.equal(await page.locator('#project-debug select, #project-loot-preview, #project-monster-test').count(), 0);

        await page.evaluate(async () => {
            const popup = __project.game.popups;
            await popup.openTownFunction('bloodstone');
            const calls = window.popupCalls = { manager: 0, stone: 0, grid: 0, character: 0, backpack: 0 };
            for (const [instance, method, key] of [[popup, 'refresh', 'manager'], [popup.bloodstoneUpgrade, 'refresh', 'stone'],
                [popup.grid, 'setItems', 'grid'], [popup.character, 'refresh', 'character'], [popup.backpack, 'refresh', 'backpack']]) {
                const original = instance[method];
                instance[method] = function (...args) { calls[key]++; return original.apply(this, args); };
            }
        });
        const [x, y] = await page.evaluate(async () => {
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            const g = __project.game, box = g.popups.bloodstoneUpgrade.action.getComponent('cc.UITransform').getBoundingBoxToWorld();
            const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
            const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
            return [rect.x + screen.x * rect.width / canvas.width, rect.y + (1 - screen.y / canvas.height) * rect.height];
        });
        await page.mouse.click(x, y);
        await page.waitForFunction(() => __project.game.economy.stone === 2);
        const upgrade = await page.evaluate(() => ({
            calls: popupCalls, balance: __project.game.economy.wallet.yuanbao,
            rank: __project.ui.bloodstoneUpgrade.snapshot().currentRank
        }));
        assert.deepEqual(upgrade, { calls: { manager: 1, stone: 1, grid: 0, character: 0, backpack: 0 }, balance: 20, rank: 2 });

        await page.evaluate(async () => {
            const g = __project.game;
            g.popups.back();
            const proto = Object.getPrototypeOf(g), create = proto.createActor, ids = [];
            proto.createActor = function (unit) {
                if (this.map.id === 'centipedeCave') ids.push(unit.id);
                return create.call(this, unit);
            };
            window.finishMountProbe = () => { proto.createActor = create; return ids; };
            await g.switchMap('centipedeCave');
        });
        await ready(page, 'centipedeCave');
        const cave = await page.evaluate(() => {
            const g = __project.game, units = g.battle.units;
            return { actual: finishMountProbe(), expected: units.map(unit => unit.id),
                spiders: units.filter(unit => unit.kind === 'blackJawSpider').map(unit => g.actors.get(unit.id).label.string) };
        });
        assert.deepEqual(cave.actual, cave.expected);
        assert.ok(cave.spiders.length > 0 && cave.spiders.every(name => name === '黑锷蜘蛛'));
        await page.evaluate(() => __project.openDebug());
        await page.getByRole('heading', { name: '战斗调试 · 已暂停' }).waitFor();
        assert.equal(await page.locator('#project-monster-test').count(), 0);
        await page.keyboard.press('Escape');

        const testUrl = new URL(base);
        testUrl.searchParams.set('test', '1');
        testUrl.searchParams.set('map', 'mengzhong');
        await page.goto(testUrl.href);
        await ready(page, 'mengzhong');
        assert.equal(await page.getByRole('button', { name: '重置资源', includeHidden: true }).count(), 0);
        await page.getByRole('button', { name: '怪物测试' }).click();
        await page.getByRole('dialog', { name: '怪物测试' }).waitFor();
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => __project.monsterTest.isOpen), false);
        assert.deepEqual(errors, []);
        console.log('PASS', width, 'wide:', cave.expected.length, 'actors, correct names, one visible upgrade refresh and lazy debug controls');
    } finally { await context.close(); }
}

(async () => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });
    try {
        for (const [width, height] of [[390, 844], [320, 693], [1280, 900]]) await check(browser, width, height);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
