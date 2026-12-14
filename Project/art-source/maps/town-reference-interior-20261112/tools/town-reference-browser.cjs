// Isolated headless verification. Never connects to or refreshes a user browser.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/town-reference-interior-20261112'),base='http://127.0.0.1:9400/';
const nav=require('../reports/town-reference-interior-20261112/navigation.json');
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const storage=p=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function point(p,name){return p.evaluate(name=>{
 const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const a=find(c);if(a)return a}return null}
 const node=find(g.canvas);if(!node)throw Error('Missing active node '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,element=document.querySelector('canvas'),r=element.getBoundingClientRect(),s=cam.worldToScreen(node.worldPosition);
 return {x:r.x+s.x*r.width/element.width,y:r.y+(element.height-s.y)*r.height/element.height};
},name)}
async function approach(p,name){const target=nav.routes.find(r=>r.name===name).approach;await p.evaluate(v=>{const g=__project.game;g.keys.clear();g.battle.setInput(0,0);g.battle.hero.x=v.x;g.battle.hero.y=v.y},target);await p.waitForTimeout(850);await frame(p)}
async function click(p,name,touch,navigates=false){const q=await point(p,name);const box=p.viewportSize();assert(q.x>0&&q.x<box.width&&q.y>0&&q.y<box.height,name+' off screen');if(touch)await p.touchscreen.tap(q.x,q.y);else await p.mouse.click(q.x,q.y);if(!navigates)await frame(p)}
async function waitClosed(p){await p.waitForFunction(()=>!__project.ui.state.page&&!__project.game.worldMap?.isOpen);await frame(p);assert.equal(await p.evaluate(()=>__project.game.paused),false)}
let browser;
(async()=>{
 browser=await chromium.launch({channel:'chrome',headless:true});const results=[];
 for(const [width,height] of [[1280,900],[390,844],[320,568]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<720});const p=await context.newPage(),errors=[],warnings=[];
  p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.goto(base+'?map=mengzhong&test=1&rev=town-reference-interior-20261112');await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});await frame(p);
  const info=await p.evaluate(()=>{const g=__project.game;return {map:g.map.id,revision:g.map.revision,world:[g.map.width,g.map.height],safe:g.mapDefinition.mode,units:g.battle.units.length,frames:Object.keys(g.sharedMapScene.frames).length,props:g.map.scene.props.length,actorScale:g.actorDisplayScale(),npcTargets:g.npcDialogue.targets.map(t=>({id:t.npc.id,function:t.npc.functionId,assetId:t.npc.assetId})),spawn:{x:g.battle.hero.x,y:g.battle.hero.y}}});
  assert.equal(info.revision,'town-reference-interior-20261112');assert.deepEqual(info.world,[96,96]);assert.equal(info.safe,'safe');assert.equal(info.units,1);assert.equal(info.frames,92);assert.equal(info.npcTargets.length,4);assert.equal(info.props,146);
  const initialStorage=await storage(p);await p.screenshot({path:path.join(out,`${width}-town-spawn.png`)});
  const x=await p.evaluate(()=>__project.game.battle.hero.x);await p.keyboard.down('ArrowRight');await p.waitForTimeout(230);await p.keyboard.up('ArrowRight');await frame(p);assert((await p.evaluate(()=>__project.game.battle.hero.x))>x+.1,'native key movement');
  const entries=[];
  for(const [id,name,key] of [['north','strengthen','enhancement'],['west','bloodstone','bloodstoneUpgrade'],['east','membership','membershipUpgrade'],['south','recycle','recycle']]){
   await approach(p,name);
   // On the narrow 320 viewport the upper forge bubble lies under the map HUD.
   // Its visible forge body is the independent entry's intended second tap area.
   const hitArea=width===320&&id==='north'?'NpcTap-'+id:'NpcFunctionBubble-'+id;
   await click(p,hitArea,width<720);
   await p.waitForFunction(key=>{const s=__project.ui.snapshot();return s.phase==='ready'&&s[key]?.open},key,{timeout:30000});
   const frozen=await p.evaluate(()=>__project.game.battle.time);await p.waitForTimeout(110);assert.equal(await p.evaluate(()=>__project.game.battle.time),frozen,'NPC popup pauses battle');
   await p.screenshot({path:path.join(out,`${width}-${name}.png`)});assert.equal(await p.evaluate(()=>__project.game.bottomNavigation.override),null,'Town service must not select a navigation slot');entries.push({id,function:name,panel:key,hitArea});
   await p.evaluate(()=>__project.ui.close());await waitClosed(p);
  }
  await approach(p,'strengthen');
  for(const hit of ['NpcTap-north','NpcAdditionalTap-north-subject-smith-building']){
   await click(p,hit,width<720);await p.waitForFunction(()=>__project.ui.snapshot().enhancement?.open);
   assert.equal(await p.evaluate(()=>__project.game.bottomNavigation.override),null);
   await p.evaluate(()=>__project.ui.close());await waitClosed(p);
  }
  // Cancelling a drag over the independent forge entry must not open a popup.
  const cancelPoint=await point(p,'NpcTap-north');
  await p.mouse.move(cancelPoint.x,cancelPoint.y);await p.mouse.down();await p.mouse.move(cancelPoint.x+28,cancelPoint.y+3);await p.mouse.up();await frame(p);
  assert.equal(await p.evaluate(()=>__project.ui.state.page),null,'Cancelled NPC tap');
  await approach(p,'portal');await click(p,'TeleportStoneBubble',width<720);await p.waitForFunction(()=>__project.game.worldMap.isOpen);
  await p.screenshot({path:path.join(out,`${width}-world-map.png`)});
  await p.evaluate(()=>__project.game.worldMap.close());await waitClosed(p);
  assert.equal(await storage(p),initialStorage,'Opening services and world map must not change save data');
  // Native GPU views of the grove and stream, not the precomposed design image.
  for(const name of ['tavern','tailor','pond-rest','market']){await approach(p,name);await p.screenshot({path:path.join(out,`${width}-${name}.png`)})}
  const depth=await p.evaluate(async()=>{
   const g=__project.game,P=1280/26;const props=g.map.scene.props;
   const chosen=props.find(q=>q.role==='tree'&&q.grove===-1)||props.find(q=>q.role==='tree');
   const node=g.objects.children.find(n=>n.sharedMapAssetId===chosen.assetId&&Math.abs(n.position.x-(chosen.x-3072)*g.map.scene.displayScale)<.1&&Math.abs(n.position.y-(3072-chosen.y)*g.map.scene.displayScale)<.1);
   const actor=g.objects.children.find(n=>n.name==='hero-0')||g.views?.get?.(0)?.root||g.objects.children.find(n=>n.name.startsWith('hero-'));
   if(!node||!actor)throw Error('Missing depth test nodes');const output=[];
   for(const sign of [-1,1]){
    g.battle.hero.x=(chosen.x-3072)/64;g.battle.hero.y=(3072-(chosen.y+sign*120))/64;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    output.push({side:sign,actorIndex:actor.getSiblingIndex(),treeIndex:node.getSiblingIndex()});
   }
   return output;
  });
  await p.screenshot({path:path.join(out,`${width}-tree-front.png`)});
  assert(depth[0].actorIndex<depth[0].treeIndex,'hero behind tree');assert(depth[1].actorIndex>depth[1].treeIndex,'hero in front of tree');
  await p.reload();await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});await frame(p);assert.equal(await p.evaluate(()=>__project.game.map.revision),'town-reference-interior-20261112');assert.equal(await storage(p),initialStorage,'reload retains save');
  if(width===1280){
   await p.evaluate(()=>{const g=__project.game;g.enabled=false;const t=g.hud.getComponent('cc.UITransform'),s=Math.min((t.width-50)/(6144*g.map.scene.displayScale),(t.height-190)/(6144*g.map.scene.displayScale));g.world.setScale(s,s,1);g.world.setPosition(0,0,0)});await frame(p);await p.screenshot({path:path.join(out,'town-game-overview.png')});
  }
  assert.deepEqual(errors,[],'runtime errors');assert.deepEqual(warnings,[],'runtime warnings');
  results.push({width,height,info,entries,depth,actualKeyboardMovement:true,storagePreserved:true,reload:true,errors,warnings});console.log('PASS viewport '+width);await context.close();
 }
 // Existing field return button must lead to the replacement town.
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});const p=await context.newPage();await p.goto(base+'?map=noviceCamp&test=1&rev=town-return-check');await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});await click(p,'ReturnToTown',true,true);await p.waitForURL(/map=mengzhong/);await p.waitForFunction(()=>window.__demoReady&&window.__project?.game.map.id==='mengzhong',null,{timeout:120000});assert.equal(await p.evaluate(()=>__project.game.map.revision),'town-reference-interior-20261112');await p.screenshot({path:path.join(out,'390-returned-to-new-town.png')});await context.close();
 const report={status:'pass',browser:'Independent headless Chrome, no user browser connection',viewports:results,returnFromForest:true};fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,viewports:results.map(r=>r.width),fourServices:true,smithAndBuildingClickable:true,dragCancel:true,worldMap:true,returnFromForest:true,errors:results.flatMap(r=>r.errors),warnings:results.flatMap(r=>r.warnings)}));await browser.close();
})().catch(async error=>{console.error(error);await browser?.close();process.exitCode=1});
