const{chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const{ready,settled}=require('./scene-modal-browser.cjs');
const ROOT=path.resolve(__dirname,'..'),REPORT=path.join(ROOT,'reports/scene-modal-template-topheroes-20261113'),base=process.env.MODAL_QA_URL||'http://127.0.0.1:9536';
const routes=JSON.parse(fs.readFileSync(path.join(ROOT,'reports/town-original-art-animated-npcs-20261113/navigation.json'),'utf8')).routes;
let browser;
async function click(p,name){
 const b=await p.evaluate(name=>{const g=__project.game,find=n=>{if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const r=find(c);if(r)return r;}return null;},n=find(g.canvas);if(!n)throw Error('Missing '+name);
 const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),lo=cam.worldToScreen({x:b.x,y:b.y,z:0}),hi=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});
 return{x:r.x+lo.x*r.width/el.width,y:r.y+(el.height-hi.y)*r.height/el.height,w:(hi.x-lo.x)*r.width/el.width,h:(hi.y-lo.y)*r.height/el.height};},name);
 const v=p.viewportSize(),x=b.x+b.w/2,y=b.y+b.h/2;assert(x>=0&&x<v.width&&y>=0&&y<v.height,'Offscreen '+name);await p.mouse.click(x,y);await settled(p);
}
async function npc(p,id){assert(await p.evaluate(id=>__project.game.npcDialogue.open(id),id));await p.waitForFunction(()=>__project.ui.phase==='ready'&&!__project.ui.enhancementLoading&&!__project.ui.recycleLoading);await settled(p);}
async function close(p){await p.evaluate(()=>__project.ui.close());await p.waitForFunction(()=>!__project.game.paused);}
(async()=>{
 browser=await chromium.launch({channel:'chrome',headless:true});const errors=[],warnings=[],results=[];
 for(const[width,height]of[[390,844],[320,568]]){
  const c=await browser.newContext({viewport:{width,height}}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});
  await p.goto(base+'/?map=mengzhong');await ready(p);const original=await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
  const physical=[];
  for(const[id,route]of[['north','strengthen'],['west','bloodstone'],['east','membership'],['south','recycle'],['tailor','tailor'],['jeweller','jeweller'],['weapons','weapons']]){
   await p.evaluate(q=>{const g=__project.game;g.battle.hero.x=q.x;g.battle.hero.y=q.y;g.battle.setInput(0,0)},routes.find(r=>r.name===route).approach);await p.waitForTimeout(350);
   await click(p,'NpcFunctionBubble-'+id);await p.waitForFunction(()=>__project.ui.phase==='ready'&&!__project.ui.enhancementLoading&&!__project.ui.recycleLoading);assert.equal(await p.evaluate(()=>__project.ui.presentation.origin),'npc');
   const animation=await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot());await p.waitForTimeout(100);assert.deepEqual(await p.evaluate(()=>__project.game.sharedMapScene.animationSnapshot()),animation);physical.push(id);await close(p);
  }
  assert.equal(await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))),original);
  // Seed only this independent browser origin with valid existing progression and extra owned gear.
  await p.evaluate(()=>{const v=JSON.parse(localStorage.getItem('project.economy.v1'));v.gold=90000000;v.yuanbao=1000000;v.vip=2;v.stone=3;
   for(const item of __project.ui.equipment.items.filter(i=>i.kind!=='bloodstone').slice(1,9))v.instances.push({instanceId:'e'+v.nextId++,catalogId:item.catalogId||item.id,enhancement:0,locked:false,protected:false,invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0}});
   localStorage.setItem('project.economy.v1',JSON.stringify(v));localStorage.setItem('modal-test-existing-record','retain-me');});
  await p.reload();await ready(p);
  await npc(p,'east');const vip=await p.evaluate(()=>__project.game.economy.vip);await click(p,'MembershipUpgradeAction');assert.equal(await p.evaluate(()=>__project.game.economy.vip),vip+1);await close(p);
  await npc(p,'west');const stone=await p.evaluate(()=>__project.game.economy.stone);await click(p,'BloodstoneEnhance');assert.equal(await p.evaluate(()=>__project.game.economy.stone),stone+1);
  await p.screenshot({path:path.join(REPORT,'yellow-'+width+'-bloodstone-upgraded.png')});await p.keyboard.press('Escape');await settled(p);assert(await p.evaluate(()=>__project.ui.state.detail&&!__project.ui.bloodstoneUpgrade.active));
  await click(p,'ModalClose');await settled(p);assert(await p.evaluate(()=>!__project.ui.state.detail&&__project.ui.state.page==='equipment'));await close(p);
  await npc(p,'north');const selected=await p.evaluate(()=>{const panel=__project.ui.enhancementPanel,first=panel.model.visible.find(i=>i.id!==__project.ui.equipment.get('weapon').id)||panel.model.visible[0];return first.id;});
  await click(p,'EnhancementItem-'+selected);await p.waitForFunction(()=>__project.ui.enhancementPanel.detailOpen);const level=await p.evaluate(()=>__project.ui.enhancementPanel.model.preview(__project.game.battle.attributeProfile,__project.ui.equipment.economy).currentLevel);
  await click(p,'EquipmentEnhance');assert.equal(await p.evaluate(()=>__project.ui.enhancementPanel.model.preview(__project.game.battle.attributeProfile,__project.ui.equipment.economy).currentLevel),level+1);
  await p.screenshot({path:path.join(REPORT,'yellow-'+width+'-enhancement-detail.png')});await p.keyboard.press('Escape');await settled(p);assert(await p.evaluate(()=>__project.ui.enhancementPanel.active&&!__project.ui.enhancementPanel.detailOpen));await click(p,'ModalClose');await p.waitForFunction(()=>!__project.game.paused);
  await npc(p,'south');const recyclable=await p.evaluate(selected=>__project.ui.recyclePanel.model.items.find(i=>i.id!==selected&&!(i.enhancement||0))?.id,selected);assert(recyclable);await click(p,'RecycleItem-'+recyclable);
  const reward=await p.evaluate(()=>{const g=__project.game;return{wallet:g.economy.wallet,quote:g.economy.recycleQuote(__project.ui.recyclePanel.model.selectedIds),count:g.economy.snapshot.instances.length};});
  await click(p,'RecycleAction');const recycled=await p.evaluate(()=>({wallet:__project.game.economy.wallet,count:__project.game.economy.snapshot.instances.length}));
  assert.equal(recycled.count,reward.count-1);assert.deepEqual(recycled.wallet,{gold:reward.wallet.gold+reward.quote.gold,yuanbao:reward.wallet.yuanbao+reward.quote.yuanbao});await close(p);
  await p.evaluate(()=>__project.game.openPopup('equipment'));await p.waitForFunction(()=>__project.ui.phase==='ready');await p.evaluate(()=>__project.ui.showDetail(__project.ui.equipment.get('weapon'),'weapon'));await settled(p);
  await click(p,'DetailReplaceAction');assert(await p.evaluate(()=>__project.ui.replacement.active));const replacement=await p.evaluate(()=>__project.ui.replacement.items[0]?.id);assert(replacement);await click(p,'ReplaceAction-'+replacement);assert.equal(await p.evaluate(()=>__project.ui.equipment.get('weapon').id),replacement);await close(p);
  for(const page of ['character','equipment','skills','backpack','shop']){await p.evaluate(page=>__project.game.openPopup(page),page);await p.waitForFunction(()=>__project.ui.phase==='ready');await settled(p);assert.equal(await p.evaluate(()=>__project.ui.presentation.origin),'scene');await p.screenshot({path:path.join(REPORT,'yellow-'+width+'-scene-'+page+'.png')});await close(p);}
  await npc(p,'east');await p.setViewportSize({width:width===390?320:390,height:width===390?568:844});await p.waitForTimeout(250);await click(p,'ModalClose');await close(p);
  const after=await p.evaluate(()=>localStorage.getItem('project.economy.v1'));await p.reload();await ready(p);assert.equal(await p.evaluate(()=>localStorage.getItem('project.economy.v1')),after);assert.equal(await p.evaluate(()=>localStorage.getItem('modal-test-existing-record')),'retain-me');
  results.push({width,height,physicalNpcClicks:physical,openingAndClosingReadOnly:true,realMembershipUpgrade:true,realStoneUpgrade:true,realEnhancement:true,realRecycle:true,realReplacement:true,nestedBackAndResize:true,reloadRetained:true});await c.close();
 }
 const c=await browser.newContext({viewport:{width:320,height:568}}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'/?map=mengzhong');await ready(p);
 await p.evaluate(async()=>{const ui=__project.ui;ui.testLoadDelay=500;const pending=ui.openTownFunction('strengthen');ui.close();await pending;});assert(await p.evaluate(()=>!__project.ui.state.page&&!__project.game.paused));
 await c.close();const d=await browser.newContext({viewport:{width:320,height:568}}),q=await d.newPage();q.on('pageerror',e=>errors.push(e.message));await q.goto(base+'/?map=mengzhong');await ready(q);
 await q.evaluate(()=>{const ui=__project.ui;ui.testLoadFailure=true;return ui.openTownFunction('membership');});await q.waitForFunction(()=>__project.ui.phase==='error');await settled(q);
 assert(await q.evaluate(()=>__project.ui.modalStatusPanel.active));await q.screenshot({path:path.join(REPORT,'yellow-error-template.png')});
 await q.evaluate(()=>__project.ui.testLoadFailure=false);await click(q,'PopupRetry');await q.waitForFunction(()=>__project.ui.phase==='ready'&&__project.ui.membershipUpgrade?.active);await close(q);
 await d.close();assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);fs.writeFileSync(path.join(REPORT,'interactions.json'),JSON.stringify({status:'pass',base,viewports:results,loadingCancellationAndErrorRetry:true,errors,warnings,userBrowserOrStorageAccessed:false},null,2));await browser.close();console.log('PASS physical NPC clicks, five real economy actions, scene flows, back/resize, loading cancel/error/retry');
})().catch(async e=>{console.error(e);await browser?.close();process.exitCode=1});
