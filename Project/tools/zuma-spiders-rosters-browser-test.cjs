const {chromium}=require('playwright'),assert=require('assert/strict'),fs=require('fs'),path=require('path');
const rev='zuma-spiders-map-rosters-20261105',report=path.resolve(__dirname,'../reports',rev),results=[];
(async()=>{for(const [channel,width,height] of [['chrome',1280,900],['msedge',390,844]]){
 const browser=await chromium.launch({channel,headless:true}),errors=[],warnings=[];let phase='load';
 try{const page=await browser.newPage({viewport:{width,height}}),out={channel,width,height,maps:[],subjects:[]};
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.battle,null,{timeout:90000});
 for(const [map,kinds] of [['womaTemple',['steelFangSpider','flowerKissSpider']],['plagueLand',['zumaLeader']],['lostDesert',[]]]){
  phase=map+' load';console.log(channel,phase);await page.goto('http://127.0.0.1:9400/?test=1&map='+map+'&rev='+rev);await ready();
  const loaded=await page.evaluate(()=>{const g=__project.game;g.enabled=false;g.pauseController.set('roster-qa',true);return{map:g.map.id,kinds:g.battle.units.slice(1).map(u=>u.kind).sort(),mode:g.mapDefinition.mode,spawns:Object.fromEntries(Object.entries(g.baseMap).filter(([k,v])=>k.endsWith('Spawns')&&v.length))}});
  const expected=map==='womaTemple'?['steelFangSpider','flowerKissSpider','womaLeader','womaWarrior']:map==='plagueLand'?['zumaLeader','zumaGuardian','zumaStatue','niumoKing','bloodZombie']:['redBoar','blackBoar','whiteBoar','wolf','hookCat','orc'];assert.deepEqual(loaded.kinds,expected.sort());out.maps.push(loaded);
  if(map==='lostDesert'){
   // A remembered debug species must not repopulate the ordinary field roster.
   await page.evaluate(()=>localStorage.setItem('project.monster','blackMaggot'));await page.reload();await ready();assert.equal(await page.evaluate(()=>__project.game.battle.units.some(u=>u.kind==='blackMaggot')),false);continue;
  }
  for(const kind of kinds){
   phase=kind+' field and actions';const info=await page.evaluate(kind=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id);for(const a of g.actors.values())a.root.active=true;g.world.setScale(1,1,1);Object.assign(g.battle.hero,{x:u.x-3,y:u.y-3});g.updateWorld(10);for(const a of g.actors.values())a.skeleton.paused=true;return{kind,label:v.label.string,spawn:u.origin,clips:v.skeleton.skeletonData.getRuntimeData().animations.map(a=>({name:a.name,duration:a.duration})),pma:v.skeleton.premultipliedAlpha}},kind);assert.equal(info.pma,false);
   await page.waitForTimeout(80);await page.screenshot({path:path.join(report,`${channel}-${width}-${kind}-field.png`)});
   const poses=[];for(const clip of info.clips.filter(a=>['idle','walk','run','attack','hurt','die'].includes(a.name)))for(const facing of [1,-1]){
    const pose=await page.evaluate(({kind,clip,facing})=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id),s=v.skeleton;u.facing=facing;g.face(u,v);s.paused=false;s.clearTracks();s.setToSetupPose();g.play(u,clip.name,false);s.updateAnimation(Math.min(.2,clip.duration*.5));s.paused=true;return{clip:s.getCurrent(0).animation.name,scaleX:v.body.scale.x}}, {kind,clip,facing});assert.equal(pose.clip,clip.name);assert.equal(Math.sign(pose.scaleX),-facing);poses.push(pose);
   }
   const hit=await page.evaluate(kind=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id),s=v.skeleton;u.state='idle';s.paused=false;s.clearTracks();g.play(u,'idle',true);g.battle.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const animation=v.animation;for(let i=0;i<14;i++){s.updateAnimation(.05);g.updateWorld(.05);}return{animation,recovered:v.animation}},kind);assert.equal(hit.animation,'hurt');assert.equal(hit.recovered,'idle');
   out.subjects.push({...info,poses,hit});
  }
  phase=map+' death reward and respawn';const combat=await page.evaluate(kinds=>{const g=__project.game,b=g.battle;g.restart();g.enabled=false;let now=Date.now();g.economy.clock=()=>now;const results=[];
   for(const kind of kinds){let u=b.units.find(u=>u.kind===kind);const id=u.id,plan=g.economy.rewardPlan(g.map.id,kind),deaths=[];let spawned=false,fade;
    for(let round=0;round<2;round++){u=b.units[id];for(const e of b.units){e.alert=e.chase=0;e.searchTimer=1e9;}Object.assign(b.hero,{x:u.x-1.5,y:u.y,hp:100000,maxHp:100000,target:id,alert:100,chase:100,searchTimer:0});b.result='playing';b.input={x:0,y:0};let death;
     for(let i=0;i<150&&!death;i++){b.attackRange=[10000,10000];now+=b.stepMs;b.step();const events=b.events.map(e=>({...e}));g.consumeEvents();death=events.find(e=>e.type==='death'&&e.unit===id);}if(!death)throw Error('No death '+kind);deaths.push({reward:death.reward,clip:g.actors.get(id).animation});
     const v=g.actors.get(id);v.deathAge=0;g.updateWorld(1.1);const held=v.root.getComponent('cc.UIOpacity').opacity;g.updateWorld(.71);fade={held,end:v.root.getComponent('cc.UIOpacity').opacity};
     if(round===0){b.hero.x=u.origin.x-4;b.hero.y=u.origin.y;b.hero.target=-1;b.hero.searchTimer=1e9;now=g.economy.spawnState(u.economyKey).availableAt+1;b.step();spawned=b.events.some(e=>e.type==='spawn'&&e.unit===id);g.consumeEvents();}
    }results.push({kind,boss:plan.boss?.id||null,respawnMs:plan.respawnMs,deaths,spawned,fade});
   }return results;},kinds);
  for(const c of combat){assert(c.spawned);assert.equal(c.deaths.length,2);assert(c.fade.held>254.9);assert.equal(c.fade.end,0);assert.equal(c.boss,c.kind==='zumaLeader'?'B3':null);assert.equal(c.respawnMs,c.kind==='zumaLeader'?2700000:15000);for(const d of c.deaths){assert.equal(d.clip,'die');assert(d.reward);assert.equal(d.reward.respawnMs,c.respawnMs);if(c.kind==='zumaLeader'){assert.equal(d.reward.gold,60000);assert(d.reward.yuanbao>=180&&d.reward.yuanbao<=220);assert(d.reward.items.length>=1);}}}out.maps.push({map,combat});
  phase=map+' reload';await page.reload();await ready();const persisted=await page.evaluate(kinds=>{const g=__project.game;g.enabled=false;return kinds.map(kind=>{const u=g.battle.units.find(u=>u.kind===kind);return{kind,hp:u.hp,remaining:g.economy.spawnState(u.economyKey).availableAt-g.economy.now()}})},kinds);assert(persisted.every(x=>x.remaining>0?x.hp===0:x.hp>0));assert(persisted.some(x=>x.remaining>0&&x.hp===0));out.maps.push({map,persisted});
 }
 phase='native map navigation';await page.locator('#project-map-selection button').click();await page.locator('#project-map-dialog a[data-map-id="womaTemple"]').click();await page.waitForURL(u=>u.searchParams.get('map')==='womaTemple');await ready();assert.equal(await page.evaluate(()=>__project.game.battle.units.filter(u=>['steelFangSpider','flowerKissSpider'].includes(u.kind)).length),2);assert.deepEqual(errors,[]);out.errors=errors;out.warnings=warnings;results.push(out);console.log('PASS',channel,width);
 }catch(e){fs.writeFileSync(path.join(report,`browser-failure-${Date.now()}.json`),JSON.stringify({channel,phase,error:String(e),errors,warnings},null,2));throw e;}finally{await browser.close();}
}fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify({passed:true,results,physicalPhone:false,nativeTouch:false,isolatedBrowserStorage:true},null,2));})().catch(e=>{console.error(e);process.exitCode=1;});
