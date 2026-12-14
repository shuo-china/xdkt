const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const registration = require('../../art-source/ui/thunder-gloves-approved-pair-20261112/registration.json');
const itemId = process.env.THUNDER_GLOVE_ITEM_ID || registration.receipts[0].id;
const variant = itemId.includes('strengthened') ? 'enhanced' : 'ordinary';
const receipt = registration.receipts.find(r => r.id === itemId);
assert.ok(receipt, 'Missing approved item mapping');
const item = require('../../assets/resources/data/backpack-catalog.json').items.find(i => i.id === itemId);
const uuid = JSON.parse(fs.readFileSync(path.join(root, receipt.runtime + '.meta'), 'utf8')).uuid;
const base = process.env.THUNDER_GLOVE_QA_URL || 'http://127.0.0.1:9400';
const mainSmoke = process.env.THUNDER_GLOVE_MAIN_SMOKE === '1';
const screenshotPrefix = `${mainSmoke ? 'main' : 'chrome'}-${variant}`;
const frame = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function click(p, name, touch) {
  const point = await p.evaluate(name => {
    const g = window.__project.game;
    function find(n) {
      if (!n.activeInHierarchy) return null;
      if (n.name === name) return n;
      for (const child of n.children) { const found = find(child); if (found) return found; }
    }
    const node = find(g.hud); if (!node) throw Error('Missing ' + name);
    const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
    const h = camera.orthoHeight * 2, w = h * camera.camera.aspect;
    const rect = document.querySelector('canvas').getBoundingClientRect();
    return { x: rect.x + (node.worldPosition.x - g.canvas.worldPosition.x + w / 2) * rect.width / w,
      y: rect.y + (g.canvas.worldPosition.y + h / 2 - node.worldPosition.y) * rect.height / h };
  }, name);
  if (touch) await p.touchscreen.tap(point.x, point.y); else await p.mouse.click(point.x, point.y);
  await frame(p);
}

async function open(p, touch) {
  await p.evaluate(() => { const s = window.__project.store; s.economyCleanup?.(); s.economy = null; });
  await click(p, 'BottomNav-equipment', touch);
  await p.waitForFunction(() => window.__project.ui.phase === 'ready');
  await p.waitForTimeout(300);
  await click(p, 'Category-bracelet', touch);
  await p.waitForFunction(() => window.__project.ui.category === 'bracelet');
  await p.evaluate(id => {
    const p = window.__project, list = p.store.items.filter(i => i.kind === 'bracelet');
    p.ui.grid.setOffset(Math.floor(list.findIndex(i => i.id === id) / 5) * 126);
  }, itemId);
  await p.waitForFunction(id => window.__project.ui.grid.cells.some(c => c.root.active && c.item?.id === id && c.root.getChildByName('EquipmentIcon').getComponent('cc.Sprite').spriteFrame), itemId);
  await frame(p);
}

async function sample(p, where) {
  return p.evaluate(({ id, where }) => {
    const p = window.__project; let cell;
    if (where === 'detail') {
      function find(n) { if (n.name === 'DetailItem') return n; for (const c of n.children) { const found = find(c); if (found) return found; } }
      const node = find(p.ui.detailRoot); cell = { root: node, size: node.getComponent('cc.UITransform').width };
    } else if (where === 'worn') cell = p.ui.worn.find(w => w.slot === 'braceletLeft').cell;
    else cell = p.ui.grid.cells.find(c => c.root.active && c.item?.id === id);
    if (!cell) throw Error(JSON.stringify({where,page:p.ui.state.page,category:p.ui.category,items:p.ui.grid.items?.map(i=>i.id),offset:p.ui.grid.getOffset(),cells:p.ui.grid.cells.map(c=>({active:c.root.active,id:c.item?.id})),economy:!!p.store.economy}));
    const n = cell.root.getChildByName('EquipmentIcon'), t = n.getComponent('cc.UITransform'), s = n.getComponent('cc.Sprite');
    window.__ringQaFrame ??= s.spriteFrame;
    return { where, cellSize: cell.size, width: t.width, height: t.height, angle: n.angle, trim: s.trim,
      frame: s.spriteFrame._uuid, textureWidth: s.spriteFrame.texture.width, textureHeight: s.spriteFrame.texture.height,
      frameWidth: s.spriteFrame.rect.width, frameHeight: s.spriteFrame.rect.height,
      sameFrame: s.spriteFrame === window.__ringQaFrame };
  }, { id: itemId, where });
}

