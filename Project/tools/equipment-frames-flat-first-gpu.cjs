// Disposable browser contexts: real game GPU samples, never the user's browser or save.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/equipment-frames-flat-first-20261113');
const beforeStyle=process.argv.includes('--before-style');
const base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const colors={brown:[156,114,88],green:[57,173,64],blue:[54,124,197],purple:[151,58,229],gold:[217,156,37],empty:[143,129,120]};
const tiers=['入门','成长','进阶','名器','王者'],names=['brown','green','blue','purple','gold'];
fs.mkdirSync(out,{recursive:true});
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function box(p,name){return p.evaluate(name=>{
 const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);const t=n.getComponent('cc.UITransform'),s=n.worldScale;
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return {x:r.x+(n.worldPosition.x-t.anchorX*t.width*s.x-g.canvas.worldPosition.x+w/2)*r.width/w,
 y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y-(1-t.anchorY)*t.height*s.y)*r.height/h,
 width:t.width*s.x*r.width/w,height:t.height*s.y*r.height/h};
},name);}
async function click(p,name){const b=await box(p,name);await p.mouse.click(b.x+b.width/2,b.y+b.height/2);await frame(p);}
const storage=p=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
 try{for(const [width,height] of beforeStyle?[[390,844]]:[[1207,2147],[390,844],[320,568]]){
  const context=await browser.newContext({viewport:{width,height}}),p=await context.newPage(),errors=[],warnings=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
  const uuid=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/art/popup-skin.png.meta'))).uuid;
  if(beforeStyle)await p.route(new RegExp(uuid+'\\.png$'),route=>route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(path.join(root,'art-source/ui/equipment-frames-flat-first-20261113/before/assets/resources/art/popup-skin.png'))}));
  let actualPng;const pending=[];p.on('response',r=>{if(r.url().includes(uuid)&&r.url().endsWith('.png'))pending.push(r.body().then(b=>actualPng=b));});
  await p.goto(base+'?test=1');await p.waitForFunction(()=>window.__demoReady);
  await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');await frame(p);
  const initial=await storage(p);
  for(const kind of ['weapon','outfit','bracelet','ring','necklace']){await click(p,'Category-'+kind);assert.equal(await p.evaluate(()=>__project.ui.category),kind);}
  await click(p,'Category-weapon');await p.screenshot({path:path.join(out,`${beforeStyle?'before-current-layout-':''}${width}-equipment.png`)});
  assert.equal(await storage(p),initial,'Read-only category browsing storage');
  assert.equal(await p.evaluate(()=>__project.ui.preview.root.children.filter(n=>n.name==='Shadow').length),1);
  assert.equal(await p.evaluate(()=>!!__project.ui.equipmentPage.getChildByName('PreviewBackdrop')),false);
  if(beforeStyle){await context.close();continue;}
  // This context's catalog is exposed in memory only to display every existing quality.
  const ids=await p.evaluate(tiers=>{
   const {store,ui}=__project;store.economyCleanup?.();store.economy=null;
   const items=tiers.map(t=>store.items.find(i=>i.kind==='weapon'&&i.tier===t));
   if(items.some(i=>!i))throw Error('Missing weapon quality representative');
   ui.grid.setItems(items,0);ui.preview.skeleton.paused=true;
   return items.map(i=>i.id);
  },tiers);await frame(p);
  await p.screenshot({path:path.join(out,`${width}-five-qualities.png`)});
  await p.evaluate(()=>{
   const {ui}=__project;
   for(const cell of ui.grid.cells.filter(c=>c.root.active))cell.root.children.forEach(c=>c.active=false);
   ui.worn.find(w=>w.slot==='ringLeft').cell.root.children.forEach(c=>c.active=false);
  });await frame(p);
  const png=PNG.sync.read(await p.screenshot({path:path.join(out,`${width}-gpu-empty-frames.png`)}));
  const checks=[];
  for(const [i,name] of [...names,'empty'].entries()){
   const b=await box(p,i<5?'InventoryItem-'+ids[i]:'Worn-ringLeft'),samples=[];
   for(const [u,v] of [[.27,.27],[.5,.27],[.73,.27],[.27,.73],[.5,.73],[.73,.73]]){
    const x=Math.round(b.x+b.width*u),y=Math.round(b.y+b.height*v),k=4*(png.width*y+x),rgb=[...png.data.subarray(k,k+3)];
    assert(colors[name].every((value,c)=>Math.abs(value-rgb[c])<=1),name+' actual GPU '+JSON.stringify({x,y,rgb}));samples.push({x,y,rgb});
   }
   checks.push({name,box:b,samples});
  }
  await Promise.all(pending);assert(actualPng,'Actual popup atlas response observed');
  const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
  assert.equal(digest(actualPng),digest(fs.readFileSync(path.join(root,'assets/resources/art/popup-skin.png'))));
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
  results.push({width,height,checks,errors,warnings,storageUnchanged:true,actualHttpPngMatches:true});
  console.log('PASS real GPU',width,height,'six pure colors, no scenery, single shadow, five tabs, storage and HTTP atlas');await context.close();
 }}finally{await browser.close();}
 fs.writeFileSync(path.join(out,beforeStyle?'before-current-layout.json':'gpu-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
