const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const url = new URL(process.env.PROJECT_URL || 'http://127.0.0.1:9400/');
url.searchParams.set('map', 'squareForest');

async function check(browser, width, height, touch) {
    const page = await browser.newPage({viewport: {width, height}, hasTouch: touch, isMobile: touch});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()); });
    try {
        await page.goto(url.href);
        await page.waitForFunction(() => window.__demoReady && __project.game.randomScroll.root.activeInHierarchy &&
            document.querySelector('#game-loading')?.hidden !== false, null, {timeout: 120000});
        const points = await page.evaluate(async () => {
            const {director, Director, Canvas, UITransform, Sprite, UIOpacity} = await System.import('cc');
            const g = __project.game, scene = g.sharedMapScene;
            g.restart(g.map.heroSpawn, 20);
            const economy = g.economy;
            economy.redeemGiftCode(Object.keys(economy.config.giftCodes)[0]);
            economy.buyRandomScrolls(2);
            const probe = window.__warpProbe = {hold: true, fail: false, frames: [], reads: 0};
            const prepare = g.battle.prepareRandomScroll.bind(g.battle);
            g.battle.prepareRandomScroll = () => {
                const {hero, units, map} = g.battle, ground = g.battle.getArrivalGround();
                const radius = hero.radius + .35;
                let edge = -1, interior = -1;
                for (let i = 0; i < ground.count; i++) {
                    const point = ground.point(i);
                    if (Math.hypot(hero.x - point.x, hero.y - point.y) < 20 || !ground.contains(point, radius) ||
                        units.slice(1).some(unit => unit.hp > 0 && Math.hypot(unit.x - point.x, unit.y - point.y) <
                            Math.max(radius + unit.radius + 2, unit.kind === 'evilCentipede' ? unit.alert + .35 : 0))) continue;
                    const nearEdge = Math.abs(point.x) > map.width / 2 - 11 || Math.abs(point.y) > map.height / 2 - 18 ||
                        map.fieldSpawnGround.distanceToExterior(point) < 5;
                    if (nearEdge && edge < 0) edge = i;
                    if (!nearEdge && interior < 0) interior = i;
                    if (edge >= 0 && interior >= 0) break;
                }
                if (edge < 0 || interior < 0) {
                    probe.selectionError = 'Missing edge or inland test destination';
                    throw new Error(probe.selectionError);
                }
                const selected = ground.point(interior);
                probe.expectedInterior = [selected.x, selected.y];
                let draw = 0;
                return prepare(() => ((draw++ === 0 ? edge : interior) + .5) / ground.count);
            };
            const read = scene.readWindow.bind(scene);
            scene.readWindow = (bounds, scope) => {
                if (scope === scene.scope) return read(bounds, scope);
                probe.reads++;
                if (probe.fail) return Promise.reject(new Error('fixture: destination unavailable'));
                if (!probe.hold) return read(bounds, scope);
                return new Promise(resolve => {
                    probe.release = () => { probe.hold = false; resolve(read(bounds, scope)); };
                });
            };
            const effect = g.overlay.getChildByName('RandomTeleportEffect');
            const sprite = effect.getComponent(Sprite), opacity = effect.getComponent(UIOpacity);
            const worldScale = 1280 / 26;
            director.on(Director.EVENT_AFTER_DRAW, () => {
                const hero = g.battle.hero, actor = g.actors.get(hero.id).root.position;
                const x = -g.world.position.x, y = -g.world.position.y;
                const covered = g.ground.children.some(node => {
                    if (!node.name.startsWith('MapFloor-') || !node.getComponent(Sprite).spriteFrame) return false;
                    const {width, height} = node.getComponent(UITransform);
                    return Math.abs(x - node.position.x) <= width / 2 && Math.abs(y - node.position.y) <= height / 2;
                });
                probe.frames.push({stock: economy.randomScrolls, pending: g.randomTeleportPending, covered,
                    hero: [hero.x, hero.y], camera: [x, y], resident: scene.committed, waiting: scene.waitingForView,
                    cameraError: Math.hypot(x - g.cameraPos.x * worldScale, y - g.cameraPos.y * worldScale),
                    minimap: g.minimap.isExpanded && g.minimap.root.activeInHierarchy,
                    effect: effect.activeInHierarchy && opacity.opacity > 10 ? [sprite.spriteFrame.rect.x, sprite.spriteFrame.rect.y] : null,
                    effectFootError: Math.hypot(effect.position.x - actor.x, effect.position.y - actor.y)});
            });
            const canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
            const camera = g.canvas.getComponent(Canvas).cameraComponent;
            function center(node) {
                const p = camera.worldToScreen(node.worldPosition);
                return [r.left + p.x * r.width / canvas.width, r.bottom - p.y * r.height / canvas.height];
            }
            return {random: center(g.randomScroll.root), map: center(g.minimap.button)};
        });
        const tap = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
        const sample = () => page.evaluate(() => __warpProbe.frames.at(-1));
        await tap(...points.map);
        await page.waitForFunction(() => __warpProbe.frames.at(-1)?.minimap);
        await tap(...points.random);
        await page.waitForFunction(() => __warpProbe.selectionError ||
            (__warpProbe.release && __warpProbe.frames.some(frame => frame.pending && frame.effect)));
        assert.equal(await page.evaluate(() => __warpProbe.selectionError), undefined);
        const departure = await page.evaluate(() => __warpProbe.frames.find(frame => frame.pending && frame.effect));
        assert.equal(departure.stock, 2);
        assert(departure.effectFootError < .01);
        if (process.env.PROJECT_WARP_REPORT && width === 390) {
            await page.waitForFunction(() => __warpProbe.frames.some(frame => frame.effect?.[0] > 0));
            await page.screenshot({path: path.join(process.env.PROJECT_WARP_REPORT, 'departure-390.png')});
        }
        await tap(...points.random);
        await page.waitForFunction(() => __warpProbe.frames.filter(frame => frame.pending).length >= 12);
        const held = await page.evaluate(() => __warpProbe.frames.filter(frame => frame.pending));
        assert(held.every(frame => frame.stock === 2 && frame.covered && frame.minimap &&
            frame.resident === departure.resident && frame.hero.join() === departure.hero.join() && frame.camera.join() === departure.camera.join()));
        assert.equal(await page.evaluate(() => __warpProbe.reads), 1);
        await page.evaluate(() => __warpProbe.release());
        await page.waitForFunction(() => __warpProbe.frames.some(frame => frame.stock === 1));
        if (process.env.PROJECT_WARP_REPORT && width === 390)
            await page.screenshot({path: path.join(process.env.PROJECT_WARP_REPORT, 'arrival-390.png')});
        await page.waitForFunction(() => __warpProbe.frames.some(frame => frame.stock === 1 && frame.effect?.[1] > 0) &&
            !__warpProbe.frames.at(-1).effect);
        const arrival = await page.evaluate(() => __warpProbe.frames.find(frame => frame.stock === 1));
        assert.deepEqual(arrival.hero, await page.evaluate(() => __warpProbe.expectedInterior), 'First, near-edge draw must be rejected');
        assert(arrival.covered && arrival.minimap && arrival.effect && !arrival.waiting && !arrival.pending);
        assert(arrival.cameraError < .01 && arrival.effectFootError < .01);
        assert(Math.hypot(arrival.hero[0] - departure.hero[0], arrival.hero[1] - departure.hero[1]) >= 20);

        await page.evaluate(() => { __warpProbe.fail = true; });
        await tap(...points.random);
        await page.waitForFunction(() => __warpProbe.reads === 2 && !__project.game.randomTeleportPending);
        const failed = await sample();
        assert.equal(failed.stock, 1);
        assert(failed.covered && failed.minimap && !failed.effect);
        assert.deepEqual(failed.hero, arrival.hero);
        assert.deepEqual(errors, []);
        console.log('PASS', width, touch ? 'touch' : 'mouse', 'held view, duplicate tap, atomic relocation, foot animation and failed preload');
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
    try {
        for (const viewport of [[390, 844, true], [320, 568, true], [1280, 900, false]]) await check(browser, ...viewport);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
