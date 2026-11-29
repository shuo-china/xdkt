// Headless regression test; uses a disposable browser profile, never a user tab.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const report = path.join(root, 'reports/monster-test-stage-render-fix-20261112');
const baseline = process.argv.includes('--baseline');
const ids = require('../art-source/monsters/monster-frames-lossless-png-20261112/preparation.json').ids;
const frame = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const pauseRenderer = p => p.evaluate(async () => { const { game } = await System.import('cc'); game.pause(); return game.isPaused(); });
const rendererState = p => p.evaluate(async () => {
  const { game } = await System.import('cc'), v = __project.monsterTest, g = __project.game;
  return { renderPaused: game.isPaused(), battlePaused: g.paused, gameComponentEnabled: g.enabled,
    stageActive: v.stage.activeInHierarchy, selected: v.root.dataset.monster, skeleton: !!v.skeleton.skeletonData,
    animation: v.skeleton.getCurrent(0)?.animation.name };
});
const snapshot = p => p.evaluate(() => ({ battle: JSON.stringify(__project.game.battle),
  storage: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])) }));

(async () => {
  fs.mkdirSync(report, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const [width, height] of baseline ? [[390, 844]] : [[1280, 900], [390, 844], [320, 568]]) {
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage(), errors = [], warnings = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
      page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
      await page.goto(`http://127.0.0.1:9400/?test=1&map=mengzhong&rev=monster-test-render-${baseline ? 'before' : 'after'}`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.monsterTest, null, { timeout: 120000 });
      // Reproduce the reported state: DOM remains live while Cocos stops painting.
      assert(await pauseRenderer(page));
      await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      await page.waitForFunction(() => __project.monsterTest.root.dataset.monster === 'deer', null, { timeout: 120000 });
      const opening = await rendererState(page);
      assert.equal(opening.renderPaused, baseline);
      assert(opening.gameComponentEnabled && opening.battlePaused && opening.stageActive && opening.skeleton);
      const frozen = await snapshot(page);
      if (baseline) {
        await page.getByLabel('选择怪物', { exact: true }).selectOption('magicDragonLord');
        await page.waitForFunction(() => __project.monsterTest.root.dataset.monster === 'magicDragonLord', null, { timeout: 120000 });
        const state = await rendererState(page); assert(state.renderPaused);
        await page.screenshot({ path: path.join(report, 'before-paused-render.png') });
        results.push({ width, height, reproduced: true, opening, state, errors, warnings });
        await context.close(); continue;
      }
      const rows = [];
      for (const id of ids) {
        assert(await pauseRenderer(page));
        await page.getByLabel('选择怪物', { exact: true }).selectOption(id);
        await page.waitForFunction(id => __project.monsterTest.root.dataset.monster === id && !__project.monsterTest.pending, id, { timeout: 120000 });
        await frame(page);
        const selected = await rendererState(page);
        assert(!selected.renderPaused && selected.battlePaused && selected.gameComponentEnabled);
        // Proof of actual clock advancement, then production pause/play controls.
        const clock0 = await page.evaluate(() => __project.monsterTest.skeleton.getCurrent(0).trackTime);
        await page.waitForTimeout(65);
        const clock1 = await page.evaluate(() => __project.monsterTest.skeleton.getCurrent(0).trackTime);
        assert(clock1 > clock0, id + ': preview did not animate');
        await page.getByRole('button', { name: '暂停', exact: true }).click();
        const pausedTime = await page.evaluate(() => __project.monsterTest.skeleton.getCurrent(0).trackTime);
        await page.waitForTimeout(35);
        assert.equal(await page.evaluate(() => __project.monsterTest.skeleton.getCurrent(0).trackTime), pausedTime);
        await page.getByRole('button', { name: '播放', exact: true }).click();
        let poses = 0;
        for (const direction of ['面向左', '面向右']) {
          await page.getByRole('button', { name: direction, exact: true }).click();
          for (const action of ['idle', 'move', 'attack', 'die', 'hurt']) {
            assert(await pauseRenderer(page));
            await page.getByLabel('选择动作', { exact: true }).selectOption(action);
            await frame(page); assert(!(await rendererState(page)).renderPaused);
            for (const fraction of [0.05, 0.5, 0.95]) {
              const pose = await page.evaluate(({ action, fraction }) => {
                const s = __project.monsterTest.skeleton;
                s.paused = false; s.clearTracks(); s.setToSetupPose();
                const track = s.setAnimation(0, action, false); s.updateAnimation(track.animation.duration * fraction); s.paused = true;
                return { action: s.getCurrent(0).animation.name, attachment: s._skeleton.slots[0].getAttachment()?.name,
                  finite: s._skeleton.bones.every(b => [b.worldX, b.worldY, b.a, b.b, b.c, b.d].every(Number.isFinite)) };
              }, { action, fraction });
              assert(pose.finite && pose.attachment && pose.action === action); poses++;
            }
          }
        }
        await page.getByLabel('选择动作', { exact: true }).selectOption('idle');
        await page.getByRole('button', { name: '原尺寸', exact: true }).click();
        await frame(page);
        assert(Math.abs(await page.evaluate(() => Math.abs(__project.monsterTest.body.scale.x)) - 768 / 3250) < 1e-10);
        await page.getByRole('button', { name: '适应窗口', exact: true }).click();
        await frame(page);
        const image = path.join(report, `after-${width}-${id}.png`);
        await page.locator('#GameCanvas').screenshot({ path: image });
        rows.push({ id, poses, rendererResumedAfterSelection: true, clockAdvanced: true, pauseWorks: true, screenshot: path.relative(root, image) });
        assert.deepEqual(await snapshot(page), frozen);
        console.log(`PASS ${width} ${id}: ${poses} poses, paused-engine recovery, playback and storage`);
      }
      // A hidden page must stay suspended; showing it/opening the preview recovers.
      await pauseRenderer(page);
      const hidden = await page.evaluate(async () => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        __project.monsterTest.root.dispatchEvent(new Event('change'));
        const { game } = await System.import('cc'); const stayedPaused = game.isPaused();
        delete document.hidden; __project.monsterTest.root.dispatchEvent(new Event('change'));
        return { stayedPaused, resumedVisible: !game.isPaused() };
      });
      assert(hidden.stayedPaused && hidden.resumedVisible);
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      assert(await page.locator('#project-monster-test').isHidden());
      assert.equal(await page.evaluate(() => __project.game.paused), false);
      await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      await page.waitForFunction(() => __project.monsterTest.skeleton.skeletonData, null, { timeout: 120000 });
      assert(!(await rendererState(page)).renderPaused);
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      await page.reload(); await page.waitForFunction(() => window.__demoReady, null, { timeout: 120000 });
      await pauseRenderer(page); await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      await page.waitForFunction(() => __project.monsterTest.skeleton.skeletonData, null, { timeout: 120000 });
      assert(!(await rendererState(page)).renderPaused);
      assert.deepEqual(errors, []); assert.deepEqual(warnings, []);
      results.push({ width, height, opening, rows, hiddenPageGuard: hidden, closeReopenReloadPassed: true, errors, warnings });
      await context.close();
    }
    fs.writeFileSync(path.join(report, baseline ? 'before-render-loop.json' : 'browser-validation.json'), JSON.stringify({ passed: true, baseline, results }, null, 2) + '\n');
    console.log(baseline ? 'Reproduced missing monster while renderer paused' : 'PASS 13 monsters × 3 viewports, 1170 poses; ordinary game component remains enabled');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
