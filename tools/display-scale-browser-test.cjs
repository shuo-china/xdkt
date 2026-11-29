/** Compare real compiled node geometry with the approved build before the refactor. */
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),baselineReport=process.env.DISPLAY_SCALE_BASELINE||path.join(root,'reports/display-scale-cleanup-20261102');
const activeFile=path.join(root,'art-source/weapons/inventory-icons-active.json');
const active=fs.existsSync(activeFile)?JSON.parse(fs.readFileSync(activeFile,'utf8')):null;
const report=process.env.DISPLAY_SCALE_REPORT||(active?path.join(root,'reports',active.version,'geometry'):baselineReport);fs.mkdirSync(report,{recursive:true});
// The ground name now appears in the pickup feed. Its hidden anchor has no display geometry.
function expectedForCurrentIcons(snapshot){
 for(const drop of snapshot.drops)for(const stage of drop.stages)stage.tag={active:false};
 if(!active||process.env.DISPLAY_SCALE_BASELINE)return snapshot;
 const rows=JSON.parse(fs.readFileSync(path.join(root,active.source),'utf8')).weapons;
 const byId=new Map(rows.map(r=>[r.id,r]));
 const apply=(node,row,density,y=-2,x=0)=>{
  node.size=row.size.map(v=>v*density);node.angle=0;
  node.p=[x+row.displayOffset[0]*density,y+row.displayOffset[1]*density];
 };
 for(const icon of snapshot.icons){const row=byId.get(icon.id);if(row){apply(icon.grid,row,112/400);apply(icon.detail,row,210/400);}}
 for(const preview of snapshot.previews){const row=byId.get(preview.weapon);if(row)apply(preview.worn[0],row,124/400);}
 for(const drop of snapshot.drops){
  const row=byId.get(drop.id);if(!row)continue;
  for(const stage of drop.stages){
   apply(stage.icon,row,.46,31+5.387755102040816,10+1.5104895104895104);
  }
 }
 return snapshot;
}
const before=process.argv.includes('--before');
function compare(a,b,label='root',stats={numbers:0,maxError:0}){
 if(typeof a==='number'){
  assert.ok(Number.isFinite(b),label);const error=Math.abs(a-b);stats.numbers++;stats.maxError=Math.max(stats.maxError,error);
  assert.ok(error<1e-5,`${label}: ${a} -> ${b}`);
 }else if(a&&typeof a==='object'){
  assert.deepEqual(Object.keys(b),Object.keys(a),label);
  for(const key of Object.keys(a))compare(a[key],b[key],label+'.'+key,stats);
 }else assert.equal(b,a,label);
 return stats;
}
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<720}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   await page.goto('http://127.0.0.1:9400/?test=1&monster=mixed');await page.waitForFunction(()=>window.__demoReady);
   const snapshot=await page.evaluate(async()=>{
    const p=window.__project,g=p.game,fx=g.equipmentDrops,items=p.store.items;
    g.enabled=false;g.pauseController.set('scale-qa',true);p.closeDebug();
    const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const node=n=>{const t=n.getComponent('cc.UITransform');return {p:[n.position.x,n.position.y],s:[n.scale.x,n.scale.y],angle:n.angle,active:n.active,...t?{size:[t.width,t.height],anchor:[t.anchorX,t.anchorY]}:{}}};
    const quad=s=>{const slot=s.findSlot('archer24'),a=slot.getAttachment(),q=new Float32Array(8);a.computeWorldVertices(slot,0,8,q,0,2);return Array.from(q)};
    const freeze=s=>{s.paused=false;s.timeScale=1;s.clearTracks();s.setToSetupPose();s.setAnimation(0,'idle',true);s.updateAnimation(0);s.paused=true;};
    for(const v of g.actors.values())freeze(v.skeleton);
    g.updateWorld(1);g.world.setPosition(0,0);g.world.setScale(1,1,1);
    const actors=[...g.actors.entries()].map(([id,v])=>({id,body:node(v.body),shadow:node(v.shadow),health:node(v.health)}));
    const hits=[];
    const random=Math.random;Math.random=()=>.5;
    try{for(const u of g.battle.units){g.floatingDamage(u,123,false);g.hitFx(u);hits.push({kind:u.kind,nodes:g.floats.slice(-2).map(f=>node(f.node))});}}finally{Math.random=random;}
    for(const f of g.floats)f.node.destroy();g.floats=[];
    await g.popups.open('equipment');await frames();
    const icons=[];
    for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
     g.popups.setCategory(kind);const list=items.filter(i=>i.kind===kind);
     for(let i=0;i<list.length;i++){
      const item=list[i];g.popups.grid.setOffset(Math.floor(i/5)*126);
      const cell=g.popups.grid.cells.find(c=>c.root.active&&c.item?.id===item.id);
      g.popups.showDetail(item);icons.push({id:item.id,grid:node(cell.root.getChildByName('EquipmentIcon')),detail:node(g.popups.detailNodes[0].getChildByName('DetailItem').getChildByName('EquipmentIcon'))});
      g.popups.back();
     }
    }
    const previews=[];
    for(const outfit of items.filter(i=>i.kind==='outfit'))for(const weapon of items.filter(i=>i.kind==='weapon')){
     p.store.equip('outfit',outfit.id);p.store.equip('weapon',weapon.id);
     freeze(g.actors.get(0).skeleton);freeze(g.popups.preview.skeleton);await frames();
     previews.push({outfit:outfit.id,weapon:weapon.id,liveBody:node(g.actors.get(0).body),liveQuad:quad(g.actors.get(0).skeleton),body:node(g.popups.preview.body),root:node(g.popups.preview.root),quad:quad(g.popups.preview.skeleton),back:g.popups.preview.back?node(g.popups.preview.back):null,worn:g.popups.worn.filter(w=>w.slot==='weapon'||w.slot==='outfit').map(w=>node(w.cell.root.getChildByName('EquipmentIcon')))});
    }
    p.store.equip('outfit',items.find(i=>i.kind==='outfit').id);p.store.equip('weapon',items.find(i=>i.kind==='weapon').id);freeze(g.popups.preview.skeleton);freeze(g.actors.get(0).skeleton);
    g.popups.close();fx.clear();
    const drops=[];
    for(const item of items){
     const d=fx.spawn(item.id,{x:17,y:-23},true);
     const stages=[];
     for(const age of [0,.25,.5,1.1,1.7,31]){
      d.age=age;fx.draw(d);stages.push({age,root:node(d.root),icon:node(d.icon),tag:{active:d.tag.active},column:d.column?node(d.column.node):null,effects:d.column?node(d.column.node.parent):null,field:d.field?node(d.field):null,particles:d.particles.filter(v=>v.node.active).map(v=>node(v.node))});
     }
     d.hold=false;d.age=1.95;fx.draw(d);stages.push({age:1.95,root:node(d.root),icon:node(d.icon),tag:{active:d.tag.active},field:d.field?node(d.field):null,burst:d.burst?node(d.burst.node):null}); 
     drops.push({id:item.id,stages});fx.clear();
    }
    const skills=[],hero=g.battle.hero,v=g.actors.get(0),s=v.skeleton;
    for(const direction of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:.6,y:-.8}])for(const ability of ['gongsha','cisha','liehuo','kaitian','zhuri'])for(const age of [0,.25,.4]){
     g.clearGongshaFx();g.clearLiehuoFx();g.clearSwordFx();
     hero.x=2;hero.y=-1;hero.facing=direction.x<0?-1:1;v.root.setPosition(hero.x*1280/26,hero.y*1280/26);g.face(hero,v);
     s.paused=false;s.timeScale=1;s.clearTracks();s.setToSetupPose();s.setAnimation(0,'basic_attack_right',false);s.updateAnimation(.25);s.paused=true;
     if(ability==='gongsha'||ability==='cisha')g.spawnGongshaFx(hero,direction,ability==='gongsha',ability==='cisha');
     else if(ability==='liehuo')g.spawnLiehuoFx(hero,direction);else g.spawnSwordFx(ability,hero,direction);
     for(const f of [...g.gongshaFx,...g.liehuoFx,...g.swordFx])f.age=age;
     g.updateGongshaFx(0);g.updateLiehuoFx(0);g.updateSwordFx(0);g.syncGongshaFx();
     skills.push({ability,direction,age,nodes:[...g.gongshaFx.flatMap(f=>[f.node,f.extension.node]),...g.liehuoFx.map(f=>f.node),...g.swordFx.map(f=>f.node)].map(node)});
    }
    const canvas=g.canvas.getComponent('cc.Canvas'),camera=canvas.cameraComponent;
    return {actors,hits,icons,previews,drops,skills,screen:{height:camera.orthoHeight*2,aspect:camera.camera.aspect,hud:node(g.hud)}};
   });
   const name=`${channel}-${width}x${height}`,file=path.join(report,`${before?'before':'after'}-${name}.json`);
   fs.writeFileSync(file,JSON.stringify(snapshot,null,2));assert.deepEqual(errors,[]);
   const expected=before?null:expectedForCurrentIcons(JSON.parse(fs.readFileSync(path.join(baselineReport,`before-${name}.json`))));
   // Compare every historical item to its original geometry; retain new items in the full capture.
   const regression=before?null:{...snapshot,icons:snapshot.icons.filter(i=>expected.icons.some(old=>old.id===i.id)),drops:snapshot.drops.filter(i=>expected.drops.some(old=>old.id===i.id))};
   const stats=before?null:compare(expected,regression);
   results.push({channel,width,height,actors:snapshot.actors.length,icons:snapshot.icons.length,previews:snapshot.previews.length,drops:snapshot.drops.length,skills:snapshot.skills.length,stats,errors});
   console.log('PASS',name,JSON.stringify(stats));await page.close();
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,`${before?'before':'after'}-validation.json`),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
