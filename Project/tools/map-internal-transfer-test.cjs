const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function run(page) {
    const errors = [];
    let documents = 0;
    page.on('request', r => {if (r.resourceType() === 'document' && r.isNavigationRequest()) documents++;});
    page.on('pageerror', e => errors.push(e.stack));
    page.on('console', m => {if (m.type() === 'error') errors.push(m.text());});
    const base = process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9400';
    await page.goto(new URL('/?map=mengzhong&test=1', base).href);
    await page.waitForFunction(() => window.__demoReady && window.__project?.game?.economyReady, null, {timeout:90000});
    const start = await page.evaluate(async () => {
        const g = window.__project.game;
        const cost = g.worldMap.catalog.regions.find(r => r.id === 'centipede-cave').teleportCost;
        g.economy.transaction(save => {save.gold = cost.amount + 17; save.yuanbao = cost.yuanbao ?? 0;});
        let error = '';
        try { await g.switchMap('centipedeCave', {gold:Number.MAX_SAFE_INTEGER, yuanbao:0}); }
        catch (e) { error = e.message; }
        g.worldMap.open();
        g.worldMap.select('centipede-cave');
        return {stamp:performance.timeOrigin, error};
    });
    assert.equal(start.error, '金币不足');
    const requests = documents;
    for (const [control, target] of [['confirm','centipedeCave'], ['return','mengzhong']]) {
        const point = await page.evaluate(async control => {
            const g = window.__oldGame = window.__project.game;
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            const node = control === 'confirm' ? g.worldMap.destination.confirmButton : g.returnToTown.root;
            const {x, y} = node.getComponent('cc.UITransform').getBoundingBoxToWorld().center;
            const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x, y, z:0});
            const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
            return [rect.left + screen.x * rect.width / canvas.width, rect.bottom - screen.y * rect.height / canvas.height];
        }, control);
        await page.mouse.click(...point);
        await page.waitForFunction(id => window.__demoReady && window.__project?.game !== window.__oldGame &&
            window.__project?.game?.economyReady && window.__project.game.map.id === id, target, {timeout:60000});
        assert.deepEqual(await page.evaluate(() => window.__project.game.economy.wallet), {gold:17, yuanbao:0});
        assert.equal(documents, requests);
        assert.equal(await page.evaluate(() => performance.timeOrigin), start.stamp);
    }
    assert.deepEqual(errors, []);
    console.log('PASS same-document travel and return, single fare, insufficient funds');
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
    try { await run(await browser.newPage({viewport:{width:390, height:844}})); }
    finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});



