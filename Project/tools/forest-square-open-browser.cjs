const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),rev='forest-square-open-installed-20261112',out=path.join(root,'reports',rev);
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const map=read('assets/resources/data/maps/square-forest.json'),reg=read(`art-source/maps/${rev}/registration.json`);
const base='http://127.0.0.1:9400',results=[];
const groups=[['chrome',1280,900,false],['chrome',390,844,true],['msedge',320,568,true]];
let phase='',currentPage;
(async()=>{
 for(const [channel,width,height,touch] of groups){
  const label=`${channel}-${width}`,browser=await chromium.launch({channel,headless:true});
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:touch,isMobile:touch});
  const page=await ctx.newPage();currentPage=page;const errors=[],warnings=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});
  const step=p=>{phase=p;console.log(label,p)};
  const ready=async id=>{await page.waitForFunction(id=>window.__project?.game?.map?.id===id&&window.__demo?.game?.sharedMapScene&&document.getElementById('project-map-selection'),id,{timeout:180000});await page.waitForTimeout(500)};
  const pause=async value=>page.evaluate(value=>{const g=__project.game;g.pauseController.set('square-map-qa',value);g.updateWorld(10)},value);
  const click=async locator=>touch?locator.tap():locator.click();
  try{
   step('load');await page.goto(`${base}/?map=squareForest&test=1&rev=${rev}`,{waitUntil:'load',timeout:180000});await ready('squareForest');await pause(true);
   const initial=await page.evaluate(()=>{
    const g=__project.game,b=g.battle;g.updateWorld(10);
    const props=g.objects.children.filter(n=>n.sharedMapAssetId);
    const canvas=document.querySelector('canvas');let gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
    return {map:g.map,mode:g.mapDefinition.mode,props:props.length,floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,
      enemies:b.enemyCount,units:b.units.length,storage:JSON.stringify({...localStorage}),density:g.actorDisplayScale(),
      renderer:gl?String(gl.getParameter(gl.VERSION)):'engine context not exposed'};
   });
   assert.deepEqual(initial.map,map);assert.equal(initial.mode,'safe');assert.equal(initial.props,747);assert.equal(initial.floors,16);
   assert.equal(initial.enemies,0);assert.equal(initial.units,1);assert.equal(initial.density,768/3250);
   await page.screenshot({path:path.join(out,`${label}-entry.png`)});
   step('regions-and-collision');
   for(const z of reg.landmarks){
    const ok=await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10);return g.battle.canOccupy(p.x,p.y,.65)},z.world);
    assert.ok(ok,z.name);
    if(width===390&&['central-crossroads','northwest-lakeshore','southeast-lakeshore','north-clearing','southwest-path','east-clearing'].includes(z.name)){
     await page.waitForTimeout(80);await page.screenshot({path:path.join(out,`${label}-${z.name}.png`)});
    }
   }
   assert.ok(await page.evaluate(points=>points.every(p=>!__project.game.battle.canOccupy(p.x,p.y,0)),reg.footprints.map(f=>f.world)));
   assert.ok(await page.evaluate(()=>[[-18.3,17.7],[18.4,-17.5],[-32,0],[32,0],[0,-32],[0,32]].every(([x,y])=>!__project.game.battle.canOccupy(x,y,.65))));
   step('tree-depth');
   const depth=await page.evaluate(()=>{
    const g=__project.game,b=g.battle,d=g.map.scene,s=d.displayScale,P=1280/26;
    for(const p of d.props.filter(p=>p.role==='interior-grove-tree')){
     const x=(p.x-2048)/64,y=(2048-p.depth)/64;
     for(const dx of [0,.35,-.35,.6,-.6]){
      const back={x:x+dx,y:y+1.3},front={x:x+dx,y:y-1.3};
      if(!b.canOccupy(back.x,back.y,.65)||!b.canOccupy(front.x,front.y,.65))continue;
      const tree=g.objects.children.find(n=>n.sharedMapAssetId===p.assetId&&Math.abs(n.position.x-(p.x-2048)*s)<.01&&Math.abs(n.position.y-(2048-p.y)*s)<.01);
      if(!tree)continue;const hero=g.actors.get(0).root;
      Object.assign(b.hero,back);g.updateWorld(10);const behind=hero.getSiblingIndex()<tree.getSiblingIndex();
      Object.assign(b.hero,front);g.updateWorld(10);const inFront=hero.getSiblingIndex()>tree.getSiblingIndex();
      return {behind,inFront,back,front,treeFoot:{x,y}};
     }
    }
    throw Error('No two-sided tree contact found');
   });
   assert.ok(depth.behind&&depth.inFront,JSON.stringify(depth));
   if(width===390)for(const [name,p] of [['tree-back',depth.back],['tree-front',depth.front]]){
    await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10)},p);
    await page.waitForTimeout(100);await page.screenshot({path:path.join(out,`${label}-${name}.png`)});
   }
   step('native-input');
   const start=await page.evaluate(()=>{
    const g=__project.game,b=g.battle;
    for(const p of [g.map.heroSpawn,{x:0,y:0},{x:0,y:3}]){
     if([0,.25,.5,.75,1,1.5,2].every(t=>b.canOccupy(p.x+t,p.y,.65))){Object.assign(b.hero,p);b.setInput(0,0);g.updateWorld(10);return p}
    }
    throw Error('No clear input lane');
   });
   await pause(false);
   if(touch){
    const box=await page.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(page);
    const p={x:box.x+box.width*.30,y:box.y+box.height*.64};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...p}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:p.x+65,y:p.y}]});
    await page.waitForTimeout(650);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{await page.keyboard.down('d');await page.waitForTimeout(650);await page.keyboard.up('d')}
   await pause(true);const moved=await page.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y}));
   assert.ok(moved.x>start.x+.10,JSON.stringify({start,moved}));
   step('reload-ui-and-storage');
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   await page.evaluate(()=>{const g=__project.game;g.restart();g.updateWorld(10)});
   assert.deepEqual(await page.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y})),map.heroSpawn);
   await pause(false);await click(page.getByRole('button',{name:'调试',exact:true}));
   assert.ok(await page.getByLabel('怪物阵容',{exact:true}).isDisabled());
   assert.ok(await page.getByRole('button',{name:'应用数量并重开',exact:true}).isDisabled());
   await click(page.getByRole('button',{name:'调试',exact:true}));
   await click(page.locator('#project-map-selection button'));assert.equal(await page.locator('#project-map-dialog a[data-map-id="squareForest"]').count(),1);
   assert.equal(await page.locator('#project-map-dialog a').count(),10);
   const time=await page.evaluate(()=>__project.game.battle.time);await page.waitForTimeout(160);assert.equal(await page.evaluate(()=>__project.game.battle.time),time);
   await page.screenshot({path:path.join(out,`${label}-map-chooser.png`)});
   await click(page.locator('#project-map-dialog a[data-map-id="squareForest"]'));
   assert.ok(!await page.locator('#project-map-dialog').isVisible());
   await page.reload();await ready('squareForest');await pause(true);
   assert.deepEqual(await page.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y})),map.heroSpawn);
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.screenshot({path:path.join(out,`${label}-final.png`)});
   step('town-and-return');await pause(false);
   await click(page.locator('#project-map-selection button'));
   await click(page.locator('#project-map-dialog a[data-map-id="mengzhong"]'));await ready('mengzhong');
   assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);
   await click(page.locator('#project-map-selection button'));
   await click(page.locator('#project-map-dialog a[data-map-id="squareForest"]'));await ready('squareForest');await pause(true);
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   assert.equal(errors.length,0,JSON.stringify(errors));
   results.push({label,viewport:{width,height},simulatedTouch:touch,props:initial.props,floors:initial.floors,renderer:initial.renderer,
    checkedRegions:reg.landmarks.length,depth,movement:{start,moved},noMonsters:true,storageUnchanged:true,reload:true,mapChooser:true,townReturn:true,errors,warnings});
   fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:false,results},null,2));
   console.log('PASS',label);await ctx.close();
  }catch(e){
   fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({phase,label,error:String(e),errors,warnings},null,2));
   try{await page.screenshot({path:path.join(out,'browser-failure.png')})}catch{}
   throw e;
  }finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
