const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');

const base = process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9401';
const destinations = [
    ['newborn-forest', 'squareForest', 0, 0], ['centipede-cave', 'centipedeCave', 500, 0],
    ['lost-desert', 'lostDesert', 1500, 0], ['stone-tomb', 'lostDesert', 1500, 0],
    ['woma', 'womaForestTemple', 3000, 10], ['zuma', 'womaTemple', 6000, 20],
    ['demon-dragon', 'demonDragonWasteland', 12000, 40], ['fire-dragon', null, 0, 0]
];

function ready(page, id) {
    return page.waitForFunction(id => window.__demoReady && window.__project?.game.economyReady &&
        __project.game.map.id === id, id, {timeout:90000});
}

async function clickButton(page, name) {
    const position = await page.evaluate(async name => {
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = __project.game;
        const control = game.hud.getComponentsInChildren('cc.UITransform').find(t => t.node.name === name && t.node.activeInHierarchy);
        const {x, y} = control.getBoundingBoxToWorld().center;
        const point = game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x, y, z:0});
        const canvas = document.querySelector('canvas'), bounds = canvas.getBoundingClientRect();
        return [bounds.left + point.x * bounds.width / canvas.width, bounds.bottom - point.y * bounds.height / canvas.height];
    }, name);
    await page.mouse.click(...position);
}

const setWallet = (page, amounts) => page.evaluate(money => {
    __project.game.economy.transaction(save => Object.assign(save, money));
}, amounts);
const wallet = page => page.evaluate(() => __project.game.economy.wallet);

async function check(page, [id, target, gold, yuanbao]) {
    // Use a zero-balance beginner, exact change, and a veteran with money left after travel.
    const surplus = id === 'demon-dragon' ? {gold:71, yuanbao:3} : {gold:0, yuanbao:0};
    const funds = {gold:gold + surplus.gold, yuanbao:yuanbao + surplus.yuanbao};
    await setWallet(page, funds);
    await page.evaluate(id => {const map = __project.game.worldMap; map.open(); map.select(id);}, id);
    const quote = await page.evaluate(() => {
        const modal = __project.game.worldMap.destination;
        return [modal.resourcesRow.active, modal.gold.node.activeInHierarchy ? modal.gold.string : null,
            modal.yuanbao.node.activeInHierarchy ? modal.yuanbao.string : null, modal.confirmLabel.string];
    });
    assert.deepEqual(quote, [gold > 0 || yuanbao > 0, gold ? gold + '/' + funds.gold : null,
        yuanbao ? yuanbao + '/' + funds.yuanbao : null, target ? '确认' : '暂未开放']);
    assert.deepEqual(await wallet(page), funds);

    if (id === 'centipede-cave') {
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !__project.game.worldMap.destination.root.activeInHierarchy);
        assert.deepEqual(await wallet(page), funds);
        await page.evaluate(id => {const map = __project.game.worldMap; map.open(); map.select(id);}, id);
    }
    if (gold > 0 || yuanbao > 0) {
        for (const [currency, cost, warning] of [['gold', gold, '金币不足'], ['yuanbao', yuanbao, '钻石不足']]) {
            if (cost === 0) continue;
            const short = {...funds, [currency]:cost - 1};
            await setWallet(page, short);
            await clickButton(page, 'WorldMapTravelConfirm');
            await page.waitForFunction(text => __project.game.messages.current?.text === text, warning);
            assert.equal(await page.evaluate(() => __project.game.map.id), 'mengzhong');
            assert.deepEqual(await wallet(page), short);
        }
        await setWallet(page, funds);
    }
    if (id === 'demon-dragon') {
        if (process.env.PROJECT_TEST_OUTPUT) {
            await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
            await page.screenshot({path:path.join(process.env.PROJECT_TEST_OUTPUT, 'magic-dragon-fare-390.png')});
        }
        await page.evaluate(async () => {
            const {director} = await window.System.import('cc');
            director.loadScene = (name, callback) => {
                callback(new Error('Simulated destination load failure'));
                return false;
            };
        });
        await clickButton(page, 'WorldMapTravelConfirm');
        await page.getByRole('button', {name:'重新加载'}).click();
        await ready(page, 'mengzhong');
        assert.deepEqual(await wallet(page), funds);
        await page.evaluate(id => {const map = __project.game.worldMap; map.open(); map.select(id);}, id);
    }
    await clickButton(page, 'WorldMapTravelConfirm');
    if (target) {
        await ready(page, target);
        assert.equal(new URL(page.url()).searchParams.get('map'), target);
        assert.deepEqual(await wallet(page), surplus);
        if (id === 'demon-dragon') {
            await page.reload();
            await ready(page, target);
            assert.deepEqual(await wallet(page), surplus);
        }
        await clickButton(page, 'ReturnToTown');
        await ready(page, 'mengzhong');
    } else {
        await page.waitForFunction(() => __project.game.messages.current?.text === '火龙暂未开放');
        assert.equal(await page.evaluate(() => __project.game.map.id), 'mengzhong');
    }
    assert.deepEqual(await wallet(page), surplus);
    console.log('PASS', id, target || 'closed', gold, yuanbao);
}

(async () => {
    const browser = await chromium.launch({channel: 'chrome', args: ['--enable-unsafe-swiftshader']});
    try {
        const page = await browser.newPage({viewport:{width:390, height:844}});
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', message => {if (['error','warning'].includes(message.type())) errors.push(message.text());});
        await page.goto(new URL('/?map=mengzhong', base).href);
        await ready(page, 'mengzhong');
        const rewards = await page.evaluate(() => [
            ['centipedeCave','steelFangSpiderNew'], ['centipedeCave','blackJawSpider'],
            ['womaForestTemple','womaGuard'], ['womaTemple','zumaStatue'], ['womaTemple','zumaGuardian']
        ].map(([map, kind]) => __project.game.economy.rewardPlan(map, kind).reward.experience));
        assert.deepEqual(rewards, [19, 28, 150, 425, 595]);
        for (const entry of destinations) await check(page, entry);
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
