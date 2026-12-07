const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const map = require('./installed-map.json');
const services = require('../../../assets/resources/data/mengzhong-npcs.json').npcs;
const out = path.resolve(__dirname, '../../../../outputs', path.basename(__dirname));
const nav = require(path.join(out, 'navigation.json'));
const base = process.env.TOWN_QA_URL || 'http://127.0.0.1:9400/';
const waitTown = page => page.waitForFunction(() => window.__demoReady && window.__project?.game?.map.id === 'mengzhong' &&
    __project.game.npcDialogue?.targets.length === 7 && __project.ui.phase === 'ready' &&
    document.querySelector('#game-loading')?.hidden !== false, null, {timeout: 60000});

async function settled(page) {
    await page.waitForFunction(() => {
        const scene = __project.game.sharedMapScene;
        return !scene.pending && scene.wanted === scene.committed && !scene.waitingForView;
    });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}

// Follow the current map from the hero's actual position using the shipped
// movement/collision implementation. Only menu inputs come from screen taps.
async function approach(page, goal) {
    const walked = await page.evaluate(goal => {
        const g = __project.game, battle = g.battle, hero = battle.hero, grid = g.map.collisionGrid;
        const at = id => ({x: grid.originX + (id % grid.columns + .5) * grid.cellWidth,
            y: grid.originY - (Math.floor(id / grid.columns) + .5) * grid.cellHeight});
        const index = p => Math.floor((grid.originY - p.y) / grid.cellHeight) * grid.columns +
            Math.floor((p.x - grid.originX) / grid.cellWidth);
        const valid = p => battle.canOccupy(p.x, p.y, hero.radius);
        const start = index(hero), end = index(goal);
        const parent = new Int32Array(grid.columns * grid.rows).fill(-1);
        const queue = [start];
        parent[start] = start;
        for (let i = 0; i < queue.length && parent[end] < 0; i++) {
            const id = queue[i], p = at(id), row = Math.floor(id / grid.columns), col = id % grid.columns;
            for (const [dr, dc] of [[0,1], [1,0], [0,-1], [-1,0]]) {
                const r = row + dr, c = col + dc, j = r * grid.columns + c;
                if (r < 0 || c < 0 || r >= grid.rows || c >= grid.columns || parent[j] >= 0) continue;
                const q = at(j);
                if (!valid(q) || !valid({x:(p.x+q.x)/2, y:(p.y+q.y)/2})) continue;
                queue.push(j);
                parent[j] = id;
            }
        }
        if (parent[end] < 0) throw new Error('Unreachable doorstep');
        const route = [];
        for (let i = end; i !== start; i = parent[i]) route.push(i);
        route.push(start);
        let ticks = 0;
        for (const id of route.reverse()) {
            const p = at(id);
            let steps = 0;
            while (Math.hypot(p.x - hero.x, p.y - hero.y) > .10) {
                const dx = p.x - hero.x, dy = p.y - hero.y, d = Math.hypot(dx, dy);
                battle.setInput(dx / d, dy / d);
                battle.step();
                ticks++;
                if (++steps >= 40 || !valid(hero)) throw new Error('Blocked on the walk to the shop');
            }
        }
        battle.setInput(0, 0);
        g.updateWorld(1, true);
        return {ticks, x: hero.x, y: hero.y};
    }, goal);
    await settled(page);
    return walked;
}

async function hitPoint(page, id, part) {
    return page.evaluate(({id, part}) => {
        const g = __project.game, canvas = document.querySelector('#GameCanvas'), r = canvas.getBoundingClientRect();
        const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
        function pixel(x, y) {
            const p = camera.worldToScreen({x, y, z:0});
            return {x: r.x + p.x * r.width / canvas.width, y: r.bottom - p.y * r.height / canvas.height};
        }
        function rect(n) {
            const b = n.getComponent('cc.UITransform').getBoundingBoxToWorld();
            const tl = pixel(b.xMin,b.yMax), br = pixel(b.xMax,b.yMin);
            return {l:tl.x, t:tl.y, r:br.x, b:br.y};
        }
        const target = g.npcDialogue?.targets.find(t => t.npc.id === id);
        let n;
        if (id === 'portal') n = g.worldMap.bubble;
        else if (id === 'return') n = g.returnToTown.root;
        else {
            const pose = target.avatar.getChildByName('MapNpcAnimatedVisual')?.getComponent('cc.Sprite');
            const frames = g.sharedMapScene.poses.get(target.npc.assetId);
            if (!pose?.enabledInHierarchy || !pose.spriteFrame || !frames?.every(Boolean) ||
                frames.length !== g.map.scene.assets[target.npc.assetId].animation.frames.length)
                throw Error('Unloaded animation for ' + id);
            n = part === 'body' ? target.hit : part === 'badge' ? target.bubble : target.additionalHits[0];
        }
        if (!n?.activeInHierarchy) throw Error('Inactive entrance ' + id + '/' + part);
        const b = rect(n);
        const other = part === 'building' ? g.npcDialogue.targets.flatMap(t => [rect(t.hit), rect(t.bubble)]) : [];
        for (const y of [.50, .22, .78, .10, .90]) for (const x of [.50, .25, .75, .10, .90]) {
            const p = {x:b.l + x * (b.r - b.l), y:b.t + y * (b.b - b.t)};
            if (p.x < 3 || p.x >= innerWidth - 3 || p.y < 3 || p.y >= innerHeight - 3) continue;
            if (!other.some(q => p.x >= q.l - 1 && p.x <= q.r + 1 && p.y >= q.t - 1 && p.y <= q.b + 1))
                return p;
        }
        throw Error('No exposed screen point for ' + id + '/' + part);
    }, {id, part});
}

