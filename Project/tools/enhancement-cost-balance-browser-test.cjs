const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const out=path.resolve(__dirname,'../reports/enhancement-cost-balance-20261117');fs.mkdirSync(out,{recursive:true});const results=[];
const origin='http://127.0.0.1:'+(process.env.ENHANCEMENT_QA_PORT||'9400');
const fixedRoot=process.env.ENHANCEMENT_QA_ROOT&&path.resolve(process.env.ENHANCEMENT_QA_ROOT);
function next(seed){let x=seed;x^=x<<13;x^=x>>>17;x^=x<<5;return x>>>0||1;}
// Actual persisted PRNG outcomes, without replacing the production enhance function.
const seed=Array.from({length:100000},(_,i)=>i+1).find(seed=>{const a=next(seed),b=next(a),c=next(b),d=next(c);return a/2**32<2/3&&b/2**32>=5/8&&c/2**32<.5&&d/2**32>=10/11;});assert.ok(seed);
async function run(channel,width,height){
 const browser=await chromium.launch({channel,headless:true}),context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),page=await context.newPage(),errors=[],warnings=[];let phase='load';
 if(fixedRoot)await page.route(origin+'/**',async route=>{
  // Serve immutable production build bytes in this QA context while other chats rebuild the shared preview.
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname),file=path.resolve(fixedRoot,'.'+(pathname==='/'?'/index.html':pathname));
  const types={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.wasm':'application/wasm','.mp3':'audio/mpeg','.wav':'audio/wav','.ttf':'font/ttf','.svg':'image/svg+xml'};
  if(!file.startsWith(fixedRoot+path.sep)){await route.fulfill({status:403,body:''});return;}
  try{await route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.promises.readFile(file)});}catch{await route.fulfill({status:404,body:'Missing frozen build resource'});}
 });
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project?.game.economy,null,{timeout:90000});
 const point=name=>page.evaluate(name=>{const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const result=find(c);if(result)return result;}}const n=find(g.hud)||find(g.objects);if(!n)throw Error('Missing UI '+name);const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(n.worldPosition);return {x:r.left+p.x/c.width*r.width,y:r.top+(1-p.y/c.height)*r.height};},name);
 const click=async name=>{const p=await point(name);assert.ok(p.y>=0&&p.y<=height&&p.x>=0&&p.x<=width,name+' must be visible');if(width<720)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);await page.waitForTimeout(120);};
 const state=()=>page.evaluate(()=>{const g=__project.game,p=__project.ui.enhancementPanel;function nodes(n){return [n,...n.children.flatMap(nodes)];}const all=p?nodes(p.root):[];const label=name=>all.find(n=>n.name===name)?.getComponent('cc.Label')?.string;return {save:g.economy.snapshot,preview:__project.ui.snapshot().enhancement,attack:g.battle.attackRange,owned:g.economy.ownedItems,chance:label('EnhancementChance'),risk:label('EnhancementRisk'),growth:label('EnhancementGrowth'),notice:p?.snapshot().notice,names:all.map(n=>n.name),wallet:g.topHud.values};});
 const open=async id=>{await page.waitForFunction(()=>__project.game.npcDialogue);await click('NpcFunctionBubble-north');await page.waitForFunction(()=>__project.ui.enhancementPanel?.active);await click(id==='eq-1'?'EnhancementCategory-weapon':'EnhancementCategory-bracelet');await click('EnhancementItem-'+id);};
 const shot=async name=>{await page.waitForTimeout(180);await page.screenshot({path:path.join(out,`${channel}-${width}-${name}.png`)});};
 const checkCost=(before,after)=>{const q=before.preview.preview;assert.equal(after.save.gold,before.save.gold-q.goldCost);assert.equal(after.save.yuanbao,before.save.yuanbao-q.yuanbaoCost);assert.equal(after.wallet.gold,after.save.gold);assert.equal(after.wallet.yuanbao,after.save.yuanbao);assert.equal(after.save.rng,before.save.rng);};
 try{
  await page.goto(origin+'/?test=1&map=mengzhong&rev=enhancement-unlimited-20261105');await ready();
  await page.evaluate(seed=>{const key='project.qa.economy.v1',s=JSON.parse(localStorage.getItem(key));s.gold=1000000000;s.yuanbao=1000000;s.enhancementRng=seed;s.instances[0].enhancement=10;
   s.experienceMilli=1_000_000_000; // Qualify for the equipped gold bracelets on reload.
   for(const level of [5,1]){const id='eq-'+s.nextId++;s.instances.push({instanceId:id,catalogId:'bracelet-gold-bracelet-8x-20261030',enhancement:level,locked:false,protected:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}});s.equipped[level===5?'braceletLeft':'braceletRight']=id;}
   localStorage.setItem(key,JSON.stringify(s));},seed);await page.reload();await ready();await open('eq-3');
  phase='base-one-floor';const before=await state();assert.equal(before.preview.preview.currentLevel,5);assert.equal(before.preview.preview.goldCost,900);assert.equal(before.preview.preview.yuanbaoCost,1);assert.deepEqual(before.preview.preview.current.find(r=>r.key==='attack').total,[6,6]);assert.deepEqual(before.preview.preview.nextAttributes.find(r=>r.key==='attack').total,[7,7]);assert.equal(before.preview.preview.successChance,2/3);
  assert.equal(before.chance,'成功率67%');assert.ok(!before.names.some(n=>/^(EnhancementFailure|EnhancementReturn|EnhancementTransfer|Transfer)/.test(n)));await shot('floor-preview');
  phase='success';await click('EquipmentEnhance');const success=await state();checkCost(before,success);assert.equal(success.preview.preview.currentLevel,6);assert.deepEqual(success.owned.find(i=>i.id==='eq-3').attack,[7,7]);assert.equal(success.attack[1],before.attack[1]+1);assert.match(success.notice,/强化成功.*\+6/);await shot('success');
  phase='failure';await click('EquipmentEnhance');const failure=await state();checkCost(success,failure);assert.equal(failure.preview.preview.currentLevel,5);assert.deepEqual(failure.owned.find(i=>i.id==='eq-3').attack,[6,6]);assert.deepEqual(failure.attack,before.attack);assert.equal(failure.notice,'强化失败 金手镯 +6 → +5');await shot('failure');
  await page.reload();await ready();assert.deepEqual((await state()).save,failure.save);assert.equal(await page.evaluate(()=>localStorage.getItem('project.economy.v1')),null);
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({passed:true,channel,width,height,simulatedTouch:width<720,physicalPhone:false,seed,frozenProductionBuild:fixedRoot||null,baseOneFloor:true,successAndFailure:true,fullCosts:true,liveEquippedBattleStats:true,saveAndRngPersist:true,entry:'Mengzhong north NPC',errors,warnings});fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:false,results},null,2));console.log('PASS enhancement browser',channel,width,height);
 }catch(error){await shot('test-error').catch(()=>{});fs.writeFileSync(path.join(out,'error-'+Date.now()+'.json'),JSON.stringify({channel,width,height,phase,error:String(error),errors,warnings,state:await state().catch(()=>null)},null,2));throw error;}
 finally{await browser.close();}
}
(async()=>{for(const channel of (process.env.ENHANCEMENT_QA_CHROME_ONLY?['chrome']:['chrome','msedge']))for(const [w,h] of (process.env.ENHANCEMENT_QA_CHROME_ONLY?[[390,844]]:[[1280,900],[390,844],[320,568]]))await run(channel,w,h);fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,results},null,2));})().catch(e=>{console.error(e);process.exitCode=1;});
