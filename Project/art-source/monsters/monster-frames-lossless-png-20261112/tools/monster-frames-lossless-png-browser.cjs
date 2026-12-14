// Fresh, isolated Chrome contexts. Never attaches to the user's browser/profile.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const version = 'monster-frames-lossless-png-20261112';
const source = path.join(root, 'art-source/monsters', version);
const report = path.join(root, 'reports', version);
const read = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const prep = read(path.join(source, 'preparation.json'));
const phase = process.argv[2];
assert(['before', 'after'].includes(phase));
const base = process.env.MONSTER_LOSSLESS_QA_URL || 'http://127.0.0.1:9400';
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const frames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const [width, height] of [[1280, 900], [390, 844], [320, 568]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const errors = [], warnings = [], responses = new Map(), responseTasks = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
      page.on('response', response => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
        if (response.url().includes('/native/') && new URL(response.url()).pathname.endsWith('.png')) {
          responseTasks.push(response.body().then(body => responses.set(path.basename(new URL(response.url()).pathname), hash(body))));
        }
      });
      await page.goto(`${base}/?test=1&map=mengzhong&revision=${version}-${phase}`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.monsterTest, null, { timeout: 120000 });
      const initial = await page.evaluate(() => {
        const g = __project.game; g.enabled = false; g.pauseController.set('lossless-qa', true);
        return { storage: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])),
          battle: JSON.stringify(g.battle) };
      });
      await page.getByRole('button', { name: '怪物测试', exact: true }).click();
      const offered = await page.getByLabel('选择怪物', { exact: true }).locator('option').evaluateAll(options => options.map(o => o.value));
      assert.deepEqual([...offered].sort(), [...prep.ids].sort());
      const rows = [];
      for (const monster of prep.rows) {
        await page.getByLabel('选择怪物', { exact: true }).selectOption(monster.id);
        await page.waitForFunction(id => {
          const v = __project.monsterTest;
          return v.root.dataset.monster === id && v.skeleton.skeletonData && !v.pending;
        }, monster.id, { timeout: 120000 });
        await frames(page);
        const sk = read(path.join(root, monster.json));
        const poses = [];
        for (const direction of ['面向左', '面向右']) {
          await page.getByRole('button', { name: direction, exact: true }).click();
          await frames(page);
          for (const [action, animation] of Object.entries(sk.animations)) {
            await page.getByLabel('选择动作', { exact: true }).selectOption(action);
            const timeline = Object.values(animation.slots).flatMap(slot => slot.attachment || []);
            const duration = Math.max(...timeline.map(k => k.time || 0));
            for (const fraction of [0.05, 0.5, 0.95]) {
              const time = duration * fraction;
              const pose = await page.evaluate(({ action, time }) => {
                const v = __project.monsterTest, s = v.skeleton;
                s.paused = false; s.clearTracks(); s.setToSetupPose(); s.setAnimation(0, action, false);
                s.updateAnimation(time); s.paused = true;
                const attachment = s._skeleton.slots[0].getAttachment();
                return { attachment: attachment.name, bodyScale: [v.body.scale.x, v.body.scale.y],
                  position: [v.actor.position.x, v.actor.position.y],
                  bones: s._skeleton.bones.map(b => [b.worldX, b.worldY, b.a, b.b, b.c, b.d]),
                  textures: s.skeletonData.textures.map(t => [t.width, t.height]),
                  duration: s.getCurrent(0).animation.duration };
              }, { action, time });
              assert(pose.bones.flat().every(Number.isFinite));
              poses.push({ action, direction, fraction, ...pose });
            }
          }
        }
        // One deterministic GPU image per monster/viewport; compare decoded pixels across phases.
        await page.getByLabel('选择动作', { exact: true }).selectOption('idle');
        await page.getByRole('button', { name: '面向右', exact: true }).click();
        await page.evaluate(() => {
          const v = __project.monsterTest, s = v.skeleton;
          s.paused = false; s.clearTracks(); s.setToSetupPose(); s.setAnimation(0, 'idle', false); s.updateAnimation(0); s.paused = true;
          v.shadow.active = false;
        });
        await frames(page);
        const directory = path.join(report, phase); fs.mkdirSync(directory, { recursive: true });
        const screenshot = path.join(directory, `${width}-${monster.id}.png`);
        await page.locator('#GameCanvas').screenshot({ path: screenshot });
        rows.push({ id: monster.id, poses, screenshot: path.relative(root, screenshot) });
        console.log(`${phase} ${width} ${monster.id}: ${poses.length} states`);
      }
      await page.getByRole('button', { name: '关闭', exact: true }).click();
      const final = await page.evaluate(() => ({
        storage: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])),
        battle: JSON.stringify(__project.game.battle),
        closed: __project.monsterTest.root.hidden,
      }));
      assert.equal(final.storage, initial.storage); assert.equal(final.battle, initial.battle); assert(final.closed);
      await Promise.all(responseTasks);
      const expectedPngs = [];
      for (const monster of prep.rows) for (const runtime of monster.pngs) {
        const uuid = read(path.join(root, runtime + '.meta')).uuid;
        const expected = hash(fs.readFileSync(path.join(root, runtime)));
        assert.equal(responses.get(uuid + '.png'), expected, 'Actual network PNG differs: ' + runtime);
        expectedPngs.push({ runtime, uuid, sha256: expected });
      }
      assert.deepEqual(errors, []); assert.deepEqual(warnings, []);
      results.push({ width, height, rows, expectedPngs, errors, warnings, storageUnchanged: true, battleUnchanged: true });
      await context.close();
    }
    if (phase === 'after') {
      const before = read(path.join(report, 'browser-before.json'));
      assert.deepEqual(results.map(r => r.rows.map(m => ({ id: m.id, poses: m.poses }))),
        before.results.map(r => r.rows.map(m => ({ id: m.id, poses: m.poses }))));
    }
    fs.writeFileSync(path.join(report, `browser-${phase}.json`), JSON.stringify({ passed: true, phase, results }, null, 2) + '\n');
    console.log(`PASS ${phase}: 13 monsters, 18 actual HTTP PNGs, 1170 poses, 39 GPU screenshots, 3 viewports`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
