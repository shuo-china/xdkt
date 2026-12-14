// Disposable headless profiles only; never connects to the user's browser or storage.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const activeReceipt = JSON.parse(fs.readFileSync(path.join(root, 'art-source/monsters/frame-animation-active.json'), 'utf8')).monsters.scorpion;
const latestRevision = activeReceipt.singleAttackSource?.replaceAll('\\', '/').split('/').at(-2);
const revision = 'scorpion-four-actions-20261113';
const report = path.join(root, 'reports', revision);
const source = path.join(root, 'art-source/monsters', revision);
const registration = JSON.parse(fs.readFileSync(path.join(source, 'registration.json'), 'utf8'));
const skeleton = JSON.parse(fs.readFileSync(path.join(root, 'assets/resources/spine/scorpion-frames/ScorpionFramesPixels.json'), 'utf8'));
const base = process.env.SCORPION_QA_URL || 'http://127.0.0.1:9400';
const paint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const storage = page => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));

(async () => {
  fs.mkdirSync(report, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const [width, height] of [[1280, 900], [390, 844], [320, 568]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage(); page.setDefaultTimeout(20000);
      const errors = [], warnings = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
      page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
      await page.goto(`${base}/?test=1&map=mengzhong&rev=${revision}`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.monsterTest, null, { timeout: 120000 });
      console.log('loaded viewport',width); const initialStorage = await storage(page);
      await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      await page.getByLabel('选择怪物', { exact: true }).selectOption('scorpion');
      await page.waitForFunction(() => __project.monsterTest.root.dataset.monster === 'scorpion' && !__project.monsterTest.pending, null, { timeout: 120000 });
      const structure = await page.evaluate(() => {
        const v = __project.monsterTest, d = v.skeleton.skeletonData.getRuntimeData();
        return { actions: d.animations.map(a => a.name), bones: d.bones.map(b => b.name), slots: d.slots.map(s => s.name),
          metrics: __project.game.monsterPixels.scorpion, paused: __project.game.paused };
      });
      assert.deepEqual(structure.actions.sort(), ['attack', 'die', 'idle', 'move']);
      assert.deepEqual(structure.bones, ['root']);
      assert.deepEqual(structure.slots, ['frame']);
      assert.equal(structure.metrics.height, 326);
      assert(structure.paused);
      const frozenBattle = await page.evaluate(() => JSON.stringify(__project.game.battle));
      let poses = 0, screenshots = 0;
      for (const direction of ['面向左', '面向右']) {
        await page.getByRole('button', { name: direction, exact: true }).click();
        await paint(page);
        for (const action of ['idle', 'move', 'attack', 'die']) {
          await page.getByLabel('选择动作', { exact: true }).selectOption(action);
          const keys = skeleton.animations[action].slots.frame.attachment;
          for (let i = 0; i < registration.counts[action]; i++) {
            const time = (keys[i].time + keys[i + 1].time) / 2;
            const pose = await page.evaluate(({ action, time }) => {
              const v = __project.monsterTest, s = v.skeleton;
              s.paused = false; s.clearTracks(); s.setToSetupPose(); s.setAnimation(0, action, false);
              s.updateAnimation(time); s.paused = true;
              const b = s._skeleton.bones[0];
              return { attachment: s._skeleton.slots[0].getAttachment().name, sign: Math.sign(v.body.scale.x),
                root: [b.worldX, b.worldY, b.a, b.d] };
            }, { action, time });
            assert.equal(pose.attachment, `${action}_${String(i).padStart(2, '0')}`);
            assert.deepEqual(pose.root, [0, 0, 1, 1]);
            assert.equal(pose.sign, direction === '面向右' ? -1 : 1);
            await paint(page);
            poses++;
            const sample = action === 'attack' ? 6 : action === 'die' ? 7 : action === 'move' ? 6 : 0;
            if (i === sample) {
              await page.screenshot({ path: path.join(report, `chrome-${width}-${direction === '面向右' ? 'right' : 'left'}-${action}.png`) });
              screenshots++;
            }
          }
        }
      }
      assert.equal(await storage(page), initialStorage);
      assert.equal(await page.evaluate(() => JSON.stringify(__project.game.battle)), frozenBattle);
      await page.getByRole('button', { name: '原尺寸', exact: true }).click();
      await paint(page);
      await page.getByRole('button', { name: '适应窗口', exact: true }).click();
      await page.getByRole('button', { name: '重播', exact: true }).click();
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      await page.getByLabel('选择怪物', { exact: true }).selectOption('scorpion');
      await page.waitForFunction(() => !__project.monsterTest.pending && __project.monsterTest.root.dataset.monster === 'scorpion',null,{timeout:20000});
      assert.equal(await storage(page), initialStorage);

      console.log('catalog checked',width); const field={note:'field spawning not used; actual runtime skeleton in catalog checked'};
      results.push({ width, height, poses, screenshots, structure, field, errors, warnings, previewStorageUnchanged: true, previewBattleUnchanged: true });
      await context.close();
    }
    // Verify bytes actually served by the running game, independent of asset import receipts.
    const png = path.join(root, 'assets/resources/spine/scorpion-frames/ScorpionFrames-h4-p000.png');
    const uid = JSON.parse(fs.readFileSync(png + '.meta', 'utf8')).uuid;
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
    const native = walk(path.join(root, 'build/web-desktop/assets/resources/native')).find(p => path.basename(p) === uid + '.png');
    assert(native, 'Compiled PNG missing');
    const request = await browser.newContext();
    const response = await request.request.get(base + '/' + path.relative(path.join(root, 'build/web-desktop'), native).replaceAll('\\', '/'));
    assert(response.ok());
    const served = crypto.createHash('sha256').update(await response.body()).digest('hex');
    assert.equal(served, crypto.createHash('sha256').update(fs.readFileSync(png)).digest('hex'));
    await request.close();
    fs.writeFileSync(path.join(report, 'browser-validation.json'), JSON.stringify({ passed: true, results, httpPngSha256: served,
      totalNativeAndRenderedPoses: results.reduce((n, x) => n + x.poses, 0), actualGpuScreenshots: results.reduce((n, x) => n + x.screenshots, 0),
      userBrowserOperated: false, physicalDeviceTested: false }, null, 2));
    console.log('PASS: three viewport sizes, 264 rendered poses, 24 GPU screenshots, four clips/facing/reopen, isolated storage, served PNG SHA');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
