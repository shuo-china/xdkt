const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const{ready,settled}=require('./scene-modal-browser.cjs');
const R=path.resolve(__dirname,'../reports/membership-first-faithful-20261115'),base=process.env.MEMBERSHIP_QA_URL||'http://127.0.0.1:9400';
const config=require('../assets/resources/data/economy-config.json');fs.mkdirSync(R,{recursive:true});
const storage=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function inspect(p){return p.evaluate(()=>{
 const g=__project.game,m=__project.ui.membershipUpgrade,el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
 const bounds=n=>{const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld(),a=cam.worldToScreen({x:b.x,y:b.y,z:0}),z=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});return{x:r.x+a.x/el.width*r.width,y:r.y+(1-z.y/el.height)*r.height,w:(z.x-a.x)/el.width*r.width,h:(z.y-a.y)/el.height*r.height}};
 const all=[];const walk=n=>{all.push(n);n.children.forEach(walk)};walk(m.root);
 return{snapshot:m.snapshot(),panel:bounds(m.panel),close:bounds(m.modal.template.close),closeArt:bounds(m.closeArtwork),button:bounds(m.action),
   labels:all.filter(n=>n.activeInHierarchy&&n.getComponent('cc.Label')).map(n=>({name:n.name,text:n.getComponent('cc.Label').string,bounds:bounds(n)})),
   referenceFrame:[m.atlas.rect.width,m.atlas.rect.height],paused:g.paused,canvas:r.toJSON()};
});}
async function click(p,name){
 const point=await p.evaluate(name=>{const g=__project.game,find=n=>!n.activeInHierarchy?null:n.name===name?n:n.children.map(find).find(Boolean),n=find(g.hud);if(!n)throw Error('Missing '+name);const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),s=cam.worldToScreen(n.worldPosition);return{x:r.x+s.x/el.width*r.width,y:r.y+(1-s.y/el.height)*r.height};},name);
 await p.mouse.click(point.x,point.y);await settled(p);
}
async function open(p,entry='npc'){
 if(entry==='npc')await p.evaluate(()=>__project.game.npcDialogue.open('east'));
 else{await p.evaluate(()=>__project.game.openNavigationPage('shop'));await p.waitForFunction(()=>__project.ui.phase==='ready');await click(p,'MembershipEntry');}
 await p.waitForFunction(()=>__project.ui.phase==='ready'&&__project.ui.membershipUpgrade?.active);await settled(p);
}
async function seed(p,vip,yuanbao,gold=100000){
 await p.evaluate(({vip,yuanbao,gold})=>{const s=JSON.parse(localStorage.getItem('project.economy.v1'));Object.assign(s,{vip,yuanbao,gold});localStorage.setItem('project.economy.v1',JSON.stringify(s));},{vip,yuanbao,gold});await p.reload();await ready(p);await settled(p);
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
 try{for(const[width,height,name]of[[390,844,'390'],[320,568,'320-short'],[320,844,'320-tall'],[1280,900,'desktop']].filter(v=>!process.env.MEMBERSHIP_QA_CASE||v[2]===process.env.MEMBERSHIP_QA_CASE)){
  const c=await browser.newContext({viewport:{width,height}}),p=await c.newPage(),errors=[],warnings=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.goto(base+'/?map=mengzhong&rev=membership-first-faithful-20261115');await ready(p);await settled(p);const initial=await storage(p);
  await open(p);const visual=await inspect(p);assert.equal(visual.snapshot.revision,'membership-first-faithful-20261115');assert(visual.paused);
  assert.equal(visual.snapshot.permanentProbabilityLineVisible,false);assert.equal(visual.snapshot.costOwnedCaptionVisible,false);
  assert(!visual.labels.some(v=>/永久生效|升级成功率|消耗\s*\/\s*持有/.test(v.text)));
  assert(Object.values(visual.snapshot.values).every(v=>v.sourceGlyphs),'Default live values exactly match the approved source glyphs');
  assert.equal(visual.snapshot.values.MembershipGoldValue.value,'0/100000');assert.equal(visual.snapshot.values.MembershipYuanbaoValue.value,'100/100');
  fs.writeFileSync(path.join(R,'initial-geometry-'+name+'.json'),JSON.stringify(visual,null,2));await p.screenshot({path:path.join(R,'initial-'+name+'.png')});
  // The 320x568 game wrapper is 319.5 CSS px wide while its framebuffer rounds to 320.
  assert.deepEqual(visual.referenceFrame,[852,1846]);assert(Math.abs(visual.panel.w/visual.panel.h-817/1231)<.002,'original panel aspect '+JSON.stringify(visual.panel));
  for(const b of[visual.panel,visual.button,visual.close])assert(b.x>=-1&&b.y>=-1&&b.x+b.w<=width+1&&b.y+b.h<=height+1,'all main controls visible');
  assert(visual.close.w>=44&&visual.close.h>=44);assert(visual.button.h>=44);
  await p.screenshot({path:path.join(R,'after-'+name+'.png')});fs.writeFileSync(path.join(R,'geometry-'+name+'.json'),JSON.stringify(visual,null,2));
  const crop={x:Math.floor(visual.panel.x),y:Math.floor(visual.panel.y),width:Math.ceil(visual.panel.w+visual.panel.x%1),height:Math.ceil(visual.panel.h+visual.panel.y%1)};
  await p.screenshot({path:path.join(R,'panel-'+name+'.png'),clip:crop});
  await click(p,'ModalClose');assert(!await p.evaluate(()=>__project.ui.membershipUpgrade.active));await p.evaluate(()=>__project.ui.close());assert.deepEqual(await storage(p),initial);
  await open(p,'navigation');assert.equal(await p.evaluate(()=>__project.ui.main.root.active),false,'Parent shop stays hidden under membership');await p.screenshot({path:path.join(R,'navigation-'+name+'.png')});
  await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>__project.ui.state.page),'shop');await p.keyboard.press('Escape');assert.deepEqual(await storage(p),initial);
  // Native current data replaces reference fields whenever it differs, with unchanged costs/bonuses.
  await seed(p,2,10000);await open(p);const before=await p.evaluate(()=>({wallet:__project.game.economy.wallet,next:__project.game.economy.nextMembership}));
  await click(p,'MembershipUpgradeAction');const upgraded=await inspect(p);assert.equal(upgraded.snapshot.level,3);assert.equal(upgraded.snapshot.yuanbao,10000-before.next.yuanbao);
  assert.equal(upgraded.snapshot.values['MembershipCurrent-2'].value,'+6%');assert.equal(upgraded.snapshot.values['MembershipNext-2'].value,'+8%');
  assert.equal(upgraded.snapshot.values.MembershipLevel.value,'Lv.3');assert.equal(upgraded.snapshot.values.MembershipLevel.sourceGlyphs,false);
  assert.equal(await p.evaluate(()=>__project.game.economy.wallet.gold),before.wallet.gold-before.next.gold);await p.screenshot({path:path.join(R,'upgraded-'+name+'.png')});
  const saved=await storage(p);await p.reload();await ready(p);await settled(p);assert.deepEqual(await storage(p),saved);
  await seed(p,3,0);await open(p);const poor=await storage(p);await click(p,'MembershipUpgradeAction');assert.deepEqual(await storage(p),poor);assert((await inspect(p)).labels.some(v=>v.text==='元宝不足'));
  await p.screenshot({path:path.join(R,'insufficient-'+name+'.png')});
  await seed(p,10,90000);await open(p);const capped=await storage(p);await click(p,'MembershipUpgradeAction');assert.deepEqual(await storage(p),capped);assert.equal((await inspect(p)).snapshot.values.MembershipNextLevel.value,'已满级');
  await p.screenshot({path:path.join(R,'max-'+name+'.png')});await p.setViewportSize({width:width===320?390:320,height:568});await settled(p);
  const resized=await inspect(p);assert(Math.abs(resized.panel.w/resized.panel.h-817/1231)<.002);assert(resized.button.h>=44);assert(resized.close.h>=44);
  await click(p,'ModalClose');await p.evaluate(()=>__project.ui.close());assert.deepEqual(await storage(p),capped);
  if(name==='390'){
   await seed(p,0,1000000);await open(p);const progression=[];
   for(const row of config.membership){const before=await p.evaluate(()=>__project.game.economy.wallet);await click(p,'MembershipUpgradeAction');const now=await inspect(p);assert.equal(now.snapshot.level,row.level);assert.equal(now.snapshot.yuanbao,before.yuanbao-row.yuanbao);
    for(const [i,key]of ['attackBonusBps','defenseBonusBps','experienceBonusBps','equipmentDropBonusBps'].entries())assert.equal(now.snapshot.values['MembershipCurrent-'+i].value,'+'+row[key]/100+'%');progression.push({level:row.level,yuanbao:now.snapshot.yuanbao});}
   fs.writeFileSync(path.join(R,'all-ten-levels.json'),JSON.stringify(progression,null,2));
  }
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,visual,deletedLinesAbsent:true,exactOriginalArt:true,realUpgradeAndReload:true,insufficientAndMaxAtomic:true,entriesAndBack:true,resizePreservesAspect:true,errors,warnings});console.log('PASS '+name);await c.close();
 }}finally{await browser.close();}
 fs.writeFileSync(path.join(R,'browser.json'),JSON.stringify({status:'pass',base,results,isolatedBrowser:true,userBrowserOrRealSaveAccessed:false},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
