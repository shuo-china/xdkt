const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {cumulativeExperience}=require('../assets/scripts/WarriorProgression.ts');
const config=require('../assets/resources/data/economy-config.json'),gate=config.skills.find(r=>r.skillId==='cisha'&&r.fromLevel===0).requiredCharacterLevel;
const out=path.resolve(__dirname,'../reports/skill-learning-character-level-20261105');fs.mkdirSync(out,{recursive:true});
const results=[];
async function run(channel,width,height){
 const browser=await chromium.launch({channel,headless:true}),context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),page=await context.newPage(),errors=[],warnings=[];let phase='load';
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project?.game.economy,null,{timeout:90000});
 const point=name=>page.evaluate(name=>{const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const result=find(c);if(result)return result;}}const n=find(g.hud);if(!n)throw Error('Missing active UI '+name);const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(n.worldPosition);return {x:r.left+p.x/c.width*r.width,y:r.top+(1-p.y/c.height)*r.height};},name);
 const click=async name=>{const p=await point(name);assert.ok(p.y>=0&&p.y<=height&&p.x>=0&&p.x<=width);if(width<720)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);await page.waitForTimeout(80);};
 const open=async()=>{await click('BottomNav-skills');await page.waitForFunction(()=>__project.ui.phase==='ready');await page.waitForTimeout(250);};
 const state=()=>page.evaluate(()=>({save:__project.game.economy.snapshot,level:__project.game.economy.characterLevel,battleLevel:__project.game.battle.progression.level,ui:__project.ui.snapshot(),footer:{text:__project.ui.skills.root.getChildByName('SkillsNotice').getComponent('cc.Label').string,visible:__project.ui.skills.root.getChildByName('SkillsNotice').activeInHierarchy}}));
 try{
  await page.goto('http://127.0.0.1:9400/?test=1&map=mengzhong&rev=skill-learning-character-level-20261105');await ready();await open();
  phase='fresh-locked';const fresh=await state();assert.equal(fresh.level,1);assert.ok(fresh.ui.skills.skills.every(s=>s.maxLevel===4));assert.equal(fresh.footer.visible,false);assert.equal(fresh.footer.text,'');assert.equal(fresh.ui.skills.skills.find(s=>s.id==='cisha').requirement,'角色'+gate+'级解锁');
  await page.screenshot({path:path.join(out,`${channel}-${width}-locked.png`)});await click('SkillAction-cisha');assert.deepEqual((await state()).save,fresh.save);
  // Reopening removes transient feedback; the deleted footer never returns.
  await click('BottomNav-equipment');await click('BottomNav-skills');await page.waitForTimeout(250);assert.equal((await state()).footer.visible,false);
  // Earn the last 5 XP through the real reward transaction at the level boundary in the isolated QA save.
  phase='experience-boundary';await page.evaluate(total=>{const key='project.qa.economy.v1',s=JSON.parse(localStorage.getItem(key));s.experienceMilli=(total-5)*1000;localStorage.setItem(key,JSON.stringify(s));},cumulativeExperience(gate));await page.reload();await ready();await open();assert.equal((await state()).level,gate-1);
  await page.evaluate(()=>__project.game.economy.claimKill('qa-level-boundary',0,'noviceCamp','deer'));const unlocked=await state();assert.equal(unlocked.level,gate);assert.equal(unlocked.battleLevel,gate);assert.equal(unlocked.save.skills.gongsha,1);assert.equal(unlocked.ui.skills.skills.find(s=>s.id==='cisha').state,'unlearned');assert.equal(unlocked.footer.visible,false);
  await click('SkillAction-cisha');const learned=await state();assert.equal(learned.save.skills.cisha,1);assert.equal(learned.save.skills.gongsha,1);assert.equal(learned.save.gold,unlocked.save.gold-10000);assert.equal(learned.save.yuanbao,unlocked.save.yuanbao);
  await page.waitForTimeout(2700);assert.equal((await state()).footer.visible,false);await page.screenshot({path:path.join(out,`${channel}-${width}-learned.png`)});
  phase='reload';const saved=learned.save;await page.reload();await ready();await open();assert.deepEqual((await state()).save,saved);assert.equal((await state()).footer.visible,false);assert.equal(await page.evaluate(()=>localStorage.getItem('project.economy.v1')),null);
  phase='four-level-cap';await page.evaluate(()=>{const key='project.qa.economy.v1',s=JSON.parse(localStorage.getItem(key));s.gold=1000000000;s.yuanbao=1000000;localStorage.setItem(key,JSON.stringify(s));});await page.reload();await ready();await open();
  for(let level=2;level<=4;level++){await click('SkillAction-gongsha');assert.equal((await state()).save.skills.gongsha,level);}
  const capped=await state();assert.equal(capped.ui.skills.skills.find(s=>s.id==='gongsha').state,'max');assert.equal(capped.ui.skills.skills.find(s=>s.id==='gongsha').maxLevel,4);
  assert.equal(await page.evaluate(()=>{const g=__project.game;const s=JSON.stringify(g.economy.snapshot);try{g.economy.upgradeSkill('gongsha');return false;}catch(e){return e.message==='已满级'&&JSON.stringify(g.economy.snapshot)===s;}}),true);
  await page.waitForTimeout(2700);await page.screenshot({path:path.join(out,`${channel}-${width}-max-four.png`)});
  phase='enhancement-clean';await click('BottomNav-equipment');await page.waitForTimeout(250);await click('EquipmentEnhancementEntry');await page.waitForFunction(()=>__project.ui.enhancementPanel?.active);await click('EnhancementItem-eq-1');
  const clean=await page.evaluate(()=>{const p=__project.ui.enhancementPanel;function all(n){return [n.name,...n.children.flatMap(all)];}return {names:all(p.root),save:__project.game.economy.snapshot,preview:__project.ui.snapshot().enhancement.preview,transfer:typeof __project.game.economy.transfer};});
  assert.ok(!clean.names.some(n=>/^(EnhancementReturn|EnhancementTransfer|Transfer)/.test(n)));assert.equal(clean.transfer,'undefined');assert.ok(clean.names.includes('EnhancementDetailClose'));
  for(const row of [...clean.preview.current,...clean.preview.nextAttributes])assert.ok(!/[0-9]\.[0-9]/.test(row.value));
  await click('EnhancementCleanHeader');assert.equal((await state()).ui.enhancement.view,'detail');assert.deepEqual((await state()).save,clean.save);
  await page.screenshot({path:path.join(out,`${channel}-${width}-enhancement-clean.png`)});await click('EnhancementDetailClose');assert.equal((await state()).ui.enhancement.open,false);assert.deepEqual((await state()).save,clean.save);
  // Four-level saves and bottom-close behavior survive reopening and refresh.
  await page.reload();await ready();await open();assert.equal((await state()).save.skills.gongsha,4);assert.equal((await state()).footer.visible,false);assert.equal(await page.evaluate(()=>localStorage.getItem('project.economy.v1')),null);
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({channel,width,height,passed:true,initialLevel:1,unlockLevel:gate,previousSkillLevel:1,actualButtonInput:true,liveExperienceBoundary:true,footerHidden:true,maxSkillLevel:4,enhancementReturnRemoved:true,transferRemoved:true,bottomCloseWorks:true,integerEquipment:true,reloadPreserved:true,errors,warnings});console.log('PASS skill learning',channel,width,height);
 }catch(error){await page.screenshot({path:path.join(out,`${channel}-${width}-failure.png`)}).catch(()=>{});fs.writeFileSync(path.join(out,'failure-'+Date.now()+'.json'),JSON.stringify({channel,width,height,phase,error:String(error),errors,warnings},null,2));throw error;}
 finally{await browser.close();}
}
(async()=>{for(const channel of ['chrome','msedge'])for(const [w,h] of [[1280,900],[390,844],[320,568]])await run(channel,w,h);fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,results,physicalPhone:false},null,2));})().catch(e=>{console.error(e);process.exitCode=1;});
