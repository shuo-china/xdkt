const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');

const projectRoot = path.resolve(__dirname, '..');

async function waitForHttp(url, timeoutMs = 20000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        try {
            const res = await fetch(url);
            if (res.ok) return;
        } catch {
            // Booting.
        }
        await new Promise(r => setTimeout(r, 200));
    }
    throw new Error('Timed out waiting for ' + url);
}

async function nodeScreenPoint(page, nodeName) {
    await page.waitForFunction(
        name => window.__project?.game?.hud
            ?.getComponentsInChildren('cc.UITransform')
            .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 20000 }
    );
    return page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.hud.getComponentsInChildren('cc.UITransform').find(item => item.node.name === name && item.node.activeInHierarchy);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [rect.left + (screen.x * rect.width) / canvas.width, rect.top + (1 - screen.y / canvas.height) * rect.height];
    }, nodeName);
}

async function main() {
    const webProc = spawn(process.execPath, [path.join(projectRoot, 'tools/serve.cjs')], {
        cwd: projectRoot,
        env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
        windowsHide: true,
    });
    let baseUrl = '';
    const readyPromise = new Promise((resolve, reject) => {
        let buf = '';
        webProc.stdout.on('data', chunk => {
            buf += chunk.toString();
            const m = buf.match(/http:\/\/127\.0\.0\.1:\d+/);
            if (m) resolve(m[0]);
        });
        webProc.stderr.on('data', chunk => process.stderr.write(chunk));
        webProc.on('exit', code => reject(new Error('serve.cjs exited early with ' + code)));
    });
    baseUrl = await readyPromise;
    await waitForHttp(baseUrl);

    const html = await (await fetch(baseUrl)).text();
    assert.match(html, /interactive-widget=resizes-visual/, 'index.html must use interactive-widget=resizes-visual');
    assert.match(html, /--game-ime-lift/, 'index.html must bind --game-ime-lift transform on #GameDiv');

    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });
    const errors = [];
    try {
        const context = await browser.newContext({
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
            deviceScaleFactor: 2,
        });
        const page = await context.newPage();
        page.on('pageerror', err => errors.push('pageerror: ' + err.message));
        page.on('console', msg => {
            if (msg.type() === 'error') errors.push('console.error: ' + msg.text());
        });

        // Install a controllable visualViewport shim BEFORE app scripts run so we can simulate a real mobile soft keyboard.
        await page.addInitScript(() => {
            const target = new EventTarget();
            let simHeight = 844;
            let simOffsetTop = 0;
            const fakeVV = {
                get width() { return window.innerWidth; },
                get height() { return simHeight; },
                get offsetTop() { return simOffsetTop; },
                get offsetLeft() { return 0; },
                get pageTop() { return simOffsetTop; },
                get pageLeft() { return 0; },
                get scale() { return 1; },
                addEventListener: target.addEventListener.bind(target),
                removeEventListener: target.removeEventListener.bind(target),
                dispatchEvent: target.dispatchEvent.bind(target),
            };
            Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fakeVV });
            window.__setSimKeyboard = (kbHeight, offsetTop = 0) => {
                simHeight = Math.max(100, 844 - kbHeight);
                simOffsetTop = offsetTop;
                target.dispatchEvent(new Event('resize'));
            };
        });

        await page.goto(baseUrl + '/?test=1&map=mengzhong', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.__demoReady && window.__project?.game?.chatHud, null, { timeout: 60000 });

        // Expand chat panel.
        await page.evaluate(() => window.__project.game.chatHud.setExpanded(true));
        await page.waitForTimeout(150);

        // Tap ChatInputEditor to focus the DOM input.
        const [ix, iy] = await nodeScreenPoint(page, 'ChatInputEditor');
        await page.touchscreen.tap(ix, iy);
        await page.waitForFunction(() => window.__project.game.chatHud.isEditing, null, { timeout: 5000 });

        const before = await page.evaluate(() => {
            const div = document.getElementById('GameDiv').getBoundingClientRect();
            const input = document.activeElement.getBoundingClientRect();
            return {
                divTop: Math.round(div.top),
                divHeight: Math.round(div.height),
                inputTop: Math.round(input.top),
                inputBottom: Math.round(input.bottom),
                liftVar: document.documentElement.style.getPropertyValue('--game-ime-lift'),
            };
        });

        // Type into the input and simulate a 320px mobile soft keyboard popping up (visible bottom = 524px).
        await page.keyboard.type('测试抬起可见');
        const openingBottom = await page.evaluate(() => {
            window.__setSimKeyboard(320);
            return document.activeElement.getBoundingClientRect().bottom;
        });
        assert.ok(Math.abs(openingBottom - (524 - 18)) <= 1,
            'Chat input should be in its final position on the opening frame');
        await page.waitForTimeout(260);

        const lifted = await page.evaluate(() => {
            const div = document.getElementById('GameDiv').getBoundingClientRect();
            const input = document.activeElement.getBoundingClientRect();
            const canvas = document.getElementById('GameCanvas').getBoundingClientRect();
            return {
                divTop: Math.round(div.top),
                divHeight: Math.round(div.height),
                canvasHeight: Math.round(canvas.height),
                inputTop: Math.round(input.top),
                inputBottom: Math.round(input.bottom),
                inputValue: document.activeElement.value,
                liftVar: document.documentElement.style.getPropertyValue('--game-ime-lift'),
            };
        });

        console.log('Before keyboard:', JSON.stringify(before));
        console.log('With 320px keyboard:', JSON.stringify(lifted));

        assert.equal(before.liftVar, '', 'No lift before keyboard opens');
        assert.ok(lifted.liftVar.startsWith('-') && lifted.liftVar.endsWith('px'), 'Expected negative --game-ime-lift, got: ' + lifted.liftVar);
        assert.equal(lifted.divHeight, before.divHeight, '#GameDiv height must stay locked (no WebGL resize)');
        assert.equal(lifted.canvasHeight, before.divHeight, '#GameCanvas height must stay locked');
        assert.ok(lifted.divTop < 0, '#GameDiv must lift upward');
        assert.ok(lifted.inputBottom <= 524 - 14, `Focused input bottom (${lifted.inputBottom}) must sit clearly above keyboard top (524)`);
        assert.ok(lifted.inputTop >= 8, `Focused input top (${lifted.inputTop}) must remain inside viewport`);
        assert.equal(lifted.inputValue, '测试抬起可见', 'Typed text must stay intact');

        // Some WebViews briefly report their full height between opening metrics.
        // Sample rendered positions, including when the browser pans to the caret.
        const samples = await page.evaluate(async () => {
            const positions = [];
            for (const [height, pan] of [[0, 0], [320, 0], [320, 48], [320, 0]]) {
                window.__setSimKeyboard(height, pan);
                await new Promise(resolve => requestAnimationFrame(resolve));
                positions.push(document.activeElement.getBoundingClientRect().bottom - pan);
            }
            return positions;
        });
        for (const bottom of samples) {
            assert.ok(Math.abs(bottom - lifted.inputBottom) <= 1,
                'Input moved during transient viewport changes: ' + JSON.stringify(samples));
        }

        // The keyboard can shrink or close via Back without blurring the input.
        for (const height of [240, 0, 320]) {
            await page.evaluate(h => window.__setSimKeyboard(h), height);
            const expected = Math.min(before.inputBottom, 844 - height - 18);
            await page.waitForFunction(y => Math.abs(document.activeElement.getBoundingClientRect().bottom - y) <= 1,
                expected, { timeout: 2000 });
        }

        // Dismiss keyboard and blur input -> UI must drop cleanly back to top=0.
        await page.evaluate(() => {
            window.__setSimKeyboard(0);
            document.activeElement?.blur();
        });
        await page.waitForTimeout(550);

        const restored = await page.evaluate(() => {
            const div = document.getElementById('GameDiv').getBoundingClientRect();
            return {
                divTop: Math.round(div.top),
                divHeight: Math.round(div.height),
                liftVar: document.documentElement.style.getPropertyValue('--game-ime-lift'),
                lockH: document.documentElement.style.getPropertyValue('--game-lock-h'),
            };
        });
        console.log('After keyboard closed:', JSON.stringify(restored));
        assert.equal(restored.divTop, 0, '#GameDiv must return to top=0 after keyboard closes');
        assert.equal(restored.liftVar, '', '--game-ime-lift must be cleared');
        assert.equal(restored.lockH, '', '--game-lock-h must be cleared');
        assert.equal(errors.length, 0, 'Unexpected browser errors: ' + errors.join('; '));

        console.log('PASS: Mobile IME lift lifts #GameDiv and focused input cleanly above keyboard without resizing WebGL canvas, and restores on close');
        await context.close();
    } finally {
        await browser.close();
        webProc.kill();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
