const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.PROJECT_URL || 'http://127.0.0.1:9400/';
async function ready(page, map) {
    await page.waitForFunction(id => window.__demoReady && window.__project?.game.economyReady &&
        __project.game.map.id === id, map, { timeout: 45000 });
}
async function enter(page, map, test = false) {
    const url = new URL(base);
    url.searchParams.set('map', map);
    if (test) url.searchParams.set('test', '1');
    await page.goto(url.href);
    await ready(page, map);
}
async function selectRegion(page, id) {
    await page.evaluate(async id => {
        const map = __project.game.worldMap;
        if (!map.isOpen) await map.open();
        await map.select(id);
    }, id);
    await page.waitForFunction(() => __project.game.worldMap?.destination?.root.active);
}
async function clickGameButton(page, button) {
    const [x, y] = await page.evaluate(async button => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = __project.game, modal = g.worldMap?.destination;
        const node = button === 'revive' ? g.deathRecovery.reviveButton.sprite.node :
            button === 'home' ? g.deathRecovery.returnButton.sprite.node :
            button === 'confirm' ? modal.confirmButton : modal.template.close;
        const box = node.getComponent('cc.UITransform').getBoundingBoxToWorld();
        const screen = g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(
            { x: box.x + box.width / 2, y: box.y + box.height / 2, z: 0 });
        const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
        return [rect.x + screen.x * rect.width / canvas.width, rect.y + (1 - screen.y / canvas.height) * rect.height];
    }, button);
    await page.mouse.click(x, y);
}
const wallet = page => page.evaluate(() => __project.game.economy.wallet);

async function travel(page) {
    await enter(page, 'mengzhong');
    assert.deepEqual(await wallet(page),{gold:0,yuanbao:0});
    await page.evaluate(()=>__project.game.economy.transaction(s=>{s.gold=1000;s.yuanbao=10;}));
    const initial = await wallet(page);
    // Hold the first request after its real scene assets arrive, while the second is free to finish.
    await page.evaluate(() => {
        const g = __project.game, prepare = g.prepareMapScene.bind(g);
        g.prepareMapScene = async (map, arrival) => {
            const scene = await prepare(map, arrival);
            if (map.id === 'centipedeCave') await new Promise(resolve => { window.resumeCave = resolve; });
            return scene;
        };
    });
    await selectRegion(page, 'centipede-cave');
    await clickGameButton(page, 'confirm');
    await page.waitForFunction(() => typeof window.resumeCave === 'function');
    assert.equal(await page.evaluate(() => __project.game.worldMap.destination.confirmLabel.string), '传送中…');
    await clickGameButton(page, 'close');
    assert.deepEqual(await wallet(page), initial);
    await selectRegion(page, 'newborn-forest');
    await clickGameButton(page, 'confirm');
    await ready(page, 'squareForest');
    await page.evaluate(async () => {
        window.resumeCave();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    assert.equal(await page.evaluate(() => __project.game.map.id), 'squareForest');
    assert.deepEqual(await wallet(page), initial);
    await enter(page, 'mengzhong');
    await page.evaluate(() => {
        const g = __project.game, prepare = g.prepareMapScene.bind(g);
        g.prepareMapScene = () => {
            g.prepareMapScene = prepare;
            return Promise.reject(new Error('fixture: first preload failed'));
        };
    });
    await selectRegion(page, 'centipede-cave');
    await clickGameButton(page, 'confirm');
    await page.waitForFunction(() => {
        const game = __project.game, dialog = game.worldMap.destination;
        return game.messages.textFor(dialog) === '传送失败，请重试' && dialog.confirmLabel.string === '确认';
    });
    assert.deepEqual(await wallet(page), initial);
    await clickGameButton(page, 'confirm');
    await ready(page, 'centipedeCave');
    assert.deepEqual(await wallet(page), { ...initial, gold: initial.gold - 500 });
}

async function fallInCombat(page, { wall = false, pending = true } = {}) {
    await page.evaluate(wall => {
        const b = __project.game.battle, enemy = b.units.find(u => u.kind === 'womaLeader');
        // Set up a wounded player in front of the actual monster. Its attack triggers the normal defeat path.
        b.hero.x = wall ? 38.275718 : enemy.origin.x + 1;
        b.hero.y = wall ? -24.608852 : enemy.origin.y;
        b.hero.hp = 1;
    }, wall);
    await page.waitForFunction(pending => __project.game.deathRecovery?.root.active &&
        __project.game.economy.pendingDefeat === pending, pending, { timeout: 15000 });
}
async function recovery(page) {
    await enter(page, 'womaForestTemple');
    const before = await wallet(page);
    await fallInCombat(page, { wall: true });
    await clickGameButton(page, 'revive');
    await page.waitForFunction(() => !__project.game.deathRecovery.root.active && !__project.game.economy.pendingDefeat);
    const paid = { ...before, yuanbao: before.yuanbao - 10 };
    assert.deepEqual(await wallet(page), paid);
    await page.reload();
    await ready(page, 'womaForestTemple');
    assert.deepEqual(await wallet(page), paid);
    await fallInCombat(page);
    await page.reload();
    await ready(page, 'mengzhong');
    assert.deepEqual(await wallet(page), paid);
    assert.equal(new URL(page.url()).searchParams.get('map'), 'mengzhong');
    assert.equal(await page.evaluate(() => __project.game.economy.pendingDefeat), false);
    await enter(page, 'womaForestTemple');
    await fallInCombat(page);
    await clickGameButton(page, 'home');
    await ready(page, 'mengzhong');
    assert.deepEqual(await wallet(page), paid);
}

async function recoveryWithFailedWrites(page) {
    await page.addInitScript(() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (this === localStorage && key === 'project.player.progress' && sessionStorage.getItem('qa-quota'))
                throw new DOMException('fixture: storage full', 'QuotaExceededError');
            return write.call(this, key, value);
        };
    });
    await enter(page, 'womaForestTemple');
    const before = await wallet(page);
    await fallInCombat(page);
    await page.evaluate(() => sessionStorage.setItem('qa-quota', '1'));
    await page.reload();
    await ready(page, 'mengzhong');
    assert.equal(await page.evaluate(() => __project.game.economy.pendingDefeat), true);
    await page.evaluate(() => sessionStorage.removeItem('qa-quota'));
    await selectRegion(page, 'newborn-forest');
    await clickGameButton(page, 'confirm');
    await ready(page, 'squareForest');
    assert.deepEqual(await wallet(page), before);
    await enter(page, 'womaForestTemple');
    await page.evaluate(() => sessionStorage.setItem('qa-quota', '1'));
    await fallInCombat(page, { pending: false });
    assert.equal(new URL(page.url()).searchParams.get('map'), 'mengzhong');
    await page.reload();
    await ready(page, 'mengzhong');
    await page.evaluate(() => sessionStorage.removeItem('qa-quota'));
    assert.deepEqual(await wallet(page), before);
}

