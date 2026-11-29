const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),report=path.join(root,'reports/crimson-short-redraw-20261102');
const before=process.argv.includes('--before'),catalog=require('../assets/resources/data/backpack-catalog.json');
const bounds=JSON.parse(fs.readFileSync(path.join(root,'reports/equipment-independent-scale-20261102/alpha-bounds.json'),'utf8'));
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
 const results=[],target='weapon-crimson-magic-sword-405-width15-20261028';
 for(const channel of ['chrome','msedge']){
 const b=await chromium.launch({channel,headless:true});try{
 for(const [width,height] of [[1280,900],[390,844],[320,568]]){
  const context=await b.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.goto('http://127.0.0.1:9400/?test=1');await p.waitForFunction(()=>window.__demoReady);
  const click=async name=>{const xy=await point(p,name);if(width<720)await p.touchscreen.tap(xy.x,xy.y);else await p.mouse.click(xy.x,xy.y);await frame(p);};
  await click('BottomNav-equipment');await p.waitForFunction(()=>window.__project.ui.phase==='ready');await click('Category-weapon');
  await p.evaluate(()=>window.__project.ui.grid.setOffset(252));await frame(p);
  const grid=await sample(p,target);validate(grid);assert.ok(Math.abs(grid.height-385*112/400)<1e-8);
  await click('InventoryItem-'+target);const detail=await sample(p,'detail');validate(detail);
  await p.screenshot({path:path.join(report,`${channel}-${width}-crimson-detail.png`)});
  await click('EquipAction-weapon');const worn=await sample(p,'worn:weapon');validate(worn);
  assert.equal(await p.evaluate(()=>window.__project.game.weaponId),'crimson-magic-sword-405-width15-20261028');
  await p.screenshot({path:path.join(report,`${channel}-${width}-crimson-equipped.png`)});
  await p.keyboard.press('Escape');await p.evaluate(()=>window.__project.game.restart());await frame(p);
  assert.equal(await p.evaluate(()=>window.__project.game.weaponId),'crimson-magic-sword-405-width15-20261028');
  await p.reload();await p.waitForFunction(()=>window.__demoReady);
  assert.equal(await p.evaluate(()=>window.__project.store.get('weapon').id),target);
  assert.deepEqual(errors,[]);results.push({channel,width,height,grid,detail,worn,restartAndReload:true,errors});await context.close();
  console.log('PASS crimson',channel,width,'real input/detail/equip/restart/reload');
 }
 }finally{await b.close()}}
 fs.writeFileSync(path.join(report,'inventory-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
