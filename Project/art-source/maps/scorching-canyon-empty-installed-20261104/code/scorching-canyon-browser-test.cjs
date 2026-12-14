const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),rev='scorching-canyon-empty-installed-20261104',out=path.join(root,'reports',rev),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')),expected=read('assets/resources/data/maps/scorching-canyon.json'),forest=read('assets/resources/data/maps/novice-camp.json'),cave=read('assets/resources/data/maps/centipede-cave.json'),desert=read('assets/resources/data/maps/lost-desert.json'),reg=read(`art-source/maps/${rev}/demo-registration.json`),catalog=read('assets/resources/data/map-catalog.json');
const otherUUIDs=[...forest.scene.floorChunks,...Object.values(forest.scene.assets),...cave.scene.floorChunks,...Object.values(cave.scene.assets),...desert.scene.floorChunks,...Object.values(desert.scene.assets)].map(a=>read('assets/resources/'+a.texture+'.png.meta').uuid);
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge'])for(const mobile of [false,true]){
  const browser=await chromium.launch({channel,headless:true});
  try{
   const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile}),page=await ctx.newPage(),errors=[];let requests=[];
   const phase=name=>{console.log('PHASE',channel,mobile?'390':'desktop',name);fs.writeFileSync(path.join(out,'browser-phase.txt'),channel+' '+mobile+' '+name)};
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});page.on('request',r=>requests.push(r.url()));
   const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
   const click=l=>mobile?l.tap():l.click(),shot=n=>page.screenshot({path:path.join(out,`${channel}-${mobile?'390':'desktop'}-${n}.png`)});
   const preferences=()=>page.evaluate(()=>{const s=__project;return {equipment:JSON.parse(localStorage.getItem('project.equipment')),enabled:{...s.settings.enabled},weapon:s.store.get('weapon').id,bloodstone:s.store.get('bloodstone').id}});
   const choose=async id=>{await click(page.locator('#project-map-selection button'));await click(page.locator(`#project-map-dialog a[data-map-id="${id}"]`));await ready();assert.equal(await page.evaluate(()=>__project.game.map.id),id)};
   await ctx.addInitScript(()=>{localStorage.setItem('project.monster','redSnake');localStorage.setItem('project.catalogTab','monster')});
   phase('direct-link');await page.goto(base+'?map=scorchingCanyon&monster=evilCentipede&spawn=all&test=1');await ready();
   const otherMapRequests=requests.filter(u=>u.includes('/native/')&&otherUUIDs.some(id=>u.includes(id)));assert.deepEqual(otherMapRequests,[]);
   const info=await page.evaluate(()=>{const g=__project.game;__project.pause.set('canyon-qa',true);return {map:g.map,mode:g.mapDefinition.mode,monsterId:g.monsterId,enemies:g.battle.enemyCount,units:g.battle.units.length,density:g.actorDisplayScale(),props:g.objects.children.filter(n=>n.sharedMapAssetId).length,grounds:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length}});
   assert.deepEqual(info.map,expected);assert.equal(info.mode,'safe');assert.equal(info.monsterId,'mixed');assert.equal(info.enemies,0);assert.equal(info.units,1);assert.equal(info.props,4209);assert.equal(info.grounds,237);assert.equal(info.density,768/3250);delete info.map;
   phase('regions');for(const z of reg.landmarks){assert.ok(await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10);return g.battle.canOccupy(p.x,p.y,.65)},z.world),z.name);await page.waitForTimeout(65);await shot(z.name)}
   const depth=await page.evaluate(()=>{const g=__project.game,s=g.map.scene,nodes=g.objects.children;return {matched:s.props.filter(p=>nodes.some(n=>n.sharedMapAssetId===p.assetId&&Math.abs(n.position.x-(p.x-s.sourceWidth/2)*s.displayScale)<.001&&Math.abs(n.position.y-(s.sourceHeight/2-p.y)*s.displayScale)<.001&&Math.abs(n.depth-(s.sourceHeight/2-p.depth)*s.displayScale)<.001)).length,sorted:nodes.every((n,i)=>i===0||(nodes[i-1].depth||0)>=(n.depth||0))}});
   assert.equal(depth.matched,4209);assert.ok(depth.sorted);
   phase('edges');for(const [i,p] of reg.edgeViewpoints.entries()){
    await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10)},p);await page.waitForTimeout(65);await shot('edge-'+i);
   }
   phase('empty-stability');const stable=await page.evaluate(()=>{
    const g=__project.game;g.restart();const b=g.battle,hp=b.hero.hp;
    for(let i=0;i<2400;i++)b.step();g.consumeEvents();g.updateWorld(.05);
    return {time:b.time,hp:b.hero.hp,initialHp:hp,enemies:b.enemyCount,units:b.units.length,result:b.result,kills:b.kills,drops:g.equipmentDrops.active.length};
   });
   assert.equal(stable.time,120000);assert.equal(stable.hp,stable.initialHp);assert.equal(stable.enemies,0);assert.equal(stable.units,1);assert.equal(stable.result,'playing');assert.equal(stable.kills,0);assert.equal(stable.drops,0);
   phase('input');const clear=await page.evaluate(zones=>{
    const g=__project.game;g.restart();
    for(const z of zones)for(let dy=-2;dy<=2;dy+=.5)for(let dx=-2;dx<=2;dx+=.5){const p={x:z.world.x+dx,y:z.world.y+dy};if([0,.5,1,1.5,2,2.5,3,3.5].every(t=>g.battle.canOccupy(p.x+t,p.y,.65))){Object.assign(g.battle.hero,p);g.updateWorld(10);return p}}
    throw Error('No clear movement position');
   },reg.landmarks);
   await page.evaluate(()=>__project.pause.set('canyon-qa',false));await page.keyboard.down('d');await page.waitForTimeout(300);await page.keyboard.up('d');
   const movement=await page.evaluate(()=>__project.game.battle.hero.x);assert.ok(movement>clear.x+.1);
   let touch=false;if(mobile){
    const box=await page.locator('canvas').boundingBox(),cdp=await ctx.newCDPSession(page),before=await page.evaluate(()=>{const h=__project.game.battle.hero;return {x:h.x,y:h.y}}),start={x:box.x+box.width*.3,y:box.y+box.height*.6};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,...start}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:start.x+45,y:start.y}]});await page.waitForTimeout(300);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.ok(await page.evaluate(p=>Math.hypot(__project.game.battle.hero.x-p.x,__project.game.battle.hero.y-p.y)>.01,before));touch=true;
   }
   phase('debug-isolation');await page.evaluate(()=>__project.game.restart());await click(page.getByRole('button',{name:'调试',exact:true}));
   assert.ok(await page.getByLabel('怪物阵容',{exact:true}).isDisabled());assert.ok(await page.getByLabel('鸡数量',{exact:true}).isDisabled());assert.ok(await page.getByRole('button',{name:'应用数量并重开',exact:true}).isDisabled());
   const blocked=await page.evaluate(async()=>{const g=__project.game;return {changed:await g.setMonster('redSnake'),enemies:g.battle.enemyCount}});assert.equal(blocked.changed,false);assert.equal(blocked.enemies,0);
   const weapon=await page.getByLabel('武器',{exact:true}).locator('option').last().getAttribute('value');await page.getByLabel('武器',{exact:true}).selectOption(weapon);
   await page.getByLabel('开天',{exact:true}).uncheck();await page.getByLabel('回血石外观',{exact:true}).selectOption({index:7});
   await click(page.getByRole('button',{name:'调试',exact:true}));const saved=await preferences();
   phase('chooser-pause');await click(page.locator('#project-map-selection button'));assert.equal(await page.locator('#project-map-dialog a').count(),catalog.maps.length);
   const time=await page.evaluate(()=>__project.game.battle.time);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>__project.game.battle.time),time);await shot('chooser');
   await click(page.getByRole('button',{name:'返回',exact:true}));await page.waitForTimeout(120);assert.ok(await page.evaluate(t=>__project.game.battle.time>t,time));
   phase('reload');await page.reload();await ready();assert.deepEqual(await preferences(),saved);assert.deepEqual(await page.evaluate(()=>__project.game.map),expected);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);
   // Map menu links intentionally preserve the URL captured on page load.
   // Start a normal URL before checking the other maps' default rosters.
   await page.goto(base+'?map=scorchingCanyon&test=1');await ready();
   phase('map-regressions');const regressions=[];
   for(const [id,d,count] of [['noviceCamp',forest,8],['centipedeCave',cave,5],['lostDesert',desert,0]]){
    await choose(id);assert.deepEqual(await page.evaluate(()=>__project.game.map),d);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),count);assert.deepEqual(await preferences(),saved);
    await choose('scorchingCanyon');assert.deepEqual(await page.evaluate(()=>__project.game.map),expected);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),0);assert.deepEqual(await preferences(),saved);regressions.push(id);
   }
   phase('final');await page.evaluate(()=>{__project.game.restart();__project.pause.set('canyon-qa',true);__project.game.updateWorld(10)});await shot('final-game');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
   results.push({channel,mobile,views:reg.landmarks.length,...info,depth,otherMapNativeRequests:0,stable,keyboardMovement:movement-clear.x,touch,monsterControlsDisabled:true,explicitAndSavedMonsterIgnored:true,settingsEquipmentRecoveryStonePersist:true,regressions,errors});
   fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:false,base,results},null,2));console.log('PASS',channel,mobile?'390':'desktop');await ctx.close();
  }finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,base,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
