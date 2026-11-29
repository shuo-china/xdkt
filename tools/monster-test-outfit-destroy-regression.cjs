// Disposable, headless Chrome; no attachment to the user's browser or storage.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'reports/monster-test-outfit-destroy-fix-20261112');
const ids = require('../art-source/monsters/monster-frames-lossless-png-20261112/preparation.json').ids;
const outfits = require('../assets/resources/data/outfit-art.json').outfits;
const warGod = 'war-god-male-r2-20261028', robe = 'tianlong-holy-robe-male-20261028';
const weapon = 'jingzhongyue-308-stateitem-ratio-v5-20261028';
const frame = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const clock = p => p.evaluate(async () => { const cc = await System.import('cc'); return { frames: cc.director.getTotalFrames(), paused: cc.game.isPaused() }; });
const snapshot = p => p.evaluate(() => ({ battle: JSON.stringify(__project.game.battle),
  storage: JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])) }));
async function advancing(p) {
  const a = await clock(p); await p.waitForTimeout(90); const b = await clock(p);
  assert(!b.paused && b.frames > a.frames, `Renderer wedged: ${JSON.stringify({ a,b })}`);
  return { a,b };
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const [width,height] of [[1280,900],[390,844],[320,568]]) {
      const context = await browser.newContext({ viewport: { width,height } }), page = await context.newPage();
      const errors = [], warnings = [];
      page.on('pageerror', e => { if (errors.length < 20) errors.push(e.stack); });
      page.on('console', m => { if (m.type() === 'error' && errors.length < 20) errors.push(m.text()); if (m.type() === 'warning') warnings.push(m.text()); });
      page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
      await page.goto(`http://127.0.0.1:9400/?map=mengzhong&outfit=${warGod}&weapon=${weapon}&rev=outfit-destroy-regression`);
      await page.waitForFunction(() => window.__demoReady && window.__project?.monsterTest, null, { timeout: 120000 });
      // The live failure: several accessory sockets coexist until end-of-frame,
      // then restart clears runtime Spine data before queued accessory destruction.
      const trigger = await page.evaluate(({ warGod,robe }) => {
        const g = __project.game;
        const changed = [g.setOutfit(warGod),g.setOutfit(robe)];
        const socketsBeforeRestart = g.actors.get(0).skeleton.sockets.length;
        g.restart(); return { changed,socketsBeforeRestart, enabled:g.enabled };
      }, { warGod,robe });
      assert(trigger.changed.every(Boolean) && trigger.socketsBeforeRestart >= 2 && trigger.enabled);
      const afterTrigger = await advancing(page);
      assert.deepEqual(errors, []);

      const lifecycle = [];
      for (let round = 0; round < 3; round++) {
        const cycle = await page.evaluate(ids => {
          const g = __project.game;
          const switched = ids.map(id => g.setOutfit(id)); g.restart();
          return { switched,outfit:g.outfitId };
        }, outfits.map(o => o.id));
        await frame(page); await advancing(page);
        const sockets = await page.evaluate(() => {
          const g = __project.game, a = g.actors.get(0);
          return { count:a.skeleton.sockets.length, targets:a.skeleton.sockets.every(s => s.target?.isValid),
            backNodes:a.root.children.filter(n => n.name === 'OutfitBackAccessory' && n.activeInHierarchy).length };
        });
        assert(cycle.switched.every(Boolean) && sockets.targets && sockets.count === 1 && sockets.backNodes === 1);
        lifecycle.push({ cycle,sockets });
      }
      // A lone accessory must still detach from a surviving owner.
      await page.evaluate(warGod => { const g = __project.game; g.setOutfit(warGod); }, warGod);
      await frame(page);
      await page.evaluate(() => __project.game.actors.get(0).root.children.find(n => n.name === 'OutfitBackAccessory').destroy());
      await frame(page);
      assert.equal(await page.evaluate(() => __project.game.actors.get(0).skeleton.sockets.length), 0);
      await page.evaluate(warGod => { const g = __project.game; g.setOutfit('cloth-male-r2-20261028'); g.setOutfit(warGod); }, warGod);
      await frame(page); await advancing(page);

      // Preview avatar replacements share the same lifecycle class.
      await page.evaluate(async () => { await __project.ui.open('equipment'); });
      await page.waitForFunction(() => __project.ui.phase === 'ready');
      await page.evaluate(ids => { const p = __project; for (const id of ids) { p.game.setOutfit(id); p.ui.refresh(); } }, outfits.map(o => o.id));
      await frame(page); await advancing(page);
      await page.evaluate(warGod => { __project.game.setOutfit(warGod); __project.ui.refresh(); __project.ui.close(); __project.game.restart(); }, warGod);
      await frame(page); await advancing(page);
      assert.deepEqual(errors, []);

      await page.getByRole('button', { name:'怪物测试',exact:true }).click();
      await page.waitForFunction(() => __project.monsterTest.skeleton.skeletonData);
      const frozen = await snapshot(page), monsters = [];
      for (const id of ids) {
        await page.getByLabel('选择怪物',{exact:true}).selectOption(id);
        await page.waitForFunction(id => __project.monsterTest.root.dataset.monster === id && !__project.monsterTest.pending, id, {timeout:120000});
        await frame(page); const drawClock = await advancing(page);
        const t0 = await page.evaluate(() => __project.monsterTest.skeleton.getCurrent(0).trackTime);
        await page.waitForTimeout(40);
        assert(await page.evaluate(() => __project.monsterTest.skeleton.getCurrent(0).trackTime) > t0);
        let poses = 0;
        for (const direction of ['面向左','面向右']) {
          await page.getByRole('button',{name:direction,exact:true}).click();
          for (const action of ['idle','move','attack','hurt','die']) {
            await page.getByLabel('选择动作',{exact:true}).selectOption(action); await frame(page);
            for (const fraction of [.05,.5,.95]) {
              const pose = await page.evaluate(({action,fraction}) => {
                const s = __project.monsterTest.skeleton; s.paused=false; s.clearTracks(); s.setToSetupPose();
                const t=s.setAnimation(0,action,false); s.updateAnimation(t.animation.duration*fraction); s.paused=true;
                return { attachment:s._skeleton.slots[0].getAttachment()?.name,
                  finite:s._skeleton.bones.every(b => [b.worldX,b.worldY,b.a,b.b,b.c,b.d].every(Number.isFinite)) };
              },{action,fraction});
              assert(pose.attachment && pose.finite); poses++;
            }
          }
        }
        await page.getByLabel('选择动作',{exact:true}).selectOption('idle');
        await page.getByRole('button',{name:'原尺寸',exact:true}).click(); await frame(page);
        assert(Math.abs(await page.evaluate(() => Math.abs(__project.monsterTest.body.scale.x))-768/3250)<1e-10);
        await page.getByRole('button',{name:'适应窗口',exact:true}).click(); await frame(page);
        const image = path.join(out,`after-${width}-${id}.png`); await page.locator('#GameCanvas').screenshot({path:image});
        assert.deepEqual(await snapshot(page),frozen);
        monsters.push({id,poses,drawClock,screenshot:path.relative(root,image)});
        console.log(`PASS ${width} ${id}: rendered after accessory teardown; 30 poses`);
      }
      await page.getByRole('button',{name:'关闭',exact:true}).click(); await advancing(page);
      await page.getByRole('button',{name:'怪物测试',exact:true}).click();
      await page.waitForFunction(()=>__project.monsterTest.skeleton.skeletonData); await advancing(page);
      await page.getByRole('button',{name:'关闭',exact:true}).click();
      await page.reload(); await page.waitForFunction(()=>window.__demoReady,null,{timeout:120000});
      await advancing(page); await page.getByRole('button',{name:'怪物测试',exact:true}).click();
      await page.getByLabel('选择怪物',{exact:true}).selectOption('niumoKing');
      await page.waitForFunction(()=>__project.monsterTest.root.dataset.monster==='niumoKing',null,{timeout:120000}); await advancing(page);
      assert.deepEqual(errors,[]); assert.deepEqual(warnings,[]);
      results.push({width,height,trigger,afterTrigger,lifecycle,monsters,reopenReloadPassed:true,errors,warnings});
      await context.close();
    }
    fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,results},null,2)+'\n');
    console.log('PASS actual destroy/null-bones regression, 13 monsters × 3 viewports, 1170 poses, no user UI input');
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
