const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const R=path.resolve(__dirname,'..'),REV='monster-five-catalog-pixels-20261105',P=path.join(R,'reports',REV),phase=process.argv[2]||'after';
const recipe=require(path.join(R,'art-source/monsters',REV,'recipe.json'));
const expected=require(path.join(P,'current-poses.json'));
const save=(p,j)=>fs.writeFileSync(path.join(P,p),JSON.stringify(j,null,2)+'\n');
const frame=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
(async()=>{
 const results=[];
 for(const[channel,width,height]of phase==='before'?[['chrome',390,844]]:[['chrome',1280,900],['chrome',390,844],['msedge',320,568]]){
  const browser=await chromium.launch({channel,headless:true}),page=await browser.newPage({viewport:{width,height}}),errors=[],warnings=[];let step='load';
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  try{
   await page.goto('http://127.0.0.1:9400/?test=1&map=mengzhong&revision='+REV);await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:120000});
   await page.getByRole('button',{name:'怪物测试',exact:true}).click();
   const frozen=await page.evaluate(()=>({battle:JSON.stringify(__project.game.battle.snapshot()),storage:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))}));
   const monsters=[];
   for(const row of recipe.items){
    step=row.id;await page.getByLabel('选择怪物',{exact:true}).selectOption(row.id);await page.getByLabel('选择动作',{exact:true}).selectOption('idle');await page.getByRole('button',{name:'原尺寸',exact:true}).click();await page.getByRole('button',{name:'面向右',exact:true}).click();
    const live=await page.evaluate(()=>{const v=__project.monsterTest,g=__project.game,s=v.skeleton;s.paused=true;s.clearTracks();s.setToSetupPose();s.setAnimation(0,'idle',true);s.updateAnimation(0);return {textureSize:[s.skeletonData.textures[0].width,s.skeletonData.textures[0].height],pixels:g.monsterPixels[v.select.value],bodyScale:Math.abs(v.body.scale.x),actions:Array.from(v.action.options).map(o=>o.value),bones:s.skeletonData.getRuntimeData().bones.map(b=>[b.name,b.x,b.y,b.length])};});
    await frame(page);
    assert.deepEqual(live.textureSize,row[phase==='before'?'beforeSize':'targetSize']);assert.deepEqual(live.actions,['idle','move','attack','die','hurt']);
    assert(Math.abs(await page.evaluate(()=>Math.abs(__project.monsterTest.body.scale.x))-768/3250)<1e-10);
    await page.screenshot({path:path.join(P,`${phase}-${channel}-${width}-${row.id}-actual.png`),scale:'css'});
    let poses=0;
    if(phase==='after'){
     await page.getByRole('button',{name:'适应窗口',exact:true}).click();
     for(const facing of ['面向左','面向右']){
      await page.getByRole('button',{name:facing,exact:true}).click();
      for(const clip of live.actions){
       await page.getByLabel('选择动作',{exact:true}).selectOption(clip);
       for(const fraction of [0,.4,.9]){
        const pose=await page.evaluate(async({fraction})=>{const v=__project.monsterTest,s=v.skeleton;s.paused=true;s.clearTracks();s.setToSetupPose();const t=s.setAnimation(0,v.action.value,false);s.updateAnimation(t.animation.duration*fraction);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {clip:s.getCurrent(0).animation.name,duration:t.animation.duration,sign:Math.sign(v.body.scale.x)};},{fraction});
        const forward=['giantWorm','niumoKing'].includes(row.id)?-1:1;
        assert.equal(pose.clip,clip);assert.equal(pose.sign,(facing==='面向右'?1:-1)*forward);assert(Math.abs(pose.duration-expected.find(m=>m.id===row.id).actions.find(a=>a.name===clip).duration)<1e-5);poses++;
       }
      }
     }
     const before=require(path.join(P,'before-browser.json')).results[0].monsters.find(m=>m.id===row.id);
     assert.deepEqual(live.pixels,before.pixels);assert.deepEqual(live.bones,before.bones);
    }
    monsters.push({id:row.id,...live,poses});
   }
   if(phase==='after'){
    step='controls';await page.getByRole('button',{name:'重播',exact:true}).click();await page.getByRole('button',{name:'暂停',exact:true}).click();const t=await page.evaluate(()=>__project.monsterTest.skeleton.getCurrent(0).trackTime);await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>__project.monsterTest.skeleton.getCurrent(0).trackTime),t);
    await page.getByRole('button',{name:'播放',exact:true}).click();await page.getByRole('button',{name:'重播',exact:true}).click();
   }
   assert.deepEqual(await page.evaluate(()=>({battle:JSON.stringify(__project.game.battle.snapshot()),storage:JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))})),frozen);
   await page.getByRole('button',{name:'关闭',exact:true}).click();assert(await page.locator('#project-monster-test').isHidden());
   if(phase==='after'){
    await page.reload();await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:120000});await page.getByRole('button',{name:'怪物测试',exact:true}).click();await page.getByLabel('选择怪物',{exact:true}).selectOption('niumoKing');
    assert.deepEqual(await page.evaluate(()=>__project.monsterTest.skeleton.skeletonData.textures.map(t=>[t.width,t.height])),[recipe.items.find(m=>m.id==='niumoKing').targetSize]);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   results.push({channel,width,height,monsters,pausedBattleAndStorageUnchanged:true,errors,warnings});save(phase+'-browser.json',{passed:true,results,physicalPhone:false,isolatedStorage:true});console.log('PASS',phase,channel,width,monsters.reduce((n,m)=>n+m.poses,0),'states');
  }catch(e){save(phase+'-failure-'+Date.now()+'.json',{channel,width,step,error:String(e),errors,warnings});throw e;}finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
