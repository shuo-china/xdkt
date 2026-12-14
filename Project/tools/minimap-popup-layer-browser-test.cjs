
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function check(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 try{
  const root=new URL(process.env.PROJECT_URL||'http://127.0.0.1:9400/');root.searchParams.set('map','squareForest');
  await page.goto(root.href);await page.waitForFunction(()=>window.__demoReady&&__project.game.minimap?.root.activeInHierarchy&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:80000});
  await page.evaluate(()=>{const m=__project.game.minimap;m.expanded=true;m.layout();}); await page.waitForFunction(()=>__project.game.minimap.isExpanded);
  const samples=[];
  for(const name of ['character','skills','equipment','recycle']){
   await page.evaluate(name=>__project.game.openNavigationPage(name),name);await page.waitForFunction(name=>__project.game.popups.state.page===name&&!__project.game.minimap.expandedInput.active,name);
   const x=await page.evaluate(name=>{
    const g=__project.game,ui=g.popups,map=g.minimap;
    const panel=name==='character'?ui.character.root:name==='recycle'?ui.recyclePanel.root:ui.main.root;
    const mapRect=map.rim.node.getComponent('cc.UITransform').getBoundingBoxToWorld();
    const tabRect=map.collapseArt.getComponent('cc.UITransform').getBoundingBoxToWorld();
    const panelRect=panel.getComponent('cc.UITransform').getBoundingBoxToWorld();
    const overlap=r=>Math.min(r.xMax,panelRect.xMax)>Math.max(r.xMin,panelRect.xMin)&&Math.min(r.yMax,panelRect.yMax)>Math.max(r.yMin,panelRect.yMin);
    const at=n=>{while(n.parent!==g.hud)n=n.parent;return n.getSiblingIndex();};
    return {mapAbove:at(map.root)>at(panel),navAbove:at(g.bottomNavigation.root)>at(panel),overlap:overlap(mapRect)||overlap(tabRect),visible:map.root.activeInHierarchy,expanded:map.isExpanded};
   },name);samples.push({name,...x});
   if(process.env.PROJECT_MINIMAP_SHOT&&width===390&&name==='equipment')await page.screenshot({path:process.env.PROJECT_MINIMAP_SHOT});
   if(!process.env.REPRO_ONLY){assert.ok(!x.mapAbove,JSON.stringify(x));assert.ok(x.navAbove&&x.expanded&&x.visible,JSON.stringify(x));}
   await page.evaluate(()=>__project.game.popups.close());await page.waitForFunction(()=>!__project.game.popups.state.page&&__project.game.minimap.expandedInput.active&&__project.game.minimap.isExpanded);
  }
  await page.evaluate(()=>__project.game.minimap.reset());await page.waitForFunction(()=>!__project.game.minimap.isExpanded);

  console.log(width,JSON.stringify(samples));
  return samples;
 }finally{await page.close();}
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
 const sizes=process.env.REPRO_ONLY?[[390,720]]:[[320,568],[390,720],[390,844]];
 const samples=await Promise.all(sizes.map(([w,h])=>check(b,w,h)));
 if(process.env.REPRO_ONLY)assert.ok(samples.flat().some(x=>x.overlap&&x.mapAbove),'No overlapping modal found');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});




