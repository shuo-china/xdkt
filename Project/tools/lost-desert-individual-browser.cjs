const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='lost-desert-individual-installed-20261114',out=path.join(root,'reports',rev),base=process.env.DESERT_QA_URL||'http://127.0.0.1:9597/';
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')),map=read('assets/resources/data/maps/lost-desert.json'),reg=read(`art-source/maps/${rev}/registration.json`),assets=read(`art-source/maps/${rev}/individual-assets.json`);
const storage=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];try{
 for(const [width,height,touch]of [[1280,900,false],[390,844,true],[320,568,true]]){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await ctx.newPage(),errors=[],warnings=[];let phase='load';
  const capture=p.screenshot.bind(p);p.screenshot=async opts=>{await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));return capture(opts);};
  p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
  await ctx.addInitScript(()=>localStorage.setItem('desert-hd-save-sentinel','preserved'));
  const ready=id=>p.waitForFunction(id=>window.__demoReady&&window.__project?.game?.map.id===id,id,{timeout:180000});
  const pause=v=>p.evaluate(v=>{const g=__project.game;g.pauseController.set('desert-hd-qa',v);g.updateWorld(10);},v);
  try{
   await p.goto(base+`?map=lostDesert&test=1&revision=${rev}`);await ready('lostDesert');await pause(true);const saved=await storage(p);
   const state=await p.evaluate(()=>{const g=__project.game;return {id:g.map.id,name:g.map.name,revision:g.map.revision,width:g.map.width,height:g.map.height,
    props:g.objects.children.filter(n=>n.sharedMapAssetId).length,floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,
    enemies:g.battle.enemyCount,actorDisplayScale:g.actorDisplayScale(),sceneDisplayScale:g.map.scene.displayScale,sourceWidth:g.map.scene.sourceWidth};});
   assert.equal(state.revision,rev);assert.equal(state.width,160);assert.equal(state.height,160);assert.equal(state.sourceWidth,10240);assert.equal(state.floors,100);
   assert.equal(state.props,map.scene.props.filter(p=>p.layer!=='rear').length);assert.equal(state.actorDisplayScale,768/3250);assert.equal(state.sceneDisplayScale,reg.displayScale);assert.equal(state.enemies,2);
   await p.screenshot({path:path.join(out,`${width}-entry.png`)});
   phase='independent placements and original world scale';
   const placement=await p.evaluate(assets=>{const g=__project.game,d=g.map.scene,s=d.displayScale,P=1280/26,nodes=[...g.objects.children,...g.ground.children].filter(n=>n.sharedMapAssetId),errors=[],scale=[];
    for(const q of d.props){const a=d.assets[q.assetId],n=nodes.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-(q.x-d.sourceWidth/2)*s)<.01&&Math.abs(n.position.y-(d.sourceHeight/2-q.y)*s)<.01);
     if(!n){errors.push(q.assetId);continue;}const ui=n.getComponent('cc.UITransform');
     if(Math.abs(ui.width-a.width*q.scale*s)>.01||Math.abs(ui.height-a.height*q.scale*s)>.01)errors.push(q.assetId+' dimensions');
     if(['pyramid','sphinx','hut','gate','column','obelisk'].includes(q.assetId)){
      const src=assets[q.assetId],actual=(src.alphaBox[3]-src.alphaBox[1])/a.height*ui.height/P,expected=src.actualWorld[1]*q.scale/src.scale;
      if(Math.abs(actual-expected)>.00001)errors.push(q.assetId+' visible scale');scale.push({id:q.assetId,heightWorld:actual,expected});}
    }
    const body=g.actors.get(0).body;return {checked:d.props.length,errors,scale,actorBodyScale:[body.scale.x,body.scale.y]};},assets);
   assert.deepEqual(placement.errors,[]);assert.ok(Math.abs(placement.actorBodyScale[0]-768/3250)<1e-7);
   phase='all regions';
   for(const z of reg.landmarks){assert.equal(await p.evaluate(z=>{const g=__project.game,b=g.battle;if(!b.canOccupy(z.world.x,z.world.y,b.hero.radius))return false;Object.assign(b.hero,z.world);g.updateWorld(10);return true;},z),true,z.name);
    if(width===390&&['pyramid-front','sphinx-front','west-camp-upper','southwest-oasis-south','obelisk-court','oasis-northwest'].includes(z.name))await p.screenshot({path:path.join(out,`${width}-${z.name}.png`)});
   }
   phase='tree depth';
   const depth=await p.evaluate(()=>{const g=__project.game,b=g.battle,d=g.map.scene,ppu=64;
    for(const q of d.props.filter(q=>q.role==='tree')){
     const x=(q.x-d.sourceWidth/2)/ppu,y=(d.sourceHeight/2-q.depth)/ppu;
     for(const dx of [0,.4,-.4,.8,-.8])for(const dy of [1.6,2.2,2.8,3.4]){
      const back={x:x+dx,y:y+dy},front={x:x+dx,y:y-dy};if(!b.canOccupy(back.x,back.y,b.hero.radius)||!b.canOccupy(front.x,front.y,b.hero.radius))continue;
      const tree=g.objects.children.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-(q.x-d.sourceWidth/2)*d.displayScale)<.01&&Math.abs(n.position.y-(d.sourceHeight/2-q.y)*d.displayScale)<.01),hero=g.actors.get(0).root;
      Object.assign(b.hero,back);g.updateWorld(10);const behind=hero.getSiblingIndex()<tree.getSiblingIndex();Object.assign(b.hero,front);g.updateWorld(10);const inFront=hero.getSiblingIndex()>tree.getSiblingIndex();return {tree:q.assetId,back,front,behind,inFront};
     }
    }throw Error('No two-sided tree spot');});assert.ok(depth.behind&&depth.inFront);
   if(width===390)for(const [name,point]of [['tree-back',depth.back],['tree-front',depth.front]]){await p.evaluate(point=>{const g=__project.game;Object.assign(g.battle.hero,point);g.updateWorld(10);},point);await p.screenshot({path:path.join(out,`${width}-${name}.png`)});}
   phase='water and gate';
   const collision=await p.evaluate(()=>{const b=__project.game.battle;return {water:[[31,43],[-43,-35]].map(([x,y])=>b.canOccupy(x,y,b.hero.radius)),border:[[-74,0],[74,0],[0,-74],[0,74]].map(([x,y])=>b.canOccupy(x,y,b.hero.radius))};});
   assert.deepEqual(collision.water,[false,false]);assert.ok(collision.border.every(v=>!v));
   phase='physical input';
   const start=await p.evaluate(()=>{const g=__project.game,b=g.battle;for(const point of [g.map.heroSpawn,{x:0,y:0},{x:-18,y:-18}]){
    if([0,.3,.6,.9,1.2,1.5,2].every(dx=>b.canOccupy(point.x+dx,point.y,b.hero.radius))){Object.assign(b.hero,point);b.setInput(0,0);g.updateWorld(10);return point;}}
    throw Error('No movement lane');});await pause(false);
   if(touch){const box=await p.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(p),point={x:box.x+box.width*.30,y:box.y+box.height*.64};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...point}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:point.x+65,y:point.y}]});await p.waitForTimeout(650);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{await p.keyboard.down('d');await p.waitForTimeout(650);await p.keyboard.up('d');}
   await pause(true);const moved=await p.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y,valid:__project.game.battle.canOccupy(__project.game.battle.hero.x,__project.game.battle.hero.y,__project.game.battle.hero.radius)}));assert.ok(moved.x>start.x+.1);assert.ok(moved.valid);assert.equal(await storage(p),saved);
   phase='reload and town round-trip';await p.reload();await ready('lostDesert');await pause(true);assert.equal(await storage(p),saved);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);
   await pause(false);await p.locator('#project-map-selection button').click();const link=p.locator('#project-map-dialog a[data-map-id="lostDesert"]');await link.scrollIntoViewIfNeeded();assert.match(await link.innerText(),/迷失沙漠/);await link.click();await ready('lostDesert');
   await p.evaluate(()=>__project.game.returnToMengzhong());await ready('mengzhong');
   await p.locator('#project-map-selection button').click();await p.locator('#project-map-dialog a[data-map-id="lostDesert"]').click();await ready('lostDesert');await pause(true);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);assert.equal(await storage(p),saved);
   await p.screenshot({path:path.join(out,`${width}-final.png`)});assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   results.push({width,height,simulatedTouch:touch,state,placement,regions:reg.landmarks.length,depth,collision,movement:{start,moved},reload:true,townRoundTrip:true,allStoragePreserved:true,errors,warnings});console.log('PASS '+width);await ctx.close();
  }catch(e){fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({width,phase,error:e.stack,errors,warnings},null,2)+'\n');await p.screenshot({path:path.join(out,'browser-failure.png')});await ctx.close();throw e;}
 }
 const preview=read(`reports/${rev}/scene-preview-final/scene-snapshot-chrome.json`);assert.ok(preview.routeCheck.ok);
 fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,base,contexts:'isolated headless Chrome, no user browser/save',results,previewRoutes:preview.routeCheck.results},null,2)+'\n');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
