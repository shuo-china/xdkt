
const {spawn}=require('node:child_process');
const {chromium}=require('E:/game/Project/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const root='E:/game/Project/build/temple-guard-review';
async function main(){
 const port=Number(process.env.PORT||0);
 const server=spawn(process.execPath,['E:/game/Project/tools/serve.cjs'],{env:{...process.env,DEMO_BUILD_ROOT:root,PORT:String(port)},windowsHide:true,stdio:['ignore','pipe','inherit']});
 let browser;try{
 const http=await new Promise((resolve,reject)=>{server.on('exit',x=>reject(Error('serve exit '+x)));server.stdout.on('data',chunk=>{const u=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);if(u)resolve(u[0]);});});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const results={};
 for(const [kind,viewport] of [['mobile',{width:390,height:844}],['desktop',{width:1280,height:900}]]){
 const page=await browser.newPage({viewport,isMobile:kind==='mobile',hasTouch:kind==='mobile'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(http+'/?test=1');await page.waitForFunction(()=>window.__demoReady&&window.__project?.monsterTest,null,{timeout:90000});
 await page.evaluate(()=>{const v=__project.monsterTest;v.open('templeGuard');});
 await page.waitForFunction(()=>document.querySelector('#project-monster-test')?.dataset.monster==='templeGuard');
 const screen=page.locator('#project-monster-test');
 const selector=screen.locator('select').nth(1);
 const found=await page.evaluate(()=>({listing:__project.monsterTest.monsters.some(m=>m.id==='templeGuard'),field:__project.game.monsters.some(m=>m.id==='templeGuard'),key:__project.monsterTest.monsters.find(m=>m.id==='templeGuard').spawnKey??null}));
 assert.deepEqual(found,{listing:true,field:false,key:null});const actions={};for(const [a,n] of Object.entries({idle:12,move:12,attack:12,die:6})){
 await selector.selectOption(a);
 const q=await page.evaluate((a)=>{
   const v=__project.monsterTest,s=v.skeleton,r=s.skeletonData.getRuntimeData();const an=r.findAnimation(a),t=an.timelines.find(t=>t.attachmentNames);
   const loop=s.getCurrent(0).loop;const names=[];
   for(let i=0;i<t.frames.length-1;i++){s.clearTracks();s.setAnimation(0,a,loop);s.updateAnimation(t.frames[i]+.001);names.push(s._skeleton.slots[0].getAttachment().name);}
   s.clearTracks();s.setAnimation(0,a,a==="idle"||a==="move");s.updateAnimation(an.duration+0.002);const tail=s._skeleton.slots[0].getAttachment().name;
   s.clearTracks();s.setAnimation(0,a,loop);s.updateAnimation(a==='attack'?.56:a==='die'?.85:a==='move'?.35:.6);s.paused=true;
   return {names,loop,tail,duration:an.duration,all:r.animations.map(x=>x.name)};
 },a);
 assert.deepEqual(q.names,Array.from({length:n},(_,i)=>a+'_'+String(i).padStart(2,'0')));
 assert.deepEqual(q.all.slice().sort(),['attack','die','idle','move']);assert.equal(q.loop,true);assert.equal(q.tail,a+'_'+(['move','idle'].includes(a)?'00':String(n-1).padStart(2,'0')));
 actions[a]={frames:n,loop:q.loop,tail:q.tail,duration:q.duration};
 await page.screenshot({path:__dirname+'/runtime-'+kind+'-'+a+'.png'});
 }
 const orient=await page.evaluate(()=>{const g=__project.game,v=__project.monsterTest;g.face({kind:'templeGuard',facing:1},{body:v.body,shadow:v.shadow});const right=v.body.scale.x;g.face({kind:'templeGuard',facing:-1},{body:v.body,shadow:v.shadow});return {right,left:v.body.scale.x};});assert(orient.right>0&&orient.left<0);
 await screen.getByText('关闭',{exact:true}).click();assert(!(await screen.isVisible()));assert.deepEqual(errors,[]);results[kind]={found,actions,orient,errors};
 await page.close();
 }
 fs.writeFileSync(__dirname+'/runtime-qa.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
 }finally{if(browser)await browser.close();server.kill();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});


