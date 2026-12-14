const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {approvedDisplayMap}=require('../assets/scripts/MonsterRoster.ts');
const root=path.resolve(__dirname,'..'),rev='woma-square-newassets-20261112',out=path.join(root,'reports',rev);
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const map=read('assets/resources/data/maps/woma-temple.json'),reg=read(`art-source/maps/${rev}/registration.json`),base=process.env.WOMA_QA_URL||'http://127.0.0.1:9467';
const displayedMap=approvedDisplayMap(map),displayedCount=Object.entries(displayedMap).filter(([k,v])=>k.endsWith('Spawns')&&Array.isArray(v)).reduce((n,[k,v])=>n+v.length,0);
const groups=[['chrome',1280,900,false],['chrome',390,844,true],['msedge',320,568,true]],results=[];
let phase='',label='';
(async()=>{
 for(const [channel,width,height,touch] of groups){
  label=`${channel}-${width}`;const browser=await chromium.launch({channel,headless:true});
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:touch,isMobile:touch});
  const page=await ctx.newPage(),errors=[],warnings=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});
  const step=s=>{phase=s;console.log(label,s)},click=async l=>touch?l.tap():l.click();
  const ready=async id=>{await page.waitForFunction(id=>window.__project?.game?.map?.id===id&&window.__project.game.sharedMapScene&&document.getElementById('project-map-selection'),id,{timeout:180000});await page.waitForTimeout(350)};
  const pause=async value=>page.evaluate(v=>{const g=__project.game;g.pauseController.set('woma-map-qa',v);g.updateWorld(10)},value);
  try{
   step('load');await page.goto(`${base}/?map=womaTemple&test=1&rev=${rev}`,{waitUntil:'load',timeout:180000});await ready('womaTemple');await pause(true);
   const initial=await page.evaluate(()=>{
    const g=__project.game;return {map:g.map,mode:g.mapDefinition.mode,props:g.objects.children.filter(n=>n.sharedMapAssetId).length,
     floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,units:g.battle.units.map(u=>({kind:u.kind,x:u.x,y:u.y,radius:u.radius})),
     enemies:g.battle.enemyCount,storage:JSON.stringify({...localStorage}),density:g.actorDisplayScale()};
   });
   assert.deepEqual(initial.map,displayedMap);assert.equal(initial.mode,'field');assert.equal(initial.props,1565);assert.equal(initial.floors,36);assert.equal(initial.enemies,displayedCount);assert.equal(initial.density,768/3250);
   await page.screenshot({path:path.join(out,`${label}-entry.png`)});
   step('all-independent-placements');
   const placement=await page.evaluate(()=>{
    const g=__project.game,d=g.map.scene,s=d.displayScale,nodes=g.objects.children.filter(n=>n.sharedMapAssetId),errors=[];
    for(const p of d.props){
     const a=d.assets[p.assetId],x=(p.x-d.sourceWidth/2)*s,y=(d.sourceHeight/2-p.y)*s;
     const n=nodes.find(n=>n.sharedMapAssetId===p.assetId&&Math.abs(n.position.x-x)<.01&&Math.abs(n.position.y-y)<.01);
     if(!n){errors.push(`missing ${p.assetId} ${x},${y}`);continue}
     const ui=n.getComponent('cc.UITransform'),sp=n.getComponent('cc.Sprite');
     if(!sp?.spriteFrame||Math.abs(ui.width-a.width*p.scale*s)>.01||Math.abs(ui.height-a.height*p.scale*s)>.01)errors.push(p.assetId);
    }return {checked:d.props.length,errors};
   });assert.equal(placement.errors.length,0,JSON.stringify(placement.errors));
   step('regions-and-blockers');
   for(const z of reg.landmarks){
    assert.ok(await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10);return g.battle.canOccupy(p.x,p.y,.65)},z.world),z.name);
    if(width===390&&['centre','inner-court','western-court','northwest-lower-shore','southwest-opening','east-south-opening'].includes(z.name)){
     await page.waitForTimeout(70);await page.screenshot({path:path.join(out,`${label}-${z.name}.png`)});
    }
   }
   assert.ok(await page.evaluate(()=>[[-25,23],[30,2],[28,-29],[-48,0],[48,0],[0,-48],[0,48]].every(([x,y])=>!__project.game.battle.canOccupy(x,y,.65))));
   assert.ok(await page.evaluate(()=>__project.game.battle.units.every(u=>__project.game.battle.canOccupy(u.x,u.y,u.radius))));
   step('depth-order');
   const depth=await page.evaluate(()=>{
    const g=__project.game,b=g.battle,d=g.map.scene,s=d.displayScale;
    for(const p of d.props.filter(p=>p.assetId.startsWith('dead-')||p.assetId.startsWith('pine-'))){
     const x=(p.x-3072)/64,y=(3072-p.depth)/64;
     for(const dx of [0,.4,-.4,.7,-.7]){
      const back={x:x+dx,y:y+1.3},front={x:x+dx,y:y-1.3};if(!b.canOccupy(back.x,back.y,.65)||!b.canOccupy(front.x,front.y,.65))continue;
      const tree=g.objects.children.find(n=>n.sharedMapAssetId===p.assetId&&Math.abs(n.position.x-(p.x-3072)*s)<.01&&Math.abs(n.position.y-(3072-p.y)*s)<.01);if(!tree)continue;
      const hero=g.actors.get(0).root;Object.assign(b.hero,back);g.updateWorld(10);const behind=hero.getSiblingIndex()<tree.getSiblingIndex();Object.assign(b.hero,front);g.updateWorld(10);const inFront=hero.getSiblingIndex()>tree.getSiblingIndex();return {behind,inFront,back,front,tree:p.assetId};
     }
    }throw Error('No two-sided tree location found');
   });assert.ok(depth.behind&&depth.inFront,JSON.stringify(depth));
   if(width===390)for(const [name,p] of [['tree-back',depth.back],['tree-front',depth.front]]){
    await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10)},p);await page.waitForTimeout(80);await page.screenshot({path:path.join(out,`${label}-${name}.png`)});
   }
   step('real-keyboard-or-touch');
   const start=await page.evaluate(()=>{
    const g=__project.game,b=g.battle;
    for(const p of [g.map.heroSpawn,{x:-17,y:-26},{x:8,y:-8}])if([0,.25,.5,.75,1,1.5,2].every(t=>b.canOccupy(p.x+t,p.y,.65))){Object.assign(b.hero,p);b.setInput(0,0);g.updateWorld(10);return p}
    throw Error('No clear movement lane');
   });await pause(false);
   if(touch){
    const box=await page.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(page),p={x:box.x+box.width*.30,y:box.y+box.height*.64};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...p}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:p.x+65,y:p.y}]});await page.waitForTimeout(650);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{await page.keyboard.down('d');await page.waitForTimeout(650);await page.keyboard.up('d')}
   await pause(true);const moved=await page.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y}));assert.ok(moved.x>start.x+.1,JSON.stringify({start,moved}));
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   step('restart-reload-menu-and-town');
   await page.evaluate(()=>{const g=__project.game;g.restart();g.updateWorld(10)});assert.deepEqual(await page.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y})),map.heroSpawn);
   await page.reload();await ready('womaTemple');await pause(true);assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   await pause(false);await click(page.locator('#project-map-selection button'));assert.equal(await page.locator('#project-map-dialog a[data-map-id="womaTemple"]').count(),1);
   assert.equal(await page.locator('#project-map-dialog a').count(),10);await click(page.locator('#project-map-dialog a[data-map-id="mengzhong"]'));await ready('mengzhong');assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);
   await click(page.locator('#project-map-selection button'));await click(page.locator('#project-map-dialog a[data-map-id="womaTemple"]'));await ready('womaTemple');await pause(true);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),displayedCount);
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:path.join(out,`${label}-final.png`)});assert.equal(errors.length,0,JSON.stringify(errors));
   results.push({label,viewport:{width,height},simulatedTouch:touch,props:initial.props,floors:initial.floors,monsters:initial.enemies,
    configuredMonsters:4,existingDisplayFilterPreserved:true,checkedPlacements:placement.checked,checkedRegions:reg.landmarks.length,depth,movement:{start,moved},storageUnchanged:true,reload:true,mapMenu:true,townReturn:true,errors,warnings});
   fs.writeFileSync(path.join(out,'browser-tests.json'),JSON.stringify({passed:false,results},null,2));console.log('PASS',label);
  }catch(error){fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({phase,label,error:String(error),errors,warnings},null,2));try{await page.screenshot({path:path.join(out,'browser-failure.png')})}catch{}throw error}
  finally{await ctx.close();await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-tests.json'),JSON.stringify({passed:true,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
