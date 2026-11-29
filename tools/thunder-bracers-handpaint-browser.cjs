const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),version='thunder-bracers-handpaint-512-20261112',report=path.join(root,'reports',version);
const registration=require('../art-source/ui/'+version+'/registration.json'),ids=registration.receipts.map(r=>r.id);
const catalog=require('../assets/resources/data/backpack-catalog.json');
const readMeta=row=>JSON.parse(fs.readFileSync(path.join(root,row.runtime+'.meta'),'utf8'));
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function click(p,name,touch){const xy=await p.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);if(touch)await p.touchscreen.tap(xy.x,xy.y);else await p.mouse.click(xy.x,xy.y);await frame(p);}
async function sample(p,mode,id){return p.evaluate(({mode,id})=>{
 const u=window.__project.ui;
 function find(n,name){if(n.name===name)return n;for(const c of n.children){const v=find(c,name);if(v)return v;}}
 let n;if(mode==='grid')n=u.grid.cells.find(c=>c.item?.id===id).root.getChildByName('EquipmentIcon');
 else if(mode==='detail')n=find(u.detailRoot,'DetailItem').getChildByName('EquipmentIcon');
 else if(mode==='bag')n=u.backpack.cells.find(c=>c.stack?.item.id===id).icon;
 else n=u.backpack.detailCell.icon;
 const s=n.getComponent('cc.Sprite'),t=n.getComponent('cc.UITransform'),f=s.spriteFrame;
 return{mode,id,width:t.width,height:t.height,trim:s.trim,angle:n.angle,texture:[f.texture.width,f.texture.height],frameRect:[f.rect.width,f.rect.height],originalSize:[f.originalSize.width,f.originalSize.height],frameUuid:f._uuid,active:n.activeInHierarchy};
},{mode,id});}
function check(row,id){const meta=readMeta(registration.receipts.find(r=>r.id===id));assert.ok(row.texture[0]>=512&&row.texture[1]>=512);assert.deepEqual(row.frameRect,[512,512]);assert.deepEqual(row.originalSize,[512,512]);assert.equal(row.trim,false);assert.equal(row.angle,0);assert.equal(row.width,row.height);assert.equal(row.active,true);assert.equal(row.frameUuid,meta.uuid+'@f9941');assert.ok(row.width>0);}
(async()=>{
 const results=[],browser=await chromium.launch({channel:'chrome',headless:true});
 try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
  console.log('Checking',width,height);
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),p=await context.newPage(),errors=[],warnings=[],rows=[];
  const snapshot=path.join(report,'validated-build');
  if(fs.existsSync(snapshot))await context.route('http://127.0.0.1:9400/**',async route=>{
   const pathname=decodeURIComponent(new URL(route.request().url()).pathname),file=path.resolve(snapshot,'.'+(pathname==='/'?'/index.html':pathname));
   assert.ok(file.startsWith(snapshot+path.sep));
   if(fs.existsSync(file))await route.fulfill({path:file,headers:{'Cache-Control':'no-cache'}});
   else await route.fulfill({status:404,body:'Missing compiled file'});
  });
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await p.goto('http://127.0.0.1:9400/?test=1&map=mengzhong&rev='+version);await p.waitForFunction(()=>window.__demoReady);
  await p.evaluate(()=>{const s=window.__project.store;s.economyCleanup?.();s.economy=null;window.__project.ui.open('equipment');});
  await p.waitForFunction(()=>window.__project.ui.phase==='ready');
  const stored=await p.evaluate(()=>JSON.stringify({...localStorage}));
  assert.deepEqual(await p.evaluate(()=>window.__project.store.items.filter(i=>i.id.includes('thunder-wristguard')).map(i=>({id:i.id,attack:i.attack,dropIconScale:i.dropIconScale}))),catalog.items.filter(i=>ids.includes(i.id)).map(i=>({id:i.id,attack:i.attack,dropIconScale:i.dropIconScale})));
  await p.evaluate(()=>window.__project.ui.setCategory('bracelet'));await frame(p);
  for(const id of ids){
   const index=catalog.items.filter(i=>i.kind==='bracelet').findIndex(i=>i.id===id);
   await p.evaluate(i=>window.__project.ui.grid.setOffset(Math.floor(i/5)*126),index);await frame(p);
   let row=await sample(p,'grid',id);check(row,id);rows.push(row);
   await click(p,'InventoryItem-'+id,width<720);await p.waitForFunction(id=>window.__project.ui.state.detail?.itemId===id,id);
   row=await sample(p,'detail',id);check(row,id);rows.push(row);
   await p.screenshot({path:path.join(report,'equipment-'+width+'-'+id+'.png')});
   await p.evaluate(()=>window.__project.ui.back());await frame(p);
  }
  await p.evaluate(()=>{window.__project.ui.close();window.__project.ui.open('backpack');});await p.waitForFunction(()=>window.__project.ui.phase==='ready'&&window.__project.ui.backpack);
  for(const id of ids){
   await p.evaluate(id=>{const b=window.__project.ui.backpack,index=b.stacks.findIndex(s=>s.item.id===id);b.scroll.scrollToOffset({x:0,y:Math.min(Math.floor(index/5)*126,b.scroll.getMaxScrollOffset().y)},0);b.renderCells();},id);await frame(p);
   let row=await sample(p,'bag',id);check(row,id);rows.push(row);
   // The change is artwork only: inspect the existing read-only preview directly.
   await p.evaluate(id=>{const b=window.__project.ui.backpack;b.showDetail(b.stacks.find(s=>s.item.id===id).item);},id);await p.waitForFunction(id=>window.__project.ui.backpack.snapshot().detail===id,id);await frame(p);
   row=await sample(p,'bagDetail',id);check(row,id);rows.push({...row,previewOpenedBy:'existing UI method'});
   await p.screenshot({path:path.join(report,'backpack-'+width+'-'+id+'.png')});
   await p.evaluate(()=>window.__project.ui.backpack.closeDetail());await frame(p);
  }
  await p.evaluate(()=>window.__project.ui.back());assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),stored);
  await p.reload();await p.waitForFunction(()=>window.__demoReady);
  await p.evaluate(()=>{const s=window.__project.store;s.economyCleanup?.();s.economy=null;window.__project.ui.open('equipment');});await p.waitForFunction(()=>window.__project.ui.phase==='ready');
  await p.evaluate(()=>window.__project.ui.setCategory('bracelet'));await frame(p);
  for(const id of ids){const row=await sample(p,'grid',id);check(row,id);rows.push({...row,reloaded:true});}
  await p.evaluate(()=>window.__project.ui.close());assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),stored);
  assert.deepEqual(errors,[]);results.push({width,height,rows,errors,warnings,saveUnchanged:true,reloadPassed:true});await context.close();console.log('PASS',width,height,'two bracers: equipment/backpack/detail/reload, saves unchanged');
 }}finally{await browser.close();}
 const bytes=[];for(const row of registration.receipts){const meta=readMeta(row),url='http://127.0.0.1:9400/assets/resources/native/'+meta.uuid.slice(0,2)+'/'+meta.uuid+'.png',response=await fetch(url);assert.equal(response.status,200);const hash=crypto.createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');assert.equal(hash,row.sha256);bytes.push({id:row.id,sha256:hash,httpExact:true});}
 fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify({passed:true,results,bytes},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

