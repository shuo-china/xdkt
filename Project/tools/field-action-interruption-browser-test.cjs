const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function check(browser, width, height) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
    try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const url = new URL(process.env.PROJECT_URL || 'http://127.0.0.1:9400/');
        url.searchParams.set('test', '1');
        url.searchParams.set('map', 'squareForest');
        await page.goto(url.href);
        await page.waitForFunction(() => window.__demoReady && __project.game.randomScroll?.root.activeInHierarchy,
            null, { timeout: 90000 });
        const points = await page.evaluate(() => {
            const g = __project.game;
            document.querySelector('#project-debug')?.remove();
            g.economy.state.randomScrolls = 3;
            const canvas = document.querySelector('#GameCanvas');
            const bounds = canvas.getBoundingClientRect();
            const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
            function center(node) {
                const point = camera.worldToScreen(node.worldPosition);
                return { x: bounds.left + point.x * bounds.width / canvas.width,
                    y: bounds.bottom - point.y * bounds.height / canvas.height };
            }
            return { auto: center(g.autoBattleButton.root), scroll: center(g.randomScroll.root),
                character: center(g.bottomNavigation.buttons[0]), minimap: center(g.minimap.button) };
        });
        const cdp = await context.newCDPSession(page);
        const touches = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
        const tap = ({ x, y }) => page.touchscreen.tap(x, y);
        const frame = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        async function expectState(auto, stock) {
            await frame();
            const actual = await page.evaluate(() => [__project.game.battle.autoBattleEnabled, __project.game.economy.randomScrolls]);
            assert.deepEqual(actual, [auto, stock]);
        }

        await tap(points.auto);
        await expectState(true, 3);
        for (const point of [points.auto, points.scroll]) {
            await touches('touchStart', [{ ...point, id: 1 }]);
            await touches('touchMove', [{ ...point, x: point.x - 9, id: 1 }]);
            await touches('touchEnd', []);
        }
        await expectState(true, 3);

        // Release the panel opener first, then lift the other fingers while both controls are hidden.
        const a = { ...points.auto, id: 2 }, b = { ...points.scroll, id: 3 }, nav = { ...points.character, id: 4 };
        await touches('touchStart', [a]);
        await touches('touchStart', [a, b]);
        await touches('touchStart', [a, b, nav]);
        await touches('touchEnd', [nav]);
        await page.waitForFunction(() => __project.game.popups.state.page === 'character'
            && !__project.game.autoBattleButton.root.active && !__project.game.randomScroll.root.active);
        await touches('touchEnd', []);
        await tap(points.character);
        await page.waitForFunction(() => __project.game.autoBattleButton.root.active && __project.game.randomScroll.root.active);
        await expectState(true, 3);
        // Simulate the multiplayer flag in this local fixture without changing stock or restarting the battle.
        assert.equal(await page.evaluate(() => __project.game.randomScroll.icon.grayscale), false);
        await page.evaluate(() => { __project.game.isMultiplayerField = true; });
        await frame();
        assert.equal(await page.evaluate(() => __project.game.randomScroll.icon.grayscale), true);
        const warning = '请先关闭自动挂机，再使用随机卷轴';
        for (let i = 0; i < 3; i++) await tap(points.scroll);
        await expectState(true, 3);
        assert.deepEqual(await page.evaluate(() => {
            const g = __project.game;
            return [g.messages.textFor(g.randomScroll), g.randomTeleportPending, g.randomScroll.badge.string];
        }), [warning, false, '3']);
        await assert.rejects(page.evaluate(() => __project.game.useRandomScroll()), new RegExp(warning));
        await tap(points.auto);
        await expectState(false, 3);
        assert.equal(await page.evaluate(() => __project.game.randomScroll.icon.grayscale), false);
        await page.evaluate(() => { __project.game.isMultiplayerField = false; });
        await tap(points.scroll);
        await page.waitForFunction(() => __project.game.economy.randomScrolls === 2 && !__project.game.randomTeleportPending);

        for (const event of ['blur', 'visibilitychange']) {
            await touches('touchStart', [a]);
            await touches('touchStart', [a, b]);
            await frame();
            await page.evaluate(name => (name === 'blur' ? window : document).dispatchEvent(new Event(name)), event);
            await touches('touchEnd', []);
            await expectState(false, 2);
            await tap(points.auto);
            await expectState(true, 2);
            await tap(points.auto);
            await expectState(false, 2);
        }

        // Interrupt focus after a valid release, while the real destination is still being prepared.
        await page.evaluate(() => {
            const scene = __project.game.sharedMapScene;
            const original = scene.prepareView.bind(scene);
            scene.prepareView = async (...args) => {
                scene.prepareView = original;
                await new Promise(resolve => { window.resumeFieldActionView = resolve; });
                return original(...args);
            };
        });
        await tap(points.scroll);
        await page.waitForFunction(() => __project.game.randomTeleportPending && !!window.resumeFieldActionView);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await tap(points.scroll);
        await expectState(false, 2);
        await page.evaluate(() => window.resumeFieldActionView());
        await page.waitForFunction(() => !__project.game.randomTeleportPending);
        await expectState(false, 1);

        await tap(points.minimap);
        await page.waitForFunction(() => __project.game.minimap.isExpanded);
        const destination = await page.evaluate(() => {
            const g = __project.game, canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
            const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(g.minimap.root.worldPosition);
            return { x: r.left + screen.x * r.width / canvas.width - 19, y: r.bottom - screen.y * r.height / canvas.height + 20 };
        });
        await tap(destination);
        await page.waitForFunction(() => __project.game.battle.navigationPath.length > 0);
        assert.deepEqual(errors, []);
        console.log('PASS', width, height, 'panel interruption, multiplayer auto-battle scroll restriction, focus events, fresh taps, drag cancellation, single scroll and minimap route');
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
    try {
        await check(browser, 390, 844);
        await check(browser, 320, 568);
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
