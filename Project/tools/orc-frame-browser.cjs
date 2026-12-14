const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const R=path.resolve(__dirname,'..'),P=path.join(R,'reports/monster-frame-migration-20261110/orc-runtime');
fs.mkdirSync(P,{recursive:true});
const expected={idle:4,move:6,attack:6,hurt:2,die:10},results=[];
(async()=>{
for(const [channel,width,height] of [['chrome',1280,900],['chrome',390,844],['msedge',320,568]]){
 const browser=await chromium.launch({channel,headless:true}),page=await browser.newPage({viewport:{width,height}}),errors=[],warnings=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 try{
  await page.goto('http://127.0.0.1:9400/?test=1&map=mengzhong&revision=orc-frame-sample-20261110');
  await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:120000});
  await page.getByRole('button',{name:'怪物测试',exact:true}).click();
  await page.getByLabel('选择怪物',{exact:true}).selectOption('orc');
  const frozen=await page.evaluate(()=>({battle:JSON.stringify(__project.game.battle.snapshot()),storage:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))}));
  const data=await page.evaluate(()=>{const v=__project.monsterTest,s=v.skeleton,d=s.skeletonData.getRuntimeData();return {bones:d.bones.map(x=>x.name),slots:d.slots.map(x=>x.name),animations:d.animations.map(a=>({name:a.name,duration:a.duration})),path:__project.game.monsters.find(x=>x.id==='orc').skeleton};});
  assert.deepEqual(data.bones,['root']);assert.deepEqual(data.slots,['frame']);assert.equal(data.path,'spine/orc-frames/OrcFrames');assert.equal(data.animations.length,5);
  const poses=[];
  for(const direction of ['面向左','面向右']){
   await page.getByRole('button',{name:direction,exact:true}).click();
   for(const [action,count]of Object.entries(expected)){
    await page.getByLabel('选择动作',{exact:true}).selectOption(action);
    for(let i=0;i<count;i++){
     const pose=await page.evaluate(({action,count,i})=>{
      const v=__project.monsterTest,s=v.skeleton;s.paused=false;s.clearTracks();s.setToSetupPose();const t=s.setAnimation(0,action,false);s.updateAnimation(t.animation.duration*(i+.25)/count);s.paused=true;
      const sk=s._skeleton,a=sk.slots[0].getAttachment();return {attachment:a.name,duration:t.animation.duration,scaleX:v.body.scale.x,bones:sk.bones.map(b=>({x:b.worldX,y:b.worldY,a:b.a,b:b.b,c:b.c,d:b.d})),vertices:[a.width,a.height],slotCount:sk.slots.length};
     },{action,count,i});
     assert.equal(pose.attachment,action+'_'+String(i).padStart(2,'0'));assert.equal(pose.slotCount,1);assert(pose.vertices.every(x=>Number.isFinite(x)&&x>0));assert(pose.bones.every(b=>b.x===0&&b.y===0&&b.a===1&&b.d===1&&Math.abs(b.b)<1e-7&&Math.abs(b.c)<1e-7));
     poses.push({direction,action,i,...pose});
     if(channel==='chrome'&&width===1280){await page.screenshot({path:path.join(P,(direction==='面向左'?'left':'right')+'-'+action+'-'+String(i).padStart(2,'0')+'.png')});}
    }
   }
  }
  const switches=await page.evaluate(()=>{const s=__project.monsterTest.skeleton,names=['idle','move','attack','hurt','die'],out=[];for(const a of names)for(const b of names){s.paused=false;s.clearTracks();s.setAnimation(0,a,false);s.updateAnimation(.23);s.setAnimation(0,b,false);s.updateAnimation(0);s.paused=true;out.push({from:a,to:b,frame:s._skeleton.slots[0].getAttachment().name});}return out;});
  for(const x of switches)assert.equal(x.frame,x.to+'_00');
  await page.getByLabel('选择动作',{exact:true}).selectOption('idle');await page.getByRole('button',{name:'面向左',exact:true}).click();
  await page.evaluate(()=>{const s=__project.monsterTest.skeleton;s.paused=false;s.clearTracks();s.setAnimation(0,'idle',true);s.updateAnimation(0);s.paused=true;});
  await page.screenshot({path:path.join(P,channel+'-'+width+'-idle.png')});
  await page.getByRole('button',{name:'重播',exact:true}).click();await page.getByRole('button',{name:'暂停',exact:true}).click();
  const t0=await page.evaluate(()=>__project.monsterTest.skeleton.getCurrent(0).trackTime);await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>__project.monsterTest.skeleton.getCurrent(0).trackTime),t0);
  await page.getByRole('button',{name:'播放',exact:true}).click();await page.getByRole('button',{name:'原尺寸',exact:true}).click();await page.getByRole('button',{name:'适应窗口',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>({battle:JSON.stringify(__project.game.battle.snapshot()),storage:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))})),frozen);
  await page.keyboard.press('Escape');assert(await page.locator('#project-monster-test').isHidden());await page.getByRole('button',{name:'怪物测试',exact:true}).click();await page.getByLabel('选择怪物',{exact:true}).selectOption('chicken');await page.getByLabel('选择怪物',{exact:true}).selectOption('orc');await page.getByRole('button',{name:'关闭',exact:true}).click();
  await page.goto('http://127.0.0.1:9400/?test=1&map=noviceCamp&monster=orc&spawn=all&revision=orc-frame-sample-20261110');await page.waitForFunction(()=>window.__demoReady&&window.__project?.game,null,{timeout:120000});
  const field=await page.evaluate(()=>{const g=__project.game,b=g.battle;g.enabled=false;g.pauseController.set('orc-frame-qa',true);const u=b.units.find(u=>u.kind==='orc');if(!u)throw Error('Missing field orc');const v=g.actors.get(u.id),s=v.skeleton;s.paused=false;u.hp=u.maxHp;u.state='idle';v.animation='';b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const hit=s.getCurrent(0).animation.name;g.updateWorld(.01);const guarded=s.getCurrent(0).animation.name;s.updateAnimation(.4);g.updateWorld(.4);const recovered=s.getCurrent(0).animation.name;u.state='run';g.updateWorld(.01);const move=s.getCurrent(0).animation.name;u.state='attack';v.animation='';g.play(u,'attack',false);b.events=[{type:'hit',unit:0,target:u.id,amount:1,critical:false}];g.consumeEvents();const protectedAttack=s.getCurrent(0).animation.name;u.hp=0;u.state='die';b.events=[{type:'death',unit:u.id}];g.consumeEvents();s.updateAnimation(1.5);const death=s.getCurrent(0).animation.name,corpse=s._skeleton.slots[0].getAttachment().name;s.paused=true;return {hit,guarded,recovered,move,protectedAttack,death,corpse};});
  assert.deepEqual(field,{hit:'hurt',guarded:'hurt',recovered:'idle',move:'move',protectedAttack:'attack',death:'die',corpse:'die_09'});
  assert.deepEqual(errors,[]);results.push({channel,width,height,data,poses,switches:25,field,errors,warnings,isolatedStorageUnchanged:true});
 }catch(e){await page.screenshot({path:path.join(P,'failure-'+channel+'-'+width+'.png')});results.push({channel,width,height,error:e.stack,errors,warnings});throw e;}
 finally{await browser.close();fs.writeFileSync(path.join(P,'browser-validation.json'),JSON.stringify({passed:results.every(x=>!x.error),results},null,2));}
}
console.log('PASS orc: 3 viewports, 168 raster poses, 75 switches, 3 field hit/move/attack/death flows; no page errors.');
})().catch(e=>{console.error(e);process.exitCode=1;});

