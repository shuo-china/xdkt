const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const out=path.resolve(__dirname,'../../outputs/shop-coming-soon-20261116');fs.mkdirSync(out,{recursive:true});
 try{for(const [width,height] of [[320,568],[390,844],[1280,900]]){
  const page=await browser.newPage({viewport:{width,height}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto('http://127.0.0.1:9752/?test=1');await page.waitForFunction(()=>window.__demoReady);
  await page.evaluate(()=>window.__project.game.openNavigationPage('shop'));
  await page.waitForFunction(()=>window.__project.ui.phase==='ready'&&window.__project.ui.shopPage.activeInHierarchy);
  const data=await page.evaluate(()=>{const u=window.__project.ui,shop=u.shopPage,main=u.main,art=shop.getChildByName('ShopStall'),label=shop.getChildByName('ShopComingSoon');
   return {children:shop.children.map(n=>n.name),text:label.getComponent('cc.Label').string,artY:art.position.y,labelY:label.position.y,height:main.root.getComponent('cc.UITransform').height};});
  assert.deepEqual(data.children,['ShopStall','ShopComingSoon']);assert.equal(data.text,'敬请期待');assert.equal(data.height,1040);
  await page.screenshot({path:path.join(out,`${width}x${height}.png`)});
  await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>window.__project.ui.state.page),null);assert.deepEqual(errors,[]);
  console.log(width,height,data);await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
