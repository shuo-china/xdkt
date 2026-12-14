const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const reportDir = process.env.PROJECT_TEST_REPORT || path.resolve(__dirname, '../reports/warehouse-browser-test');
fs.mkdirSync(reportDir, { recursive: true });

async function point(page, name) {
    return page.evaluate(targetName => {
        const g = window.__project.game;
        function find(n) {
            if (!n.activeInHierarchy) return null;
            if (n.name === targetName) return n;
            for (const c of n.children) {
                const r = find(c);
                if (r) return r;
            }
            return null;
        }
        const n = find(g.hud);
        if (!n) throw new Error('Missing active UI ' + targetName);
        const cam = g.canvas.getComponent('cc.Canvas').cameraComponent;
        const h = cam.orthoHeight * 2;
        const w = h * cam.camera.aspect;
        const r = document.querySelector('canvas').getBoundingClientRect();
        return {
            x: r.x + (n.worldPosition.x - g.canvas.worldPosition.x + w / 2) * r.width / w,
            y: r.y + (g.canvas.worldPosition.y + h / 2 - n.worldPosition.y) * r.height / h,
        };
    }, name);
}

async function frame(page) {
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function main() {
    const baseUrl = process.env.PROJECT_TEST_URL || 'http://127.0.0.1:9400/';
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const context = await browser.newContext({
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => {
            if (m.type() === 'error') errors.push(m.text());
        });

        // Open Mengzhong Town in test mode and seed a few bag items via economy store
        await page.goto(`${baseUrl}?test=1&map=mengzhong`);
        await page.waitForFunction(() => window.__demoReady && window.__project?.ui?.phase === 'ready');

        // Seed 3 distinct items into the player's economy store (local save) so we can deposit/sort/withdraw/recycle-check
        const seeded = await page.evaluate(() => {
            const eco = window.__project.game.economy;
            const catalog = eco.catalog;
            const wStarter = catalog.find(i => i.tier === '入门' && i.kind === 'weapon');
            const wGrowth = catalog.find(i => i.tier === '成长' && i.kind === 'weapon');
            const ringStarter = catalog.find(i => i.tier === '入门' && i.kind === 'ring');
            eco.grantVerifiedGiftReward('wh_browser_seed', { gold: 500000, yuanbao: 0 });
            const id1 = eco.buyEquipment(wStarter.id);
            const id2 = eco.buyEquipment(wGrowth.id);
            const id3 = eco.buyEquipment(ringStarter.id);
            return { id1, id2, id3 };
        });
        await frame(page);

        // Open real Warehouse via __project.openWarehouse()
        await page.evaluate(() => window.__project.openWarehouse());
        await page.waitForFunction(() => window.__project.ui.state.page === 'warehouse');
        await frame(page);

        const tapNode = async name => {
            const p = await point(page, name);
            await page.touchscreen.tap(p.x, p.y);
            await frame(page);
        };

        // Initial snapshot: 0 stored, 3 bag items
        let snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.equal(snap.capacity, 60);
        assert.equal(snap.count, 0);
        assert.ok(snap.bagIds.includes(seeded.id1));
        assert.ok(snap.bagIds.includes(seeded.id2));
        assert.ok(snap.bagIds.includes(seeded.id3));

        // Tap bag items directly to deposit into warehouse (1-tap, no detail popup)
        await tapNode('WarehouseBackpackSlotsItem-' + seeded.id1);
        await tapNode('WarehouseBackpackSlotsItem-' + seeded.id2);
        snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.equal(snap.count, 2);
        assert.deepEqual(snap.warehouseIds, [seeded.id1, seeded.id2]);
        assert.equal(snap.bagIds.includes(seeded.id1), false);
        assert.equal(snap.bagIds.includes(seeded.id2), false);
        assert.equal(snap.bagIds.includes(seeded.id3), true);

        // Tap sort button -> growth weapon (id2) moves before starter weapon (id1)
        await tapNode('WarehouseSort');
        await page.waitForTimeout(150);
        await frame(page);
        snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.deepEqual(snap.warehouseIds, [seeded.id2, seeded.id1]);

        // Screenshot of active warehouse UI at 390x844
        await page.screenshot({ path: path.join(reportDir, 'warehouse-390.png') });

        // Test category tab filtering on lower backpack grid
        await tapNode('WarehouseCategory-ring');
        snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.equal(snap.category, 'ring');
        assert.deepEqual(snap.bagIds, [seeded.id3]);

        await tapNode('WarehouseCategory-weapon');
        snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.equal(snap.category, 'weapon');
        assert.equal(snap.bagIds.length, 0);

        await tapNode('WarehouseCategory-all');

        // Verify stored items do NOT show in Equipment page backpack or Recycle page, and survive auto-recycle
        await page.evaluate(() => window.__project.ui.close());
        await frame(page);
        await page.evaluate(() => window.__project.ui.open('equipment', { origin: 'navigation' }));
        await frame(page);
        const eqVisible = await page.evaluate(() => window.__project.ui.snapshot().visibleIds);
        assert.equal(eqVisible.includes(seeded.id1), false);
        assert.equal(eqVisible.includes(seeded.id2), false);
        assert.equal(eqVisible.includes(seeded.id3), true);

        await page.evaluate(() => window.__project.ui.close());
        await frame(page);
        await page.evaluate(() => {
            const eco = window.__project.game.economy;
            eco.saveAutoRecycle({ enabled: true, tiers: ['入门', '成长'] });
        });
        await frame(page);

        // Reload page with ?warehouse=1 test entry and verify persistence + survival of warehouse items
        await page.goto(`${baseUrl}?test=1&map=mengzhong&warehouse=1`);
        await page.waitForFunction(() => window.__demoReady && window.__project?.ui?.state?.page === 'warehouse');
        await frame(page);

        snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.equal(snap.count, 2);
        assert.deepEqual(snap.warehouseIds, [seeded.id2, seeded.id1]);
        assert.equal(snap.bagIds.includes(seeded.id3), false); // bag item was auto-recycled, warehouse items survived!

        // Tap warehouse item directly to withdraw back to backpack
        await tapNode('WarehouseSlotsItem-' + seeded.id2);
        snap = await page.evaluate(() => window.__project.ui.snapshot().warehouse);
        assert.equal(snap.count, 1);
        assert.deepEqual(snap.warehouseIds, [seeded.id1]);
        assert.ok(snap.bagIds.includes(seeded.id2));

        // Verify masked-out buffer row does not intercept taps outside viewport
        await page.evaluate(() => {
            const eco = window.__project.game.economy;
            const ring = eco.catalog.find(i => i.tier === '入门' && i.kind === 'ring');
            for (let i = 0; i < 20; i++) {
                const id = eco.buyEquipment(ring.id);
                eco.depositToWarehouse(id);
            }
        });
        await frame(page);
        const beforeCount = await page.evaluate(() => window.__project.ui.snapshot().warehouse.count);
        // Scroll down 1.2 rows so row 0 (id1) is scrolled above the viewport into the masked buffer zone
        await page.evaluate(() => {
            const panel = window.__project.ui['warehousePanel'];
            panel['warehouseGrid'].scroll.scrollToOffset({ x: 0, y: 135 }, 0);
            panel['warehouseGrid']['render']();
        });
        await frame(page);
        // Tapping the masked-out row 0 cell must be ignored because it is outside the viewport bounds
        const maskedPos = await point(page, 'WarehouseSlotsItem-' + seeded.id1);
        await page.touchscreen.tap(maskedPos.x, maskedPos.y);
        await frame(page);
        const afterMaskedTapCount = await page.evaluate(() => window.__project.ui.snapshot().warehouse.count);
        assert.equal(afterMaskedTapCount, beforeCount, 'Masked buffer cell outside viewport must not withdraw on tap');

        // Verify warehouse cannot be opened outside Mengzhong Town (e.g. field map)
        await page.goto(`${baseUrl}?test=1&map=squareForest&warehouse=1`);
        await page.waitForFunction(() => window.__demoReady && window.__project?.ui?.phase === 'ready');
        await frame(page);
        assert.equal(await page.evaluate(() => window.__project.ui.state.page), null);
        await page.evaluate(() => window.__project.openWarehouse());
        await frame(page);
        assert.equal(await page.evaluate(() => window.__project.ui.state.page), null);

        assert.deepEqual(errors, [], 'Unexpected browser errors: ' + errors.join('; '));
        console.log('warehouse-browser-test.cjs: all browser checks passed');
    } finally {
        await browser.close();
    }
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
