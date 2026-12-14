// Disposable headless profiles only; never connects to the user's browser or storage.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const activeReceipt = JSON.parse(fs.readFileSync(path.join(root, 'art-source/monsters/frame-animation-active.json'), 'utf8')).monsters.scorpionSnake;
const latestRevision = activeReceipt.singleAttackSource?.replaceAll('\\', '/').split('/').at(-2);
const revision = process.env.SCORPION_QA_REVISION || latestRevision || 'scorpion-snake-four-actions-imagegen-20261112';
const report = path.join(root, 'reports', revision);
const source = path.join(root, 'art-source/monsters', revision);
const registration = JSON.parse(fs.readFileSync(path.join(source, 'registration.json'), 'utf8'));
const skeleton = JSON.parse(fs.readFileSync(path.join(root, 'assets/resources/spine/scorpion-snake-frames/ScorpionSnakeFramesPixels.json'), 'utf8'));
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
      const page = await context.newPage();
      const errors = [], warnings = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
      page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
      await page.goto(`${base}/?test=1&map=mengzhong&rev=${revision}`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.monsterTest, null, { timeout: 120000 });
      const initialStorage = await storage(page);
      await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      await page.getByLabel('选择怪物', { exact: true }).selectOption('scorpionSnake');
      await page.waitForFunction(() => __project.monsterTest.root.dataset.monster === 'scorpionSnake' && !__project.monsterTest.pending, null, { timeout: 120000 });
      const structure = await page.evaluate(() => {
        const v = __project.monsterTest, d = v.skeleton.skeletonData.getRuntimeData();
        return { actions: d.animations.map(a => a.name), bones: d.bones.map(b => b.name), slots: d.slots.map(s => s.name),
          metrics: __project.game.monsterPixels.scorpionSnake, paused: __project.game.paused };
      });
      assert.deepEqual(structure.actions.sort(), ['attack', 'die', 'idle', 'move']);
      assert.deepEqual(structure.bones, ['root']);
      assert.deepEqual(structure.slots, ['frame']);
      assert.equal(structure.metrics.height, 148);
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
            const sample = action === 'attack' ? 6 : action === 'die' ? 11 : action === 'move' ? 6 : 0;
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
      await page.waitForFunction(() => !__project.monsterTest.pending && __project.monsterTest.root.dataset.monster === 'scorpionSnake');
      assert.equal(await storage(page), initialStorage);

      await page.goto(`${base}/?test=1&map=noviceCamp&monster=scorpionSnake&spawn=all&rev=${revision}`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.game && __project.game.battle.units.some(u => u.kind === 'scorpionSnake'), null, { timeout: 120000 });
      const field = await page.evaluate(async () => {
        const { UIOpacity } = await System.import('cc');
        const g = __project.game, b = g.battle, u = b.units.find(u => u.kind === 'scorpionSnake'), v = g.actors.get(u.id), s = v.skeleton;
        g.enabled = false; g.pauseController.set('scorpion-asset-qa', true);
        u.hp = u.maxHp; u.state = 'run'; g.updateWorld(.01);
        const move = s.getCurrent(0).animation.name;
        u.state = 'attack'; v.animation = ''; g.play(u, 'attack', false);
        const speed = s.getCurrent(0).timeScale;
        s.paused = false;
        s.updateAnimation(.40001);
        const contact = s._skeleton.slots[0].getAttachment().name;
        u.hp = 0; u.state = 'die'; v.deathAge = 0; b.events = [{ type: 'death', unit: u.id }];
        g.consumeEvents(); s.paused = false; s.updateAnimation(1.6); s.paused = true;
        const corpse = s._skeleton.slots[0].getAttachment().name;
        const opacity = v.root.getComponent(UIOpacity);
        g.updateWorld(1.0); const beforeFade = opacity.opacity;
        g.updateWorld(.4); const duringFade = opacity.opacity;
        g.updateWorld(.5); const afterFade = opacity.opacity;
        return { move, speed, contact, corpse, beforeFade, duringFade, afterFade };
      });
      assert.equal(field.move, 'move'); assert.equal(field.speed, 1.5);
      assert.equal(field.contact, 'attack_06'); assert.equal(field.corpse, 'die_11');
      assert.equal(field.beforeFade, 255); assert(field.duringFade > 0 && field.duringFade < 255); assert.equal(field.afterFade, 0);
      await page.reload();
      await page.waitForFunction(() => window.__demoReady && __project?.game, null, { timeout: 120000 });
      assert.deepEqual(errors, []);
      results.push({ width, height, poses, screenshots, structure, field, errors, warnings, previewStorageUnchanged: true, previewBattleUnchanged: true });
      await context.close();
    }
    // Verify bytes actually served by the running game, independent of asset import receipts.
    const png = path.join(root, 'assets/resources/spine/scorpion-snake-frames/ScorpionSnakeFrames.png');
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
    console.log('PASS: three viewport sizes, 264 rendered poses, 24 GPU screenshots, game contact/death/fade/reload, isolated storage, served PNG SHA');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
