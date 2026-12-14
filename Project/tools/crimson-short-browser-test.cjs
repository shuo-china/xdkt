/** Verify the rendered weapon UVs, unchanged grip/rig, and weapon-bound light. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('@playwright/test');
const root=path.resolve(__dirname,'..'),report=path.join(root,'reports/crimson-short-redraw-20261102'),before=process.argv.includes('--before');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/weapon-catalog.json'),'utf8'));
const source=fs.readFileSync(path.join(root,'assets/scripts/WeaponVfxTips.ts'),'utf8');
const tips=Object.fromEntries([...source.matchAll(/'([^']+)':\[([\d.]+),([\d.]+)\],/g)].map(m=>[m[1],[+m[2],+m[3]]]));
const targets=new Set(['crimson-magic-sword-405-width15-20261028']),scales={};
const phase=before?'before':'current';
async function run(channel){
 const browser=await chromium.launch({channel,headless:true}),page=await browser.newPage({viewport:{width:720,height:1280},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`)});
 try{
  await page.goto('http://127.0.0.1:9400/?test=1&map=noviceCamp&scale=topHeroes');await page.waitForFunction(()=>window.__demoReady,null,{timeout:60000});
  const result=await page.evaluate(async({ids,tips})=>{
   const d=window.__demo,g=d.game,h=d.battle.hero;d.pause(true);d.externalInput=true;
   const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const point=(v,[u,w])=>({x:v[4]*(1-u)*(1-w)+v[6]*u*(1-w)+v[2]*(1-u)*w+v[0]*u*w,y:v[5]*(1-u)*(1-w)+v[7]*u*(1-w)+v[3]*(1-u)*w+v[1]*u*w});
   function sample(){
    const v=g.actors.get(0),s=v.skeleton,a=s.findSlot('archer24').getAttachment(),q=new Float32Array(8);a.computeWorldVertices(s.findSlot('archer24'),0,8,q,0,2);
    const rd=s.renderData,draw=s._drawList.data.slice(0,s._drawList.length).find(x=>x.texture===g.weaponTextures[g.weaponId]);
    if(!draw)throw Error('Weapon texture was not rendered');
    const indices=[...new Set(Array.from(rd.indices.slice(draw.indexOffset,draw.indexOffset+draw.indexCount)))].sort((a,b)=>a-b);
    const uv=indices.flatMap(i=>[rd.chunk.vb[i*rd.floatStride+3],rd.chunk.vb[i*rd.floatStride+4]]);
    return {quad:Array.from(q),uv,sourceUV:Array.from(a.regionUVs),vertices:Array.from(a.vertices),grip:point(q,[176/896,288/480]),track:s.getCurrent(0).animation.name};
   }
   const rows=[];
   for(const mode of ['project']){
    
    for(const id of ids){g.setWeapon(id,false);
     for(const facing of [1,-1])for(const [animation,time]of [['idle',.15],['run',.15],['attack',.2125],['attack',.4675]]){
      const v=g.actors.get(0),s=v.skeleton;g.clearGongshaFx();g.clearLiehuoFx();h.facing=facing;g.face(h,v);s.clearTracks();s.setToSetupPose();v.animation='';s.timeScale=1;g.play(h,animation,animation!=='attack');s.updateAnimation(time);s.timeScale=0;
      if(animation==='attack'){g.spawnGongshaFx(h,{x:facing,y:0},true,true);g.spawnLiehuoFx(h,{x:facing,y:0});g.updateGongshaFx(time);g.updateLiehuoFx(time);g.syncGongshaFx();}
      await frames();const row={mode,id,facing,animation,time,...sample()};
      row.effects=[...g.gongshaFx.flatMap(f=>[f.node,f.extension.node]),...g.liehuoFx.map(f=>f.node)].map(n=>({x:n.position.x,y:n.position.y,angle:n.angle,scaleX:n.scale.x,scaleY:n.scale.y,active:n.active}));rows.push(row);
     }
    }
   }
   g.clearGongshaFx();g.clearLiehuoFx();const outfits=[];
   for(const outfit of g.outfits){g.setOutfit(outfit.id,false);for(const id of ids.filter(id=>id.startsWith('crimson-'))){g.setWeapon(id,false);await frames();outfits.push({outfit:outfit.id,id,...sample()});}}
   return {rows,outfits};
  },{ids:catalog.weapons.map(w=>w.id),tips});
  const c=Math.cos(Math.PI/15),s=-Math.sin(Math.PI/15),baseUV=[1,1,0,1,0,0,1,0];let maxUVError=0,maxGripError=0;
  for(const row of [...result.rows,...result.outfits]){
   const scale=before?1:(scales[row.id]||1);
   assert.deepEqual(row.sourceUV,baseUV,'Shared attachment UVs must be restored immediately');
   for(let i=0;i<8;i+=2){const x=baseUV[i]*896-176,y=baseUV[i+1]*480-288,d=(x*c+y*s)*(1/scale-1),u=(176+x+d*c)/896,v=(288+y+d*s)/480;
    maxUVError=Math.max(maxUVError,Math.abs(row.uv[i]-u),Math.abs(row.uv[i+1]-v));}
  }
  assert(maxUVError<1e-6,`Actual GPU UV error ${maxUVError}`);
  if(!before){
   const old=JSON.parse(fs.readFileSync(path.join(report,`${channel}-before.json`),'utf8'));assert.equal(old.rows.length,result.rows.length);
   for(let i=0;i<result.rows.length;i++){const a=result.rows[i],b=old.rows[i];assert.deepEqual(a.vertices,b.vertices,'Original weighted mesh');assert.deepEqual(a.quad,b.quad,'Animated geometry');assert.deepEqual(a.grip,b.grip,'Grip');assert.equal(a.track,b.track);
    if(!targets.has(a.id)){assert.deepEqual(a.uv,b.uv);assert.deepEqual(a.effects,b.effects,'Other 25 weapon effects');}
    for(let j=0;j<a.effects.length;j++){maxGripError=Math.max(maxGripError,Math.hypot(a.effects[j].x-b.effects[j].x,a.effects[j].y-b.effects[j].y));if(targets.has(a.id)&&j>0){assert.equal(a.effects[j].scaleX,b.effects[j].scaleX,'Independent wave/fire density');assert.equal(a.effects[j].scaleY,b.effects[j].scaleY);}}
   }
   assert(maxGripError<1e-8);
  }
  await page.evaluate(()=>{const d=window.__demo,g=d.game,h=d.battle.hero,v=g.actors.get(0);g.hud.active=false;for(const n of g.world.children)n.active=n===g.objects||n===g.overlay;for(const n of g.objects.children)n.active=n===v.root;for(const n of v.root.children)if(['Health','Name'].includes(n.name))n.active=false;h.x=0;h.y=-30/(1280/26);v.root.setPosition(0,-30);g.world.setScale(1.3,1.3,1);g.world.setPosition(0,0);g.setOutfit('cloth-male-r2-20261028',false);});
  for(const id of [...targets])for(const facing of [1,-1])for(const animation of ['idle','attack']){
   await page.evaluate(({id,facing,animation})=>{const g=window.__demo.game,h=window.__demo.battle.hero,v=g.actors.get(0),s=v.skeleton;g.clearGongshaFx();g.clearLiehuoFx();g.setWeapon(id,false);h.facing=facing;g.face(h,v);s.clearTracks();s.setToSetupPose();v.animation='';s.timeScale=1;g.play(h,animation,animation==='idle');s.updateAnimation(animation==='attack'?.4675:.15);s.timeScale=0;},{id,facing,animation});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await page.screenshot({path:path.join(report,`${channel}-${phase}-${'crimson'}-${facing}-${animation}.png`),clip:{x:0,y:320,width:720,height:640}});
  }
  assert.deepEqual(errors,[]);const proof={channel,phase,maxUVError,maxGripError,errors,...result};const dest=path.join(report,`${channel}-${phase}.json`);if(before)assert(!fs.existsSync(dest),'Before evidence is immutable');fs.writeFileSync(dest,JSON.stringify(proof,null,2));console.log(JSON.stringify({channel,phase,poses:result.rows.length,outfits:result.outfits.length,maxUVError,maxGripError,errors}));
 }finally{await browser.close()}
}
(async()=>{for(const channel of ['chrome','msedge'])await run(channel)})().catch(e=>{console.error(e);process.exitCode=1});
