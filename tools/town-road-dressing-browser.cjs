const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='town-road-ground-dressing-20261115',out=path.join(root,'reports',rev),output=path.resolve(root,'../outputs',rev);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),base=process.env.TOWN_QA_URL||read(path.join(output,'server-address.json')).base;
const map=read(path.join(output,'map.json')),nav=read(path.join(out,'navigation.json')),results=[];
const storage=p=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
const draw=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
let browser;
(async()=>{browser=await chromium.launch({channel:'chrome',headless:true});try{
 if(!process.env.TOWN_PRIMARY_ONLY){
  const c=await browser.newContext({viewport:{width:1280,height:900}}),p=await c.newPage();
  await p.goto(pathToFileURL(path.join(output,'scene-preview/preview.html')).href);await p.waitForFunction(()=>window.__scene?.ready);
  const snapshot=await p.evaluate(()=>({...__scene.snapshot(),routes:__scene.traverseAll()}));assert(snapshot.routes.ok);assert(snapshot.routes.results.every(r=>r.ok));
  fs.writeFileSync(path.join(output,'scene-preview/scene-snapshot-chrome.json'),JSON.stringify(snapshot,null,2));await p.screenshot({path:path.join(output,'scene-preview/preview-chrome.png')});await c.close();console.log('PASS portable walker '+snapshot.routes.results.length+' routes');
 }
 for(const[width,height]of(process.env.TOWN_PRIMARY_ONLY?[[390,844],[1280,900]]:[[1280,900],[390,844],[320,568]])){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<720}),p=await ctx.newPage(),errors=[],warnings=[];let phase='initialization';
  p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await ctx.addInitScript(()=>localStorage.setItem('town-decoration-qa-sentinel','preserved'));
  const ready=()=>p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});
  const pause=value=>p.evaluate(value=>{const g=__project.game;g.pauseController.set('town-decoration-qa',value);g.updateWorld(10)},value);
  try{
   await p.goto(base+'?map=mengzhong'+(process.env.TOWN_PRIMARY_ONLY?'':'&test=1')+'&rev='+rev);await ready();await pause(true);await draw(p);const saved=await storage(p);
   const state=await p.evaluate(()=>{const g=__project.game;return{revision:g.map.revision,id:g.map.id,world:[g.map.width,g.map.height],props:g.map.scene.props.length,displayScale:g.map.scene.displayScale,actorScale:g.actorDisplayScale(),npcCount:g.npcDialogue.targets.length,frameCounts:g.sharedMapScene.animationSnapshot().map(s=>g.map.scene.assets[s.assetId].animation.frames.length),enemies:g.battle.enemyCount}});
   assert.equal(state.revision,rev);assert.equal(state.props,242);assert.equal(state.npcCount,7);assert(state.frameCounts.every(n=>n<=6));assert.equal(state.enemies,0);assert.deepEqual(state.world,[96,96]);assert.equal(state.displayScale,10/13);assert.equal(state.actorScale,768/3250);
   await p.screenshot({path:path.join(out,`${process.env.TOWN_PRIMARY_ONLY?'primary-':''}${width}-entry.png`)});
   phase='all actual native prop geometry';
   const geometry=await p.evaluate(()=>{const g=__project.game,d=g.map.scene,s=d.displayScale,nodes=[...g.objects.children,...g.ground.children].filter(n=>n.sharedMapAssetId),errors=[];let decorations=0;
    for(const q of d.props){const a=d.assets[q.assetId],x=(q.x-3072)*s,y=(3072-q.y)*s,n=nodes.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-x)<.01&&Math.abs(n.position.y-y)<.01);if(!n){errors.push('missing '+(q.decorationId||q.assetId));continue}const ui=n.getComponent('cc.UITransform'),sp=n.getComponent('cc.Sprite'),frame=sp.spriteFrame;
     if(Math.abs(ui.width-(q.width??a.width*q.scale)*s)>.01||Math.abs(ui.height-(q.height??a.height*q.scale)*s)>.01)errors.push('size '+q.assetId);
     if(!frame||frame.originalSize.width!==a.width||frame.originalSize.height!==a.height)errors.push('original texture size '+q.assetId);
     if(q.decorationId){decorations++;if(Math.abs(ui.width/ui.height-a.width/a.height)>1e-6)errors.push('aspect '+q.decorationId);if(sp.trim)errors.push('trim '+q.decorationId);if(Math.abs(n.angle)>.001)errors.push('rotation '+q.decorationId)}
    }return{props:d.props.length,nodes:nodes.length,decorations,errors}});assert.deepEqual(geometry.errors,[]);assert.equal(geometry.decorations,148);assert.equal(geometry.nodes,242);
   phase='normal scene views';let visits=0;
   const routes=['strengthen','tailor','jeweller','membership','recycle','noticeboard-front','decor-002-approach','decor-011-approach','decor-014-approach','decor-019-approach','decor-020-approach','south-pond-east'];
   for(const name of routes){const point=nav.routes.find(r=>r.name===name).approach;assert(await p.evaluate(point=>{const g=__project.game,b=g.battle;if(!b.canOccupy(point.x,point.y,b.hero.radius))return false;Object.assign(b.hero,point);b.setInput(0,0);g.updateWorld(10);return true},point));await draw(p);visits++;
    if(width===390||['decor-002-approach','decor-011-approach'].includes(name))await p.screenshot({path:path.join(out,`${process.env.TOWN_PRIMARY_ONLY?'primary-':''}${width}-${name}.png`)});
   }
   phase='all trunk and rock collision';
   const collision=await p.evaluate(()=>{const g=__project.game,b=g.battle,solids=g.map.landscape.blockers.filter(c=>c.id.startsWith('decor-'));return{solids:solids.length,errors:solids.filter(c=>b.canOccupy((c.center[0]-3072)/64,(3072-c.center[1])/64,0)).map(c=>c.id)}});assert.equal(collision.solids,37);assert.deepEqual(collision.errors,[]);
   phase='native depth sorting';
   const depth=await p.evaluate(()=>{const g=__project.game,b=g.battle,s=g.map.scene.displayScale,hero=g.actors.get(0).root;
    for(const q of g.map.scene.props.filter(q=>q.decorationId&&q.role==='tree')){
     const x=(q.x-3072)/64,y=(3072-q.depth)/64;
     for(const dx of [0,.5,-.5,1,-1])for(const dy of [1.2,1.6,2,2.5]){const back={x:x+dx,y:y+dy},front={x:x+dx,y:y-dy};if(!b.canOccupy(back.x,back.y,b.hero.radius)||!b.canOccupy(front.x,front.y,b.hero.radius))continue;
      const n=g.objects.children.find(n=>n.sharedMapAssetId===q.assetId&&Math.abs(n.position.x-(q.x-3072)*s)<.01&&Math.abs(n.position.y-(3072-q.y)*s)<.01);Object.assign(b.hero,back);g.updateWorld(10);const behind=hero.getSiblingIndex()<n.getSiblingIndex();Object.assign(b.hero,front);g.updateWorld(10);return{id:q.decorationId,back,front,behind,inFront:hero.getSiblingIndex()>n.getSiblingIndex()};}
    }throw Error('No legal front/back tree lane');});assert(depth.behind&&depth.inFront);
   if(width===390)for(const[label,point]of[['tree-behind',depth.back],['tree-front',depth.front]]){await p.evaluate(point=>{Object.assign(__project.game.battle.hero,point);__project.game.updateWorld(10)},point);await draw(p);await p.screenshot({path:path.join(out,`${process.env.TOWN_PRIMARY_ONLY?'primary-':''}${width}-${label}.png`)})}
   phase='keyboard or simulated touch movement';
   const spawn=map.heroSpawn;await p.evaluate(point=>{const g=__project.game;Object.assign(g.battle.hero,point);g.battle.setInput(0,0);g.updateWorld(10)},spawn);await pause(false);
   if(width<720){const box=await p.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(p),point={x:box.x+box.width*.3,y:box.y+box.height*.64};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...point}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:point.x+65,y:point.y}]});await p.waitForTimeout(400);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
   else{await p.keyboard.down('d');await p.waitForTimeout(400);await p.keyboard.up('d')}
   await pause(true);const moved=await p.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y}));assert(moved.x>spawn.x+.1);assert.equal(await storage(p),saved);
   phase='pause, refresh and all storage';const frozen=await p.evaluate(()=>({time:__project.game.battle.time,animation:__project.game.sharedMapScene.animationSnapshot()}));await p.waitForTimeout(120);assert.deepEqual(await p.evaluate(()=>({time:__project.game.battle.time,animation:__project.game.sharedMapScene.animationSnapshot()})),frozen);
   await p.reload();await ready();await pause(true);assert.equal(await storage(p),saved);assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);
   phase='field return';await pause(false);await p.goto(base+'?map=centipedeCave'+(process.env.TOWN_PRIMARY_ONLY?'':'&test=1'));await ready();await p.evaluate(()=>__project.game.returnToMengzhong());await ready();assert.equal(await p.evaluate(()=>__project.game.map.revision),rev);assert.equal(await storage(p),saved);
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,state,geometry,collision,visits,depth,keyboardOrSimulatedTouch:true,pauseRefreshAllStorageAndFieldReturn:true,errors,warnings,passed:true});console.log('PASS town '+width+'x'+height+' native geometry, 12 areas, trunk bases, depth, movement, storage and return');
  }catch(e){await p.screenshot({path:path.join(out,`${width}-failure.png`)}).catch(()=>{});results.push({width,height,phase,errors,warnings,error:e.stack,passed:false});throw e}finally{await ctx.close()}
 }
}finally{fs.writeFileSync(path.join(out,process.env.TOWN_PRIMARY_ONLY?'primary-browser.json':'browser.json'),JSON.stringify({base,results,passed:results.length>0&&results.every(r=>r.passed)},null,2));await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
