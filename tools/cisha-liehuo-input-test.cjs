const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function input(page, mode, down, client) {
    if (mode === 'keyboard') {
        if (down) await page.keyboard.down('ArrowLeft');
        else await page.keyboard.up('ArrowLeft');
        return;
    }
    const rect = await page.locator('#GameCanvas').boundingBox();
    const x = rect.x + rect.width * .47, y = rect.y + rect.height * .62;
    if (mode === 'mouse') {
        if (down) {
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x - 65, y);
        } else await page.mouse.up();
        return;
    }
    if (down) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x, y}] });
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{x: x - 65, y}] });
    } else await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function check(browser, mode) {
    const touch = mode === 'touch';
    const page = await browser.newPage({
        viewport: touch ? {width: 390, height: 844} : {width: 1280, height: 900},
        hasTouch: touch, isMobile: touch,
    });
    const client = touch ? await page.context().newCDPSession(page) : null;
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    try {
        await page.goto(new URL('?map=squareForest', process.env.QA_URL || 'http://127.0.0.1:9400/').href);
        await page.waitForFunction(() => window.__demoReady && window.__project.game.map.id === 'squareForest');
        for (const ability of ['cisha', 'liehuo']) {
            await page.evaluate(ability => {
                const g = window.__project.game;
                g.enabled = false;
                g.restart();
                const b = g.battle, h = b.hero, target = b.units[1];
                // Use the real controller and sweep a single target at the field spawn.
                for (const u of b.units.slice(1)) { u.hp = 0; u.target = -1; }
                Object.assign(target, {x: h.x + 1.2, y: h.y, origin: {x: h.x+1.2, y:h.y},
                    hp: 100000, maxHp: 100000, speed: 0, alert: 0, target: -1});
                h.target = target.id;
                b.enabled = {kaitian: false, zhuri: false, liehuo: ability === 'liehuo'};
                b.gongshaEnabled = ability === 'cisha';
                window.swingProof = {events: [], frames: [], x: h.x, y: h.y};
            }, ability);
            await input(page, mode, true, client);
            await page.waitForFunction(mode => {
                const g = window.__project.game;
                return mode === 'keyboard' ? g.keys.size > 0 : g.stick.x < -.05;
            }, mode);
            await page.evaluate(() => {
                const g = window.__project.game, b = g.battle, proof = window.swingProof;
                b.setInput(0, 0);
                b.step();
                if (b.hero.castPhase !== 'windup') throw Error('Fixture did not start an attack');
                proof.start = b.time;
                proof.period = b.hero.castIntervalMs;
                proof.events.push(...b.events);
                g.consumeEvents();
                g.updateWorld(0);
                // Sample each logical tick after the controller has read the actual held input.
                const step = b.step;
                b.step = function() {
                    step.call(b);
                    proof.events.push(...b.events);
                    const hero = b.hero;
                    proof.frames.push({elapsed: b.time-proof.start, x: hero.x, y: hero.y,
                        facing: hero.facing, state: hero.state, input: b.input.x,
                        animation: g.actors.get(hero.id).skeleton.getCurrent(0)?.animation.name});
                    if (hero.state === 'run') b.step = step;
                };
                g.enabled = true;
            });
            await page.waitForFunction(() => window.swingProof.frames.some(f => f.state === 'run'));
            const proof = await page.evaluate(() => window.swingProof);
            await input(page, mode, false, client);
            const first = proof.frames.at(-1), locked = proof.frames.slice(0,-1);
            const moveMs = Math.ceil(Math.max(550, .51*proof.period)/50)*50;
            assert.equal(first.elapsed, moveMs);
            assert.ok(locked.length && locked.every(f => f.input < -.05 && f.x === proof.x && f.y === proof.y && f.facing === 1 && f.state === 'attack'));
            assert.ok(locked.some(f => f.animation === 'basic_attack_right'));
            assert.ok(first.x < proof.x && first.facing === -1);
            const heroEvents = proof.events.filter(e => e.unit === 0);
            for (const type of ['attack', 'attack-release', 'hit']) assert.equal(heroEvents.filter(e => e.type === type).length, 1, type);
            assert.equal(heroEvents.find(e => e.type === 'attack').ability, ability);
            assert.ok(!heroEvents.some(e => e.type === 'attack-cancel'));
            console.log('PASS', mode, ability, 'first movement', first.elapsed, 'ms');
        }
        assert.deepEqual(errors, []);
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({channel: 'chrome', headless: true, args:['--no-proxy-server', '--enable-unsafe-swiftshader']});
    try { for (const mode of ['keyboard', 'mouse', 'touch']) await check(browser, mode); }
    finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
