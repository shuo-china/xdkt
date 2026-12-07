const assertLiveModal=require('./assert-live-modal.cjs');
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=process.env.PROJECT_TEST_REPORT||path.resolve(__dirname,'../reports/warrior-formulas-trial-20261104');fs.mkdirSync(report,{recursive:true});
const base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
async function point(p,name){return p.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const r=find(c);if(r)return r;}}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function nav(p){return p.evaluate(()=>{const n=window.__project.game.bottomNavigation.root;return JSON.stringify({p:n.worldPosition,s:n.worldScale,children:n.children.filter(c=>c.name!=='PopupNavigationClose').map(c=>({n:c.name,p:c.position,s:c.scale}))});});}
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<720}),p=await context.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text()+' @ '+m.location().url);});p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')console.error('NETWORK',r.url(),r.failure()?.errorText);});
   const url=new URL(base);url.searchParams.set('map','attributeTrial');url.searchParams.set('test','1');
   await p.goto(url.toString());await p.waitForFunction(()=>window.__demoReady,{},{timeout:60000});
   const click=async name=>{const q=await point(p,name);if(width<720)await p.touchscreen.tap(q.x,q.y);else await p.mouse.click(q.x,q.y);await frame(p);};
   const before=await nav(p);await click('BottomNav-character');await p.waitForFunction(()=>window.__project.ui.phase==='ready');await frame(p);
   const view=await p.evaluate(()=>{const g=window.__project.game,c=g.popups.character;return{profile:g.battle.attributeProfile,values:c.snapshot(),keys:c.rows.map(r=>r.key),hudWidth:g.hud.getComponent('cc.UITransform').width,width:c.root.getComponent('cc.UITransform').width*c.root.scale.x,paused:g.paused,maxScroll:c.scroll.getMaxScrollOffset().y};});
   assert.equal(view.profile,'classic');assert.equal(view.keys.length,10);assert.equal(view.values.moveSpeed,'100%');assert.equal(view.values.monsterDamage,'+0%');assert.ok(view.keys.includes('hpRegen')&&view.keys.includes('dropRate'));
   assert.equal(view.values.maxHp,'19');assert.equal(view.values.attack,'3–6');assert.equal(view.values.defense,'2–2');assert.equal(view.values.hpRegen,'0.2点/秒');assert.equal(view.values.critical,'0%');assert.equal(view.values.criticalDamage,'200%');assert.equal(view.values.dropRate,'+0%');assert.equal(view.values.attackSpeed,'100%');assert.equal(view.values.identity,'战士 · Lv.1');assert.ok(/^经验 \d+ \/ 100$/.test(view.values.experience));assert.ok(Math.abs(view.width-view.hudWidth)<1e-5&&!view.paused);await assertLiveModal(p);
   const rowLayout=await p.evaluate(()=>window.__project.ui.character.rows.map(r=>{
       const label=r.label.getComponent('cc.UITransform').getBoundingBoxToWorld(),value=r.value.node.getComponent('cc.UITransform').getBoundingBoxToWorld();
       return {key:r.key,column:r.column,row:r.row,label:r.label.getComponent('cc.Label').string,clear:label.xMax<=value.xMin+.01||label.yMin>=value.yMax-.01};
   }));
   assert.deepEqual(rowLayout.map(r=>r.key),['maxHp','hpRegen','attack','defense','critical','criticalDamage','attackSpeed','moveSpeed','monsterDamage','dropRate']);
   for(let i=0;i<rowLayout.length;i+=2){assert.equal(rowLayout[i].row,rowLayout[i+1].row);assert.equal(rowLayout[i].column,0);assert.equal(rowLayout[i+1].column,1);}
   assert.equal(rowLayout[0].label,'生命值');assert.equal(rowLayout[1].label,'生命恢复');assert.equal(rowLayout[7].label,'移速');assert.equal(rowLayout[8].label,'对怪增伤');assert.equal(rowLayout[9].label,'装备爆率');
   for(const r of rowLayout)assert.ok(r.clear,r.key+' text overlaps value');
   const compact=await p.evaluate(()=>{
       const c=window.__project.ui.character,box=n=>n.getComponent('cc.UITransform');
       return {titleHidden:!c.attributesTitle.node.activeInHierarchy,experienceHeight:box(c.artwork.getChildByName('CharacterExperienceBar')).height,
           experienceFont:c.experience.fontSize,courtyardHeight:box(c.scene).height,avatarScale:c.preview.root.scale.x,
           labels:c.rows.map(row=>row.label.getComponent('cc.Label').fontSize),
           icons:['hpRegen','criticalDamage','dropRate'].map(key=>{
               const icon=c.rows.find(row=>row.key===key).icon;
               const f=(icon.getComponent('cc.Sprite')||icon.getComponentInChildren('cc.Sprite')).spriteFrame;
               return [f.texture._uuid,f.rect.x,f.rect.y,f.rect.width,f.rect.height].join('/');
           })};
   });
   assert.ok(compact.titleHidden);assert.equal(compact.experienceHeight,42);assert.equal(compact.courtyardHeight,536);
   assert.ok(compact.experienceFont>0&&compact.avatarScale>0&&compact.labels.every(n=>n>0));assert.equal(new Set(compact.icons).size,3);
   assert.equal(await nav(p),before);
   await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-character-top.png`)});
   const center=await point(p,'CharacterViewport');await p.mouse.move(center.x,center.y);await p.mouse.wheel(0,1000);await p.waitForTimeout(350);await frame(p);
   const scrolled=await p.evaluate(()=>{const c=window.__project.ui.character,v=c.viewport,t=v.getComponent('cc.UITransform'),scale=v.worldScale,pos=v.worldPosition,a=t.anchorPoint;const box={x:pos.x-t.width*a.x*scale.x,y:pos.y-t.height*a.y*scale.y,width:t.width*scale.x,height:t.height*scale.y};const last=c.rows.at(-1).value.node.getComponent('cc.UITransform').getBoundingBoxToWorld();return{offset:c.scroll.getScrollOffset().y,box,last:{x:last.x,y:last.y,width:last.width,height:last.height}};});
   if(view.maxScroll>1)assert.ok(scrolled.offset>0);assert.ok(scrolled.last.y>=scrolled.box.y-.1&&scrolled.last.y+scrolled.last.height<=scrolled.box.y+scrolled.box.height+.1);
   assert.equal(await nav(p),before);await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-character-scrolled.png`)});
   // Equipment changes preserve current HP while the panel is open.
   await click('BottomNav-equipment');await p.waitForFunction(()=>window.__project.ui.state.page==='equipment'&&window.__project.ui.main.root.active);
   await click('Worn-bloodstone');await p.waitForFunction(()=>window.__project.ui.detailRoot.active);
   const detail=await p.evaluate(()=>window.__project.ui.detail.snapshot().sections.basic);
   assert.equal(detail.find(r=>r.key==='hpRegenMilli').value,'0.2点/秒');
   await p.screenshot({path:path.join(report,`${channel}-${width}x${height}-stone.png`)});await click('ModalClose');
   assert.equal(await p.evaluate(()=>{const b=window.__project.game.battle;b.hero.hp=10;window.__project.store.sync();return b.hero.hp;}),10);
   await p.keyboard.press('Escape');await frame(p);assert.equal(await p.evaluate(()=>window.__project.game.paused),false);assert.equal(await nav(p),before);
   const animation=await p.evaluate(()=>{const g=window.__project.game,b=g.battle;g.paused=true;b.applyEquipment([...Object.values(window.__project.store.equipment.slots),{attributes:{classicAttackSpeedPoints:20}}]);b.restart();b.hero.target=1;b.units[1].x=1;b.startAttack(b.hero,b.units[1]);g.play(b.hero,'attack',false);const t=g.actors.get(0).skeleton.getCurrent(0);return{speed:t.timeScale,end:t.animationEnd,delay:t.next.delay};});
   assert.ok(Math.abs(animation.speed-1000/600)<1e-6);assert.ok(Math.abs(animation.end-.51)<1e-6);assert.ok(Math.abs(animation.delay-.51)<1e-6);
   // A fresh trial starts with independently saved equipment and all battle values rebuilt.
   await p.reload();await p.waitForFunction(()=>window.__demoReady,{},{timeout:60000});assert.equal(await p.evaluate(()=>window.__project.game.battle.hero.maxHp),19);
   await p.evaluate(()=>{window.__project.game.paused=true;window.__project.game.restart();});assert.equal(await p.evaluate(()=>window.__project.game.battle.characterAttributes.hpRegenMilli),200);
   assert.deepEqual(errors,[]);results.push({channel,width,height,touch:width<720,view,rowLayout,compact,scrolled,animation,errors});console.log('PASS',channel,width,height);
   await context.close();
  }
  const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'?map=mengzhong&test=1');await p.waitForFunction(()=>window.__demoReady,{},{timeout:60000});
  await p.evaluate(()=>window.__project.openPanel('character'));await p.waitForFunction(()=>window.__project.ui.phase==='ready');
  const legacy=await p.evaluate(()=>({profile:window.__project.game.battle.attributeProfile,values:window.__project.ui.character.snapshot(),count:window.__project.ui.character.rows.length}));
  assert.equal(legacy.profile,'legacy');assert.equal(legacy.values.maxHp,'18');assert.equal(legacy.values.critical,'0%');assert.equal(legacy.values.criticalDamage,'200%');
  assert.equal(legacy.count,10);assert.equal(legacy.values.moveSpeed,'100%');assert.equal(legacy.values.monsterDamage,'+0%');assert.deepEqual(errors,[]);results.push({channel,legacy,errors});await p.close();
  }finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify(results,null,2));console.log('PASS: six trial views and two production-profile regressions');
})().catch(e=>{console.error(e);process.exitCode=1;});
