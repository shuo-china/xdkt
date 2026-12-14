// Independent headless contexts; does not attach to the user's browser or save.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/backpack-subject-unified-20261113');
const meta=require('../art-source/ui/backpack-subject-unified-20261113/icon-bounds.json');
const before=process.argv.includes('--before'),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
fs.mkdirSync(out,{recursive:true});
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const storage=p=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function box(p,name){return p.evaluate(name=>{
 const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud);if(!n)throw Error('Missing '+name);const t=n.getComponent('cc.UITransform'),s=n.worldScale;
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return {x:r.x+(n.worldPosition.x-t.anchorX*t.width*s.x-g.canvas.worldPosition.x+w/2)*r.width/w,
 y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y-(1-t.anchorY)*t.height*s.y)*r.height/h,
 width:t.width*s.x*r.width/w,height:t.height*s.y*r.height/h};
},name);}
async function click(p,name){const b=await box(p,name);await p.mouse.click(b.x+b.width/2,b.y+b.height/2);await frame(p);}
async function sample(p,detail=false){return p.evaluate(detail=>{
 const b=__project.ui.backpack,cell=detail?b.detailCell:b.cells.find(c=>c.stack?.item.id===b.stacks[b.qaIndex].item.id);
 const t=cell.icon.getComponent('cc.UITransform'),s=cell.icon.getComponent('cc.Sprite');
 return {id:cell.stack.item.id,width:t.width,height:t.height,x:cell.icon.position.x,y:cell.icon.position.y,rotation:cell.icon.angle,
  size:cell.root.getComponent('cc.UITransform').width,trim:s.trim,quantity:cell.quantity.string};
},detail);}
function validate(v){
 const {canvas:[w,h],alphaBounds:[l,t,r,b]}=meta[v.id],sx=v.width/w,sy=v.height/h;
 assert(Math.abs(sx-sy)<1e-7,'Uniform source aspect '+v.id);assert.equal(v.trim,false);
 const a=v.rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const points=[[l,t],[r,t],[r,b],[l,b]].map(([x,y])=>{const px=(x-w/2)*sx,py=(h/2-y)*sy;return [px*c-py*s+v.x,px*s+py*c+v.y];});
 const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const close=(x,y)=>assert(Math.abs(x-y)<1e-4,`${v.id}: ${x} != ${y}`);
 close(Math.max(maxX-minX,maxY-minY),v.size*.76);close((minX+maxX)/2,0);close((minY+maxY)/2,0);
 assert(Math.max(Math.abs(minX),Math.abs(maxX),Math.abs(minY),Math.abs(maxY))<v.size/2,'Visible subject contained safely');
}
(async()=>{
 const results=[];
 for(const [width,height] of before?[[390,844]]:[[1207,2147],[390,844],[320,568]]){
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
   const context=await browser.newContext({viewport:{width,height}}),p=await context.newPage(),errors=[],warnings=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
   p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   await p.goto(base+'?test=1');await p.waitForFunction(()=>window.__demoReady,null,{timeout:60000});
   await click(p,'BottomNav-backpack');await p.waitForFunction(()=>__project.ui.phase==='ready'&&__project.ui.backpack);await frame(p);
   const saved=await storage(p),snapshot=await p.evaluate(()=>__project.ui.backpack.snapshot());
   assert.equal(snapshot.owned.length,63);assert(snapshot.owned.some(i=>i.quantity===0),'Preview must not grant catalog equipment');
   const items=await p.evaluate(()=>__project.store.items.map(i=>({id:i.id,kind:i.kind}))),rows=[],details=[];
   const firstLast=new Set(['weapon','outfit','bracelet','ring','necklace'].flatMap(kind=>{const list=items.filter(i=>i.kind===kind);return [list[0].id,list.at(-1).id];}));
   const seen=new Set();
   for(let i=0;i<items.length;i++){
    await p.evaluate(i=>{const b=__project.ui.backpack;b.qaIndex=i;b.scroll.stopAutoScroll();b.scroll.scrollToOffset({x:0,y:Math.min(Math.floor(i/5)*126,b.scroll.getMaxScrollOffset().y)},0);b.renderCells();},i);await frame(p);
    const row=await sample(p);assert.equal(row.id,items[i].id);if(!before)validate(row);rows.push(row);
    if(!seen.has(items[i].kind)){
     seen.add(items[i].kind);const b=await box(p,'BackpackItem-'+row.id);
     await p.screenshot({path:path.join(out,`${before?'before-':''}${width}-${items[i].kind}-cell.png`),clip:b});
     await p.screenshot({path:path.join(out,`${before?'before-':''}${width}-${items[i].kind}.png`)});
    }
    if(!before&&(width===1207||firstLast.has(row.id))){
     await click(p,'BackpackItem-'+row.id);assert.equal(await p.evaluate(()=>__project.ui.backpack.snapshot().detail),row.id);
     const detail=await sample(p,true);validate(detail);assert.equal(detail.id,row.id);details.push(detail);
     if(firstLast.has(row.id))await p.screenshot({path:path.join(out,`${width}-detail-${row.id}.png`)});
     await p.keyboard.press('Escape');await frame(p);assert.equal(await p.evaluate(()=>__project.ui.backpack.detailOpen),false);
    }
   }
   assert.equal(await storage(p),saved,'Browsing and all details preserve every stored value');
   await click(p,'BottomNav-backpack');assert.equal(await p.evaluate(()=>__project.ui.state.page),null);
   await click(p,'BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');
   assert.equal(await p.evaluate(()=>__project.ui.worn.length),8);assert.equal(await p.evaluate(()=>__project.ui.preview.root.children.filter(n=>n.name==='Shadow').length),1);
   await click(p,'BottomNav-equipment');await click(p,'BottomNav-backpack');await p.waitForFunction(()=>__project.ui.phase==='ready');
   assert.equal(await p.evaluate(()=>__project.ui.backpack.snapshot().owned.length),63);assert.equal(await storage(p),saved);
   await p.reload();await p.waitForFunction(()=>window.__demoReady);await click(p,'BottomNav-backpack');await p.waitForFunction(()=>__project.ui.phase==='ready');assert.equal(await storage(p),saved);
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   results.push({width,height,rows,details,storageUnchanged:true,errors,warnings});await context.close();
   console.log('PASS backpack',before?'before':'after',width,items.length,'visible-subject layouts',details.length,'physical details; navigation/reopen/reload/storage');
  }finally{await browser.close();}
 }
 fs.writeFileSync(path.join(out,before?'before-validation.json':'browser-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
