const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9400';

function ready(page, map) {
    return page.waitForFunction(id => window.__demoReady && window.__project?.game.economyReady &&
        __project.game.map.id === id, map, {timeout:90000});
}

async function clickNode(page, name) {
    const point = await page.evaluate(async name => {
        // Opening the world map changes the canvas resolution and camera projection.
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = __project.game;
        const control = game.hud.getComponentsInChildren('cc.UITransform').find(
            view => view.node.name === name && view.node.activeInHierarchy);
        const {x, y} = control.getBoundingBoxToWorld().center;
        const screen = game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x, y, z:0});
        const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
        return [rect.left + screen.x * rect.width / canvas.width, rect.bottom - screen.y * rect.height / canvas.height];
    }, name);
    await page.mouse.click(...point);
}

async function check(page) {
    await page.goto(new URL('/?test=1&map=mengzhong', origin).href);
    await ready(page, 'mengzhong');
    const {gold, diamonds, target} = await page.evaluate(() => {
        const {economy, worldMap} = __project.game;
        const region = worldMap.catalog.regions.find(row => row.id === 'zuma');
        const {amount:gold, yuanbao:diamonds} = region.teleportCost;
        economy.transaction(save => { save.gold = gold - 1; save.yuanbao = diamonds; });
        worldMap.open();
        worldMap.select(region.id);
        return {gold, diamonds, target:region.targetScene};
    });
    const travel = () => page.evaluate(() => {
        const modal = __project.game.worldMap.destination;
        return [modal.gold.string, modal.yuanbao.string, modal.confirmAction.sprite.grayscale];
    });
    assert.deepEqual(await travel(), [gold + '/' + (gold - 1), diamonds + '/' + diamonds, true]);
    await page.evaluate(() => __project.game.economy.transaction(save => { save.gold++; save.yuanbao++; }));
    assert.deepEqual(await travel(), [gold + '/' + gold, diamonds + '/' + (diamonds + 1), false]);
    await clickNode(page, 'WorldMapTravelConfirm');
    await ready(page, target);
    assert.deepEqual(await page.evaluate(() => __project.game.economy.wallet), {gold:0, yuanbao:1});

    await page.evaluate(() => {
        const battle = __project.game.battle;
        const enemy = battle.units.find(unit => unit.kind !== 'hero');
        battle.applyHit({...enemy, attrs:{...enemy.attrs, 3:100000}}, battle.hero, {dmg:10000});
    });
    await page.waitForFunction(() => __project.game.deathRecovery.root.activeInHierarchy);
    const revival = () => page.evaluate(() => {
        const modal = __project.game.deathRecovery;
        const button = modal.reviveButton;
        const captions = button.node.getComponentsInChildren('cc.Label').map(label => label.string);
        return [button.sprite.grayscale, ...captions];
    });
    const setDiamonds = amount => page.evaluate(amount =>
        __project.game.economy.transaction(save => { save.yuanbao = amount; }), amount);
    assert.deepEqual(await revival(), [true, '原地复活', '5/1']);
    await setDiamonds(20);
    assert.deepEqual(await revival(), [false, '原地复活', '5/20']);
    await setDiamonds(0);
    assert.deepEqual(await revival(), [true, '原地复活', '5/0']);
    await clickNode(page, 'DeathReviveInPlace');
    assert.equal(await page.evaluate(() => __project.game.economy.pendingDefeat), true);
    await setDiamonds(5);
    assert.deepEqual(await revival(), [false, '原地复活', '5/5']);
    await clickNode(page, 'RevivalCost');
    await page.waitForFunction(() => !__project.game.deathRecovery.root.active && !__project.game.economy.pendingDefeat);
    assert.deepEqual(await page.evaluate(() => __project.game.economy.wallet), {gold:0, yuanbao:0});

    await page.goto(new URL('/?map=attributeTrial', origin).href);
    await ready(page, 'attributeTrial');
    await clickNode(page, 'BottomNav-skills');
    await clickNode(page, 'SkillHeader-liehuo');
    const preview = await page.evaluate(() => {
        const panel = __project.ui.skills;
        const skill = panel.snapshot().skills.find(row => row.id === 'liehuo');
        const labels = panel.root.getComponentsInChildren('cc.Label');
        const amounts = ['SkillGold-liehuoValue', 'SkillYuanbao-liehuoValue'].map(name =>
            labels.find(label => label.node.activeInHierarchy && label.node.name === name).string);
        return {amounts, required:[skill.gold, skill.books]};
    });
    assert.deepEqual(preview.amounts, preview.required.map(amount => amount + '/—'));
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
    try {
        for (const [width, height] of [[320,568], [390,844], [1280,800]]) {
            const page = await browser.newPage({viewport:{width, height}}), errors = [];
            page.on('pageerror', error => errors.push(error.message));
            try {
                await check(page);
                assert.deepEqual(errors, []);
                console.log('PASS', width, 'live travel and revival costs, payment and wallet-free trial');
            } finally { await page.close(); }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
