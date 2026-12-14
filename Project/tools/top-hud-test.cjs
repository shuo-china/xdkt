const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const assertLiveModal=require('./assert-live-modal.cjs');
const report=process.env.PROJECT_TEST_REPORT||path.resolve(__dirname,'../reports/top-hud-coin-yuanbao-20261101');fs.mkdirSync(report,{recursive:true});
async function uiPoint(page,name){return page.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return;if(n.name===name)return n;for(const c of n.children){const f=find(c);if(f)return f;}}
 const n=find(g.hud),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const width of [1280,390,320]){
   const touch=width<720,context=await browser.newContext({viewport:{width,height:touch?844:900},hasTouch:touch,isMobile:touch}),p=await context.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
   await p.goto(new URL('?test=1',process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/').href);await p.waitForFunction(()=>window.__demoReady);
   const initial=await p.evaluate(()=>{const g=window.__project.game,h=g.topHud;g.battle.hero.hp=g.battle.hero.maxHp=100000;return{values:h.values,labels:[h.experienceLabel.string,h.goldLabel.string,h.yuanbaoLabel.string],fill:h.progress.fillRange};});
   assert.deepEqual(initial.values,{experienceProgress:0,gold:0,yuanbao:0});assert.deepEqual(initial.labels,['0%','0','0']);assert.equal(initial.fill,0);
   const geometry=await p.evaluate(()=>{
    const g=window.__project.game,h=g.topHud,cam=g.canvas.getComponent('cc.Canvas').cameraComponent,visibleHeight=cam.orthoHeight*2,visibleWidth=visibleHeight*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
    const rootTop=r.y+(g.canvas.worldPosition.y+visibleHeight/2-h.root.worldPosition.y)*r.height/visibleHeight;
    const [gold,diamond]=['GoldCounter','YuanbaoCounter'].map(name=>h.root.getChildByName(name));
    const settings=h.root.getChildByName('SettingsButton'),gear=settings.getChildByName('SettingsIcon');
    const bounds=n=>{const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld();return{left:b.xMin,right:b.xMax};};
    const aspect=n=>{const t=n.getComponent('cc.UITransform');return t.width/t.height;};
    const artwork=[gold.getChildByName('GoldCounterIcon'),diamond.getChildByName('DiamondCounterIcon'),gear];
    return{rootTop,canvasTop:r.top,hudVisible:h.root.activeInHierarchy,navVisible:g.bottomNavigation.root.activeInHierarchy,
     counters:[gold,diamond].map(bounds),settings:bounds(settings),settingsClosed:!g.settingsOpen,settingsHit:h.regions.includes(settings),
     counterAspect:[gold,diamond].map(aspect),artAspect:artwork.map(n=>{const f=n.getComponent('cc.Sprite').spriteFrame;return aspect(n)/(f.rect.width/f.rect.height);}),
     profileNodes:h.root.children.filter(n=>/avatar|portrait|nickname|power|HeroName/i.test(n.name)).length};
   });
   assert.ok(Math.abs(geometry.rootTop-geometry.canvasTop)<.01);assert.ok(geometry.hudVisible&&geometry.navVisible&&geometry.settingsClosed&&geometry.settingsHit);
   assert.ok(geometry.counters[0].right<=geometry.counters[1].left+.01&&geometry.counters[1].right<=geometry.settings.left+.01);
   assert.ok(geometry.counterAspect.every((r,i)=>Math.abs(r-[438/124,404/124][i])<1e-6));
   assert.ok(geometry.artAspect.every(r=>Math.abs(r-1)<1e-6));assert.equal(geometry.profileNodes,0);
   await p.screenshot({path:path.join(report,`${channel}-${width}-initial.png`)});
   for(const id of ['ExperienceTrack','GoldCounter','YuanbaoCounter']){const pt=await uiPoint(p,id);if(touch)await p.touchscreen.tap(pt.x,pt.y);else await p.mouse.click(pt.x,pt.y);assert.equal(await p.evaluate(()=>window.__project.game.pointer),false);}
   const gear=await uiPoint(p,'SettingsButton');if(touch)await p.touchscreen.tap(gear.x,gear.y);else await p.mouse.click(gear.x,gear.y);
   await p.waitForFunction(()=>__project.game.settingsOpen);await assertLiveModal(p);assert.equal(await p.evaluate(()=>__project.game.pointer),false);
   await p.keyboard.press('Escape');await p.waitForFunction(()=>!__project.game.settingsOpen&&!__project.pause.inputBlocked);
   const empty=await p.evaluate(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+r.width*.15,y:r.y+60*r.width/720};});
   await p.mouse.move(empty.x,empty.y);await p.mouse.down();assert.equal(await p.evaluate(()=>window.__project.game.pointer),true);
   await p.mouse.move(empty.x+8,empty.y+8);await p.mouse.up();assert.equal(await p.evaluate(()=>window.__project.game.pointer),false);
   const demo=await p.evaluate(()=>{const g=window.__project.game,h=g.topHud,before={range:[...g.battle.attackRange],heroAttack:g.battle.hero.attack};h.setValues({experienceProgress:.5766,gold:395600,yuanbao:370});return{values:h.values,labels:[h.experienceLabel.string,h.goldLabel.string,h.yuanbaoLabel.string],fill:h.progress.fillRange,before,after:{range:[...g.battle.attackRange],heroAttack:g.battle.hero.attack}};});
   assert.deepEqual(demo.labels,['57.7%','39.5W','370']);assert.equal(demo.fill,.5766);assert.deepEqual(demo.before,demo.after);
   await p.screenshot({path:path.join(report,`${channel}-${width}-example-values.png`)});
   const edge=await p.evaluate(()=>{
    const h=window.__project.game.topHud;
    h.setValues({experienceProgress:.999999});const near={label:h.experienceLabel.string,fill:h.progress.fillRange};
    h.setValues({experienceProgress:2,gold:999999,yuanbao:999});const full={values:h.values,fill:h.progress.fillRange,labels:[h.goldLabel.string,h.yuanbaoLabel.string]};
    h.setValues({experienceProgress:-1,gold:-100,yuanbao:NaN});const low={values:h.values,fill:h.progress.fillRange};
    h.setValues({experienceProgress:.25,gold:1234.9,yuanbao:90});h.setValues({gold:3000});const snapshot=h.values;snapshot.gold=5;
    return{near,full,low,partial:h.values};
   });
   assert.deepEqual(edge.near,{label:'99.9%',fill:.999999});
   assert.equal(edge.full.fill,1);assert.deepEqual(edge.full.labels,['99.9W','999']);assert.deepEqual(edge.low,{values:{experienceProgress:0,gold:0,yuanbao:0},fill:0});assert.deepEqual(edge.partial,{experienceProgress:.25,gold:3000,yuanbao:90});
   const anchor=await p.evaluate(()=>{const g=window.__project.game;g.paused=true;const before={top:g.topHud.root.worldPosition.y,bottom:g.bottomNavigation.root.worldPosition.y,world:g.world.position.x};g.battle.hero.x+=3;g.updateWorld(.2);const after={top:g.topHud.root.worldPosition.y,bottom:g.bottomNavigation.root.worldPosition.y,world:g.world.position.x};return{before,after};});
   assert.equal(anchor.before.top,anchor.after.top);assert.equal(anchor.before.bottom,anchor.after.bottom);assert.notEqual(anchor.before.world,anchor.after.world);
   await p.reload();await p.waitForFunction(()=>window.__demoReady);assert.deepEqual(await p.evaluate(()=>window.__project.game.topHud.values),{experienceProgress:0,gold:0,yuanbao:0});
   await p.getByRole('button',{name:'调试',exact:true}).click();await assertLiveModal(p);await p.getByRole('button',{name:'调试',exact:true}).click();
   assert.deepEqual(errors,[]);results.push({channel,width,touch,initial,geometry,demo,edge,anchor,errors});await context.close();
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'top-hud-browser-validation.json'),JSON.stringify(results,null,2));console.log('PASS: Chrome/Edge x 1280/390/320, live progress/currency, zero initial values, formatting/clamping, screen anchoring, transparent profile region, real mouse/touch shielding, debug and bottom navigation');
})().catch(e=>{console.error(e);process.exitCode=1;});
