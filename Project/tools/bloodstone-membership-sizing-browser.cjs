const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),rev='bloodstone-membership-sizing-20261115';
const out=path.join(root,'reports',rev),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const phase=process.argv[2]||'after';fs.mkdirSync(out,{recursive:true});
const expectedRevision=process.env.BLOODSTONE_EXPECTED_REVISION||rev;
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game.economyReady&&window.__project?.game.worldMap,null,{timeout:120000});
const storage=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function inspect(p,kind='bloodstone') {return p.evaluate(kind=>{
 const g=__project.game,m=kind==='bloodstone'?__project.ui.bloodstoneUpgrade:__project.ui.membershipUpgrade;
 const el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
 const bounds=n=>{const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld(),a=cam.worldToScreen({x:b.x,y:b.y,z:0}),z=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});return{x:r.x+a.x/el.width*r.width,y:r.y+(1-z.y/el.height)*r.height,w:(z.x-a.x)/el.width*r.width,h:(z.y-a.y)/el.height*r.height}};
 const all=[];const walk=n=>{if(n.activeInHierarchy)all.push(n);n.children.forEach(walk)};walk(m.root);
 const texts=all.filter(n=>n.getComponent('cc.Label')).map(n=>{const l=n.getComponent('cc.Label');return{name:n.name,text:l.string,fontCSS:l.fontSize*m.panel.scale.x*r.width/g.hud.getComponent('cc.UITransform').width,bounds:bounds(n)}});
 return{snapshot:m.snapshot(),panel:bounds(m.panel),button:bounds(m.action),buttonArt:kind==='bloodstone'?bounds(m.action.getChildByName('BloodstoneActionArt')):null,
  close:bounds(m.modal.template.close),texts,canvas:r.toJSON(),paused:g.paused,panels:['main','detailRoot'].map(k=>({name:k,active:k==='main'?__project.ui.main?.root.activeInHierarchy:__project.ui.detailRoot?.activeInHierarchy}))};
},kind);}
async function click(p,name){const point=await p.evaluate(name=>{
 const g=__project.game,find=n=>!n.activeInHierarchy?null:n.name===name?n:n.children.map(find).find(Boolean),n=find(g.hud);if(!n)throw Error('Missing '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),s=cam.worldToScreen(n.worldPosition);
 return{x:r.x+s.x/el.width*r.width,y:r.y+(1-s.y/el.height)*r.height};
},name);await p.mouse.click(point.x,point.y);await settle(p);}
async function open(p){await p.evaluate(()=>__project.game.npcDialogue.open('west'));await p.waitForFunction(()=>__project.ui.phase==='ready'&&__project.ui.bloodstoneUpgrade?.active);await settle(p);}
async function seed(p,tier,yuanbao){await p.evaluate(({tier,yuanbao})=>{const key='project.economy.v1',s=JSON.parse(localStorage.getItem(key));s.stone=tier;s.yuanbao=yuanbao;localStorage.setItem(key,JSON.stringify(s));},{tier,yuanbao});await p.reload();await ready(p);await settle(p);}
function safe(v,width,height){
 for(const b of [v.panel,v.button,v.close])assert(b.x>=-1&&b.y>=-1&&b.x+b.w<=width+1&&b.y+b.h<=height+1,'visible '+JSON.stringify(b));
 assert(v.close.w>=51.9&&v.close.h>=51.9,'52 CSS close');assert(v.button.h>=44.4,'44.5 CSS action');
 assert(Math.abs(v.panel.w/v.panel.h-928/1440)<.002,'uniform panel scale');
 assert(Math.abs(v.close.y-(v.panel.y+v.panel.h)-14)<.2,'14 CSS close gap');
 for(const l of v.texts.filter(l=>l.text&&l.name!=='ModalTitle'))assert(l.fontCSS>=14.19,'readable '+JSON.stringify(l));
 const text=n=>v.texts.find(l=>l.name===n).bounds;
 for(const names of [['BloodstoneCurrentCaption','BloodstoneCurrentName','BloodstoneLevel'],['BloodstoneNextCaption','BloodstoneNextName','BloodstoneNextLevel'],['BloodstoneAttributeHeading','RecoveryUnit'],['BloodstoneCurrentHeading','CurrentRecoveryValue'],['BloodstoneNextHeading','NextRecoveryValue'],...(v.texts.some(l=>l.name==='YuanbaoName')?[['YuanbaoName','YuanbaoCost']]:[])]){
   for(let i=1;i<names.length;i++){const a=text(names[i-1]),b=text(names[i]),la=v.texts.find(l=>l.name===names[i-1]),lb=v.texts.find(l=>l.name===names[i]);assert(a.y+a.h/2+la.fontCSS/2<=b.y+b.h/2-lb.fontCSS/2+.2,'glyph rows overlap '+names);}
 }
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height,dpr]of [[390,844,2],[320,568,3],[390,1000,1],[1280,900,1]].filter(v=>!process.env.BLOODSTONE_QA_CASE||v[0]+'x'+v[1]===process.env.BLOODSTONE_QA_CASE)){
 const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr}),p=await c.newPage(),errors=[],warnings=[];
 p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 try{
  await p.goto(base+'?map=mengzhong&rev='+rev);await ready(p);await settle(p);const initial=await storage(p);
  await p.evaluate(()=>__project.game.npcDialogue.open('east'));await p.waitForFunction(()=>__project.ui.membershipUpgrade?.active);await settle(p);
  const member=await inspect(p,'member');await p.screenshot({path:path.join(out,`${phase}-member-${width}x${height}.png`)});await p.evaluate(()=>__project.ui.close());await settle(p);
  await open(p);
  if(phase==='before')await p.evaluate(()=>{
   // Reconstruct only the immutable pre-change layout in the isolated current build.
   const m=__project.ui.bloodstoneUpgrade,t=m.root.parent.getComponent('cc.UITransform'),r=document.getElementById('GameCanvas').getBoundingClientRect(),css=Math.min(r.width/t.width,r.height/t.height),scale=m.modal.layout(t.width,t.height);
   for(const [label,size]of m.sizes){label.fontSize=Math.ceil(Math.max(size,14.2/(scale*css)));label.lineHeight=label.fontSize*1.2;label.node.getComponent('cc.UITransform').height=label.fontSize*1.8;}
   m.action.getComponent('cc.UITransform').setContentSize(530,Math.max(128,44.5/(scale*css)));
  });
  await settle(p);const visual=await inspect(p);await p.screenshot({path:path.join(out,`${phase}-${width}x${height}.png`),scale:'css'});
  if(phase==='before'){results.push({width,height,member,visual});continue;}
  assert.equal(visual.snapshot.revision,expectedRevision);safe(visual,width,height);assert(visual.paused);assert(visual.panels.every(n=>!n.active),'single popup');
  assert(Math.abs(visual.panel.h-member.panel.h)<.5,'membership height');assert(visual.panel.w<=member.panel.w+.5,'membership width');
  await click(p,'ModalClose');assert(!await p.evaluate(()=>__project.game.paused));assert.deepEqual(await storage(p),initial);
  if(phase==='primary'){
   await open(p);await p.setViewportSize({width:320,height:568});await settle(p);safe(await inspect(p),320,568);await click(p,'ModalClose');assert.deepEqual(await storage(p),initial);
   await p.reload();await ready(p);assert.deepEqual(await storage(p),initial);assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   results.push({width,height,dpr,member,visual,closeAndResize:true,allStorageReload:true,errors,warnings});console.log('PASS primary '+width+'x'+height);continue;
  }
  await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');await click(p,'Worn-bloodstone');await click(p,'EquipmentBloodstoneUpgrade');
  assert(await p.evaluate(()=>__project.ui.bloodstoneUpgrade.active));await p.keyboard.press('Escape');await settle(p);assert(await p.evaluate(()=>!!__project.ui.state.detail));await p.evaluate(()=>__project.ui.close());
  assert.deepEqual(await storage(p),initial);await seed(p,1,10000);await open(p);const before=await storage(p);await click(p,'BloodstoneEnhance');const upgraded=await inspect(p),after=await storage(p);
  assert.equal(upgraded.snapshot.currentRank,2);assert.equal(upgraded.snapshot.yuanbaoCost,200);assert(upgraded.snapshot.noticeVisible);
  const old=JSON.parse(before['project.economy.v1']),now=JSON.parse(after['project.economy.v1']);assert.equal(now.yuanbao,old.yuanbao-80);assert.equal(now.stone,2);
  for(const key of Object.keys(old))if(!['revision','stone','yuanbao'].includes(key))assert.deepEqual(now[key],old[key]);
  for(const key of Object.keys(before))if(key!=='project.economy.v1')assert.equal(after[key],before[key]);
  await p.reload();await ready(p);assert.deepEqual(await storage(p),after);await seed(p,3,0);await open(p);const poor=await storage(p);await click(p,'BloodstoneEnhance');assert.deepEqual(await storage(p),poor);assert.equal((await inspect(p)).snapshot.notice,'元宝不足');
  await seed(p,8,90000);await open(p);const max=await storage(p);await click(p,'BloodstoneEnhance');assert.deepEqual(await storage(p),max);assert((await inspect(p)).snapshot.maxLevel);
  await p.setViewportSize({width:320,height:568});await settle(p);safe(await inspect(p),320,568);await p.screenshot({path:path.join(out,`max-resize-from-${width}x${height}.png`)});await click(p,'ModalClose');assert.deepEqual(await storage(p),max);
  if(width===390&&height===844){await seed(p,1,100000);await open(p);const progression=[];
   for(let tier=1;tier<8;tier++){const v=await inspect(p),s=await storage(p);assert.equal(v.snapshot.currentRank,tier);await click(p,'BloodstoneEnhance');const a=await inspect(p);assert.equal(a.snapshot.currentRank,tier+1);assert.equal(JSON.parse((await storage(p))['project.economy.v1']).yuanbao,JSON.parse(s['project.economy.v1']).yuanbao-v.snapshot.yuanbaoCost);progression.push(a.snapshot);}
   fs.writeFileSync(path.join(out,'all-eight-tiers.json'),JSON.stringify(progression,null,2));}
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,dpr,member,visual,realUpgrade:true,allStorageReload:true,insufficientAndMaxAtomic:true,equipmentReturn:true,resize:true,errors,warnings});console.log('PASS '+width+'x'+height);
 }catch(e){await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.stack,errors,warnings,state:await inspect(p).catch(()=>null)},null,2));throw e;}finally{await c.close();}
}
}finally{await browser.close();}
fs.writeFileSync(path.join(out,`browser-${phase}.json`),JSON.stringify({status:'pass',base,phase,results,baselineMethod:phase==='before'?'Reconstructed immutable pre-change layout in isolated current build; shared skin and gameplay kept current':null,isolatedBrowser:true,realUserStorageAccessed:false},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
