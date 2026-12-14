// Compare the two shipped typefaces and destination pictures through the actual Cocos panels.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const base = process.env.QA_URL || 'http://127.0.0.1:9400/';
const output = process.argv[2];
if (!output) throw new Error('Pass the directory for this release’s screenshots and measurements');
fs.mkdirSync(output, { recursive: true });

async function draw(page) {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(done)))));
}

async function clipNode(node) {
    const cc = await System.import('cc');
    const ui = node.getComponent(cc.UITransform);
    const cam = __project.game.canvas.getComponent(cc.Canvas).cameraComponent;
    const canvas = document.getElementById('GameCanvas');
    const rect = canvas.getBoundingClientRect();
    const toScreen = (x, y) => cam.worldToScreen(ui.convertToWorldSpaceAR(new cc.Vec3(x, y, 0)));
    const x0 = -ui.anchorX * ui.width, y0 = -ui.anchorY * ui.height;
    const lo = toScreen(x0, y0), hi = toScreen(x0 + ui.width, y0 + ui.height);
    const left = Math.max(0, Math.ceil(rect.left + lo.x / canvas.width * rect.width));
    const top = Math.max(0, Math.ceil(rect.top + (1 - hi.y / canvas.height) * rect.height));
    const right = Math.min(innerWidth, Math.floor(rect.left + hi.x / canvas.width * rect.width));
    const bottom = Math.min(innerHeight, Math.floor(rect.top + (1 - lo.y / canvas.height) * rect.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
}

async function inspect(browser, width, height, dpr) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
    const result = { width, height, dpr, labels: {}, previews: {}, fonts: [] };
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    try {
        await page.addInitScript(() => performance.setResourceTimingBufferSize(10000));
        await page.goto(base);
        await page.waitForFunction(() => window.__demoReady && __project.game.map.id === 'mengzhong');
        result.release = new URL(page.url()).pathname;
        async function capture(label, getNode) {
            await draw(page);
            const handle = await page.evaluateHandle(getNode);
            const clip = await handle.evaluate(clipNode);
            assert(clip.width > 8 && clip.height > 8, JSON.stringify({label, clip}));
            await page.screenshot({ path: path.join(output, width + '-' + label + '.png'), clip });
            await handle.dispose();
            return clip;
        }

        await page.evaluate(async () => {
            const g = __project.game;
            await g.popups.open('equipment');
            const weapon = g.equipmentStore.get('weapon');
            g.popups.showDetail(weapon, 'weapon');
        });
        await page.waitForFunction(() => !!__project.game.popups.detail.name.font);
        result.labels.detail = await page.evaluate(() => __project.game.popups.detail.name.string);
        await capture('detail-text', () => __project.game.popups.detail.name.node);
        await page.evaluate(async () => {
            const g = __project.game;
            g.popups.close();
            await g.popups.openTownFunction('strengthen');
            g.popups.enhancementPanel.select(g.equipmentStore.get('weapon').id);
        });
        result.labels.enhance = await page.evaluate(() => {
            const p = __project.game.popups.enhancementPanel;
            if (!p.detailOpen || !p.name.font || !p.chance.font) throw Error('Enhancement font unavailable');
            return [p.name.string, p.chance.string];
        });
        await capture('enhancement-text', () => __project.game.popups.enhancementPanel.chance.node);
        await page.evaluate(async () => {
            const g = __project.game;
            g.popups.close();
            const preview = await g.equipmentDrops.prepareOriginal();
            preview.open();
            if (preview.rows.some(r => !r.label.font)) throw Error('Pickup font unavailable');
        });
        result.labels.pickup = await page.evaluate(() => __project.game.equipmentDrops.originalPreview.rows.map(r => r.label.string));
        await capture('pickup-text', () => __project.game.equipmentDrops.originalPreview.rows[1].label.node);
        const destinations = await page.evaluate(async () => {
            const g = __project.game;
            g.equipmentDrops.originalPreview.close();
            if (!await g.worldMap.open()) throw Error('Cannot open map');
            return g.worldMap.catalog.regions.filter(r => r.visible && r.id !== g.worldMap.catalog.current).map(r => r.id);
        });
        assert.equal(destinations.length, 8);
        for (const id of destinations) {
            const size = await page.evaluate(async id => {
                const map = __project.game.worldMap;
                await map.select(id);
                const frame = map.destination.currentPreview;
                if (map.selected !== id || !frame?.texture) throw Error('Missing preview: ' + id);
                return [frame.texture.width, frame.texture.height];
            }, id);
            const clip = await capture(id, () => __project.game.worldMap.destination.preview.getChildByName('TravelMapPreviewArtwork'));
            result.previews[id] = { size, clip };
        }
        result.fonts = await page.evaluate(() => performance.getEntriesByType('resource')
            .filter(r => /\.(ttf|otf)(\?|$)/i.test(r.name))
            .map(r => ({ url: r.name, bytes: r.encodedBodySize })));
        assert.equal(result.fonts.length, 2);
        assert.deepEqual(errors, []);
        return result;
    } finally { await page.close(); }
}

(async () => {
    const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader']});
    try {
        const results = [];
        for (const [width, height, dpr] of [[320,693,2], [390,844,3], [1280,900,1]]) {
            results.push(await inspect(browser, width, height, dpr));
        }
        fs.writeFileSync(path.join(output, 'ui-art.json'), JSON.stringify(results, null, 2));
        console.log('PASS: Cocos equipment, enhancement and pickup fonts, 24 destination views, ' + output);
    } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode=1; });

