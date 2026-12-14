const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const out=path.resolve(__dirname,'../../outputs/enhancement-plus15-20261129/unlimited-regression');fs.mkdirSync(out,{recursive:true});const results=[];
const fixedRoot=process.env.ENHANCEMENT_QA_ROOT&&path.resolve(process.env.ENHANCEMENT_QA_ROOT);
function next(seed){let x=seed;x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0||1;}
// Actual persisted PRNG outcomes, without replacing the production enhance function.
const seed=Array.from({length:100000},(_,i)=>i+1).find(seed=>{const a=next(seed),b=next(a),c=next(b),d=next(c);return a/2**32<2/3&&b/2**32>=5/8&&c/2**32<.5&&d/2**32>=10/11;});assert.ok(seed);
async function run(channel,width,height){
 const browser=await chromium.launch({channel,headless:true}),context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),page=await context.newPage(),errors=[],warnings=[];let phase='load';
 if(fixedRoot)await page.route('http://127.0.0.1:9400/**',async route=>{
  // Serve immutable production build bytes in this QA context while other chats rebuild the shared preview.
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname),file=path.resolve(fixedRoot,'.'+(pathname==='/'?'/index.html':pathname));
  const types={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm','.mp3':'audio/mpeg','.wav':'audio/wav','.ttf':'font/ttf','.svg':'image/svg+xml'};
  if(!file.startsWith(fixedRoot+path.sep)){await route.fulfill({status:403,body:''});return;}
  try{await route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.promises.readFile(file)});}catch{await route.fulfill({status:404,body:'Missing frozen build resource'});}
 });
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project?.game.economyReady&&window.__project.ui.phase==='ready'&&window.__project.game.npcDialogue,null,{timeout:90000});
 const point=name=>page.evaluate(name=>{const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const result=find(c);if(result)return result;}}const n=find(g.hud)||find(g.objects);if(!n)throw Error('Missing UI '+name);const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),ui=n.getComponent('cc.UITransform'),center=ui.convertToWorldSpaceAR({x:(.5-ui.anchorX)*ui.width,y:(.5-ui.anchorY)*ui.height,z:0}),p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(center);return {x:r.left+p.x/c.width*r.width,y:r.top+(1-p.y/c.height)*r.height};},name);
 const click=async name=>{const p=await point(name);assert.ok(p.y>=0&&p.y<=height&&p.x>=0&&p.x<=width,name+' must be visible');if(width<720)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);await page.waitForTimeout(120);};
 const state=()=>page.evaluate(()=>{
  const g=__project.game,p=__project.ui.enhancementPanel;
  function nodes(n){return [n,...n.children.flatMap(nodes)];}
  const all=p?nodes(p.root):[],find=name=>all.find(n=>n.name===name);
  const label=name=>find(name)?.getComponent('cc.Label')?.string;
  const chance=find('EnhancementChance'),strip=find('EnhancementProbabilityArt');
  return {save:g.economy.snapshot,preview:__project.ui.snapshot().enhancement,attack:g.battle.attackRange,owned:g.economy.ownedItems,
   chance:label('EnhancementChance'),chanceOffsetX:chance&&strip?chance.worldPosition.x-strip.worldPosition.x:null,
   notice:p?.snapshot().notice,names:all.map(n=>n.name),wallet:g.topHud.values};
 });
 const checkChance=(s,expected)=>{
  assert.equal(s.chance,expected);assert.equal(s.chanceOffsetX,0);assert.ok(!s.names.includes('EnhancementFailure'));
 };
 const open=async id=>{await page.evaluate(()=>{const g=__project.game,n=g.npcDialogue.targets.find(t=>t.npc.id==='north');g.battle.hero.x=n.avatar.position.x/(1280/26);g.battle.hero.y=n.avatar.position.y/(1280/26);g.updateWorld(10);});await page.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending&&s.wanted===s.committed&&!s.waitingForView;});await click('NpcFunctionBubble-north');await page.waitForFunction(()=>__project.ui.enhancementPanel?.active);await click(id==='eq-1'?'EnhancementCategory-weapon':'EnhancementCategory-bracelet');await click('EnhancementItem-'+id);};
 const shot=async name=>{await page.waitForTimeout(180);await page.screenshot({path:path.join(out,`${channel}-${width}-${name}.png`)});};
 const checkCost=(before,after)=>{const q=before.preview.preview;assert.equal(after.save.gold,before.save.gold-q.goldCost);assert.equal(after.save.yuanbao,before.save.yuanbao-q.yuanbaoCost);assert.equal(after.wallet.gold,after.save.gold);assert.equal(after.wallet.yuanbao,after.save.yuanbao);assert.equal(after.save.rng,before.save.rng);};
 try{
  await page.goto('http://127.0.0.1:9400/?test=1&map=mengzhong&rev=enhancement-unlimited-20261105');await ready();
  await page.evaluate(seed=>__project.game.economy.transaction(s=>{s.gold=1000000000;s.yuanbao=1000000;s.enhancementRng=seed;s.instances[0].enhancement=10;
   s.experienceMilli=1_000_000_000; // Qualify for the equipped gold bracelets on reload.
   for(const level of [5,1]){const id='eq-'+s.nextId++;s.instances.push({instanceId:id,catalogId:'bracelet-gold-bracelet-8x-20261030',enhancement:level,locked:false,protected:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}});s.equipped[level===5?'braceletLeft':'braceletRight']=id;}
   }),seed);await page.reload();await ready();await open('eq-3');
  phase='base-one-floor';const before=await state();assert.equal(before.preview.preview.currentLevel,5);assert.deepEqual(before.preview.preview.current.find(r=>r.key==='attack').total,[6,6]);assert.deepEqual(before.preview.preview.nextAttributes.find(r=>r.key==='attack').total,[7,7]);assert.equal(before.preview.preview.successChance,2/3);
  checkChance(before,'成功率67%');assert.ok(before.names.includes('EnhancementBefore-attack')&&before.names.includes('EnhancementAfter-attack'));assert.ok(!before.names.some(n=>/^(EnhancementReturn|EnhancementTransfer|Transfer)/.test(n)));await shot('floor-preview');
  phase='success';await click('EquipmentEnhance');const success=await state();checkCost(before,success);assert.equal(success.preview.preview.currentLevel,6);assert.deepEqual(success.owned.find(i=>i.id==='eq-3').attack,[7,7]);assert.equal(success.attack[1],before.attack[1]+1);assert.match(success.notice,/强化成功.*\+6/);await shot('success');
  phase='failure';await click('EquipmentEnhance');const failure=await state();checkCost(success,failure);assert.equal(failure.preview.preview.currentLevel,5);assert.deepEqual(failure.owned.find(i=>i.id==='eq-3').attack,[6,6]);assert.deepEqual(failure.attack,before.attack);assert.equal(failure.notice,'强化失败 金手镯 +6 → +5');await shot('failure');
  await click('ModalClose');assert.equal((await state()).preview.open,false);await page.reload();await ready();assert.deepEqual((await state()).save,failure.save);
  phase='above-ten';await open('eq-1');const plusTen=await state();assert.equal(plusTen.preview.preview.currentLevel,10);assert.equal(plusTen.preview.preview.nextLevel,11);assert.equal(plusTen.preview.preview.successChance,.5);await click('EquipmentEnhance');const plusEleven=await state();checkCost(plusTen,plusEleven);assert.equal(plusEleven.preview.preview.currentLevel,11);assert.equal(plusEleven.preview.preview.nextLevel,12);checkChance(plusEleven,'成功率40%　失败降至+10');await shot('above-ten');
  phase='minimum-zero';await page.keyboard.press('Escape');await page.waitForTimeout(120);await click('EnhancementCategory-bracelet');await click('EnhancementItem-eq-4');const plusOne=await state();await click('EquipmentEnhance');const zero=await state();checkCost(plusOne,zero);assert.equal(zero.preview.preview.currentLevel,0);assert.equal(zero.notice,'强化失败 金手镯 +1 → +0');assert.equal(zero.preview.preview.successChance,1);checkChance(zero,'成功率100%');
  await click('EquipmentEnhance');const regained=await state();checkCost(zero,regained);assert.equal(regained.preview.preview.currentLevel,1);assert.match(regained.notice,/强化成功/);
  for(const item of regained.owned)for(const v of item.attack||[])assert.ok(Number.isInteger(v));assert.ok(regained.attack.every(Number.isInteger));await click('ModalClose');await page.reload();await ready();assert.deepEqual((await state()).save,regained.save);assert.equal(await page.evaluate(()=>localStorage.getItem('project.economy.v1')),null);
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({passed:true,channel,width,height,simulatedTouch:width<720,physicalPhone:false,seed,frozenProductionBuild:fixedRoot||null,baseOneFloor:true,successAndFailure:true,fullCosts:true,liveEquippedBattleStats:true,unlimitedBeyondTen:true,minimumZero:true,saveAndRngPersist:true,removedControlsStayRemoved:true,bottomClose:true,entry:'Mengzhong north NPC',errors,warnings});fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:false,results},null,2));console.log('PASS unlimited enhancement browser',channel,width,height);
 }catch(error){await shot('test-error').catch(()=>{});fs.writeFileSync(path.join(out,'error-'+Date.now()+'.json'),JSON.stringify({channel,width,height,phase,error:String(error),errors,warnings,state:await state().catch(()=>null)},null,2));throw error;}
 finally{await browser.close();}
}
(async()=>{for(const channel of ['chrome','msedge'])for(const [w,h] of [[1280,900],[390,844],[320,568]])await run(channel,w,h);fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,results},null,2));})().catch(e=>{console.error(e);process.exitCode=1;});
