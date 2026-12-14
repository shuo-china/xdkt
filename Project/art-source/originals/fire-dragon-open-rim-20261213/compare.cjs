// Paired captures from two sealed H5 releases. No writes to game resources or saves.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const project=path.resolve(__dirname,'../../..');
const dest=path.resolve(project,'../outputs',path.basename(__dirname),'comparison');
const positions=require(path.join(dest,'positions.json'));
const effects=path.join(dest,'frames');
fs.mkdirSync(effects,{recursive:true});
const releases={before:'d8b6fdc577b04643',after:'905a84995f13434b'};
async function launchServer(release) {
 const proc=spawn(process.execPath,['tools/serve.cjs'],{cwd:project,env:{...process.env,PORT:'0',HOST:'127.0.0.1',DEMO_BUILD_ROOT:'',DEMO_RELEASE:release},windowsHide:true,stdio:['ignore','pipe','inherit']});
 const base=await new Promise((resolve,reject)=>{
  proc.stdout.on('data',b=>{const url=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url)resolve(url);});
  proc.once('exit',()=>reject(new Error('server exit')));
 });
 return {base,proc};
}
async function capture(browser,phase,width,height,base) {
 const before=phase==='before',ref=require(before?'./before.json':'./candidate.json');
 const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500,deviceScaleFactor:width<500?2:1});
 const page=await context.newPage(),errors=[],warnings=[],samples={};
 try{
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text())});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
 await page.goto(base+'/?map=scorchingCanyon&test=1');
 await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.minimap?.root?.activeInHierarchy&&__project.game.economyReady&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:55000});
 await page.addStyleTag({content:'#project-debug,#project-map-selection{display:none!important}'});
 const data=await page.evaluate(()=>{
    const g=__project.game; g.enabled=false;g.restart(g.map.heroSpawn,11411);
    const s=g.map.scene;
    return {release:location.pathname.split('/')[2],revision:g.map.revision,registry:s.registrySha256,props:s.props.length,chunks:s.floorChunks.length,monsters:g.battle.enemyCount,background:getComputedStyle(document.body).backgroundImage!=='none'};
 });
 console.log(phase,width,data);
 assert.equal(data.release,releases[phase]);assert.equal(data.revision,ref.revision);assert.equal(data.registry,ref.scene.registrySha256);
 assert.equal(data.chunks,ref.scene.floorChunks.length);assert.equal(data.props,ref.scene.props.length);assert.equal(data.monsters,89);
 for(const [name,view] of Object.entries(positions)){
    const sample=await page.evaluate(async({x,y,hero})=>{
      const g=__project.game,sc=g.sharedMapScene,b=g.battle,h=b.hero;
      if(!b.canOccupy(...hero,h.radius))throw Error('Invalid stand '+hero);
      const c=g.cameraTarget({x,y}),P=1280/26;
      const prepared=await sc.prepareView(c.x*P,c.y*P);prepared.show();
      b.relocateHero({x:hero[0],y:hero[1]});
      const normalCamera=g.cameraTarget;
      try{g.cameraTarget=()=>c;g.updateWorld(0,true);}finally{g.cameraTarget=normalCamera;}
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      return {hero:[h.x,h.y],camera:[g.cameraPos.x,g.cameraPos.y],ready:!sc.waitingForView&&!sc.pending&&sc.wanted===sc.committed,visible:[sc.halfWidth/P*2,sc.halfHeight/P*2]};
    },view);
    assert(sample.ready,name);
    assert.deepEqual(sample.hero,view.hero);
    assert.deepEqual(sample.camera,[view.x,view.y+2]);
    const file=[width,name,phase].join('-')+'.png';
    const png=await page.screenshot({path:path.join(effects,file)});
    samples[name]={...sample,file,sha256:crypto.createHash('sha256').update(png).digest('hex')};
 }
 fs.writeFileSync(path.join(dest,'audit-'+width+'-'+phase+'.json'),JSON.stringify({width,height,data,samples,warnings,errors},null,2));
 console.log('complete',width,phase,Object.keys(samples).length,errors,warnings.slice(0,2));
 assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
 }finally{await context.close()}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{const jobs=Object.keys(releases).filter(k=>!process.argv[2]||process.argv[2]===k).map(async phase=>{
    const {proc,base}=await launchServer(releases[phase]);
    try{for(const [w,h] of [[390,844],[320,568],[1280,900]])await capture(browser,phase,w,h,base);}
    finally{proc.kill()}
 });
 for(const result of await Promise.allSettled(jobs))if(result.status==='rejected')throw result.reason;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
