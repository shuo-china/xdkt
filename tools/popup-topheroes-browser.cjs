// Disposable headless browser verification; never attaches to the user's browser.
const { chromium } = require('playwright');
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'reports/popup-topheroes-remade-20261112');
const base = process.env.PROJECT_TEST_URL || 'http://127.0.0.1:9400/';
const frames = require('../art-source/ui/popup-topheroes-remade-20261112/navigation-frames.json');
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const storage = p => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
const frozen = p => p.evaluate(() => JSON.stringify(__project.game.battle));
async function point(p, name) {
  return p.evaluate(name => {
    const g = __project.game;
    function find(n) { if (!n.activeInHierarchy) return null; if (n.name === name) return n; for (const c of n.children) { const a = find(c); if (a) return a; } return null; }
    const n = find(g.hud); if (!n) throw Error('Missing active node: '+name);
    const cam = g.canvas.getComponent('cc.Canvas').cameraComponent, h=cam.orthoHeight*2, w=h*cam.camera.aspect;
    const r=document.querySelector('canvas').getBoundingClientRect();
    return {x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,
      y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
  },name);
}

(async () => {
  fs.mkdirSync(out, {recursive:true});
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const prior=path.join(out,'browser-validation.json');
  const selected=process.env.POPUP_TEST_WIDTH?Number(process.env.POPUP_TEST_WIDTH):null;
  const results=selected&&fs.existsSync(prior)?JSON.parse(fs.readFileSync(prior,'utf8')).filter(r=>r.width!==selected):[];
  try {
    for (const [width,height] of [[1280,900],[390,844],[320,568]]) {
      if(selected&&width!==selected)continue;
      const context=await browser.newContext({viewport:{width,height},hasTouch:width<720});
      const p=await context.newPage(), errors=[], warnings=[];
      p.on('pageerror',e=>errors.push(e.stack));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
      p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      await p.goto(base+'?map=mengzhong&test=1&rev=popup-topheroes-remade-20261112');
      await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});
      await frame(p);
      const initialStorage=await storage(p);
      const click=async name=>{const q=await point(p,name);if(width<720)await p.touchscreen.tap(q.x,q.y);else await p.mouse.click(q.x,q.y);await frame(p);};
      const ready=async()=>{await p.waitForFunction(()=>__project.ui.phase==='ready');await p.waitForTimeout(260);await frame(p);};
      const baselineGeometry=await p.evaluate(()=>{
        const nav=__project.game.bottomNavigation;
        const labels=nav.root.children.filter(n=>n.name.startsWith('BottomNavArt-')).map(n=>n.children.find(c=>c.name.startsWith('BottomNavLabel-')).getComponent('cc.Label').string);
        return {labels,rootWidth:nav.root.getComponent('cc.UITransform').width,rootHeight:nav.root.getComponent('cc.UITransform').height,
          screenWidth:__project.game.hud.getComponent('cc.UITransform').width};
      });
      assert.deepEqual(baselineGeometry.labels,['人物','技能','装备','背包','商店']);
      assert.equal(baselineGeometry.rootWidth,baselineGeometry.screenWidth);assert.equal(baselineGeometry.rootHeight,104);
      await p.screenshot({path:path.join(out,`${width}-navigation.png`)});

      // The active close button must work before the theme finishes loading.
      await p.evaluate(()=>__project.ui.testLoadDelay=220);
      await click('BottomNav-skills');
      assert.equal(await p.evaluate(()=>__project.ui.phase),'loading');
      await click('BottomNav-skills');
      assert.equal(await p.evaluate(()=>__project.ui.state.page),null);
      assert.equal(await p.evaluate(()=>__project.game.paused),false);
      await p.waitForTimeout(280);

      const pages=[];
      let battle;
      for (const id of ['character','skills','equipment','backpack','shop']) {
        await click('BottomNav-'+id);await ready();
        assert.equal(await p.evaluate(()=>__project.ui.state.page),id);
        assert.equal(await p.evaluate(()=>__project.game.paused),true);
        if(battle===undefined)battle=await frozen(p);else assert.equal(await frozen(p),battle,'Switching pages must keep battle frozen');
        const geometry=await p.evaluate(()=>{
          const u=__project.ui,n=u.main.root,t=n.getComponent('cc.UITransform'),g=__project.game;
          const nav=g.bottomNavigation;
          const icons=nav.root.children.filter(c=>c.name.startsWith('BottomNavArt-')).flatMap(c=>c.children.filter(n=>n.name.startsWith('BottomNavIcon-')));
          return {width:t.width,height:t.height,bottom:n.position.y-t.height/2,expectedBottom:-g.hud.getComponent('cc.UITransform').height/2+96,
            solidColor:[u.main.background.fillColor.r,u.main.background.fillColor.g,u.main.background.fillColor.b],
            borderCount:n.children.filter(c=>/^Popup(Top|Bottom)Border$/.test(c.name)).length,
            activeClose:nav.overrideArt.active,closeX:nav.overrideArt.position.x,
            icons:icons.map(n=>{const s=n.getComponent('cc.Sprite'),t=n.getComponent('cc.UITransform');return {name:n.name,rect:[s.spriteFrame.rect.x,s.spriteFrame.rect.y,s.spriteFrame.rect.width,s.spriteFrame.rect.height],ratio:t.width/t.height,sourceRatio:s.spriteFrame.rect.width/s.spriteFrame.rect.height};})};
        });
        assert.equal(geometry.width,704);assert(Math.abs(geometry.bottom-geometry.expectedBottom)<.01);
        assert.deepEqual(geometry.solidColor,[240,229,211]);assert.equal(geometry.borderCount,2);assert(geometry.activeClose);
        for(const icon of geometry.icons){assert(Math.abs(icon.ratio-icon.sourceRatio)<1e-5);assert.deepEqual(icon.rect,frames[icon.name.slice('BottomNavIcon-'.length)]);}
        await p.screenshot({path:path.join(out,`${width}-${id}.png`)});
        pages.push({id,geometry});
      }
      // Render the real shared shell alone for independent flat-color pixel verification.
      await p.evaluate(()=>__project.ui.main.content.active=false);await frame(p);
      const shell=await p.evaluate(()=>{
        const g=__project.game,n=__project.ui.main.root,t=n.getComponent('cc.UITransform'),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
        const h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
        const x=r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2-t.width/2)*r.width/w;
        const y=r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y-t.height/2)*r.height/h;
        return {x,y,width:t.width*r.width/w,height:t.height*r.height/h,scale:r.width/w};
      });
      await p.screenshot({path:path.join(out,`${width}-empty-shell.png`)});
      await p.evaluate(()=>__project.ui.main.content.active=true);await frame(p);
      assert.equal(await frozen(p),battle);
      assert.equal(await storage(p),initialStorage,'Viewing UI must preserve every storage key');

      // A drag out and back must not activate navigation.
      const start=await point(p,'BottomNav-skills');
      await p.mouse.move(start.x,start.y);await p.mouse.down();await p.mouse.move(start.x,start.y-40,{steps:4});
      await p.mouse.move(start.x,start.y,{steps:4});await p.mouse.up();await frame(p);
      assert.equal(await p.evaluate(()=>__project.ui.state.page),'shop');

      await click('BottomNav-equipment');await ready();
      const hasWeapon=await p.evaluate(()=>!!__project.store.get('weapon'));
      if(hasWeapon){
        await click('Worn-weapon');await frame(p);assert(await p.evaluate(()=>!!__project.ui.state.detail));
        await click('BottomNav-equipment');assert.equal(await p.evaluate(()=>__project.ui.state.detail),null);
        assert.equal(await p.evaluate(()=>__project.ui.state.page),'equipment');
      }
      await click('BottomNav-equipment');assert.equal(await p.evaluate(()=>__project.game.paused),false);
      assert.equal(await p.evaluate(()=>__project.ui.state.page),null);
      await click('BottomNav-backpack');await ready();await p.keyboard.press('Escape');await frame(p);
      assert.equal(await p.evaluate(()=>__project.game.paused),false);
      assert.equal(await storage(p),initialStorage);

      const pngs=[];
      for(const name of ['popup-skin','bottom-navigation']){
        const file=path.join(root,`assets/resources/art/${name}.png`),meta=JSON.parse(fs.readFileSync(file+'.meta','utf8'));
        const url=base+`assets/resources/native/${meta.uuid.slice(0,2)}/${meta.uuid}.png`;
        const response=await context.request.get(url);assert.equal(response.status(),200);
        const actual=digest(await response.body());assert.equal(actual,digest(fs.readFileSync(file)));
        pngs.push({name,sha256:actual,url});
      }
      await p.reload();await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});
      assert.equal(await storage(p),initialStorage);
      await click('BottomNav-skills');await ready();await click('BottomNav-skills');
      assert.equal(await p.evaluate(()=>__project.game.paused),false);
      assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
      results.push({width,height,touch:width<720,baselineGeometry,pages,shell,pngs,hasWeapon,errors,warnings,
        storagePreserved:true,battleFrozenAcrossPages:true,loadingCancel:true,dragCancel:true,reload:true});
      fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify(results,null,2));
      console.log('PASS',width,height,'five pages, input, close, storage and HTTP PNG hashes');
      await context.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
