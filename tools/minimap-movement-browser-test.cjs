const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const url = new URL(process.env.PROJECT_URL || 'http://127.0.0.1:9400/');
url.searchParams.set('map', 'squareForest');
const screenshots = process.env.PROJECT_MINIMAP_SCREENSHOTS;

async function check(browser, width, height, touch) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: touch,
        hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
    const errors = [];
    let syntheticCancelWarnings = 0;
    let lastGesture;
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', event => {
        if (touch && lastGesture?.startsWith('drag ') &&
            event.text().startsWith('Ignored attempt to cancel a touchcancel event with cancelable=false')) {
            syntheticCancelWarnings++;
            return;
        }
        if (['error', 'warning'].includes(event.type())) errors.push(`${lastGesture ?? 'load'}: ${event.text()}`);
    });
    try {
        await page.goto(url.href);
        await page.waitForFunction(() => window.__demoReady && window.__project?.game.minimap?.root.activeInHierarchy &&
            document.querySelector('#game-loading')?.hidden !== false, null, { timeout: 120000 });
        const points = await page.evaluate(() => {
            const g = __project.game, canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
            const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
            const center = node => {
                const p = camera.worldToScreen(node.worldPosition);
                return [r.left + p.x * r.width / canvas.width, r.bottom - p.y * r.height / canvas.height];
            };
            const compact = g.minimap.button.getComponent('cc.UITransform');
            const fieldCandidates = [.62,.53,.71].flatMap(y => [.28,.42,.56,.7,.14,.84].map(x =>
                [r.left + r.width*x, r.top + r.height*y]));
            return { map: center(g.minimap.button), compact:[compact.width,compact.height], auto: center(g.autoBattleButton.root),
                random: center(g.randomScroll.root), home: center(g.returnToTown.root),
                tabs: g.bottomNavigation.buttons.map(center),
                field:fieldCandidates[0], fieldCandidates };
        });
        const tap = (x,y) => {
            lastGesture = `tap [${Math.round(x)},${Math.round(y)}]`;
            return touch ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
        };
        const blankFieldPoint = candidates => page.evaluate(candidates => {
            const g = __project.game, canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
            const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
            return candidates.find(([x,y]) => {
                const p = camera.screenToWorld({x:(x-r.left)*canvas.width/r.width,
                    y:(r.bottom-y)*canvas.height/r.height, z:0});
                return !g.fieldUiContains(p) && !g.monsterAt(p);
            });
        }, candidates);
        const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const shot = async name => {
            if (!screenshots) return;
            await frames();
            await page.screenshot({path:path.join(screenshots, `${name}-${width}.png`)});
        };
        const session = await page.context().newCDPSession(page);
        async function dragStart([x,y] = points.field, [endX,endY] = [x+45,y]) {
            lastGesture = `drag [${Math.round(x)},${Math.round(y)}] to [${Math.round(endX)},${Math.round(endY)}]`;
            if (touch) {
                await session.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y,id:1}] });
                await session.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:endX,y:endY,id:1}] });
            } else {
                await page.mouse.move(x,y);
                await page.mouse.down();
                await page.mouse.move(endX,endY,{steps:3});
            }
        }
        async function dragEnd(cancel) {
            if (touch) await session.send('Input.dispatchTouchEvent', { type:cancel?'touchCancel':'touchEnd', touchPoints:[] });
            else await page.mouse.up();
            await page.waitForFunction(() => !__project.game.pointer && __project.game.stick.x === 0);
            await frames();
        }
        const heroX = () => page.evaluate(() => __project.game.battle.hero.x);
        assert(await page.evaluate(() => !__project.game.minimap.collapseArt.active));
        await tap(...points.map);
        await page.waitForFunction(() => __project.game.minimap.expanded);
        // Stage a live deer in the visible field so the test does not depend on random spawns.
        const monster = await page.evaluate(() => {
            const g = __project.game, canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
            const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
            const objects = g.objects.getComponent('cc.UITransform');
            const { hero, units } = g.battle;
            const deer = units.find(unit => unit.kind === 'deer' && unit.hp > 0 && g.actors.has(unit.id));
            const { id, x, y, speed, alert, origin, target } = deer;
            const point = {x:hero.x - 3.5, y:hero.y - 2};
            Object.assign(deer, point, {origin:point, speed:0, alert:0, target:-1});
            g.updateWorld(0, true);
            const actor = g.actors.get(id);
            const body = objects.convertToWorldSpaceAR({x:actor.root.position.x + actor.shadow.position.x,
                y:actor.root.position.y + actor.health.position.y / 2, z:0});
            if (g.fieldUiContains(body) || g.monsterAt(body) !== deer) throw new Error('Deer fixture is outside the tappable field');
            const p = camera.worldToScreen(body);
            return {id, screen:[r.left+p.x*r.width/canvas.width, r.bottom-p.y*r.height/canvas.height],
                original:{x,y,speed,alert,origin,target}};
        });
        await tap(...monster.screen);
        await page.waitForFunction(id => {
            const g = __project.game;
            return g.minimap.isExpanded && g.battle.lockedTarget?.id === id && g.targetRing?.root.activeInHierarchy;
        }, monster.id, { timeout: 5000 });
        await shot('expanded-locked');
        const releasePoint = await blankFieldPoint(points.fieldCandidates);
        assert(releasePoint, 'expected a blank point for releasing the monster lock');
        await tap(...releasePoint);
        await page.waitForFunction(() => {
            const g = __project.game;
            return g.minimap.isExpanded && !g.battle.lockedTarget && !g.targetRing?.root.activeInHierarchy;
        }, null, { timeout: 5000 });
        await page.evaluate(({id,original}) => Object.assign(__project.game.battle.units[id], original), monster);
        const {map, collapse, destinationPoint, sharedRim, alignedHit} = await page.evaluate(() => {
            const g = __project.game, m = g.minimap, canvas = document.querySelector('#GameCanvas');
            const r = canvas.getBoundingClientRect(), camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
            const bounds = node => {
                const b = node.getComponent('cc.UITransform').getBoundingBoxToWorld();
                const a = camera.worldToScreen({x:b.xMin,y:b.yMax,z:0});
                const c = camera.worldToScreen({x:b.xMax,y:b.yMin,z:0});
                return {left:r.left+a.x*r.width/canvas.width, top:r.bottom-a.y*r.height/canvas.height,
                    right:r.left+c.x*r.width/canvas.width, bottom:r.bottom-c.y*r.height/canvas.height};
            };
            const terrain = bounds(m.terrain.node);
            const destinationPoint = [(terrain.left+terrain.right)/2 + 19*(terrain.right-terrain.left)/g.map.width,
                (terrain.top+terrain.bottom)/2 - 17*(terrain.bottom-terrain.top)/g.map.height];
            const tabRim = m.collapseArt.getChildByName('MinimapCollapseRim').getComponent('cc.Sprite');
            return {map:bounds(m.button), collapse:bounds(m.collapseButton), destinationPoint,
                sharedRim:tabRim.spriteFrame===m.rim.spriteFrame && tabRim.type===m.rim.type,
                alignedHit:m.collapseArt.worldPosition.equals(m.collapseButton.worldPosition)};
        });
        assert(sharedRim, 'collapse and expanded map must share the same sliced frame');
        assert(alignedHit, 'collapse art and hit area must move together');
        const collapseWidth = collapse.right-collapse.left;
        assert.deepEqual(points.compact, [98,92]);
        assert(Math.abs(map.right-collapse.right - collapseWidth*4/56)<.5 && Math.abs(map.bottom-collapse.top)<.5);
        assert(Math.abs(collapseWidth / (map.right-map.left) - 56/200)<.005);
        assert(collapseWidth>39 && collapse.bottom-collapse.top>14);
        const collapsePoint = [(collapse.left+collapse.right)/2, (collapse.top+collapse.bottom)/2];
        const destination = () => page.evaluate(() => __project.game.battle.navigationPath.at(-1));
        const expanded = () => page.evaluate(() => {
            const map = __project.game.minimap;
            return map.isExpanded && map.root.activeInHierarchy;
        });
        await tap(...destinationPoint);
        await page.waitForFunction(() => __project.game.battle.navigationPath.length > 0);
        const firstDestination = await destination();
        assert(Math.hypot(firstDestination.x-19,firstDestination.y-17)<.7);
        await shot('expanded-route');
        const blank = await blankFieldPoint(points.fieldCandidates);
        assert(blank, 'expected a blank point for testing route retention');
        await tap(...blank);
        await frames();
        assert(await expanded(), 'blank tap collapsed the minimap');
        assert.deepEqual(await destination(), firstDestination);
        for (const point of [[collapsePoint[0], collapse.bottom+6], [(collapse.right+map.right)/2, collapsePoint[1]]]) {
            await tap(...point);
            await frames();
            assert(await expanded(), 'tap outside the tab collapsed the minimap');
        }
        await tap(...destinationPoint);
        await page.waitForFunction(() => __project.game.battle.navigationPath.length > 0);
        await tap(...collapsePoint);
        await page.waitForFunction(() => !__project.game.minimap.expanded && !__project.game.minimap.collapseArt.active);
        assert.deepEqual(await destination(), firstDestination, 'collapse changed the active route');
        await shot('collapsed');
        await tap(...points.map);
        await page.waitForFunction(() => __project.game.minimap.expanded && __project.game.minimap.route.node.activeInHierarchy);
        assert.deepEqual(await destination(), firstDestination);
        const before = await heroX();
        await dragStart();
        await page.waitForFunction(x => {
            const g = __project.game;
            return g.minimap.expanded && g.pointer && g.stick.x > .5 && g.battle.hero.x > x + .35;
        }, before, { timeout: 8000 });
        await dragEnd(false);
        assert(await page.evaluate(() => __project.game.minimap.expanded));

        // The same tap now falls in the expanded terrain and should select a route.
        await tap(...points.map);
        await page.waitForFunction(() => __project.game.battle.navigationPath.length > 0);
        const selected = await destination();
        await dragStart(points.map, points.field);
        assert.equal(await page.evaluate(() => __project.game.pointer), false);
        await dragEnd(false);
        assert.deepEqual(await destination(), selected);
        await tap(...points.auto);
        await page.waitForFunction(() => __project.game.battle.autoBattleEnabled);
        assert(await page.evaluate(() => __project.game.minimap.isExpanded));
        assert.equal(await destination(), undefined);
        await tap(...points.auto);
        await page.waitForFunction(() => !__project.game.battle.autoBattleEnabled);
        await tap(...points.map);
        await page.waitForFunction(() => __project.game.battle.navigationPath.length > 0);
        await dragStart();
        await page.waitForFunction(() => __project.game.pointer && !__project.game.battle.navigationPath.length);
        await dragEnd(touch);
        assert(await page.evaluate(() => __project.game.minimap.expanded));

        const beforeKey = await heroX();
        await page.keyboard.down('ArrowLeft');
        try {
            await page.waitForFunction(x => __project.game.minimap.expanded &&
                __project.game.battle.hero.x < x - .2, beforeKey, { timeout: 8000 });
        } finally { await page.keyboard.up('ArrowLeft'); }

        await tap(...points.field);
        await frames();
        assert(await expanded());
        await tap(...collapsePoint);
        await page.waitForFunction(() => !__project.game.minimap.expanded);
        const compact = await heroX();
        await dragStart();
        await page.waitForFunction(x => __project.game.battle.hero.x > x + .35, compact, { timeout: 8000 });
        await dragEnd(false);

        await tap(...points.map);
        await page.waitForFunction(() => __project.game.minimap.isExpanded);
        for (const [index, name] of ['character', 'skills', 'equipment', 'recycle'].entries()) {
            await tap(...points.tabs[index]);
            await page.waitForFunction(name => __project.game.popups.state.page === name &&
                !__project.game.minimap.expandedInput.active, name);
            assert(await expanded(), `minimap collapsed when opening ${name}`);
            await tap(...points.tabs[index]);
            await page.waitForFunction(() => !__project.game.popups.state.page &&
                __project.game.minimap.expandedInput.active);
            assert(await expanded(), `minimap collapsed when closing ${name}`);
        }

        await page.evaluate(() => {
            const { economy } = __project.game;
            economy.redeemGiftCode(Object.keys(economy.config.giftCodes)[0]);
        });
        await tap(...points.random);
        await page.waitForFunction(() => __project.game.randomScroll.purchaseOpen &&
            !__project.game.minimap.expandedInput.active);
        assert(await expanded(), 'minimap collapsed when opening the scroll purchase');
        const purchaseStart = await page.evaluate(() => __project.game.battle.time);
        await page.waitForFunction(start => {
            const g = __project.game;
            return g.randomScroll.purchaseOpen && !g.paused && g.battle.time >= start + 3 * g.battle.stepMs;
        }, purchaseStart, { timeout: 5000 });
        const confirm = await page.evaluate(() => {
            const g = __project.game, canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
            const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
            const p = camera.worldToScreen(g.randomScroll.confirm.node.worldPosition);
            return [r.left + p.x * r.width / canvas.width, r.bottom - p.y * r.height / canvas.height];
        });
        await tap(...confirm);
        await page.waitForFunction(() => !__project.game.randomScroll.purchaseOpen &&
            __project.game.economy.randomScrolls === 1 && __project.game.minimap.expandedInput.active);
        assert(await expanded(), 'minimap collapsed after purchasing a scroll');
        const origin = await page.evaluate(() => {
            const { x, y } = __project.game.battle.hero;
            return { x, y };
        });
        await tap(...points.random);
        await page.waitForFunction(({x,y}) => {
            const g = __project.game;
            return g.economy.randomScrolls === 0 && Math.hypot(g.battle.hero.x - x, g.battle.hero.y - y) > 2.5;
        }, origin);
        assert(await expanded(), 'minimap collapsed after teleporting');

        await page.evaluate(() => {
            const g = __project.game;
            const samples = window.__minimapReturnSamples = [];
            requestAnimationFrame(function sample() {
                if (g.cleanedUp) return;
                if (g.switchingMap) samples.push(g.minimap.isExpanded && g.minimap.root.activeInHierarchy);
                requestAnimationFrame(sample);
            });
        });
        await tap(...points.home);
        await page.waitForFunction(() => window.__demoReady && window.__project?.game.map.id === 'mengzhong', null,
            { timeout: 120000 });
        const returnSamples = await page.evaluate(() => window.__minimapReturnSamples);
        assert(returnSamples.length > 0 && returnSamples.every(Boolean), 'minimap collapsed while returning to town');
        assert.deepEqual(errors, []);
        console.log('PASS', width, touch ? 'touch' : 'mouse', 'expanded-map monster lock and release, collapse, route selection, movement, auto-battle, four tabs, random scroll and return', page.url());
        if (syntheticCancelWarnings) console.log('Synthetic CDP drag touchcancel warnings:', syntheticCancelWarnings);
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
    try {
        for (const size of [[390,844,true],[320,568,true],[1280,900,false]]) await check(browser,...size);
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
