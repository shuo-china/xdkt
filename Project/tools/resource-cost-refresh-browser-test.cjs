const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.PROJECT_TEST_ORIGIN || 'http://127.0.0.1:9400';
const costText = amount => amount >= 10000 ? String(Math.floor(amount / 1000) / 10) + 'W' : String(amount);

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
    assert.deepEqual(await travel(), [costText(gold, gold - 1), costText(diamonds, diamonds), true]);
    await page.evaluate(() => __project.game.economy.transaction(save => { save.gold++; save.yuanbao++; }));
    assert.deepEqual(await travel(), [costText(gold, gold), costText(diamonds, diamonds + 1), false]);
    await clickNode(page, 'WorldMapTravelConfirm');
    await ready(page, target);
    assert.deepEqual(await page.evaluate(() => __project.game.economy.wallet), {gold:0, yuanbao:1});

    await page.evaluate(() => __project.game.economy.transaction(save => { save.gold = 1234; save.yuanbao = 1000000; }));
    assert.deepEqual(await page.evaluate(() => {
        const {topHud} = __project.game;
        return [topHud.goldLabel.string, topHud.yuanbaoLabel.string];
    }), ['1234', '100W']);
    await clickNode(page, 'RandomScrollButton');
    await page.waitForFunction(() => __project.game.randomScroll.purchaseOpen);
    const price=await page.evaluate(()=>Number(__project.game.randomScroll.cost.label.string));
    await page.evaluate(()=>__project.game.randomScroll.select(2));
    assert.equal(await page.evaluate(() => __project.game.randomScroll.cost.label.string), costText(2*price,1234));
    await page.evaluate(()=>__project.game.randomScroll.buy());
    const afterGold=1234-2*price;
    assert.deepEqual(await page.evaluate(() => __project.game.economy.wallet), {gold:afterGold, yuanbao:1000000});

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
    const revivalFee=Number((await revival())[2]);
    assert(revivalFee>0);
    assert.equal((await revival())[2],costText(revivalFee,1000000));
    await setDiamonds(revivalFee*2);
    assert.equal((await revival())[0],false);
    assert.equal((await revival())[2],costText(revivalFee,revivalFee*2));
    await setDiamonds(revivalFee-1);
    assert.equal((await revival())[0],true);
    assert.equal((await revival())[2],costText(revivalFee,revivalFee-1));
    await clickNode(page, 'DeathReviveInPlace');
    assert.equal(await page.evaluate(() => __project.game.economy.pendingDefeat), true);
    assert.deepEqual(await page.evaluate(() => __project.game.economy.wallet), {gold:afterGold, yuanbao:revivalFee-1});
    await setDiamonds(revivalFee);
    assert.equal((await revival())[0],false);
    assert.equal((await revival())[2],costText(revivalFee,revivalFee));
    await clickNode(page, 'RevivalCost');
    await page.waitForFunction(() => !__project.game.deathRecovery.root.active && !__project.game.economy.pendingDefeat);
    assert.deepEqual(await page.evaluate(() => __project.game.economy.wallet), {gold:afterGold, yuanbao:0});

    const rewards = await page.evaluate(() => {
        const game = __project.game;
        const {feed} = game.equipmentDrops;
        feed.clear();
        feed.notifyRewards('currency-format-test', [
            {kind:'experience',amount:3800}, {kind:'gold',amount:1234}, {kind:'yuanbao',amount:1000000},
        ]);
        feed.update(.5, false);
        game.messages.showReward(game, {gold:1234, yuanbao:1000000});
        return {feed:feed.rows.slice(0, 3).map(row => row.label.string), toast:game.messages.textFor(game)};
    });
    assert.deepEqual(rewards, {feed:['+100W', '+1234', '+3,800'], toast:'+100W +1234'});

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
    assert.deepEqual(preview.amounts, preview.required.map(amount => costText(amount, null)));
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
                console.log('PASS', width, 'live travel, scroll and revival costs, exact payments, compact rewards and wallet-free trial');
            } finally { await page.close(); }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
