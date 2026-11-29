const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const rev='dragon-plague-rosters-20261105',report=path.resolve(__dirname,'../reports',rev),base=process.env.ROSTER_QA_URL||'http://127.0.0.1:9427/';
const rosters={plagueLand:['zumaGuardian','zumaStatue'],demonDragonWasteland:['demonDragonBladesman','magicDragonLord'],scorchingCanyon:[],mengzhong:[]};
(async()=>{const saved=path.join(report,'browser-validation.json');const results=fs.existsSync(saved)?JSON.parse(fs.readFileSync(saved,'utf8')).results||[]:[];
 for(const channel of ['chrome','msedge'])for(const [width,height] of [[1280,900],[390,844],[320,568]]){
  if(results.some(r=>r.channel===channel&&r.width===width)){console.log('Already passed',channel,width);continue;}const browser=await chromium.launch({channel,headless:true});let phase='loading';const errors=[],warnings=[],current={channel,width,height,maps:[],actions:[],combat:[]};
  try{
   const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   const ready=()=>page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.battle,null,{timeout:90000});
   for(const map of Object.keys(rosters)){
    phase=map+' load';console.log(channel,width,phase);await page.goto(base+'?test=1&monster=mixed&map='+map+'&rev='+rev);await ready();
    const state=await page.evaluate(()=>{const g=__project.game;return{map:g.map.id,mode:g.mapDefinition.mode,kinds:g.battle.units.slice(1).map(u=>u.kind).sort(),hero:g.map.heroSpawn,floors:g.map.scene.floorChunks.length,props:g.map.scene.props.length,monsterOptions:g.monsters.length-1}});
    assert.deepEqual(state.kinds,[...rosters[map]].sort());assert.equal(state.monsterOptions,20);current.maps.push(state);
    if(!rosters[map].length){assert.equal(state.mode,'safe');assert.equal(await page.evaluate(()=>__project.game.setMonster('zumaGuardian')),false);continue;}
    assert.equal(state.mode,'field');
    if(map==='plagueLand'){
     phase='keyboard input';const start=await page.evaluate(()=>{const b=__project.game.battle;for(const u of b.units){u.alert=u.chase=0;u.searchTimer=1e9;}return{x:b.hero.x,y:b.hero.y}});
     await page.keyboard.down('ArrowUp');await page.waitForTimeout(600);await page.keyboard.up('ArrowUp');const end=await page.evaluate(()=>({x:__project.game.battle.hero.x,y:__project.game.battle.hero.y}));assert(Math.hypot(end.x-start.x,end.y-start.y)>.2);current.keyboardMove={start,end};
    }
    await page.evaluate(()=>{const g=__project.game;g.enabled=false;g.pauseController.set('roster-qa',true);});
    const subjects=map==='plagueLand'?['zumaGuardian','zumaStatue']:['magicDragonLord'];
    for(const kind of subjects){
     phase=kind+' field view';await page.evaluate(kind=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind);for(const v of g.actors.values())v.root.active=true;g.world.setScale(1,1,1);Object.assign(g.battle.hero,{x:u.x-3,y:u.y-3});g.updateWorld(10);for(const v of g.actors.values())v.skeleton.paused=true;},kind);
     await page.waitForTimeout(100);await page.screenshot({path:path.join(report,`${channel}-${width}-${kind}-field.png`)});
     const clips=await page.evaluate(kind=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id);return{label:v.label.string,pma:v.skeleton.premultipliedAlpha,height:g.monsterPixels[kind].height,clips:v.skeleton.skeletonData.getRuntimeData().animations.map(a=>({name:a.name,duration:a.duration}))}},kind);
     assert.equal(clips.pma,false);assert.equal(clips.clips.length,kind==='magicDragonLord'?6:kind==='zumaStatue'?5:8);
     phase=kind+' actions';
     for(const clip of clips.clips)for(const facing of [1,-1]){
      const pose=await page.evaluate(({kind,clip,facing})=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id),s=v.skeleton;for(const[id,a]of g.actors)a.root.active=id===u.id;u.facing=facing;g.face(u,v);g.frameMonsterPreview(u);s.paused=false;s.clearTracks();s.setToSetupPose();g.play(u,clip.name,false);const rate=s.getCurrent(0).timeScale;s.updateAnimation(Math.min(clip.duration*.4,.6)/rate);s.paused=true;return{kind,clip:clip.name,facing,rate,scaleX:v.body.scale.x,slots:s._skeleton.drawOrder.length,current:s.getCurrent(0).animation.name}}, {kind,clip,facing});
      assert.equal(pose.current,clip.name);assert.equal(Math.sign(pose.scaleX),facing*(kind==='zumaGuardian'?-1:1));
      if(clip.name==='attack')assert(Math.abs(pose.rate-(kind==='zumaGuardian'?16/15:kind==='zumaStatue'?1.35:1.18))<1e-6);
      current.actions.push(pose);if(width===1280&&['idle','run','move','attack','die'].includes(clip.name)){await page.waitForTimeout(30);await page.screenshot({path:path.join(report,`${channel}-${kind}-${clip.name}-${facing}.png`)});}
     }
     phase=kind+' flash and attack recovery';const visual=await page.evaluate(kind=>{const g=__project.game,u=g.battle.units.find(u=>u.kind===kind),v=g.actors.get(u.id),s=v.skeleton;u.state='idle';u.hp=u.maxHp;s.paused=false;s.clearTracks();g.play(u,'idle',true);g.battle.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();g.updateWorld(.01);const hit={animation:v.animation,r:s.color.r,g:s.color.g,b:s.color.b};s.updateAnimation(.7);g.updateWorld(.7);const restored={animation:v.animation,r:s.color.r,g:s.color.g,b:s.color.b};s.clearTracks();g.play(u,'attack',false);for(let i=0;i<60;i++)s.updateAnimation(.05);const afterAttack=s.getCurrent(0).animation.name;return{hit,restored,afterAttack}},kind);
     assert.equal(visual.hit.animation,kind==='zumaGuardian'?'idle':'hurt');assert.equal(visual.hit.g,170);assert.equal(visual.restored.g,255);assert.equal(visual.afterAttack,'idle');current.actions.push({kind,visual});
    }
    // Real deaths in the actual map, through the installed reward and rendering pipeline.
    // Only the disposable QA hero's attack/HP and clock are accelerated.
    phase=map+' economic combat';const combat=await page.evaluate(subjects=>{
     const g=__project.game,b=g.battle;g.restart();g.enabled=false;let now=Date.now();g.economy.clock=()=>now;
     const outcomes=[];
     for(const kind of subjects){
      let u=b.units.find(u=>u.kind===kind);const id=u.id,plan=g.economy.rewardPlan(g.map.id,kind),deaths=[],spawns=[];let fade;
      for(let round=0;round<2;round++){
       u=b.units[id];for(const m of b.units){m.searchTimer=1e9;m.alert=m.chase=0;}b.hero.searchTimer=0;b.hero.alert=100;b.hero.chase=100;b.hero.target=id;b.hero.x=u.x-1.5;b.hero.y=u.y;b.hero.hp=b.hero.maxHp=100000;b.result='playing';b.input={x:0,y:0};
       let death;for(let i=0;i<150&&!death;i++){b.attackRange=[10000,10000];now+=b.stepMs;b.step();const events=b.events.map(e=>({...e}));g.consumeEvents();death=events.find(e=>e.type==='death'&&e.unit===id);}
       if(!death)throw Error('No actual death '+kind);deaths.push({time:death.time,reward:death.reward,clip:g.actors.get(id).animation});
       const v=g.actors.get(id);v.skeleton.paused=false;v.skeleton.updateAnimation(2);v.deathAge=0;g.updateWorld(kind==='magicDragonLord'?2.1:kind==='zumaStatue'?1.5:1.1);const held=v.root.getComponent('cc.UIOpacity').opacity;g.updateWorld(.71);fade={held,end:v.root.getComponent('cc.UIOpacity').opacity};
       if(round===0){const saved=g.economy.spawnState(u.economyKey);b.hero.x=u.origin.x-4;b.hero.y=u.origin.y;b.hero.searchTimer=1e9;b.hero.target=-1;now=saved.availableAt+1;b.step();const events=b.events.map(e=>({...e}));g.consumeEvents();spawns.push(...events.filter(e=>e.type==='spawn'&&e.unit===id));}
      }outcomes.push({kind,respawnMs:plan.respawnMs,bossId:plan.boss?.id||null,deaths,spawnCount:spawns.length,fade});
     }return outcomes;
    },subjects);
    for(const c of combat){assert.equal(c.deaths.length,2);assert.equal(c.spawnCount,1);assert(c.fade.held>254.9);assert.equal(c.fade.end,0);for(const d of c.deaths){assert.equal(d.clip,'die');assert(d.reward);assert.equal(d.reward.respawnMs,c.respawnMs);assert.equal(d.reward.boss,c.kind==='magicDragonLord');}assert.equal(c.respawnMs,c.kind==='magicDragonLord'?90*60000:15000);}current.combat.push(...combat);
    phase=map+' reload persistence';await page.reload();await ready();const reload=await page.evaluate(subjects=>{const g=__project.game;g.enabled=false;return subjects.map(kind=>{const u=g.battle.units.find(u=>u.kind===kind);return{kind,hp:u.hp,remaining:g.economy.spawnState(u.economyKey).availableAt-g.economy.now()}})},subjects);assert(reload.every(x=>x.remaining>0?x.hp===0:x.hp>0));assert(reload.some(x=>x.hp===0&&x.remaining>0));current.maps.push({map,reload});
   }
   // Native map navigation goes back to the newly populated map.
   phase='native map menu';await page.locator('#project-map-selection button').click();await page.locator('#project-map-dialog a[data-map-id="plagueLand"]').click();await page.waitForURL(u=>u.searchParams.get('map')==='plagueLand');await ready();assert.equal(await page.evaluate(()=>__project.game.battle.enemyCount),2);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);current.errors=errors;current.warnings=warnings;results.push(current);fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify({passed:false,results},null,2));console.log('PASS',channel,width);await page.close();
  }catch(e){fs.writeFileSync(path.join(report,`browser-failure-${Date.now()}.json`),JSON.stringify({phase,error:String(e),current,errors,warnings},null,2));throw e;}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify({passed:true,results,physicalPhone:false,nativeTouch:false,isolatedBrowserStorage:true},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
