/* Isolated browser verification of the unchanged rig, hand contact and skill axis. */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),revision='weapon-handheld-four-pixels-20261105';
const report=path.join(root,'reports',revision),before=process.argv.includes('--before');
const phase=before?'before':'after',base=process.env.WEAPON_QA_URL||'http://127.0.0.1:9400/';
fs.mkdirSync(path.join(report,phase),{recursive:true});
const cases=[['chrome',1280,900],['msedge',390,844],['chrome',320,568]];
function compare(a,b,label='root',stats={numbers:0,maxError:0}){
 if(typeof a==='number'){
  assert.ok(Number.isFinite(b),label);const error=Math.abs(a-b);stats.numbers++;stats.maxError=Math.max(stats.maxError,error);
  assert.ok(error<.00001,`${label}: ${a} -> ${b}`);
 }else if(a&&typeof a==='object'){
  assert.deepEqual(Object.keys(b),Object.keys(a),label);
  for(const key of Object.keys(a))compare(a[key],b[key],label+'.'+key,stats);
 }else assert.equal(b,a,label);
 return stats;
}
function canonicalGeometry(records){
 return records.map(row=>{
  const result={...row};
  for(const key of ['liveGPU','previewGPU']){
   // The renderer may merge identical quad copies in its current batch. Keep
   // the raw capture, and compare all unique position/UV tuples, not batch size.
   result[key]=[...new Map(row[key].map(vertex=>[JSON.stringify(vertex),vertex])).values()];
   assert.equal(result[key].length,4,`${row.weapon}: unexpected rendered shape`);
  }
  return result;
 });
}
(async()=>{
 const results=[];
 for(const [channel,width,height] of cases){
  const browser=await chromium.launch({channel,headless:true});
  try{
   const page=await browser.newPage({viewport:{width,height},hasTouch:width<720}),errors=[],warnings=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
   page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
   await page.goto(base+'?test=1&map=mengzhong&weapon=wood-sword-192-width2-20261028');
   await page.waitForFunction(()=>window.__demoReady,{timeout:60000});
   const snapshot=await page.evaluate(async()=>{
    const p=window.__project,g=p.game;
    g.enabled=false;g.pauseController.set('weapon-pixel-qa',true);p.closeDebug();
    const storage=JSON.stringify({...localStorage}),battle=JSON.stringify(g.battle.snapshot());
    await g.popups.open('equipment');
    const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const preview=g.popups.preview;
    const pose=(s,clip,t)=>{s.paused=false;s.timeScale=1;s.clearTracks();s.setToSetupPose();s.setAnimation(0,clip,false);s.updateAnimation(t);s.paused=true;};
    const quad=s=>{const slot=s.findSlot('archer24'),a=slot.getAttachment(),q=new Float32Array(8);a.computeWorldVertices(slot,0,8,q,0,2);return Array.from(q)};
    const gpu=s=>{
     const rd=s.renderData,draw=s._drawList.data.slice(0,s._drawList.length).find(d=>d.texture===g.weaponTextures[g.weaponId]);
     if(!draw)throw Error('Missing rendered weapon '+g.weaponId);
     const indices=[...new Set(Array.from(rd.indices.slice(draw.indexOffset,draw.indexOffset+draw.indexCount)))].map(i=>i-rd.chunk.vertexOffset).sort((a,b)=>a-b);
     return indices.map(i=>Array.from(rd.chunk.vb.slice(i*rd.floatStride,i*rd.floatStride+5)));
    };
    const records=[];
    for(const outfit of g.outfits){
     if(!g.setOutfit(outfit.id,false))throw Error('Cannot set outfit '+outfit.id);
     for(const weapon of g.weapons){
      g.setWeapon(weapon.id,false);preview.refresh();
      const hero=g.actors.get(0),samples=[];
      for(const facing of [-1,1])for(const [clip,t] of [['idle',.2],['walk',.2],['basic_attack_right',.4],['die',.6]]){
       g.battle.hero.facing=facing;g.face(g.battle.hero,hero);
       pose(hero.skeleton,clip,t);pose(preview.skeleton,clip,t);
       const fx=g.captureWeaponFxPose();
       samples.push({facing,clip,t,live:quad(hero.skeleton),preview:quad(preview.skeleton),
        body:[hero.body.scale.x,hero.body.scale.y],previewScale:[preview.body.scale.x,preview.body.scale.y],fx});
      }
      g.battle.hero.facing=1;g.face(g.battle.hero,hero);
      pose(hero.skeleton,'idle',.2);pose(preview.skeleton,'idle',.2);await frames();
      records.push({outfit:outfit.id,weapon:weapon.id,samples,liveGPU:gpu(hero.skeleton),previewGPU:gpu(preview.skeleton)});
     }
    }
    // Facing was touched explicitly by this test; reset it before state comparison.
    const original=JSON.parse(battle);g.battle.hero.facing=original.units?.find?.(u=>u.id===0)?.facing??1;
    return {records,storageUnchanged:storage===JSON.stringify({...localStorage}),
     battleTime:g.battle.time,textureSizes:g.weapons.map(w=>({id:w.id,size:[g.weaponTextures[w.id].width,g.weaponTextures[w.id].height]}))};
   });
   assert.equal(snapshot.records.length,144);assert.ok(snapshot.storageUnchanged);
   for(const item of snapshot.textureSizes)assert.deepEqual(item.size,before?[896,480]:[1176,630]);
   const name=`${channel}-${width}`;
   fs.writeFileSync(path.join(report,`${phase}-${name}.json`),JSON.stringify(snapshot,null,2));
   const old=before?null:JSON.parse(fs.readFileSync(path.join(report,`before-${name}.json`),'utf8'));
   const stats=before?null:compare(canonicalGeometry(old.records),canonicalGeometry(snapshot.records));
   for(const id of ['wood-sword-192-width2-20261028','lianyu-270-width12-shorttail-20261029','crimson-magic-sword-405-width15-20261028','dragon-slayer-378-width12-20261029']){
    await page.evaluate(async id=>{
     const g=window.__project.game;g.setOutfit('war-god-male-r2-20261028',false);g.setWeapon(id,false);g.popups.preview.refresh();
     for(const s of [g.actors.get(0).skeleton,g.popups.preview.skeleton]){s.paused=false;s.clearTracks();s.setToSetupPose();s.setAnimation(0,'idle',true);s.updateAnimation(.2);s.paused=true;}
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    },id);
    await page.screenshot({path:path.join(report,phase,`${name}-${id}-preview.png`)});
   }
   await page.evaluate(()=>{const g=window.__project.game;g.popups.close();g.updateWorld(1);});
   await page.screenshot({path:path.join(report,phase,`${name}-scene.png`)});
   await page.getByRole('button',{name:'调试',exact:true}).click();
   const label=page.getByLabel('武器',{exact:true});
   const ownedWood=await page.evaluate(()=>window.__project.store.ownedItems.find(i=>i.equipId==='wood-sword-192-width2-20261028').id);
   await label.selectOption(ownedWood);
   await page.reload();await page.waitForFunction(()=>window.__demoReady,{timeout:60000});
   assert.equal(await page.evaluate(()=>window.__project.game.weaponId),'wood-sword-192-width2-20261028');
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   results.push({channel,width,height,combinations:144,poseSamples:1152,stats,storageUnchanged:true,selectionReload:true,errors,warnings});
   console.log('PASS',name,phase,JSON.stringify(stats));
  }finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,`${phase}-browser-validation.json`),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