async function trialRecovery(page) {
    await enter(page, 'attributeTrial', true);
    const normalSave = await page.evaluate(() => localStorage.getItem('project.player.progress'));
    await page.evaluate(() => {
        const b = __project.game.battle, sheep = b.units.find(u => u.kind === 'sheep');
        sheep.attackRange = [100, 100];
        b.hero.x = sheep.x + 1;
        b.hero.y = sheep.y;
        b.hero.hp = 1;
    });
    await page.waitForFunction(() => __project.game.deathRecovery?.root.active && !__project.game.economy);
    assert.equal(new URL(page.url()).searchParams.get('map'), 'mengzhong');
    await page.reload();
    await ready(page, 'mengzhong');
    assert.equal(await page.evaluate(() => localStorage.getItem('project.player.progress')), normalSave);
}

async function debugInventory(page) {
    await enter(page, 'squareForest', true);
    const counts = await page.evaluate(async () => {
        const { game, store, openDebug } = __project, economy = game.economy;
        const normal = localStorage.getItem('project.player.progress');
        economy.transaction(s => {
            while (s.instances.length < 1000) economy.addInstance(s, economy.catalog[s.instances.length % economy.catalog.length].id);
        });
        const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(store), 'ownedItems');
        const add = HTMLSelectElement.prototype.add;
        let reads = 0, optionAdds = 0;
        Object.defineProperty(store, 'ownedItems', { configurable: true, get() { reads++; return descriptor.get.call(this); } });
        HTMLSelectElement.prototype.add = function (...args) { optionAdds++; return add.apply(this, args); };
        try {
            economy.claimKill('field-flow-debug', 1, 'squareForest', 'deer');
            const hidden = [reads, optionAdds];
            openDebug();
            const open = [reads, optionAdds];
            const weaponCount = document.querySelector('select[aria-label="武器"]').options.length;
            await new Promise(resolve => setTimeout(resolve, 550));
            return { hidden, open, idle: [reads, optionAdds], weaponCount, isolated: normal === localStorage.getItem('project.player.progress') };
        } finally {
            delete store.ownedItems;
            HTMLSelectElement.prototype.add = add;
            __project.closeDebug();
        }
    });
    assert.deepEqual(counts.hidden, [0, 0]);
    assert.equal(counts.open[0], 1);
    assert.ok(counts.open[1] >= 1000 && counts.weaponCount > 1);
    assert.deepEqual(counts.idle, counts.open);
    assert.ok(counts.isolated);
    return counts;
}

(async () => {
    const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-proxy-server', '--enable-unsafe-swiftshader'] });
    try {
        for (const [width, height] of [[390, 844], [320, 568], [1280, 720]]) {
            const context = await browser.newContext({ viewport: { width, height } });
            try {
                const page = await context.newPage(), errors = [];
                page.on('pageerror', error => errors.push(error.message));
                await travel(page);
                await recovery(page);
                if (width === 390) {
                    await recoveryWithFailedWrites(page);
                    await trialRecovery(page);
                }
                const inventory = await debugInventory(page);
                assert.deepEqual(errors, []);
                console.log('PASS', width, 'cancel/reselect, paid travel, paid revival, free town by reload/button, debug inventory', inventory);
            } finally { await context.close(); }
        }
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
