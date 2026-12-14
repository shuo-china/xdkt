if(require('node:fs').existsSync(require('node:path').join(__dirname,'../art-source/ui/inventory-icons-active.json'))){require('./inventory-redesign-browser-test.cjs');}else{
const assertLiveModal=require('./assert-live-modal.cjs');
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),activeFile=path.join(root,'art-source/weapons/inventory-icons-active.json');
const active=fs.existsSync(activeFile)?JSON.parse(fs.readFileSync(activeFile,'utf8')):null;
const report=path.join(root,'reports',active?active.version:'equipment-independent-scale-20261102');
const before=process.argv.includes('--before'),catalog=require('../assets/resources/data/backpack-catalog.json');
const bounds=JSON.parse(fs.readFileSync(path.join(report,'alpha-bounds.json'),'utf8'));
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function point(p,name){return p.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const found=find(c);if(found)return found;}}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
async function sample(p,target){return p.evaluate(target=>{
 const u=window.__project.ui;let c;
 if(target==='detail'){
  function find(n){if(n.name==='DetailItem')return n;for(const child of n.children){const v=find(child);if(v)return v;}}
  const n=find(u.detailRoot);c={root:n,item:window.__project.store.items.find(i=>i.id===u.state.detail.itemId),size:210};
 }else if(target.startsWith('worn:'))c=u.worn.find(w=>w.slot===target.slice(5)).cell;
 else c=u.grid.cells.find(c=>c.root.active&&c.item?.id===target);
 const n=c.root.getChildByName('EquipmentIcon'),t=n.getComponent('cc.UITransform'),s=n.getComponent('cc.Sprite');
 return{id:c.item.id,size:c.size,width:t.width,height:t.height,x:n.position.x,y:n.position.y,angle:n.angle,trim:s.trim,texture:s.spriteFrame.texture.width};
},target);}
function validate(v){
 const item=catalog.items.find(i=>i.id===v.id);
 const base=catalog.equipmentDisplay,scale=Math.min(v.size/base.baseWidth,v.size/base.baseHeight);
 assert.ok(scale>0,'Project base-frame proportions');
 const offset=item.kind==='weapon'?(item.displayOffset??[0,0]):[0,0];
 for(const [actual,expected] of [[v.width,item.width*scale],[v.height,item.height*scale],[v.x,offset[0]*scale],[v.y,-2+offset[1]*scale]])assert.ok(Math.abs(actual-expected)<1e-5,`${v.id}: ${actual} != ${expected}`);
 assert.equal(v.angle,item.displayRotation);assert.equal(v.trim,false);assert.ok(Math.abs(v.width/v.height-item.width/item.height)<1e-8,'Uniform aspect');
 const b=bounds[item.id];
 for(const x of [b[0],b[2]])for(const y of [b[1],b[3]]){
  const px=x*scale+v.x,py=y*scale+v.y;
  assert.ok(Math.abs(px)<v.size/2&&Math.abs(py)<v.size/2,`${item.id} outside cell ${px},${py}`);
 }
}
(async()=>{
 const results=[];
 for(const channel of before?['chrome']:['chrome','msedge']){
 const b=await chromium.launch({channel,headless:true});
 try{for(const [width,height] of before?[[390,844]]:[[1280,900],[390,844],[320,568]]){
  const context=await b.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.goto('http://127.0.0.1:9400/?test=1');await p.waitForFunction(()=>window.__demoReady);
  const click=async name=>{const xy=await point(p,name);if(width<720)await p.touchscreen.tap(xy.x,xy.y);else await p.mouse.click(xy.x,xy.y);await frame(p);};
  await click('BottomNav-equipment');await p.waitForFunction(()=>window.__project.ui.phase==='ready');await frame(p);
  const rows=[],detailRows=[],wornRows=[];
  assert.deepEqual(await p.evaluate(()=>window.__project.ui.skin.equipmentDisplay),{baseWidth:400,baseHeight:400});
  for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
   await click('Category-'+kind);
   const list=catalog.items.filter(i=>i.kind===kind);
   if(!before)for(let i=0;i<list.length;i++){
    await p.evaluate(i=>window.__project.ui.grid.setOffset(Math.floor(i/5)*126),i);await frame(p);
    const v=await sample(p,list[i].id);validate(v);rows.push(v);
   }
   await p.evaluate(()=>window.__project.ui.grid.setOffset(0));await frame(p);
   await p.screenshot({path:path.join(report,`${before?'before-':''}${channel}-${width}-${kind}.png`)});
   if(!before)for(const item of width===1280?list:[...new Set([list[0],list.at(-1)])]){
    const i=list.indexOf(item);await p.evaluate(i=>window.__project.ui.grid.setOffset(Math.floor(i/5)*126),i);await frame(p);
    await click('InventoryItem-'+item.id);
    const v=await sample(p,'detail');validate(v);detailRows.push(v);
    const slot=kind==='bracelet'?'braceletLeft':kind==='ring'?'ringLeft':kind;
    if(item===list[0]||item===list.at(-1))await p.screenshot({path:path.join(report,`${channel}-${width}-detail-${item.id}.png`)});
    await click('EquipAction-'+slot);assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),1);
    const worn=await sample(p,'worn:'+slot);validate(worn);wornRows.push(worn);
   }
  }
  if(!before){
   const ringRows=rows.filter(v=>catalog.items.find(i=>i.id===v.id).kind==='ring');
   const min=Math.min(...ringRows.map(v=>v.width*v.height)),max=Math.max(...ringRows.map(v=>v.width*v.height));
   assert.ok(max/min>2,'Real ring size differences must be visible');
   const weapons=rows.filter(v=>catalog.items.find(i=>i.id===v.id).kind==='weapon');
   const shortest=weapons.find(v=>v.id.includes('wood-sword')),longest=weapons.find(v=>v.id.includes('tianlong-sword'));
   if(active){
    // Inventory icons now use reference proportions independently of hand-held lengths.
    const registration=JSON.parse(fs.readFileSync(path.join(root,active.source),'utf8'));
    assert.equal(weapons.length,registration.weapons.length);
    for(const row of registration.weapons){
     const v=weapons.find(w=>w.id===row.id);assert.equal(v.angle,0,'Rotation already baked into PNG');
     assert.ok(row.geometricBodySize.every((n,i)=>n<=(row.exportTarget??row.referenceTarget)[i]+1e-8),'Authored reference fit');
     assert.ok(Math.abs(v.width/.28-row.size[0])<1e-6&&Math.abs(v.height/.28-row.size[1])<1e-6,'Derived dimensions');
    }
   }else assert.ok(longest.height/shortest.height>2,'Weapon length differences must be visible');
   for(const v of rows)assert.ok(Math.abs(v.width/catalog.items.find(i=>i.id===v.id).width/ (rows[0].width/catalog.items[0].width)-1)<1e-8,'All kinds share one PNG pixel density');
   assert.equal(rows.length,catalog.items.length);await assertLiveModal(p);
   await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>window.__project.game.paused),false);
  }
  assert.deepEqual(errors,[]);results.push({channel,width,height,rows,detailRows,wornRows,errors});await context.close();
  console.log('PASS',before?'before':'after',channel,width,height,rows.length,'grid',detailRows.length,'detail',wornRows.length,'worn');
 }}finally{await b.close();}
 }
 fs.writeFileSync(path.join(report,before?'before-validation.json':'size-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});

}
