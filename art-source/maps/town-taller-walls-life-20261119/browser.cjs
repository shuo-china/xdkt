const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const {run} = require('../town-art-redraw-20261118/browser.cjs');

const revision = path.basename(__dirname);
const project = path.resolve(__dirname, '../../..');
const out = path.resolve(project, '../outputs', revision);
const liveSmoke = process.argv.includes('--live-smoke');
const screenshots = liveSmoke ? path.join(out, 'live') : out;
const map = require('./installed-map.json');
const nav = require(path.join(out, 'navigation-cells.json'));
const baseline = '71f7259687e547e7';
const base = process.env.TOWN_QA_URL || 'http://127.0.0.1:9400/';
const comparisonPoints = [['rear', 2090, 2295], ['front', 3410, 4495]];
const world = (x,y) => ({x:(x-3072)/64,y:(3072-y)/64});
const frames = page => page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)))));

function nearestPoint(sx,sy) {
    const goal = world(sx,sy);
    let nearest, distance = Infinity;
    for (const id of nav.reachable) {
        const x = -48 + (id%nav.columns + .5)/2;
        const y = 48 - (Math.floor(id/nav.columns) + .5)/2;
        const d = Math.hypot(x-goal.x, y-goal.y);
        if (d < distance) {
            distance = d;
            nearest = {x,y};
        }
    }
    assert(distance < 3, JSON.stringify({sx,sy,distance}));
    return nearest;
}

async function moveCamera(page, point) {
    await page.evaluate(point => {
        const g = __project.game;
        if (!g.battle.canOccupy(point.x, point.y, g.battle.hero.radius)) throw Error('Invalid approach');
        Object.assign(g.battle.hero, point);
        g.battle.setInput(0,0);
        g.updateWorld(10);
    }, point);
    await page.waitForFunction(() => {
        const s = __project.game.sharedMapScene;
        return !s.pending && s.committed === s.wanted;
    });
    await frames(page);
}

async function checkTown(page, width, approach, drawn) {
    assert.equal(await page.evaluate(() => __project.game.map.ambienceRevision), revision);
    const scenes = [];
    for (const p of map.scene.props.filter(p => p.role === 'ambience')) {
        // Put the hero in a separate patch of grass while preserving a normal game camera.
        await approach(page, nearestPoint(p.x+30, p.y+150));
        const hit = await page.evaluate(key => {
            const game = __project.game, scene = game.sharedMapScene;
            const id = scene.placements.findIndex(p => p.id === key);
            const visual = scene.live.get(id), placement = scene.placements[id];
            const root = visual.node, ui = root.getComponent('cc.UITransform');
            const motion = scene.animationSnapshot().some(p => p.assetId === key);
            const configured = game.npcDialogue.targets.some(t => t.npc.assetId === key);
            const point = root.position.clone();
            const bounds = ui.getBoundingBoxToWorld();
            point.set(bounds.x + bounds.width * (key==='ambient-angler' ? .34 : .24), bounds.y+bounds.height*.56, 0);
            const screen = game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(point);
            const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
            return {x:rect.x+screen.x*rect.width/canvas.width, y:rect.y+(canvas.height-screen.y)*rect.height/canvas.height,
                loaded:visual.sprite.enabledInHierarchy && visual.sprite.spriteFrame === scene.frames.get(placement.texture),
                active:root.activeInHierarchy, configured, motion, overlays:root.children.length};
        },p.assetId);
        assert(hit.loaded && hit.active && !hit.configured && !hit.motion && hit.overlays===0, p.assetId);
        assert(hit.x>=0 && hit.x<width && hit.y>0 && hit.y<page.viewportSize().height, JSON.stringify(hit));
        const before = await page.evaluate(() => ({ui:__project.ui.snapshot(), paused:__project.game.paused}));
        if (width < 720) await page.touchscreen.tap(hit.x,hit.y);
        else await page.mouse.click(hit.x,hit.y);
        await drawn(page);
        assert.deepEqual(await page.evaluate(() => ({ui:__project.ui.snapshot(), paused:__project.game.paused})),before);
        if (width===390) await page.screenshot({path:path.join(screenshots,p.assetId+'-game.png')});
        scenes.push({id:p.assetId, hit});
    }
    for (const [side,x,y] of comparisonPoints) {
        await approach(page, nearestPoint(x,y));
        const opened = await page.evaluate(side => {
            const s = __project.game.sharedMapScene;
            return Array.from(s.visible).filter(id => s.placements[id].id?.startsWith(side+'-wall-') &&
                s.live.get(id)?.sprite.spriteFrame === s.frames.get(s.placements[id].texture)).length;
        },side);
        assert(opened > 0, side);
        if (width===390) await page.screenshot({path:path.join(screenshots,'wall-'+side+'-after.png')});
    }
    return {scenes, collisionAndActorScaleShared:true};
}

async function compareAndWalk() {
    const browser = await chromium.launch({channel:'chrome',headless:true});
    try {
        const preview = await browser.newPage();
        await preview.goto(pathToFileURL(path.join(out,'playable/preview.html')).href);
        await preview.waitForFunction(() => window.__scene?.ready);
        const route = await preview.evaluate(() => __scene.traverseAll());
        assert(route.ok && route.results.length===40 && route.results.every(r => r.ok));
        fs.writeFileSync(path.join(out,'playable/chrome-navigation.json'),JSON.stringify(route,null,2));
        await preview.close();
        if (process.argv.includes('--preview-only')) return;
        const previous = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
        const entry = new URL('/v/'+baseline+'/',base).href;
        const failures = [];
        previous.on('pageerror', e => failures.push(String(e)));
        previous.on('response', r => { if (r.status()>=400) failures.push(r.status()+' '+r.url()); });
        await previous.route(entry+'?*',route => route.fulfill({
            path:path.join(project,'build/mobile-web',baseline,'index.html'),contentType:'text/html'
        }));
        await previous.goto(entry+'?map=mengzhong');
        await previous.waitForFunction(() => window.__demoReady && __project.game.npcDialogue?.targets.length===7);
        assert.equal(await previous.evaluate(() => __project.game.map.ambienceRevision),undefined);
        for (const [side,x,y] of comparisonPoints) {
            await moveCamera(previous, nearestPoint(x,y));
            await previous.screenshot({path:path.join(out,'wall-'+side+'-before.png')});
        }
        assert.deepEqual(failures,[]);
    } finally {
        await browser.close();
    }
}

(async() => {
    if (liveSmoke) fs.mkdirSync(screenshots,{recursive:true});
    else await compareAndWalk();
    if (!process.argv.includes('--preview-only')) {
        await run({out:screenshots,checkEnvironment:checkTown,widths:liveSmoke ? [390] : [390,320,1280]});
    }
})().catch(err => {console.error(err);process.exitCode=1;});
