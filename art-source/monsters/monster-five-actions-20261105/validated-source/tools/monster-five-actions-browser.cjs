const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const {R,A,P,REV,ACTIONS,read,save}=require('./monster-five-actions.cjs');
const plan=read(path.join(A,'plan.json')),catalog=read(path.join(R,'assets/resources/data/map-catalog.json'));
const groups=[['chrome',1280,900],['chrome',390,844],['msedge',320,568]],results=[];
(async()=>{for(const [channel,width,height]of groups){
 const browser=await chromium.launch({channel,headless:true}),page=await browser.newPage({viewport:{width,height}}),errors=[],warnings=[];let step='load';
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 try{
  const url='http://127.0.0.1:9400/?test=1&map=mengzhong&revision='+REV;
  await page.goto(url);await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:120000});
  await page.getByRole('button',{name:'怪物测试',exact:true}).click();
  const frozen=await page.evaluate(()=>({battle:JSON.stringify(__project.game.battle.snapshot()),storage:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))}));
  const monsters=[];
  for(const m of plan.items){step='preview-'+m.id;await page.getByLabel('选择怪物',{exact:true}).selectOption(m.id);
   const actions=await page.getByLabel('选择动作',{exact:true}).locator('option').evaluateAll(options=>options.map(o=>({id:o.value,label:o.textContent})));
   assert.deepEqual(actions.map(a=>a.id),ACTIONS);assert.deepEqual(actions.map(a=>a.label),['待机','移动','攻击','死亡','受击']);
   let poses=0;
   for(const facing of ['面向左','面向右']){await page.getByRole('button',{name:facing,exact:true}).click();for(const action of ACTIONS){
    await page.getByLabel('选择动作',{exact:true}).selectOption(action);
    const frames=await page.evaluate(async()=>{const v=__project.monsterTest,s=v.skeleton,frames=[];for(const fraction of [0,.4,1]){s.paused=false;s.clearTracks();s.setToSetupPose();const t=s.setAnimation(0,v.action.value,false);s.updateAnimation(t.animation.duration*fraction);s.paused=true;await new Promise(r=>requestAnimationFrame(()=>r()));const bones=s._skeleton.bones;frames.push({name:s.getCurrent(0).animation.name,duration:t.animation.duration,finite:Array.from(bones).every(b=>Number.isFinite(b.worldX+b.worldY+b.a+b.b+b.c+b.d)),slots:s._skeleton.drawOrder.length});}return frames;});
    assert(frames.every(f=>f.name===action&&f.duration>0&&f.finite&&f.slots>0),m.id+' '+action);poses+=frames.length;
   }}
   await page.getByLabel('选择动作',{exact:true}).selectOption('hurt');await page.getByRole('button',{name:'适应窗口',exact:true}).click();
   await page.evaluate(()=>{const s=__project.monsterTest.skeleton;s.paused=false;s.clearTracks();s.setToSetupPose();s.setAnimation(0,'hurt',false);s.updateAnimation(1/15);s.paused=true;});await page.waitForTimeout(35);
   await page.screenshot({path:path.join(P,`${channel}-${width}-${m.id}-hurt.png`)});
   await page.getByRole('button',{name:'原尺寸',exact:true}).click();await page.waitForTimeout(20);assert(Math.abs(await page.evaluate(()=>Math.abs(__project.monsterTest.body.scale.x))-768/3250)<1e-10);
   monsters.push({id:m.id,actions,poses});
  }
  step='controls';await page.getByRole('button',{name:'重播',exact:true}).click();await page.getByRole('button',{name:'暂停',exact:true}).click();const t0=await page.evaluate(()=>__project.monsterTest.skeleton.getCurrent(0).trackTime);await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>__project.monsterTest.skeleton.getCurrent(0).trackTime),t0);await page.getByRole('button',{name:'播放',exact:true}).click();await page.getByRole('button',{name:'放大',exact:true}).click();await page.getByRole('button',{name:'缩小',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>({battle:JSON.stringify(__project.game.battle.snapshot()),storage:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))})),frozen);
  await page.keyboard.press('Escape');assert(await page.locator('#project-monster-test').isHidden());await page.getByRole('button',{name:'怪物测试',exact:true}).click();await page.getByRole('button',{name:'关闭',exact:true}).click();assert(await page.locator('#project-monster-test').isHidden());
  // Isolated field actors exercise the real hit/movement/death event rendering for all 28 kinds.
  const fields=[];for(const map of catalog.maps.filter(m=>m.mode==='field')){step='field-'+map.id;await page.goto('http://127.0.0.1:9400/?test=1&monster=mixed&map='+map.id+'&revision='+REV);await page.waitForFunction(()=>window.__demoReady&&window.__project?.game,null,{timeout:120000});
   const tested=await page.evaluate(()=>{const g=__project.game,b=g.battle;g.enabled=false;g.pauseController.set('five-actions-qa',true);const rows=[];
    for(const u of b.units.slice(1)){const v=g.actors.get(u.id),s=v.skeleton;u.hp=u.maxHp;u.state='idle';v.animation='';s.paused=false;b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const hit=s.getCurrent(0).animation.name,duration=s.skeletonData.getRuntimeData().findAnimation('hurt').duration;
     g.updateWorld(.01);const guarded=s.getCurrent(0).animation.name;s.updateAnimation(duration+.1);g.updateWorld(duration+.1);const recovered=s.getCurrent(0).animation.name;
     u.state='run';g.updateWorld(.01);const moving=s.getCurrent(0).animation.name;u.state='attack';v.animation='';g.play(u,'attack',false);b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const attackProtected=s.getCurrent(0).animation.name;
     u.hp=0;u.state='die';b.events=[{type:'death',unit:u.id}];g.consumeEvents();const death=s.getCurrent(0).animation.name;s.paused=true;rows.push({id:u.kind,hit,guarded,recovered,moving,attackProtected,death});
    }return rows;});
   for(const t of tested){assert.equal(t.hit,'hurt',t.id);assert.equal(t.guarded,'hurt',t.id);assert.equal(t.recovered,'idle',t.id);assert.equal(t.moving,'move',t.id);assert.equal(t.attackProtected,'attack',t.id);assert.equal(t.death,'die',t.id);}fields.push({map:map.id,tested});
  }
  assert.equal(new Set(fields.flatMap(m=>m.tested.map(t=>t.id))).size,28);
  step='reload';await page.goto(url);await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:120000});await page.reload();await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:120000});await page.getByRole('button',{name:'怪物测试',exact:true}).click();assert.equal(await page.getByLabel('选择动作',{exact:true}).locator('option').count(),5);await page.getByRole('button',{name:'关闭',exact:true}).click();
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({channel,width,height,monsters,fields,pausedBattleAndStorageUnchanged:true,controlsAndReload:true,errors,warnings});save(path.join(P,'browser-validation.json'),{passed:results.length===groups.length,results,physicalPhone:false,isolatedStorage:true});console.log('PASS',channel,width,monsters.reduce((n,m)=>n+m.poses,0),'preview poses and all 28 real actor event paths');
 }catch(e){save(path.join(P,'browser-failure-'+Date.now()+'.json'),{channel,width,height,step,error:e.stack,errors,warnings});throw e;}finally{await browser.close();}
}})().catch(e=>{console.error(e);process.exitCode=1;});
