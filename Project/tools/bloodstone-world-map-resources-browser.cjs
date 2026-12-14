const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const rev='bloodstone-world-map-resources-20261115',out=path.resolve(__dirname,'../reports',rev,process.env.BLOODSTONE_QA_PHASE||''),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game.economyReady&&window.__project.game.worldMap,null,{timeout:120000});
const storage=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function open(p){assert(await p.evaluate(()=>__project.game.npcDialogue.open('west')));await p.waitForFunction(()=>__project.ui.bloodstoneUpgrade?.active);await settle(p);}
async function inspect(p,reference=false){return p.evaluate(reference=>{
 const g=__project.game,m=reference?g.worldMap.destination:__project.ui.bloodstoneUpgrade,root=m.panel,all=[];
 const walk=n=>{if(!n.activeInHierarchy)return;all.push(n);n.children.forEach(walk)};walk(root);
 const node=name=>all.find(n=>n.name===name),frame=node(reference?'TravelYuanbaoFrame':'BloodstoneYuanbaoFrame'),icon=node(reference?'TravelYuanbaoIcon':'BloodstoneYuanbaoIcon'),heading=node(reference?'TravelResourcesHeading':'BloodstoneResourcesHeading'),value=node(reference?'TravelYuanbaoValue':'YuanbaoCost');
 const el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
 const bounds=n=>{const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld(),a=cam.worldToScreen({x:b.x,y:b.y,z:0}),z=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});return{x:r.x+a.x/el.width*r.width,y:r.y+(1-z.y/el.height)*r.height,w:(z.x-a.x)/el.width*r.width,h:(z.y-a.y)/el.height*r.height}};
 const visual=n=>{const t=n.getComponent('cc.UITransform'),s=n.getComponent('cc.Sprite'),f=s.spriteFrame;return{size:[t.width,t.height],rect:[f.rect.x,f.rect.y,f.rect.width,f.rect.height],original:[f.originalSize.width,f.originalSize.height],type:s.type,trim:s.trim}};
 const font=n=>{const l=n.getComponent('cc.Label');return{family:l.fontFamily,bold:l.isBold,color:l.color.toHEX()}};
 return{revision:reference?null:m.revision,heading:heading.getComponent('cc.Label').string,value:value.getComponent('cc.Label').string,frame:visual(frame),icon:visual(icon),headingFont:font(heading),dividers:all.filter(n=>n.name===(reference?'TravelResourcesHeadingDivider':'BloodstoneResourcesHeadingDivider')).map(n=>n.getComponent('cc.Graphics').fillColor.toHEX()),
  valueColor:value.getComponent('cc.Label').color.toHEX(),texts:all.filter(n=>n.getComponent('cc.Label')).map(n=>{const l=n.getComponent('cc.Label');return{name:n.name,text:l.string,fontCSS:(l.actualFontSize||l.fontSize)*Math.abs(n.worldScale.y)*r.height/(cam.orthoHeight*2)}}),
  bounds:{panel:bounds(root),heading:bounds(heading),frame:bounds(frame),value:bounds(value),button:reference?null:bounds(m.action),close:bounds(reference?m.template.close:m.modal.template.close)},
  oldProbabilityNode:!!root.getChildByName('EnhancementProbability'),snapshot:reference?null:m.snapshot(),behind:reference?null:[__project.ui.main.root.activeInHierarchy,__project.ui.detailRoot.activeInHierarchy]};
},reference);}
function check(v,width,height){
 assert.equal(v.revision,rev);assert.equal(v.heading,'消耗资源');assert.equal(v.oldProbabilityNode,false);assert(!v.texts.some(t=>/成功率|100%/.test(t.text)));assert.deepEqual(v.behind,[false,false]);
 for(const t of v.texts.filter(t=>t.text&&t.name!=='ModalTitle'))assert(t.fontCSS>=14.19,'readable '+JSON.stringify(t));
 for(const b of Object.values(v.bounds))if(b)assert(b.x>=-1&&b.y>=-1&&b.x+b.w<=width+1&&b.y+b.h<=height+1,'in viewport '+JSON.stringify(b));
 assert(v.bounds.close.w>=51.9&&v.bounds.close.h>=51.9);assert(v.bounds.button.h>=44.4);
 assert(v.bounds.heading.y+v.bounds.heading.h<v.bounds.value.y+1);assert(v.bounds.value.y+v.bounds.value.h<v.bounds.button.y+1);
 assert(v.bounds.frame.x+v.bounds.frame.w<v.bounds.value.x,'resource gap');
}
async function click(p,name){const v=await p.evaluate(name=>{
 const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const x=find(c);if(x)return x;}return null;}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,c=document.getElementById('GameCanvas'),r=c.getBoundingClientRect(),s=cam.worldToScreen(n.worldPosition);return{x:r.x+s.x/c.width*r.width,y:r.y+(1-s.y/c.height)*r.height};
},name);await p.mouse.click(v.x,v.y);await settle(p);}
async function seed(p,tier,yuanbao){await p.evaluate(({tier,yuanbao})=>{const key=__project.game.economy.key,s=JSON.parse(localStorage.getItem(key));s.stone=tier;s.yuanbao=yuanbao;localStorage.setItem(key,JSON.stringify(s));},{tier,yuanbao});await p.reload();await ready(p);}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];fs.mkdirSync(out,{recursive:true});
try{for(const [width,height,dpr]of (process.env.BLOODSTONE_QA_SMOKE?[[390,844,2],[1280,900,1]]:[[390,844,2],[320,568,3],[390,1000,1],[1280,900,1]])){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr}),p=await ctx.newPage(),errors=[],warnings=[];p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 try{await p.goto(base+'?map=mengzhong');await ready(p);const initial=await storage(p);
  await p.evaluate(()=>{const w=__project.game.worldMap;w.open();w.select(w.catalog.regions.find(r=>r.visible).id)});await settle(p);const reference=await inspect(p,true);if(width===390&&height===844)await p.screenshot({path:path.join(out,'world-map-reference-390.png')});await p.evaluate(()=>__project.game.worldMap.close());await settle(p);
  await open(p);const visual=await inspect(p);check(visual,width,height);assert.equal(visual.value,'80/100');assert.deepEqual(visual.frame,reference.frame);assert.deepEqual(visual.icon,reference.icon);assert.deepEqual(visual.headingFont,reference.headingFont);assert.deepEqual(visual.dividers,reference.dividers);
  await p.screenshot({path:path.join(out,`preview-${width}x${height}.png`)});await click(p,'ModalClose');assert.equal(await p.evaluate(()=>__project.ui.state.page),null);assert.equal(await p.evaluate(()=>__project.game.paused),false);assert.deepEqual(await storage(p),initial);
  await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');await click(p,'Worn-bloodstone');await click(p,'EquipmentBloodstoneUpgrade');assert.equal((await inspect(p)).oldProbabilityNode,false);await p.keyboard.press('Escape');assert(await p.evaluate(()=>!!__project.ui.state.detail));await p.evaluate(()=>__project.ui.close());assert.deepEqual(await storage(p),initial);
  if(!process.env.BLOODSTONE_QA_SMOKE&&width<=390&&height<=844){
   await seed(p,1,10000);await open(p);const before=await storage(p);assert.equal((await inspect(p)).value,'80/10000');await click(p,'BloodstoneEnhance');const upgraded=await inspect(p),after=await storage(p);check(upgraded,width,height);assert.equal(upgraded.value,'200/9920');assert.equal(upgraded.snapshot.currentRank,2);
   const old=JSON.parse(before['project.economy.v1']),now=JSON.parse(after['project.economy.v1']);for(const k of Object.keys(old))if(!['revision','stone','yuanbao'].includes(k))assert.deepEqual(now[k],old[k]);assert.equal(now.yuanbao,old.yuanbao-80);await p.reload();await ready(p);assert.deepEqual(await storage(p),after);
   await seed(p,3,0);await open(p);const poor=await storage(p),poorVisual=await inspect(p);assert.equal(poorVisual.value,'500/0');assert.notEqual(poorVisual.valueColor,visual.valueColor);await click(p,'BloodstoneEnhance');assert.deepEqual(await storage(p),poor);assert.equal((await inspect(p)).snapshot.notice,'元宝不足');
   await seed(p,8,90000);await open(p);const max=await storage(p);assert.equal((await inspect(p)).value,'—/90000');await click(p,'BloodstoneEnhance');assert.deepEqual(await storage(p),max);assert((await inspect(p)).snapshot.maxLevel);
   await seed(p,7,Number.MAX_SAFE_INTEGER);await open(p);const large=await inspect(p);assert.equal(large.value,'8000/9007199254740991');check(large,width,height);await p.screenshot({path:path.join(out,`large-balance-${width}.png`)});
   await p.setViewportSize({width:320,height:568});await settle(p);check(await inspect(p),320,568);await click(p,'ModalClose');
  }
  await p.evaluate(saved=>{for(const k of Object.keys(localStorage))if(!(k in saved))localStorage.removeItem(k);for(const [k,v]of Object.entries(saved))localStorage.setItem(k,v)},initial);await p.reload();await ready(p);assert.deepEqual(await storage(p),initial);
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,dpr,visual,reference,storagePreservedAndRestored:true,errors,warnings});console.log('PASS resource style and no probability',width,height);
 }catch(e){await p.screenshot({path:path.join(out,`failure-${width}.png`)}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:e.stack,errors,warnings,visual:await inspect(p).catch(()=>null)},null,2));throw e;}finally{await ctx.close();}
}
fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify({status:'pass',base,results,isolatedBrowser:true,realUserStorageAccessed:false},null,2));}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
