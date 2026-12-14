const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const map = require('./installed-map.json');
const art = require('./registration.json');
const out = path.resolve(__dirname, '../../../../outputs', path.basename(__dirname));
const routes = require(path.join(out,'navigation.json')).routes;
const base = process.env.TOWN_QA_URL || 'http://127.0.0.1:9400/';
const size = {width:390,height:844};
const waitTown = page => page.waitForFunction(() => window.__demoReady &&
    window.__project?.game?.map.id === 'mengzhong' && __project.ui.phase === 'ready', null, {timeout:90000});
const settle = page => page.waitForFunction(() => {
    const scene = __project.game.sharedMapScene;
    return !scene.pending && scene.committed === scene.wanted && !scene.waitingForView;
});

async function walk(page, name) {
    const {goal} = routes.find(r => r.name === name);
    await page.evaluate(goal => {
        const g = __project.game, b = g.battle;
        b.navigateTo(goal);
        let ticks = 0;
        while (b.navigationPath.length && ticks++ < 3500) b.step();
        if (Math.hypot(b.hero.x - goal.x,b.hero.y - goal.y) >= .31) throw Error('Walk failed');
        g.updateWorld(1,true);
    },goal);
    await settle(page);
}

async function tap(page, name, touch) {
    await page.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const p = await page.evaluate(name => {
        const g = __project.game, el = document.querySelector('canvas'), r = el.getBoundingClientRect();
        const t = g.npcDialogue?.targets.find(t => t.npc.id === name);
        const node = t?.additionalHits[0] || (name === 'portal' ? g.worldMap.bubble :
            name === 'field' ? g.worldMap.markers[0].node :
            name === 'confirm' ? g.worldMap.destination.confirmButton : g.returnToTown.root);
        if (!node.activeInHierarchy) throw Error('Inactive control ' + name);
        const c = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(node.worldPosition);
        return [r.left + c.x * r.width / el.width, r.bottom - c.y * r.height / el.height];
    }, name);
    const {width,height} = page.viewportSize();
    assert.ok(p[0] > 0 && p[0] < width && p[1] > 0 && p[1] < height,
              'Off-screen control ' + name + ' ' + p);
    if (touch) await page.touchscreen.tap(...p);
    else await page.mouse.click(...p);
}

async function verify(browser,width,height){
    const touch = width < 600;
    const context = await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:1});
    const page = await context.newPage();
    const errors = [];
    let stage = 'initial load';
    page.on('pageerror',e => errors.push(e.message));
    page.on('console',m => {if (m.type() === 'error') errors.push(m.text());});
    page.on('response',r => {if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());});
    try {
        await page.goto(new URL('?map=mengzhong',base).href);
        await waitTown(page);
        await settle(page);
        const live = await page.evaluate(() => {
            const g = __project.game;
            return {registry:g.map.scene.registrySha256, revision:g.map.revision,
                    targets:g.npcDialogue.targets.map(t => t.npc.id).sort(),
                    animated:g.sharedMapScene.animated.size};
        });
        assert.deepEqual(live,{registry:map.scene.registrySha256,revision:map.revision,
            targets:['jeweller','north','tailor','weapons'],animated:0});
        for (const [id, panel] of [['north','enhancement'], ['weapons','shop'],
            ['jeweller','shop'], ['tailor','shop']]) {
            stage = id + ' entrance';
            await walk(page,id);
            await tap(page,id,touch);
            await page.waitForFunction(panel => __project.ui.snapshot()[panel]?.open ||
                __project.ui.snapshot().page === panel,panel,{timeout:5000});
            await page.evaluate(() => __project.ui.close());
            await page.waitForFunction(() => !__project.game.paused);
        }
        if (width === size.width) {
            for (const id of [...art.buildings.map(b => b.id),'laundryFront']) {
                stage = id + ' image';
                await walk(page,id);
                const asset = id === 'laundryFront' ? art.laundryRack.id : id;
                assert.ok(await page.evaluate(asset => __project.game.objects.children.some(n =>
                    n.sharedMapAssetId === asset && n.activeInHierarchy &&
                    n.getComponent('cc.Sprite')?.spriteFrame),asset),'Unloaded texture ' + asset);
                await page.screenshot({path:path.join(out,id+'.png')});
            }
        }
        await walk(page,'plaza');
        stage = 'opening world map';
        await tap(page,'portal',touch);
        await page.waitForFunction(() => __project.game.worldMap.isOpen &&
            __project.game.worldMap.markers.length === 7, null, {timeout:8000});
        const field = await page.evaluate(() => __project.game.worldMap.markers[0].region.targetScene);
        await page.evaluate(() => __project.game.economy.transaction(s => { s.gold=1000000; s.yuanbao=100000; }));
        stage = 'choosing field ' + field;
        await tap(page,'field',touch);
        await page.waitForFunction(() => __project.game.worldMap.selected &&
            __project.game.worldMap.destination?.root.activeInHierarchy, null, {timeout:8000});
        stage = 'travel to ' + field;
        await tap(page,'confirm',touch);
        await page.waitForFunction(id => window.__demoReady && __project.game.map.id === id &&
            __project.game.returnToTown?.root.activeInHierarchy,field,{timeout:90000});
        stage = 'return to town';
        await tap(page,'return',touch);
        await waitTown(page);
        await settle(page);
        assert.equal(await page.evaluate(() => __project.game.map.scene.registrySha256),map.scene.registrySha256);
        assert.deepEqual(errors,[]);
        const result = {width,height,live,release:new URL(page.url()).pathname,shops:4,returnedFrom:field,errors};
        fs.writeFileSync(path.join(out,'browser-'+width+'.json'),JSON.stringify(result,null,2));
        console.log('PASS',width,live.targets.join(','),field,result.release);
    } catch (error) {
        await page.screenshot({path:path.join(out,'browser-failure-'+width+'.png')}).catch(() => {});
        throw new Error(width + ' ' + stage, {cause:error});
    } finally {
        await context.close();
    }
}

(async () => {
    const browser = await chromium.launch({channel:'chrome',headless:true});
    try {
        const results = await Promise.allSettled([verify(browser,320,568),verify(browser,390,844),verify(browser,1280,900)]);
        for (const r of results) if (r.status === 'rejected') console.error(r.reason);
        if (results.some(r => r.status === 'rejected')) process.exitCode = 1;
    } finally {
        await browser.close();
    }
})().catch(error => {console.error(error); process.exitCode=1;});
