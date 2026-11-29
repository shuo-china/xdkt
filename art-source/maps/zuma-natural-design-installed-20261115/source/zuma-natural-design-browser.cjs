const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='zuma-natural-design-installed-20261115',out=path.join(root,'reports',rev),base=process.env.ZUMA_QA_URL||'http://127.0.0.1:9641/';
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')),map=read('assets/resources/data/maps/woma-temple.json'),reg=read(`art-source/maps/${rev}/registration.json`);
const storage=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
const results=[];
async function settledScreenshot(page,options){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));await page.screenshot(options);}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  // Supplement the stock preview's missing downloaded Chromium with installed Chrome.
  const pc=await browser.newContext({viewport:{width:1280,height:900}}),pp=await pc.newPage();
  await pp.goto(pathToFileURL(path.join(out,'scene-preview-final','preview.html')).href);await pp.waitForFunction(()=>window.__scene?.ready,null,{timeout:120000});
  const portable=await pp.evaluate(()=>{const routes=__scene.traverseAll();return {...__scene.snapshot(),routes};});
  assert.ok(portable.routes.ok&&portable.routes.results.every(r=>r.ok));
  fs.writeFileSync(path.join(out,'scene-preview-final','scene-snapshot-chrome.json'),JSON.stringify(portable,null,2)+'\n');
  await settledScreenshot(pp,{path:path.join(out,'scene-preview-final','preview-chrome.png')});await pc.close();
  for(const [width,height,touch]of [[1280,900,false],[390,844,true],[320,568,true]]){
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await ctx.newPage(),errors=[],warnings=[];
   let phase='load';p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
   await ctx.addInitScript(()=>localStorage.setItem('zuma-open-map-save-sentinel','preserved'));
   const ready=()=>p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:180000});
   const pause=v=>p.evaluate(v=>{const g=__project.game;g.pauseController.set('zuma-open-map-qa',v);g.updateWorld(10);},v);
   try{
    await p.goto(base+`?map=womaTemple&test=1&weapon=bahuang-283-width125-coaxial-20261028&outfit=war-god-male-r2-20261028&rev=${rev}`);await ready();await pause(true);const saved=await storage(p);
    const state=await p.evaluate(()=>{const g=__project.game;return {id:g.map.id,name:g.map.name,revision:g.map.revision,width:g.map.width,height:g.map.height,props:g.objects.children.filter(n=>n.sharedMapAssetId).length,rearProps:g.ground.children.filter(n=>n.sharedMapAssetId).length,floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,enemies:g.battle.enemyCount,actorDisplayScale:g.actorDisplayScale()};});
    assert.equal(state.revision,rev);assert.equal(state.name,'祖玛寺庙');assert.equal(state.width,256);assert.equal(state.height,256);assert.equal(state.props+state.rearProps,reg.propPlacements);assert.equal(state.floors,reg.floorChunks);assert.equal(state.enemies,1);assert.equal(state.actorDisplayScale,768/3250);
    await settledScreenshot(p,{path:path.join(out,`${width}-entry.png`)});
    phase='actual independent placement geometry';
    const placements=await p.evaluate(()=>{const g=__project.game,d=g.map.scene,s=d.displayScale,nodes=[...g.objects.children,...g.ground.children].filter(n=>n.sharedMapAssetId),errors=[];
     for(const q of d.props){const a=d.assets[q.assetId],x=(q.x-d.sourceWidth/2)*s,y=(d.sourceHeight/2-q.y)*s,n=nodes.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-x)<.01&&Math.abs(n.position.y-y)<.01);if(!n){errors.push(q.instanceId+' missing');continue;}
      const ui=n.getComponent('cc.UITransform');if(Math.abs(ui.width-(q.width??a.width*q.scale)*s)>.01||Math.abs(ui.height-(q.height??a.height*q.scale)*s)>.01)errors.push(q.instanceId+' size');}
     return {checked:d.props.length,errors};});assert.deepEqual(placements.errors,[]);
    phase='24 displayed regions and cleared openings';
    for(const z of reg.landmarks){
     assert.equal(await p.evaluate(z=>{const g=__project.game,b=g.battle;if(!b.canOccupy(z.world.x,z.world.y,b.hero.radius))return false;Object.assign(b.hero,z.world);g.updateWorld(10);return true;},z),true,z.name);
     if(width===390&&['southwest-cleared-entry','southwest-shrine-east','northwest-forest-gap','northeast-altar-front','great-statue-front','between-guardians','east-pool-west-bank','central-crossing','first-spur-north','second-spur-south','third-spur-south'].includes(z.name))await settledScreenshot(p,{path:path.join(out,`${width}-${z.name}.png`)});
    }
    phase='tree foreground/background depth';
    const depth=await p.evaluate(()=>{const g=__project.game,b=g.battle,d=g.map.scene,ppu=d.sourceWidth/g.map.width,s=d.displayScale;
     for(const q of d.props.filter(q=>q.role==='tree'&&q.x>d.sourceWidth*.1&&q.x<d.sourceWidth*.9&&q.y>d.sourceHeight*.1&&q.y<d.sourceHeight*.9)){
      const x=(q.x-d.sourceWidth/2)/ppu,y=(d.sourceHeight/2-q.depth)/ppu;
      for(const dx of [0,.6,-.6,1.2,-1.2])for(const dy of [1.6,2,2.5,3,3.5]){
       const back={x:x+dx,y:y+dy},front={x:x+dx,y:y-dy};if(!b.canOccupy(back.x,back.y,b.hero.radius)||!b.canOccupy(front.x,front.y,b.hero.radius))continue;
       const tree=g.objects.children.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-(q.x-d.sourceWidth/2)*s)<.01&&Math.abs(n.position.y-(d.sourceHeight/2-q.y)*s)<.01),hero=g.actors.get(0).root;
       Object.assign(b.hero,back);g.updateWorld(10);const behind=hero.getSiblingIndex()<tree.getSiblingIndex();Object.assign(b.hero,front);g.updateWorld(10);const inFront=hero.getSiblingIndex()>tree.getSiblingIndex();
       return {tree:q.instanceId,asset:q.assetId,back,front,behind,inFront};
      }
     }throw Error('No two-sided tree clearance');});assert.ok(depth.behind&&depth.inFront);
    if(width===390)for(const [name,point]of [['tree-back',depth.back],['tree-front',depth.front]]){await p.evaluate(point=>{const g=__project.game;Object.assign(g.battle.hero,point);g.updateWorld(10);},point);await settledScreenshot(p,{path:path.join(out,`${width}-${name}.png`)});}
    phase='native compiled walking through two new openings';
    const entrances=await p.evaluate(zones=>{const g=__project.game,b=g.battle,results=[];
     for(const z of zones){const start={x:z.world.x-.7,y:z.world.y},finish={x:z.world.x+.7,y:z.world.y};if(!b.canOccupy(start.x,start.y,b.hero.radius))throw Error(z.name+' start blocked');Object.assign(b.hero,start);
      let ticks=0;while(Math.hypot(b.hero.x-finish.x,b.hero.y-finish.y)>.07&&ticks++<40){b.move(b.hero,{x:finish.x-b.hero.x,y:finish.y-b.hero.y},30);if(!b.canOccupy(b.hero.x,b.hero.y,b.hero.radius))throw Error('body crossed collider');}
      if(Math.hypot(b.hero.x-finish.x,b.hero.y-finish.y)>.1)throw Error(z.name+' blocked compiled walk');g.updateWorld(10);results.push({name:z.name,ticks,passed:true});
     }return results;
    },reg.landmarks.filter(z=>['southwest-cleared-entry','northwest-forest-gap','between-guardians'].includes(z.name)));
    phase='keyboard or simulated touch';
    const start=await p.evaluate(point=>{const g=__project.game,b=g.battle;if(![0,.3,.6,.9,1.2,1.5,2].every(dx=>b.canOccupy(point.x+dx,point.y,b.hero.radius)))throw Error('No input lane');Object.assign(b.hero,point);b.setInput(0,0);g.updateWorld(10);return point;},reg.landmarks[0].world);await pause(false);
    if(touch){const box=await p.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(p),point={x:box.x+box.width*.3,y:box.y+box.height*.64};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...point}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:point.x+65,y:point.y}]});await p.waitForTimeout(650);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    else{await p.keyboard.down('d');await p.waitForTimeout(650);await p.keyboard.up('d');}
    await pause(true);const moved=await p.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y}));assert.ok(moved.x>start.x+.1);assert.equal(await storage(p),saved);
    phase='pause, reload, catalog and return';const frozen=await p.evaluate(()=>{const g=__project.game;return {time:g.battle.time,x:g.battle.hero.x,y:g.battle.hero.y};});await p.waitForTimeout(180);assert.deepEqual(await p.evaluate(()=>{const g=__project.game;return {time:g.battle.time,x:g.battle.hero.x,y:g.battle.hero.y};}),frozen);
    await p.reload();await ready();await pause(true);assert.equal(await storage(p),saved);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);
    await pause(false);await p.locator('#project-map-selection button').click();const link=p.locator('#project-map-dialog a[data-map-id="womaTemple"]');await link.scrollIntoViewIfNeeded();assert.match(await link.innerText(),/祖玛寺庙/);await link.click();await ready();
    await p.evaluate(()=>__project.game.returnToMengzhong());await ready();assert.equal(await p.evaluate(()=>__project.game.map.id),'mengzhong');
    await p.locator('#project-map-selection button').click();await p.locator('#project-map-dialog a[data-map-id="womaTemple"]').click();await ready();await pause(true);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);assert.equal(await storage(p),saved);
    await settledScreenshot(p,{path:path.join(out,`${width}-final.png`)});assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
    results.push({width,height,simulatedTouch:touch,state,placements,regions:reg.landmarks.length,depth,entrances,movement:{start,moved},pause:true,reload:true,townRoundTrip:true,allStoragePreserved:true,errors,warnings});console.log('PASS Chrome '+width);await ctx.close();
   }catch(e){fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({width,phase,error:e.stack,errors,warnings},null,2)+'\n');await settledScreenshot(p,{path:path.join(out,'browser-failure.png')});await ctx.close();throw e;}
  }
  // Actual Cocos GPU overview in an isolated review context; no game setting is persisted.
  const ctx=await browser.newContext({viewport:{width:2732,height:2732}}),p=await ctx.newPage();await p.goto(base+`?map=womaTemple&test=1&weapon=bahuang-283-width125-coaxial-20261028&outfit=war-god-male-r2-20261028&rev=${rev}`);await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:180000});
  await p.addStyleTag({content:'#project-debug,#project-map-selection,#project-attribute-trial-launcher{display:none!important}'});await p.waitForTimeout(300);
  const overview=await p.evaluate(()=>{const g=__project.game;g.pauseController.set('zuma-open-overview',true);g.hud.active=false;g.overlay.active=false;for(const a of g.actors.values())a.root.active=false;const camera=g.canvas.getComponent('cc.Canvas').cameraComponent,H=camera.orthoHeight*2,W=H*camera.camera.aspect,span=g.map.width*(1280/26),scale=Math.min(W,H)/span*.98;g.world.setScale(scale,scale,1);g.world.setPosition(0,0);return {scale,width:W,height:H,props:g.objects.children.filter(n=>n.sharedMapAssetId).length,reviewOnly:true};});
  await p.waitForTimeout(300);const box=await p.locator('canvas').boundingBox();await settledScreenshot(p,{path:path.join(out,'gpu-full-map.png'),clip:{x:box.x,y:box.y+(box.height-box.width)/2,width:box.width,height:box.width}});overview.nativeAspectPreserved=true;await ctx.close();
  fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,contexts:'isolated headless installed Chrome; no user browser or save touched',results,overview,portableRoutes:portable.routes},null,2)+'\n');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