async function panelOpened(page, npc) {
    await page.waitForFunction(({functionId: id, shopCategory}) => {
        const ui = __project.ui, s = ui.snapshot();
        if (id === 'shop') return s.page === 'shop' && ui.shopCategory === shopCategory;
        if (id === 'bestiary') return s.page === 'bestiary' && s.bestiary?.count > 0;
        return s[{strengthen:'enhancement', bloodstone:'bloodstoneUpgrade', membership:'membershipUpgrade'}[id]]?.open;
    }, npc, {timeout:6000});
}

async function visit(browser, width, height) {
    const touch = width < 700;
    const context = await browser.newContext({viewport:{width,height}, hasTouch:touch, deviceScaleFactor:width === 390 ? 2 : 1});
    const page = await context.newPage(), errors = [], warnings = [], taps = [], walks = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
        if (m.type() === 'error') errors.push(m.text());
        if (m.type() === 'warning') warnings.push(m.text());
    });
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    const tap = async (id, part) => {
        const p = await hitPoint(page,id,part);
        if (touch) await page.touchscreen.tap(p.x,p.y);
        else await page.mouse.click(p.x,p.y);
        return {id,part,point:p};
    };
    const position = () => page.evaluate(() => {
        const h = __project.game.battle.hero;
        return {x:h.x, y:h.y};
    });
    const saved = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k,localStorage[k]])));
    let stage = 'load town';
    try {
        await page.goto(new URL('?map=mengzhong',base).href);
        await waitTown(page);
        await settled(page);
        const state = await page.evaluate(() => {
            const m = __project.game.map;
            return {width:m.width, height:m.height, registry:m.scene.registrySha256, revision:m.doorstepRevision};
        });
        assert.deepEqual(state,{width:124.8,height:124.8,registry:map.scene.registrySha256,revision:map.doorstepRevision});
        assert.deepEqual(await position(),map.heroSpawn);
        await page.screenshot({path:path.join(out,'arrival-'+width+'.png')});
        stage = 'movement from spawn';
        const first = await position();
        if (touch) {
            const cdp = await context.newCDPSession(page);
            const x = Math.round(width * .24), y = Math.round(height * .66);
            const send = (type,points) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
            await send('touchStart',[{x,y}]);
            await send('touchMove',[{x:x+55,y}]);
            await page.waitForFunction(x => __project.game.battle.hero.x > x + .12, first.x, {timeout:2500});
            await send('touchEnd',[]);
            await cdp.detach();
        } else {
            await page.keyboard.down('ArrowRight');
            await page.waitForFunction(x => __project.game.battle.hero.x > x + .12, first.x, {timeout:2500});
            await page.keyboard.up('ArrowRight');
        }
        const moved = await position();
        for (const npc of services) {
            stage = 'approach ' + npc.id;
            const goal = nav.routes.find(r => r.name === npc.id).approach;
            walks.push({id:npc.id,...await approach(page,goal)});
            if (width === 390) await page.screenshot({path:path.join(out,'door-'+npc.id+'-390.png')});
            for (const part of ['badge','body', ...(npc.additionalHitAssetIds?.length ? ['building'] : [])]) {
                stage = npc.id + '/' + part;
                const tapped = await tap(npc.id,part);
                await panelOpened(page,npc);
                taps.push(tapped);
                await page.evaluate(() => __project.ui.close());
                await page.waitForFunction(() => !__project.game.paused);
            }
        }
        stage = 'portal';
        walks.push({id:'portal',...await approach(page,nav.routes.find(r => r.name === 'portal').approach)});
        const portal = await tap('portal','badge');
        await page.waitForFunction(() => __project.game.worldMap.isOpen);
        taps.push(portal);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !__project.game.worldMap.isOpen);
        stage = 'save reload';
        const stored = await saved();
        await page.reload();
        await waitTown(page);
        await settled(page);
        assert.deepEqual(await saved(),stored);
        assert.deepEqual(await position(),map.heroSpawn);
        let returned = false;
        if (width === 390) {
            stage = 'field return';
            await page.goto(new URL('?map=squareForest',base).href);
            await page.waitForFunction(() => window.__demoReady && __project.game.map.id === 'squareForest' &&
                __project.game.returnToTown?.root.activeInHierarchy && document.querySelector('#game-loading')?.hidden !== false);
            await tap('return','button');
            await waitTown(page);
            await settled(page);
            assert.deepEqual(await position(),map.heroSpawn);
            assert.equal(await page.evaluate(() => __project.game.map.scene.registrySha256), state.registry);
            returned = true;
        }
        assert.deepEqual(errors,[]);
        assert.deepEqual(warnings,[]);
        fs.writeFileSync(path.join(out,'browser-'+width+'.json'), JSON.stringify(
            {width,height,browser:browser.version(),state,movement:{first,moved,touch},walks,taps,saveReload:true,returned,errors,warnings},null,2));
        console.log('PASS',width,taps.length,'entrances,',walks.length,'game walks; return from field:',returned);
    } catch (e) {
        await page.screenshot({path:path.join(out,'qa-'+width+'-failure.png')}).catch(() => {});
        throw new Error(stage + ' at ' + width + ': ' + e.message + ' ' + JSON.stringify({errors,warnings}));
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({channel:'chrome',headless:true});
    try {
        for (const [w,h] of [[390,844],[320,568],[1280,900]]) await visit(browser,w,h);
    } finally {
        await browser.close();
    }
})().catch(e => {console.error(e); process.exitCode=1;});
