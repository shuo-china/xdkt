const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const assertLiveModal = require('./assert-live-modal.cjs');

const tabs = ['character', 'skills', 'equipment', 'recycle'];
const url = new URL('?map=mengzhong', process.env.QA_URL || 'http://127.0.0.1:9400/');
const output = process.env.NAV_QA_OUTPUT;

async function readBar(page) {
    return page.evaluate(() => {
        const game = __project.game, bar = game.bottomNavigation;
        const canvas = document.getElementById('GameCanvas').getBoundingClientRect();
        const camera = game.canvas.getComponent('cc.Canvas').cameraComponent;
        const scaleY = canvas.height / (camera.orthoHeight * 2);
        const scaleX = canvas.width / (camera.orthoHeight * 2 * camera.camera.aspect);
        function bounds(node) {
            const t = node.getComponent('cc.UITransform');
            const width = t.width * node.worldScale.x * scaleX, height = t.height * node.worldScale.y * scaleY;
            const x = canvas.x + canvas.width / 2 + (node.worldPosition.x - game.canvas.worldPosition.x) * scaleX;
            const y = canvas.y + canvas.height / 2 - (node.worldPosition.y - game.canvas.worldPosition.y) * scaleY;
            return { x: x - width * t.anchorX, y: y - height * (1 - t.anchorY), width, height, centerX: x };
        }
        const art = bar.root.getChildByName('ReferenceNavigation');
        const controls = art.children.filter(n => n.name.startsWith('BottomNav-')).map(n => {
            const id = n.name.slice('BottomNav-'.length);
            const group = art.getChildByName('BottomNavArt-' + id);
            return { id, bounds: bounds(n), artX: bounds(group).centerX, visible: group.activeInHierarchy };
        });
        const close = art.getChildByName('PopupNavigationClose');
        return { bar: bounds(bar.root), canvas: canvas.toJSON(), controls, close: close.activeInHierarchy ? bounds(close) : null };
    });
}

const near = (actual, expected) => assert(Math.abs(actual - expected) < .1, actual + ' vs ' + expected);

function checkBar(view, selected) {
    const { bar, canvas, controls, close } = view;
    near(bar.x, canvas.x);
    near(bar.width, canvas.width);
    near(bar.y + bar.height, canvas.bottom);
    near(bar.height, bar.width * 160 / 1207);
    assert.deepEqual(controls.map(c => c.id), tabs);
    controls.forEach((c, i) => {
        const width = bar.width / tabs.length, x = bar.x + i * width;
        near(c.bounds.x, x);
        near(c.bounds.width, width);
        near(c.bounds.y, bar.y);
        near(c.bounds.height, bar.height);
        near(c.artX, x + width / 2);
        assert.equal(c.visible, i !== selected);
    });
    if (selected === null) assert.equal(close, null);
    else {
        assert(close);
        near(close.centerX, controls[selected].bounds.centerX);
        assert(close.width < controls[selected].bounds.width);
    }
}

async function check(browser, channel, width, height) {
    const touch = width < 700;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, deviceScaleFactor: width === 390 ? 2 : 1 });
    try {
        const page = await context.newPage(), issues = [];
        page.on('pageerror', error => issues.push(error.message));
        page.on('console', msg => { if (['warning', 'error'].includes(msg.type())) issues.push(msg.text()); });
        page.on('response', res => { if (res.status() >= 400) issues.push(res.status() + ' ' + res.url()); });
        await page.goto(url.href);
        await page.waitForFunction(() => window.__demoReady && __project.ui);
        const idle = await readBar(page);
        checkBar(idle, null);
        const snapshot = () => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
        const save = await snapshot();
        async function tapSlot(i, fraction = .5) {
            const b = idle.controls[i].bounds;
            const x = b.x + b.width * fraction, y = b.y + b.height / 2;
            if (touch) await page.touchscreen.tap(x, y);
            else await page.mouse.click(x, y);
        }
        async function open(id) {
            await page.waitForFunction(id => __project.ui.phase === 'ready' && __project.ui.state.page === id, id);
            await assertLiveModal(page);
            if (tabs.includes(id)) {
                assert(await page.evaluate(id => {
                    const ui = __project.ui;
                    const node = id === 'character' ? ui.character.root : ui.main.root;
                    const paper = node.getComponent('cc.Sprite');
                    return node.activeInHierarchy && paper.enabled && paper.spriteFrame === ui.skin.navigationPaper;
                }, id), id + ' must render the common bottom paper');
            }
        }
        const closed = () => page.waitForFunction(() => !__project.ui.state.page && !__project.pause.inputBlocked && !__project.game.paused);
        async function capture(name) {
            if (output && width === 390 && channel === 'chrome') {
                fs.mkdirSync(output, { recursive: true });
                const { x, y, width, height } = idle.bar;
                await page.screenshot({ path: path.join(output, name + '.png'), clip: { x, y: Math.floor(y) - 3, width, height: Math.ceil(height) + 3 } });
            }
        }
        await capture('four-tabs');
        await tapSlot(1);
        await open('skills');
        await tapSlot(1);
        await closed();
        checkBar(await readBar(page), null);

        for (const [i, id] of tabs.entries()) {
            await tapSlot(i, .03);
            await open(id);
            checkBar(await readBar(page), i);
            if (id === 'equipment') await capture('equipment-close');
            if (output && width === 390 && channel === 'chrome') {
                await page.screenshot({ path: path.join(output, id + '-390.png') });
            }
            await tapSlot(i, .97);
            await closed();
            checkBar(await readBar(page), null);
        }
        // Switch straight between open panels, then dismiss with the keyboard.
        for (const [i, id] of tabs.entries()) {
            await tapSlot(i);
            await open(id);
            checkBar(await readBar(page), i);
        }
        await page.keyboard.press('Escape');
        await closed();
        const b = idle.controls[2].bounds, y = b.y + b.height / 2;
        await page.mouse.move(b.centerX, y); await page.mouse.down();
        await page.mouse.move(b.centerX, y - 65, { steps: 5 }); await page.mouse.up();
        await closed();
        assert.equal(await page.evaluate(() => __project.game.pointer), false);

        await page.evaluate(() => __project.game.openNavigationPage('backpack'));
        await open('backpack');
        checkBar(await readBar(page), null);
        assert.equal(await page.evaluate(() => __project.ui.main.modal.close.activeInHierarchy), true);
        await page.keyboard.press('Escape');
        await closed();
        assert.equal(await snapshot(), save);
        assert.deepEqual(issues, []);
        console.log('PASS', channel, width + 'x' + height, new URL(page.url()).pathname);
    } finally { await context.close(); }
}

(async () => {
    for (const channel of ['chrome', 'msedge']) {
        const browser = await chromium.launch({ channel, headless: true, args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });
        try {
            for (const [w, h] of [[390, 844], [320, 568], [1280, 900]]) await check(browser, channel, w, h);
        } finally { await browser.close(); }
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
