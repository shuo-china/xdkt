const fs=require('node:fs'),path=require('node:path'),assert=require('assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='town-road-ground-dressing-20261115',art=path.join(root,'art-source/maps',rev),out=path.join(root,'reports',rev),output=path.resolve(root,'../outputs',rev),build=path.join(output,'build-review');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),base=process.env.TOWN_QA_URL||read(path.join(output,'server-address.json')).base,map=read(path.join(output,'map.json')),before=read(path.join(art,'before/assets/resources/data/maps/mengzhong.json'));
const floorFiles=read(path.join(art,'changed-floor-files.json')),changed=new Map();
for(const rel of floorFiles){const meta=read(path.join(root,rel+'.meta')),ids=[meta.uuid,...Object.values(meta.subMetas).map(x=>x.uuid)];for(const uid of ids)changed.set('/assets/resources/native/'+uid.slice(0,2)+'/'+uid+'.png',path.join(art,'before',rel))}
const uid=read(path.join(root,'assets/resources/data/maps/mengzhong.json.meta')).uuid,mapPath='/assets/resources/import/'+uid.slice(0,2)+'/'+uid+'.json';let browser;
const points=[['northwest',-5.2,0],['northeast',0,-5.4],['southwest',0,5.4],['southeast',5.1,0],['crossroads',1.5,.1]];
const reports=[];
(async()=>{browser=await chromium.launch({channel:'chrome',headless:true});try{
 for(const mode of ['before','after']){
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),page=await ctx.newPage(),errors=[],warnings=[];
  page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  if(mode==='before')await page.route('**/*',async route=>{const url=new URL(route.request().url());if(changed.has(url.pathname)){await route.fulfill({contentType:'image/png',body:fs.readFileSync(changed.get(url.pathname))});return}if(url.pathname===mapPath){const data=read(path.join(build,mapPath.slice(1)));data[5][0][2]=before;await route.fulfill({contentType:'application/json',body:JSON.stringify(data)});return}await route.continue()});
  await page.goto(base+'?map=mengzhong&road-material-review='+mode);await page.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});
  await page.evaluate(()=>{const g=__project.game;g.pauseController.set('road-material-qa',true);for(const a of g.sharedMapScene.animated){a.elapsedMs=0;a.index=0;a.sprite.spriteFrame=g.sharedMapScene.animationFrames[a.assetId][0]}});
  const saved=await page.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))),visits=[];
  for(const[name,c,r]of points){const x=3072+114.75*(c-r),y=3170.974025974026+70.16639610389612*(c+r),point={x:(x-3072)/64,y:(3072-y)/64};
   const info=await page.evaluate(point=>{const g=__project.game,b=g.battle;const valid=b.canOccupy(point.x,point.y,b.hero.radius);if(!valid)throw Error('Road point is not walkable');Object.assign(b.hero,point);b.setInput(0,0);g.updateWorld(10);return{revision:g.map.revision,valid,floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,props:g.map.scene.props.length}},point);
   assert.equal(info.revision,mode==='before'?before.revision:rev);assert.equal(info.props,242);assert.equal(info.floors,36);
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));await page.screenshot({path:path.join(out,`road-${mode}-390-${name}.png`)});visits.push({name,point,info})
  }
  assert.equal(await page.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))),saved);assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);reports.push({mode,ordinaryMode:true,visits,errors,warnings,allStorageUnchanged:true});await ctx.close();console.log('PASS native road '+mode+' five matched 390 views');
 }
}finally{fs.writeFileSync(path.join(out,'visual-browser.json'),JSON.stringify({status:reports.length===2?'pass':'fail',base,method:'Isolated before context intercepts original map JSON and original floor PNGs in memory only; never writes old content to disk/runtime/source/user storage.',reports},null,2));await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
