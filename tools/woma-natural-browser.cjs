const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='woma-forest-natural-integration-20261114',out=path.join(root,'reports',rev),base=process.env.WOMA_QA_URL||'http://127.0.0.1:9400/';
const buildRoot=process.env.WOMA_BUILD_ROOT||path.join(root,'build/web-desktop');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')),map=read('assets/resources/data/maps/woma-forest-temple.json'),reg=read(`art-source/maps/${rev}/registration.json`);
const storage=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
const results=[];
(async()=>{
 const native=path.join(buildRoot,'assets/resources/native'),files=[];
 function list(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())list(p);else files.push(p);}}list(native);
 const nativeByName=new Map(files.map(p=>[path.basename(p),p]));
 const hashes=[];
 for(const [rel,hash]of Object.entries(reg.runtimeTextures)){
  const meta=read(rel+'.meta'),ids=[meta.uuid,...Object.values(meta.subMetas).map(s=>s.uuid)];
  const file=ids.map(id=>nativeByName.get(id+'.png')).find(Boolean);assert.ok(file,rel);
  const response=await fetch(base+path.relative(buildRoot,file).replaceAll('\\','/'));assert.equal(response.status,200);
  assert.equal(crypto.createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'),hash);hashes.push(rel);
 }
 fs.writeFileSync(path.join(out,'http-validation.json'),JSON.stringify({passed:true,base,pngs:hashes.length},null,2)+'\n');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [width,height,touch]of [[1280,900,false],[390,844,true],[320,568,true]]){
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await ctx.newPage(),errors=[],warnings=[];
   let phase='load';p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
   await ctx.addInitScript(()=>localStorage.setItem('zuma-replica-save-sentinel','preserved'));
   const ready=()=>p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:180000});
   const pause=v=>p.evaluate(v=>{const g=__project.game;g.pauseController.set('zuma-replica-qa',v);g.updateWorld(10);},v);
   try{
    await p.goto(base+`?map=womaForestTemple&test=1&rev=${rev}`);await ready();await pause(true);const saved=await storage(p);
    const state=await p.evaluate(()=>{const g=__project.game;return {id:g.map.id,name:g.map.name,revision:g.map.revision,width:g.map.width,height:g.map.height,
     props:g.objects.children.filter(n=>n.sharedMapAssetId).length,floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,
     enemies:g.battle.enemyCount,actorDisplayScale:g.actorDisplayScale()};});
    assert.equal(state.revision,rev);assert.equal(state.name,'沃玛寺庙');assert.equal(state.width,144);assert.equal(state.height,144);assert.equal(state.props,map.scene.props.filter(p=>p.layer!=='rear').length);assert.equal(state.floors,81);assert.equal(state.enemies,0);assert.equal(state.actorDisplayScale,768/3250);
    await p.screenshot({path:path.join(out,`${width}-entry.png`)});
    phase='placements and regions';
    const placements=await p.evaluate(()=>{const g=__project.game,d=g.map.scene,s=d.displayScale,nodes=[...g.objects.children,...g.ground.children].filter(n=>n.sharedMapAssetId),errors=[];
     for(const q of d.props){const n=nodes.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-(q.x-d.sourceWidth/2)*s)<.01&&Math.abs(n.position.y-(d.sourceHeight/2-q.y)*s)<.01),a=d.assets[q.assetId];if(!n){errors.push(q.assetId);continue;}
      const ui=n.getComponent('cc.UITransform');if(Math.abs(n.position.x-(q.x-d.sourceWidth/2)*s)>.01||Math.abs(n.position.y-(d.sourceHeight/2-q.y)*s)>.01||Math.abs(ui.width-a.width*q.scale*s)>.01||Math.abs(ui.height-a.height*q.scale*s)>.01)errors.push(q.assetId);}
     return {checked:d.props.length,errors};});assert.deepEqual(placements.errors,[]);
    for(const z of reg.landmarks){
     assert.equal(await p.evaluate(z=>{const g=__project.game,b=g.battle;if(!b.canOccupy(z.world.x,z.world.y,b.hero.radius))return false;Object.assign(b.hero,z.world);g.updateWorld(10);return true;},z),true,z.name);
     await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
     if(width===390&&['northeast-court','western-court','southeast-court','west-water-west','east-water-north','northwest-clearing','south-loop'].includes(z.name))await p.screenshot({path:path.join(out,`${width}-${z.name}.png`)});
    }
    phase='independent tree depth';
    const depth=await p.evaluate(()=>{const g=__project.game,b=g.battle,d=g.map.scene,ppu=d.sourceWidth/g.map.width;
     for(const q of d.props.filter(q=>q.role==='tree'&&q.x>d.sourceWidth*.15&&q.x<d.sourceWidth*.85&&q.y>d.sourceHeight*.15&&q.y<d.sourceHeight*.85)){
      const a=d.assets[q.assetId];if(a.height<22||a.width<15)continue;
      const x=(q.x-d.sourceWidth/2)/ppu,y=(d.sourceHeight/2-q.depth)/ppu;
      for(const dx of [0,.4,-.4,.8,-.8])for(const dy of [1.6,2.2,2.8,3.4]){
       const back={x:x+dx,y:y+dy},front={x:x+dx,y:y-dy};if(!b.canOccupy(back.x,back.y,b.hero.radius)||!b.canOccupy(front.x,front.y,b.hero.radius))continue;
       const tree=g.objects.children.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-(q.x-d.sourceWidth/2)*d.displayScale)<.01&&Math.abs(n.position.y-(d.sourceHeight/2-q.y)*d.displayScale)<.01),hero=g.actors.get(0).root;
       Object.assign(b.hero,back);g.updateWorld(10);const behind=hero.getSiblingIndex()<tree.getSiblingIndex();
       Object.assign(b.hero,front);g.updateWorld(10);const inFront=hero.getSiblingIndex()>tree.getSiblingIndex();
       return {tree:q.assetId,back,front,behind,inFront};
      }
     }throw Error('No two-sided tree spot');});assert.ok(depth.behind&&depth.inFront);
    if(width===390)for(const [name,point]of [['tree-back',depth.back],['tree-front',depth.front]]){
     await p.evaluate(point=>{const g=__project.game;Object.assign(g.battle.hero,point);g.updateWorld(10);},point);await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));await p.screenshot({path:path.join(out,`${width}-${name}.png`)});
    }
    phase='physical input';
    const start=await p.evaluate(()=>{const g=__project.game,b=g.battle;for(const point of [g.map.heroSpawn,{x:0,y:0},{x:-18,y:-18}]){
     if([0,.3,.6,.9,1.2,1.5,2].every(dx=>b.canOccupy(point.x+dx,point.y,b.hero.radius))){Object.assign(b.hero,point);b.setInput(0,0);g.updateWorld(10);return point;}}
     throw Error('No movement lane');});await pause(false);
    if(touch){const box=await p.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(p),point={x:box.x+box.width*.30,y:box.y+box.height*.64};
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...point}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:point.x+65,y:point.y}]});await p.waitForTimeout(650);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{await p.keyboard.down('d');await p.waitForTimeout(650);await p.keyboard.up('d');}
    await pause(true);const moved=await p.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y}));assert.ok(moved.x>start.x+.1);assert.equal(await storage(p),saved);
    phase='reload and town round-trip';await p.reload();await ready();await pause(true);assert.equal(await storage(p),saved);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);
    await pause(false);await p.locator('#project-map-selection button').click();const link=p.locator('#project-map-dialog a[data-map-id="womaForestTemple"]');await link.scrollIntoViewIfNeeded();assert.match(await link.innerText(),/沃玛寺庙/);await p.screenshot({path:path.join(out,`${width}-menu.png`)});await link.click();
    await p.evaluate(()=>__project.game.returnToMengzhong());await ready();assert.equal(await p.evaluate(()=>__project.game.map.id),'mengzhong');
    await p.locator('#project-map-selection button').click();await p.locator('#project-map-dialog a[data-map-id="womaForestTemple"]').click();await ready();await pause(true);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);assert.equal(await storage(p),saved);
    await p.screenshot({path:path.join(out,`${width}-final.png`)});assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
    results.push({width,height,simulatedTouch:touch,state,placements,regions:reg.landmarks.length,depth,movement:{start,moved},reload:true,townRoundTrip:true,allStoragePreserved:true,errors,warnings});console.log('PASS '+width);await ctx.close();
   }catch(e){fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({width,phase,error:e.stack,errors,warnings},null,2)+'\n');await p.screenshot({path:path.join(out,'browser-failure.png')});await ctx.close();throw e;}
  }
  const preview=read(`reports/${rev}/scene-preview-final-pass/scene-snapshot-chrome.json`);assert.ok(preview.routes.ok&&preview.routes.results.every(r=>r.ok));
  fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,contexts:'isolated headless Chrome, no user browser/save',results,previewRoutes:preview.routes.results},null,2)+'\n');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
