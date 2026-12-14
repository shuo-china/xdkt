/** Real compiled icon/loot identity, lifetime, physical input and visual captures. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),active=require(fs.existsSync(path.join(root,'art-source/ui/inventory-icons-active.json'))?'../art-source/ui/inventory-icons-active.json':'../art-source/weapons/inventory-icons-active.json');
const report=path.join(root,'reports',active.version,'drops');fs.mkdirSync(report,{recursive:true});
const rows=[];
(async()=>{
 for(const channel of (process.env.BROWSER_CHANNELS||'chrome').split(',')){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   await page.goto('http://127.0.0.1:9400/?test=1');await page.waitForFunction(()=>window.__demoReady);
   await page.evaluate(()=>{const s=window.__project.store;s.economyCleanup?.();s.economy=null;});
   await page.addScriptTag({path:path.join(__dirname,'equipment-drop-runtime-test.js')});
   const result=await page.evaluate(()=>window.runEquipmentDropChecks());
   assert.equal(result.items.length,require('../assets/resources/data/backpack-catalog.json').items.length);assert.equal(result.actualDeaths.length,2);
   const screenshots=[];
   for(const name of ['木剑','青铜斧','井中月','赤血魔剑','屠龙','王者之刃','天龙圣剑']){
    const item=await page.evaluate(async name=>{
     const p=window.__project,g=p.game;g.enabled=false;g.pauseController.set('icon-capture',true);p.closeDebug();
     const item=p.store.items.find(i=>i.name===name);p.store.equip('weapon',item.id);
     const d=g.equipmentDrops.preview(item.id,true);d.age=.65;g.equipmentDrops.draw(d);
     const sprite=d.icon.getComponent('cc.Sprite');
     if(d.icon.angle!==0)throw Error('Baked rotation applied twice');
     if(!item.texture.includes('/derived-weapons/')&&!item.texture.includes('/redesign-20261110/'))throw Error('Old weapon texture');
     const registration={id:item.id,texture:item.texture,frame:sprite.spriteFrame.uuid,width:sprite.spriteFrame.rect.width,height:sprite.spriteFrame.rect.height};
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return registration;
    },name);
    const file=`${channel}-${width}-${item.id}.png`;await page.screenshot({path:path.join(report,file)});screenshots.push({name,...item,file});
   }
   assert.deepEqual(errors,[]);rows.push({channel,width,height,...result,screenshots,errors});
   await context.close();console.log('PASS',channel,width,result.items.length,'shared icons, lifecycle, actual kill/respawn, seven GPU captures; no page errors');
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'validation.json'),JSON.stringify(rows,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