(async () => {
  const results = [];
  const response = await fetch(`${base}/assets/resources/native/${uuid.slice(0, 2)}/${uuid}.png`);
  assert.equal(response.status, 200); assert.equal(digest(Buffer.from(await response.arrayBuffer())), receipt.sha256);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    for (const [width, height] of (mainSmoke ? [[390, 844]] : [[1280, 900], [390, 844], [320, 568]])) {
      const touch = width < 720;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch });
      const page = await context.newPage(), errors = [], warnings = [], nativeLoads = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); if (message.type() === 'warning') warnings.push(message.text()); });
      page.on('response', response => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
        if (response.url().endsWith(`/${uuid}.png`)) nativeLoads.push(response.body().then(digest));
      });
      await page.goto(`${base}/?test=1&map=mengzhong&rev=${registration.version}`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.game?.equipmentDrops);
      await page.evaluate(() => window.__project.ui.open('backpack'));
      await page.waitForFunction(() => window.__project.ui.phase === 'ready' && window.__project.ui.backpack);
      const storageBefore = await page.evaluate(() => JSON.stringify({ ...localStorage }));
      await page.evaluate(id => {
        const b = window.__project.ui.backpack;
        const index = b.stacks.findIndex(s => s.item.id === id); if (index < 0) throw Error('Missing backpack item');
        b.scroll.scrollToOffset({ x: 0, y: Math.min(Math.floor(index / 5) * 126, b.scroll.getMaxScrollOffset().y) }, 0);
        b.renderCells();
      }, itemId);
      await page.waitForFunction(({id, uuid}) => {
        const c = window.__project.ui.backpack.cells.find(c => c.stack?.item.id === id);
        return c?.icon.getComponent('cc.Sprite').spriteFrame?._uuid === uuid + '@f9941';
      }, {id:itemId,uuid});
      await frame(page);
      await page.screenshot({ path: path.join(__dirname, `${screenshotPrefix}-${width}-backpack.png`) });
      await click(page, 'BackpackItem-' + itemId, touch);
      await page.waitForFunction(() => window.__project.ui.backpack.detailRoot.activeInHierarchy);
      const backpackDetail = await page.evaluate(() => {
        const b = window.__project.ui.backpack, s = b.detailCell.icon.getComponent('cc.Sprite');
        const t = b.detailCell.icon.getComponent('cc.UITransform');
        return { name: b.detailName.string, frame:s.spriteFrame._uuid, width:t.width, height:t.height, trim:s.trim };
      });
      assert.equal(backpackDetail.name, item.name); assert.equal(backpackDetail.frame, uuid + '@f9941');
      assert.equal(backpackDetail.width, backpackDetail.height); assert.equal(backpackDetail.trim, false);
      await page.screenshot({ path: path.join(__dirname, `${screenshotPrefix}-${width}-backpack-detail.png`) });
      await click(page, 'BackpackDetailClose', touch);
      await page.keyboard.press('Escape'); await frame(page);
      assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage })), storageBefore);
      await open(page, touch);
      const rows = [await sample(page, 'grid')];
      await page.screenshot({ path: path.join(__dirname, `${screenshotPrefix}-${width}-grid.png`) });
      await click(page, 'InventoryItem-' + itemId, touch);
      rows.push(await sample(page, 'detail'));
      await page.screenshot({ path: path.join(__dirname, `${screenshotPrefix}-${width}-detail.png`) });
      await click(page, 'EquipAction-braceletLeft', touch);
      rows.push(await sample(page, 'worn'));
      for (const row of rows) {
        assert.ok(Math.abs(row.width - row.cellSize * .76) < 1e-5);
        assert.equal(row.width, row.height); assert.equal(row.angle, 0); assert.equal(row.trim, false);
        // Cocos can place the unchanged 512 frame in a larger dynamic texture atlas.
        assert.ok(row.textureWidth >= 512 && row.textureHeight >= 512);
        assert.equal(row.frameWidth, 512); assert.equal(row.frameHeight, 512);
        assert.equal(row.frame, uuid + '@f9941'); assert.equal(row.sameFrame, true);
      }
      for (let n = 0; n < 3 && await page.evaluate(() => window.__project.ui.state.depth > 0); n++) {
        await page.keyboard.press('Escape'); await frame(page);
      }
      assert.equal(await page.evaluate(() => window.__project.ui.state.depth), 0);
      const drop = await page.evaluate(id => {
        const g = window.__project.game;
        g.pauseController.set('thunder-glove-art-qa', true); window.__project.closeDebug();
        const d = g.equipmentDrops.preview(id, true); d.age = .65; g.equipmentDrops.draw(d);
        const t = d.icon.getComponent('cc.UITransform'), s = d.icon.getComponent('cc.Sprite');
        return { width: t.width, height: t.height, angle: d.icon.angle, sameFrame: s.spriteFrame === window.__ringQaFrame, preview: d.preview };
      }, itemId);
      assert.ok(Math.abs(drop.width - 512 * .38 * item.dropIconScale) < 1e-5);
      assert.equal(drop.width, drop.height); assert.equal(drop.angle, 0); assert.equal(drop.sameFrame, true); assert.equal(drop.preview, true);
      await frame(page); await page.screenshot({ path: path.join(__dirname, `${screenshotPrefix}-${width}-drop.png`) });
      await page.evaluate(() => window.__project.game.equipmentDrops.closePreview());
      const reload = page.reload(); await reload;
      await page.waitForFunction(() => window.__demoReady && window.__project?.game?.equipmentDrops);
      await open(page, touch);
      const refreshed = await sample(page, 'grid'); assert.equal(refreshed.frame, uuid + '@f9941');
      assert.ok(nativeLoads.length >= 2); for (const hash of await Promise.all(nativeLoads)) assert.equal(hash, receipt.sha256);
      assert.deepEqual(errors, []); assert.deepEqual(warnings, []);
      results.push({ width, height, backpackDetail, backpackStorageUnchanged: true, input: touch ? 'CDP touch' : 'mouse', rows, drop, refresh: true, nativeHash: receipt.sha256, errors, warnings });
      await context.close(); console.log('PASS', variant, width, 'grid/detail/worn/drop/refresh and loaded PNG bytes');
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(__dirname, `${mainSmoke ? 'main-smoke' : 'browser'}-${variant}-validation.json`), JSON.stringify({ passed: true, results }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });


