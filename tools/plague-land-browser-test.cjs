const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),rev=JSON.parse(fs.readFileSync(path.join(root,'art-source/maps/plague-land-active.json'),'utf8')).revision,out=path.join(root,'reports',rev),base='http://127.0.0.1:9400';
const reg=JSON.parse(fs.readFileSync(path.join(root,'art-source/maps',rev,'demo-registration.json'),'utf8'));
const catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/map-catalog.json'),'utf8'));
const expected=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/maps/plague-land.json'),'utf8'));
reg.wallSamples=JSON.parse(fs.readFileSync(path.join(root,'art-source/maps',rev,'demo-placements.json'),'utf8')).filter(p=>p.assetId==='plague-346680323266507675').map(p=>({world:p.worldFoot}));
const groups=[['chrome',1280,900,false],['chrome',390,844,true],['msedge',1280,900,false],['msedge',390,844,true],['chrome',320,568,true]];
(async()=>{
 const results=[];
 for(const [channel,width,height,touch] of groups){
  const label=channel+'-'+width,browser=await chromium.launch({channel,headless:true});
  let phaseName='initialize',currentPage;const errors=[],warnings=[];
  try{
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),page=await ctx.newPage();currentPage=page;
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__demo&&window.__project,null,{timeout:90000});
   const phase=n=>{phaseName=n;console.log(label,n)};
   phase('load');await ctx.addInitScript(()=>localStorage.setItem('project.monster','redSnake'));await page.goto(base+'/?map=plagueLand&monster=evilCentipede&spawn=all&test=1&rev='+rev);await ready();
   const initial=await page.evaluate(()=>{const d=window.__demo;d.pause(true);return {id:d.game.map.id,revision:d.game.map.revision,enemies:d.battle.enemyCount,props:d.game.map.scene.props.length,floors:d.game.map.scene.floorChunks.length,storage:JSON.stringify({...localStorage}),hero:{x:d.battle.hero.x,y:d.battle.hero.y}}});
   assert.deepEqual(await page.evaluate(()=>{const c=__project.game.canvas.getComponent('cc.Canvas').cameraComponent.clearColor;return [c.r,c.g,c.b]}),[42,43,45]);assert.equal(initial.id,'plagueLand');assert.equal(initial.revision,'plague-approved-full-rebuild-20261105');assert.equal(initial.enemies,0);assert.deepEqual(await page.evaluate(()=>window.__project.game.map),expected);assert.equal(initial.props,reg.props);assert.equal(initial.floors,reg.groundChunks);
   phase('regions');const zones=[];
   for(const z of reg.landmarks){
    const ok=await page.evaluate(p=>{const d=window.__demo;Object.assign(d.battle.hero,p);d.game.updateWorld(10);return d.battle.canOccupy(p.x,p.y,.65)},z.world);assert.ok(ok,z.name);zones.push(z.name);
    if(channel==='chrome'&&width===1280){await page.waitForTimeout(65);await page.screenshot({path:path.join(out,label+'-'+z.name+'.png')})}
   }
   phase('safe-roster');const safe=await page.evaluate(async()=>({mode:__project.game.mapDefinition.mode,id:__project.game.monsterId,result:await __project.game.setMonster('redSnake'),count:__project.game.battle.enemyCount}));assert.deepEqual(safe,{mode:'safe',id:'mixed',result:false,count:0});
   phase('scene-contract');const scene=await page.evaluate(()=>{
    const g=window.__demo.game,d=g.map.scene,s=d.displayScale,nodes=[...g.ground.children,...g.objects.children],key=(a,x,y)=>a+'/'+x.toFixed(2)+'/'+y.toFixed(2),pool=new Map();
    for(const n of nodes)if(n.sharedMapAssetId){const k=key(n.sharedMapAssetId,n.position.x,n.position.y);if(!pool.has(k))pool.set(k,[]);pool.get(k).push(n)}
    let matched=0;for(const p of d.props){const n=pool.get(key(p.assetId,(p.x-d.sourceWidth/2)*s,(d.sourceHeight/2-p.y)*s))?.pop();if(n&&Math.abs(n.depth-(d.sourceHeight/2-p.depth)*s)<.002&&n.parent===(p.layer==='rear'?g.ground:g.objects))matched++}
    return {matched,sorted:g.objects.children.every((n,i,a)=>i===0||(a[i-1].depth||0)>=(n.depth||0)),floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length};
   });assert.equal(scene.matched,reg.props);assert.ok(scene.sorted);assert.equal(scene.floors,reg.groundChunks);
   const blocked=await page.evaluate(walls=>walls.every(p=>!window.__demo.battle.canOccupy(p.world[0],p.world[1],.65)),reg.wallSamples);assert.ok(blocked);
   if(reg.wallGrid)assert.ok(await page.evaluate(walls=>walls.every(p=>!window.__demo.battle.canOccupy(p.world[0],p.world[1],.65)),reg.wallGrid));
   phase('keyboard-or-touch');const p=await page.evaluate(zones=>{const b=__demo.battle;for(const z of zones)for(let dy=-2;dy<=2;dy+=.5)for(let dx=-2;dx<=2;dx+=.5){const p={x:z.world.x+dx,y:z.world.y+dy};if([0,.5,1,1.5,2,2.5,3,3.5].every(t=>b.canOccupy(p.x+t,p.y,.65)))return p}throw Error('No clear movement start')},reg.landmarks);
   await page.evaluate(p=>{const d=window.__demo;Object.assign(d.battle.hero,p);d.game.updateWorld(10);d.pause(false)},p);
   if(touch){const box=await page.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(page),start={x:box.x+box.width*.30,y:box.y+box.height*.60};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...start}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:start.x+38,y:start.y}]});await page.waitForTimeout(600);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
   else {await page.keyboard.down('d');await page.waitForTimeout(600);await page.keyboard.up('d')}
   const moved=await page.evaluate(()=>{const d=window.__demo;d.pause(true);return {x:d.battle.hero.x,y:d.battle.hero.y}});assert.ok(moved.x>p.x+.2,JSON.stringify({p,moved}));
   phase('clean-captures');if(channel==='chrome'&&width===390){
    await page.evaluate(()=>{window.__demo.game.hud.active=false;for(const id of ['project-map-selection','project-debug'])document.getElementById(id).style.display='none'});
    for(const name of ['entry','west-grove','west-pool','north-ruins','east-caves','south-east','south-bones']){
     const z=reg.landmarks.find(z=>z.name===name);await page.evaluate(p=>{const d=window.__demo;Object.assign(d.battle.hero,p);d.game.updateWorld(10)},z.world);await page.waitForTimeout(90);await page.locator('canvas').screenshot({path:path.join(out,'clean-'+name+'.png')});
    }
    await page.evaluate(()=>{window.__demo.game.hud.active=true;for(const id of ['project-map-selection','project-debug'])document.getElementById(id).style.display=''});
   }
   phase('empty-stability');const stable=await page.evaluate(()=>{const d=__demo;d.restart();d.pause(true);const b=d.battle,hp=b.hero.hp;for(let i=0;i<2400;i++)b.step();return {time:b.time,hp:b.hero.hp,initialHp:hp,enemies:b.enemyCount,result:b.result,kills:b.kills}});assert.equal(stable.time,120000);assert.equal(stable.hp,stable.initialHp);assert.equal(stable.enemies,0);assert.equal(stable.result,'playing');
   phase('restart-and-reload');await page.evaluate(()=>{window.__demo.restart();window.__demo.pause(true)});assert.deepEqual(await page.evaluate(()=>({x:window.__demo.battle.hero.x,y:window.__demo.battle.hero.y})),expected.heroSpawn);
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   await page.reload();await ready();assert.equal(await page.evaluate(()=>window.__demo.game.map.revision),'plague-approved-full-rebuild-20261105');assert.equal(await page.evaluate(()=>window.__demo.battle.enemyCount),0);await page.screenshot({path:path.join(out,label+'-final.png')});
   phase('project-entry');await page.evaluate(()=>__demo.pause(false));
   await page.getByRole('button',{name:'调试',exact:true}).click();assert.ok(await page.getByLabel('怪物阵容',{exact:true}).isDisabled());assert.ok(await page.getByRole('button',{name:'应用数量并重开',exact:true}).isDisabled());await page.getByRole('button',{name:'调试',exact:true}).click();
   await page.locator('#project-map-selection button').click();assert.equal(await page.locator('#project-map-dialog a').count(),catalog.maps.length);
   const pausedTime=await page.evaluate(()=>__demo.battle.time);await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>__demo.battle.time),pausedTime);
   await page.locator('#project-map-dialog a[data-map-id="plagueLand"]').click();assert.ok(!await page.locator('#project-map-dialog').isVisible());
   await page.goto(base+'/?map=plagueLand&test=1&rev='+rev);await ready();
   const choose=async id=>{await page.locator('#project-map-selection button').click();await page.locator('#project-map-dialog a[data-map-id="'+id+'"]').click();await ready();assert.equal(await page.evaluate(()=>__project.game.map.id),id)};
   const expectedMaps=channel==='chrome'&&width===390?[['noviceCamp',8],['centipedeCave',5],['lostDesert',4],['scorchingCanyon',0],['mengzhong',0]]:[['mengzhong',0]];
   for(const [id,count] of expectedMaps){await choose(id);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),count);assert.deepEqual(await page.evaluate(()=>{const c=__project.game.canvas.getComponent('cc.Canvas').cameraComponent.clearColor;return [c.r,c.g,c.b]}),[78,104,43]);await choose('plagueLand');assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);}
   assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),initial.storage);
   await page.screenshot({path:path.join(out,label+'-project-final.png')});
   assert.equal(errors.length,0,JSON.stringify(errors));results.push({label,viewport:{width,height},simulatedTouch:touch,regions:zones,scene,blockedWallSamples:reg.wallSamples.length,safe,stable,movement:moved,storageUnchanged:true,restart:true,reload:true,projectMapEntry:true,monsterControlsDisabled:true,mapRegression:expectedMaps,errors,warnings});
   fs.writeFileSync(path.join(out,'browser-tests.json'),JSON.stringify({passed:false,results},null,2));await ctx.close();
  }catch(e){fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({label,phase:phaseName,error:String(e),errors,warnings},null,2));try{await currentPage?.screenshot({path:path.join(out,'browser-failure.png'),timeout:10000})}catch{}throw e}finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-tests.json'),JSON.stringify({passed:true,results,physicalPhoneTested:false},null,2));console.log('PASS browser groups',results.length);
})().catch(e=>{console.error(e);process.exit(1)});
