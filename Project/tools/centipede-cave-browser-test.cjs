const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),rev='centipede-cave-installed-20261104',out=path.join(root,'reports',rev),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8')),expected=read('assets/resources/data/maps/centipede-cave.json'),forest=read('assets/resources/data/maps/novice-camp.json'),reg=read(`art-source/maps/${rev}/demo-registration.json`),catalog=read('assets/resources/data/map-catalog.json');
const expectedKinds=['evilCentipede','flowerKissSpider','giantWorm','giantWorm','steelFangSpider'];
const forestUUIDs=[...forest.scene.floorChunks,...Object.values(forest.scene.assets)].map(a=>read('assets/resources/'+a.texture+'.png.meta').uuid);
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const mobile of [false,true]){
   const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await ctx.newPage(),errors=[];let requests=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});page.on('request',r=>requests.push(r.url()));
   const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
   const click=l=>mobile?l.tap():l.click();const shot=n=>page.screenshot({path:path.join(out,`${channel}-${mobile?'390':'desktop'}-${n}.png`)});
   const preferences=()=>page.evaluate(()=>{const s=__project;return {equipment:JSON.parse(localStorage.getItem('project.equipment')),enabled:{...s.settings.enabled},weapon:s.store.get('weapon').id,bloodstone:s.store.get('bloodstone').id}});
   const choose=async id=>{await click(page.locator('#project-map-selection button'));await click(page.locator(`#project-map-dialog a[data-map-id="${id}"]`));await ready();assert.equal(await page.evaluate(()=>__project.game.map.id),id)};
   await ctx.addInitScript(()=>localStorage.setItem('project.monster','deer'));
   await page.goto(base+'?test=1');await ready();assert.equal(await page.evaluate(()=>__project.game.map.id),'noviceCamp');assert.equal(await page.evaluate(()=>__project.game.battle.units.length),9);
   await click(page.getByRole('button',{name:'调试',exact:true}));
   const weapon=await page.getByLabel('武器',{exact:true}).locator('option').last().getAttribute('value');await page.getByLabel('武器',{exact:true}).selectOption(weapon);
   await page.getByLabel('开天',{exact:true}).uncheck();await page.getByLabel('回血石外观',{exact:true}).selectOption({index:7});
   await click(page.getByRole('button',{name:'调试',exact:true}));const saved=await preferences();
   await click(page.locator('#project-map-selection button'));assert.equal(await page.locator('#project-map-dialog a').count(),catalog.maps.length);
   const time=await page.evaluate(()=>__project.game.battle.time);await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>__project.game.battle.time),time);await shot('chooser');
   requests=[];await click(page.locator('#project-map-dialog a[data-map-id="centipedeCave"]'));await ready();
   assert.equal(await page.evaluate(()=>__project.game.monsterId),'mixed');assert.deepEqual(await preferences(),saved);
   const forestNativeRequests=requests.filter(u=>u.includes('/native/')&&forestUUIDs.some(id=>u.includes(id)));assert.deepEqual(forestNativeRequests,[]);
   const info=await page.evaluate(()=>{const g=__project.game;__project.pause.set('cave-qa',true);return {map:g.map,density:g.actorDisplayScale(),kinds:g.battle.units.slice(1).map(u=>u.kind).sort(),props:g.objects.children.filter(n=>n.sharedMapAssetId).length,grounds:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length}});
   assert.deepEqual(info.map,expected);assert.deepEqual(info.kinds,expectedKinds);assert.equal(info.props,1740);assert.equal(info.grounds,256);assert.equal(info.density,768/3250);delete info.map;
   for(const z of reg.landmarks){assert.ok(await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10);return g.battle.canOccupy(p.x,p.y,.65)},z.world),z.name);await page.waitForTimeout(65);await shot(z.name)}
   const depth=await page.evaluate(()=>{const g=__project.game,s=g.map.scene,nodes=g.objects.children;return {matched:s.props.filter(p=>nodes.some(n=>n.sharedMapAssetId===p.assetId&&Math.abs(n.position.x-(p.x-s.sourceWidth/2)*s.displayScale)<.001&&Math.abs(n.depth-(s.sourceHeight/2-p.depth)*s.displayScale)<.001)).length,sorted:nodes.every((n,i)=>i===0||(nodes[i-1].depth||0)>=(n.depth||0))}});assert.equal(depth.matched,1740);assert.ok(depth.sorted);
   await page.evaluate(()=>{const g=__project.game;g.restart();g.battle.units=g.battle.units.slice(0,1);__project.pause.set('cave-qa',false)});
   const before=await page.evaluate(()=>__project.game.battle.hero.x);
   await page.keyboard.down('d');await page.waitForTimeout(250);await page.keyboard.up('d');assert.ok(await page.evaluate(x=>__project.game.battle.hero.x>x,before));
   if(mobile){const cdp=await ctx.newCDPSession(page),p=await page.evaluate(()=>{const h=__project.game.battle.hero;return {x:h.x,y:h.y}});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:195,y:500}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:260,y:500}]});await page.waitForTimeout(250);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.ok(await page.evaluate(p=>Math.hypot(__project.game.battle.hero.x-p.x,__project.game.battle.hero.y-p.y)>.01,p))}
   await page.evaluate(()=>__project.game.restart());await click(page.getByRole('button',{name:'调试',exact:true}));assert.equal(await page.getByLabel('鸡数量',{exact:true}).isDisabled(),true);assert.equal(await page.getByRole('button',{name:'应用数量并重开',exact:true}).isDisabled(),true);
   const previewKinds=['evilCentipede','giantWorm','steelFangSpider','flowerKissSpider'];
   const positions=Object.entries(expected).filter(([k,v])=>k.endsWith('Spawns')&&Array.isArray(v)).flatMap(([,v])=>v);
   for(const kind of previewKinds){await page.getByLabel('怪物阵容',{exact:true}).selectOption(kind);await page.waitForFunction(kind=>!__project.game.monsterPending&&__project.game.monsterId===kind,kind);assert.deepEqual(await page.evaluate(kind=>__project.game.map[kind+'Spawns'],kind),positions);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),5)}
   await page.getByLabel('怪物阵容',{exact:true}).selectOption('mixed');await page.waitForFunction(()=>!__project.game.monsterPending&&__project.game.monsterId==='mixed');await click(page.getByRole('button',{name:'调试',exact:true}));
   await page.evaluate(()=>__project.pause.set('cave-qa',true));
   const combat=await page.evaluate(()=>{
    const g=__project.game,fx=g.equipmentDrops,results=[];
    for(const kind of ['steelFangSpider','evilCentipede','flowerKissSpider','giantWorm']){
     g.restart();const b=g.battle,id=b.units.find(u=>u.kind===kind).id,original=b.units[id],maxHp=original.maxHp,origin={...original.origin},deaths=[],spawns=[];
     for(let i=0;i<2000&&deaths.length<2&&b.result==='playing';i++){
      const u=b.units[id];if(u.hp>0){b.hero.x=u.x-1.2;b.hero.y=u.y;b.hero.target=id}else{b.hero.x=origin.x-4;b.hero.y=origin.y}b.setInput(0,0);b.step();
      const died=b.events.some(e=>e.type==='death'&&e.unit===id),born=b.events.some(e=>e.type==='spawn'&&e.unit===id);g.consumeEvents();
      if(died){const d=fx.active.at(-1);if(!d||d.root.parent.getSiblingIndex()<=g.objects.getSiblingIndex())throw Error('Actual death drop is missing or below monsters');const clip=g.actors.get(id).skeleton.getCurrent(0)?.animation?.name;if(clip!=='die')throw Error(JSON.stringify({error:'No death animation',kind,id,time:b.time,clip}));deaths.push({id,time:b.time,item:d.item.id,clip})}
      if(born){if(JSON.stringify(b.units[id].origin)!==JSON.stringify(origin))throw Error('Respawn changed origin');spawns.push(b.time)}
      fx.update(.05,false);
     }
     for(let i=0;i<50;i++)fx.update(.05,false);if(!fx.pickups.length)throw Error('No collected drop');results.push({kind,id,maxHp,origin,deaths,spawns,pickups:fx.pickups.length,remainingDrops:fx.active.length,heroHp:b.hero.hp});
    }
    g.restart();return results;
   });
   for(const c of combat){assert.equal(c.maxHp,150);assert.equal(c.deaths.length,2,JSON.stringify(c));assert.ok(c.deaths[1].time-c.deaths[0].time>=5000);assert.ok(c.spawns.length>0);assert.ok(c.pickups>=2);assert.equal(c.remainingDrops,0)}
   assert.equal(await page.evaluate(()=>__project.game.equipmentDrops.active.length),0);assert.deepEqual(await page.evaluate(()=>__project.game.battle.units.slice(1).map(u=>u.kind).sort()),expectedKinds);
   await page.reload();await ready();assert.deepEqual(await preferences(),saved);assert.deepEqual(await page.evaluate(()=>__project.game.map),expected);
   for(let i=0;i<2;i++){await choose('noviceCamp');assert.deepEqual(await page.evaluate(()=>__project.game.map),forest);assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),8);assert.deepEqual(await preferences(),saved);await choose('centipedeCave');assert.deepEqual(await page.evaluate(()=>__project.game.map),expected);assert.deepEqual(await preferences(),saved)}
   await click(page.getByRole('button',{name:'调试',exact:true}));await click(page.getByRole('link',{name:'进入新手森林',exact:true}));await ready();assert.equal(await page.evaluate(()=>__project.game.map.id),'noviceCamp');
   await choose('centipedeCave');await page.evaluate(()=>{__project.pause.set('cave-qa',true);__project.game.updateWorld(10)});await shot('final-game');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);
   results.push({channel,mobile,views:20,...info,depth,forestNativeRequests:0,keyboard:true,touch:mobile,authoredSpawnsPreserved:true,allFourPreviewRosters:true,combat,settingsEquipmentRecoveryStonePersist:true,roundTrips:2,debugMapLink:true,errors});
   fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:false,base,results},null,2));console.log('PASS',channel,mobile?'390':'desktop',combat.map(c=>({kind:c.kind,deaths:c.deaths.map(d=>d.time)})));await ctx.close();
  }}finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify({passed:true,base,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
