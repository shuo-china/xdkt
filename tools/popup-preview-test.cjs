const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=path.resolve(__dirname,'../reports/backpack-common-popups-20261101'),bounds=require('../reports/backpack-common-popups-20261101/weapon-alpha-bounds.json');
(async()=>{for(const channel of ['chrome','msedge']){
 const b=await chromium.launch({channel,headless:true}),p=await b.newPage({viewport:{width:390,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.goto('http://127.0.0.1:9400/?test=1');await p.waitForFunction(()=>window.__demoReady);await p.evaluate(()=>window.__project.openPanel('equipment'));await p.waitForFunction(()=>window.__project.ui.phase==='ready');
 const rows=await p.evaluate(async bounds=>{
  const {ui,store,game:g}=window.__project,preview=ui.preview,frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const originalBody=g.actors.get(0).body,originalParent=originalBody.parent,originalScale=originalBody.scale.clone();
  const rows=[];
  for(const outfit of store.items.filter(i=>i.kind==='outfit'))for(const weapon of store.items.filter(i=>i.kind==='weapon')){
   store.equip('outfit',outfit.id);store.equip('weapon',weapon.id);preview.skeleton.paused=false;await frames();
   const s=preview.skeleton,slot=s.findSlot('archer24'),a=slot.getAttachment(),q=new Float32Array(8);a.computeWorldVertices(slot,0,8,q,0,2);
   const live=g.actors.get(0).skeleton.findSlot('archer24').getAttachment();
   const rd=s.renderData,draw=s._drawList.data.slice(0,s._drawList.length).find(d=>d.texture===g.weaponTextures[g.weaponId]);if(!draw)throw Error('Preview weapon missing '+weapon.id);
   const indices=[...new Set(Array.from(rd.indices.slice(draw.indexOffset,draw.indexOffset+draw.indexCount)))].map(i=>i-rd.chunk.vertexOffset).sort((a,b)=>a-b),uv=indices.flatMap(i=>[rd.chunk.vb[i*rd.floatStride+3],rd.chunk.vb[i*rd.floatStride+4]]);
   const {bbox,size}=bounds[weapon.equipId],positions=[];
   for(const x of [bbox[0],bbox[2]])for(const y of [bbox[1],bbox[3]]){
    const u=x/size[0],v=y/size[1],px=q[4]*(1-u)*(1-v)+q[6]*u*(1-v)+q[2]*(1-u)*v+q[0]*u*v,py=q[5]*(1-u)*(1-v)+q[7]*u*(1-v)+q[3]*(1-u)*v+q[1]*u*v;
    positions.push([preview.root.position.x+px*preview.scale,preview.root.position.y+py*preview.scale]);
   }
   let backBounds=null;if(preview.back){const b=preview.back.getComponent('cc.UITransform').getBoundingBoxToWorld(),o=ui.equipmentPage.worldPosition;backBounds=[b.x-o.x,b.x+b.width-o.x,b.y-o.y,b.y+b.height-o.y];}
   rows.push({outfit:outfit.id,weapon:weapon.id,previewScale:[preview.body.scale.x,preview.body.scale.y],bounds:positions,backBounds,uv,sourceUV:Array.from(a.regionUVs),rigSame:JSON.stringify(Array.from(a.vertices))===JSON.stringify(Array.from(live.vertices)),worldParentSame:originalBody.parent===originalParent,worldScaleSame:originalBody.scale.equals(originalScale),independent:s!==g.actors.get(0).skeleton,actors:g.actors.size,back:!!preview.back,worldPaused:g.actors.get(0).skeleton.paused});
  }
  return rows;
 },bounds);
 fs.writeFileSync(path.join(report,channel+'-preview-samples.json'),JSON.stringify(rows,null,2));let maxUVError=0;
 for(const r of rows){assert.deepEqual(r.previewScale,[.58,.58]);assert.ok(r.independent&&r.rigSame&&r.worldParentSame&&r.worldScaleSame&&!r.worldPaused);assert.deepEqual(r.sourceUV,[1,1,0,1,0,0,1,0]);for(let i=0;i<8;i++)maxUVError=Math.max(maxUVError,Math.abs(r.uv[i]-r.sourceUV[i]));for(const [x,y] of r.bounds)assert.ok(x>=-206&&x<=206&&y>=-548&&y<=-16,`Preview under equipment slots ${r.weapon}: ${x},${y}`);if(r.backBounds)assert.ok(r.backBounds[0]>=-206&&r.backBounds[1]<=206,`Back accessory under equipment slots ${r.outfit}: ${r.backBounds}`);}
 assert.equal(rows.length,144);assert.ok(maxUVError<1e-6);await p.screenshot({path:path.join(report,channel+'-preview-tianlong.png')});assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(report,channel+'-preview-validation.json'),JSON.stringify({combinations:rows.length,maxUVError,errors,rows},null,2));console.log('PASS',channel,'144 independent previews, fixed scale, unmodified live rig/UV, all visible weapon bounds inside showcase');
 }finally{await b.close();}
}})().catch(e=>{console.error(e);process.exitCode=1});
