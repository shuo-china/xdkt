const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await page.goto('http://127.0.0.1:9417/?test=1');await page.waitForFunction(()=>window.__demoReady);
  await page.getByRole('button',{name:'掉落预览',exact:true}).click();
  await page.getByRole('button',{name:'选择装备',exact:true}).click();
  await page.getByLabel('掉落装备',{exact:true}).selectOption('necklace-tianlong-necklace-8x-20261103');
  await page.getByRole('button',{name:'预览掉落',exact:true}).click();
  await page.waitForTimeout(900);
  const live=await page.evaluate(()=>{const d=window.__project.game.equipmentDrops.active[0];return{id:d.item.id,age:d.age,pillar:d.column.node.active,particles:d.particles.length,tag:d.tag.active};});
  assert.equal(live.id,'necklace-tianlong-necklace-8x-20261103');assert.ok(live.age>.5&&live.pillar&&live.particles>0&&live.tag);
  await page.screenshot({path:path.resolve(__dirname,'../reports/tianlong-necklace-installed-20261103/chrome-390-necklace-drop-settled.png')});
  console.log('PASS settled golden drop visual',live);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
