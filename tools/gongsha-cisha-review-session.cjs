const {chromium}=require('playwright');
const fs=require('fs'), path=require('path');
(async()=>{
 const out='E:/game/outputs/gongsha-cisha-review-session';fs.mkdirSync(out,{recursive:true});
 const b=await chromium.launch({channel:'chrome',headless:true});const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.goto('http://127.0.0.1:9678/?test=1&map=attributeTrial');await p.waitForFunction(()=>window.__demoReady);
 for(const skill of ['gongsha','cisha'])for(const direction of [1,-1])for(const frame of [1,3,4,5]){
  await p.evaluate(({skill,direction,frame})=>{const g=window.__project.game;g.paused=true;g.restart();g.paused=true;const h=g.battle.hero;h.x=h.y=0;h.facing=direction;h.hp=h.maxHp;g.updateWorld(1);g.world.setPosition(0,0);const a=g.actors.get(0);g.face(h,a);const s=a.skeleton;s.paused=false;s.clearTracks();s.setToSetupPose();a.animation='';g.play(h,'attack',false);g.spawnGongshaFx(h,{x:direction,y:0},true,skill==='cisha');for(let t=0;t<(frame+.5)*.085;t+=1/120)s.updateAnimation(1/120);s.updateRenderData();g.lockReleasedSwordFx();s.timeScale=0;g.gongshaFx[0].age=(frame+.5)*.085;g.updateGongshaFx(0);g.syncGongshaFx();},{skill,direction,frame});
  await p.waitForTimeout(100);await p.screenshot({path:path.join(out,`${skill}-${direction}-${frame}.png`)});
 }
 fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({errors},null,2));console.log(JSON.stringify({errors}));await b.close();if(errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
