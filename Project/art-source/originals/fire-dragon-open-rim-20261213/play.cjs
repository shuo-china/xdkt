const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
async function play(browser,width,height) {
 const touch=width<500;
 const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1});
 const pg=await context.newPage();
 const errors=[],pathTests=[];
 pg.on('pageerror',e=>errors.push(String(e)));
 pg.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text())});
 pg.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
 const wait=id=>pg.waitForFunction(id=>window.__demoReady&&__project.game.map.id===id&&__project.game.economyReady&&!__project.game.paused&&document.querySelector('#game-loading')?.hidden!==false,id,{timeout:65000});
 await pg.goto('http://127.0.0.1:9400/?map=scorchingCanyon&test=1');
 await wait('scorchingCanyon');
 await pg.addStyleTag({content:'#project-debug,#project-map-selection{display:none!important}'});
 const base=await pg.evaluate(()=>{
  const g=__project.game;
  g.battle.setAutoBattle(false);g.battle.hero.hp=g.battle.hero.maxHp=1e5;
  return {src:location.href,texture:g.map.scene.surroundTexture,body:getComputedStyle(document.body).backgroundImage.includes('url('),start:[g.battle.hero.x,g.battle.hero.y],monsters:g.battle.enemyCount}
 });
 console.log(width,base);assert(base.body&&base.texture);assert.equal(base.monsters,89);
 await pg.screenshot({path:path.join(out,'playing-'+width+'-entry.png')});
 await pg.keyboard.down('ArrowDown');
 await pg.waitForFunction(()=>__project.game.battle.hero.y<-8,null,{timeout:13000});
 await pg.keyboard.up('ArrowDown');
 const stop=await pg.evaluate(()=>[__project.game.battle.hero.x,__project.game.battle.hero.y]);
 assert(Math.abs(stop[0]-base.start[0])<.45);console.log('walked',stop);
 if(width===390){
  for(const [route,a,z] of [['west',[-147.25,24.75],[-160.25,17.75]],['spur',[24.34,24.64],[42.34,41.64]]]){
    const cross=await pg.evaluate(async({a,z})=>{
      const g=__project.game,sc=g.sharedMapScene,b=g.battle,h=b.hero;
      const from={x:a[0],y:a[1]},dest={x:z[0],y:z[1]};
      const c=g.cameraTarget(from),P=1280/26;
      const prepared=await sc.prepareView(c.x*P,c.y*P);prepared.show();b.relocateHero(from);g.updateWorld(0,true);
      b.navigateTo(dest);
      return {from,dest,turns:b.navigationPath.length};
    },{a,z});
    await pg.waitForFunction(z=>{const h=__project.game.battle.hero;return Math.hypot(h.x-z[0],h.y-z[1])<.32},z,{timeout:16500});
    cross.actual=await pg.evaluate(()=>[__project.game.battle.hero.x,__project.game.battle.hero.y]);
    pathTests.push(cross);
    await pg.screenshot({path:path.join(out,'playing-'+width+'-'+route+'.png')});
  }
 }
 const pt=await pg.evaluate(()=>{
   const g=__project.game,root=g.returnToTown.root,c=g.canvas.getComponent('cc.Canvas').cameraComponent;
   const p=c.worldToScreen(root.worldPosition);
   const canvas=document.querySelector('#GameCanvas'),r=canvas.getBoundingClientRect();
   return {x:r.left+p.x*r.width/canvas.width,y:r.bottom-p.y*r.height/canvas.height};
 });
 if(touch)await pg.touchscreen.tap(pt.x,pt.y);else await pg.mouse.click(pt.x,pt.y);
 await wait('mengzhong');
 const home=await pg.evaluate(()=>({id:__project.game.map.id,surround:getComputedStyle(document.body).backgroundImage}));
 assert.equal(home.surround,'none');
 console.log('returned',width,home,pathTests,errors);
 fs.writeFileSync(path.join(out,'play-'+width+'.json'),JSON.stringify({base,stop,pt,pathTests,home,errors},null,2));
 assert.deepEqual(errors,[]);
 await context.close();
}
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try {for(const [w,h] of [[390,844],[320,568],[1280,900]])await play(browser,w,h)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
