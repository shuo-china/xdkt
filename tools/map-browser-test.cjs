const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/forest-only-sheep-20261103');
const expected=require('../assets/resources/data/maps/novice-camp.json');
const catalog=require('../assets/resources/data/map-catalog.json');
const landmarks=require('../art-source/maps/forest-only-sheep-20261103/landmarks.json');
const shores=[['northwest-corner',422,380],['west-corner',234,796],['southeast-inset',941,878],['northeast-inset',823,436],['upper-grass',596,475]];
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const mobile of [false,true]){
   const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile});
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project,null,{timeout:120000});
   const shot=name=>page.screenshot({path:path.join(out,`${channel}-${mobile?'390':'desktop'}-${name}.png`)});
   const click=locator=>mobile?locator.tap():locator.click();
   await ctx.addInitScript(()=>localStorage.setItem('project.monster','deer'));
   await page.goto('http://127.0.0.1:9400/?test=1');await ready();
   const info=await page.evaluate(()=>{const g=__project.game;g.pauseController.set('map-qa',true);return {map:g.map,props:g.objects.children.filter(n=>n.sharedMapAssetId).length,floors:g.ground.children.filter(n=>n.name.startsWith('MapFloor-')).length,density:g.actorDisplayScale(),count:g.battle.units.length}});
   assert.deepEqual(info.map,expected);assert.equal(info.props,3329);assert.equal(info.floors,256);assert.equal(info.count,9);assert.equal(info.density,768/3250);assert.equal(info.map.sheepSpawns.length,2);assert.equal(await page.evaluate(()=>__project.game.monsterId),'mixed');
   await page.evaluate(()=>{const g=__project.game;g.updateWorld(10);g.pauseController.set('map-qa',false)});await shot('entry');
   await click(page.locator('#project-map-selection button'));assert.equal(await page.locator('#project-map-dialog').isVisible(),true);
   const time=await page.evaluate(()=>__project.game.battle.time);await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>__project.game.battle.time),time);
   assert.equal(await page.locator('#project-map-dialog a').count(),catalog.maps.length);await shot('chooser');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await click(page.getByRole('button',{name:'返回',exact:true}));assert.equal(await page.evaluate(()=>__project.pause.active),false);
   const before=await page.evaluate(()=>__project.game.battle.hero.x);
   await page.keyboard.down('d');await page.waitForTimeout(250);await page.keyboard.up('d');assert.ok(await page.evaluate(x=>__project.game.battle.hero.x>x,before));
   if(mobile){
    const cdp=await ctx.newCDPSession(page),x=195,y=500;
    const p0=await page.evaluate(()=>{const h=__project.game.battle.hero;return {x:h.x,y:h.y}});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+65,y}]});await page.waitForTimeout(250);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.ok(await page.evaluate(p=>Math.hypot(__project.game.battle.hero.x-p.x,__project.game.battle.hero.y-p.y)>.01,p0));
   }
   await page.evaluate(()=>__project.pause.set('map-qa',true));
   for(const landmark of landmarks.filter(l=>['center','lower-passage','upper-clearing','south','east'].includes(l.name))){
    await page.evaluate(p=>{const g=__project.game;Object.assign(g.battle.hero,p);g.updateWorld(10)},landmark.world);await shot(landmark.name);
   }
   for(const [name,px,py] of shores){
    await page.evaluate(({px,py})=>{const g=__project.game,x=px/1254*192-96,y=96-py/1254*192;let target;
     for(let r=1;r<5&&!target;r+=.25)for(let a=0;a<Math.PI*2;a+=Math.PI/12){const p={x:x+Math.sin(a)*r,y:y-Math.cos(a)*r};if(g.battle.canOccupy(p.x,p.y,.65)){target=p;break}}
     if(!target)throw Error('No shore position');Object.assign(g.battle.hero,target);g.updateWorld(10);
    },{px,py});await shot(name);
   }
   const deaths=await page.evaluate(()=>{
    const g=__project.game,fx=g.equipmentDrops;g.restart();const b=g.battle,target=b.units.find(u=>u.kind==='sheep'),deaths=[];b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];
    for(let i=0;i<2400&&deaths.length<2;i++){
     const live=b.units[target.id];if(live.hp>0){live.hp=1;b.hero.target=live.id;b.hero.x=live.x-1;b.hero.y=live.y}else{b.hero.x=live.origin.x-4;b.hero.y=live.origin.y}
     b.step();const died=b.events.some(e=>e.type==='death'&&e.unit===target.id);g.consumeEvents();
     if(died){const drop=fx.active.at(-1);if(!drop)throw Error('Death did not produce a drop');deaths.push({id:target.id,time:b.time,item:drop.item.id})}
     fx.update(.05,false);
    }
    if(deaths.length!==2)throw Error('No sheep kill after respawn');
    for(let i=0;i<50;i++)fx.update(.05,false);if(!fx.pickups.length)throw Error('No collected drop');g.restart();return deaths;
   });assert.ok(deaths[1].time-deaths[0].time>=5000);
   await page.evaluate(()=>__project.pause.set('map-qa',false));
   await click(page.getByRole('button',{name:'调试',exact:true}));assert.equal(await page.getByLabel('鸡数量',{exact:true}).isDisabled(),true);
   await page.getByLabel('怪物阵容',{exact:true}).selectOption('sheep');await page.waitForFunction(()=>!__project.game.monsterPending&&__project.game.monsterId==='sheep');
   assert.deepEqual(await page.evaluate(()=>__project.game.map.sheepSpawns),[...expected.chickenSpawns,...expected.deerSpawns,...expected.redSnakeSpawns,...expected.sheepSpawns]);
   await page.getByLabel('怪物阵容',{exact:true}).selectOption('mixed');await page.waitForFunction(()=>!__project.game.monsterPending&&__project.game.monsterId==='mixed');
   await page.getByLabel('开天',{exact:true}).uncheck();const weapon=await page.getByLabel('武器',{exact:true}).locator('option').last().getAttribute('value');await page.getByLabel('武器',{exact:true}).selectOption(weapon);
   await click(page.getByRole('button',{name:'调试',exact:true}));
   for(const legacy of ['arena','mengzhong','unknown']){
    await page.goto('http://127.0.0.1:9400/?map='+legacy+'&test=1');await ready();
    assert.equal(await page.evaluate(()=>__project.game.map.id),'noviceCamp');
    assert.equal(new URL(page.url()).searchParams.get('map'),'noviceCamp');
    assert.equal(await page.evaluate(()=>__project.game.battle.units.length),9);
    assert.equal(await page.evaluate(()=>__project.store.get('weapon').id),weapon);
    assert.equal(await page.evaluate(()=>__project.settings.enabled.kaitian),false);
   }
   await page.reload();await ready();assert.equal(await page.evaluate(()=>__project.game.map.surfaceRevision),expected.surfaceRevision);
   assert.deepEqual(await page.evaluate(()=>__project.game.battle.units.slice(1).map(u=>u.kind).sort()),['chicken','chicken','deer','deer','redSnake','redSnake','sheep','sheep']);
   await page.evaluate(()=>{const g=__project.game;g.pauseController.set('map-qa',true);const p=g.baseMap.sheepSpawns[0];Object.assign(g.battle.hero,{x:p.x-2,y:p.y-2});g.updateWorld(10)});await shot('sheep');
   assert.deepEqual(errors,[]);const result={channel,mobile,views:13,forestStillDefault:true,registeredMaps:catalog.maps.map(m=>m.id),legacyLinksFallback:true,defaultAuthoredRoster:true,sheep:2,keyboard:true,touch:mobile,authoredSpawnsPreserved:true,settingsEquipmentPersist:true,deathRespawnDrops:deaths,errors};results.push(result);console.log('PASS',JSON.stringify(result));await ctx.close();
  }}finally{await browser.close()}
 }
 fs.writeFileSync(path.join(out,'browser-validation.json'),JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
