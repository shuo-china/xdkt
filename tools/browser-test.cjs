const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const assertLiveModal=require('./assert-live-modal.cjs');
const report=path.resolve(__dirname,'../reports');fs.mkdirSync(report,{recursive:true});
const result=[];
(async()=>{
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{
   const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   const ready=async()=>{await page.waitForFunction(()=>window.__demoReady===true);};
   await page.goto('http://127.0.0.1:9400/?test=1');await ready();
   assert.equal(await page.evaluate(()=>window.__project.game.actorDisplayScale()),768/3250);
   await page.getByRole('button',{name:'调试',exact:true}).click();
   await assertLiveModal(page);
   const inventory=require('../assets/resources/data/backpack-catalog.json').items;
   for(const [kind,label] of [['weapon','武器'],['outfit','衣服'],['bracelet','左手镯'],['ring','左戒指'],['necklace','项链']])for(const item of inventory.filter(i=>i.kind===kind)){
    await page.getByLabel(label,{exact:true}).selectOption(item.id);
    assert.equal(await page.evaluate(({kind,id})=>{const p=window.__project,g=p.game;return p.equipment.slots[kind==='bracelet'?'braceletLeft':kind==='ring'?'ringLeft':kind].id===id&&g.battle.attackRange.join()===p.equipment.range().join()&&p.pause.inputBlocked&&!g.paused&&[...g.actors.values()].every(v=>!v.skeleton.paused);},{kind,id:item.id}),true);
   }
   const ring=inventory.filter(i=>i.kind==='ring').at(-1);await page.getByLabel('右戒指',{exact:true}).selectOption(ring.id);
   await page.getByLabel('鸡数量',{exact:true}).fill('3');await page.getByLabel('鹿数量',{exact:true}).fill('1');await page.getByLabel('蛇数量',{exact:true}).fill('2');await page.getByRole('button',{name:'应用数量并重开'}).click();
   await page.waitForFunction(()=>!window.__project.game.monsterPending);
   for(const id of ['chicken','deer','redSnake','mixed']){
    await page.getByLabel('怪物阵容',{exact:true}).selectOption(id);await page.waitForFunction(id=>{const g=window.__project.game;return g.monsterId===id&&!g.monsterPending},id);
    const kinds=await page.evaluate(()=>window.__project.game.battle.units.slice(1).map(u=>u.kind));
    assert.equal(kinds.length,6);if(id!=='mixed')assert.ok(kinds.every(k=>k===id));else assert.deepEqual(kinds.sort(),['chicken','chicken','chicken','deer','redSnake','redSnake']);
    await assertLiveModal(page);
   }
   await page.getByLabel('开天',{exact:true}).uncheck();await page.getByLabel('烈火 CD 秒',{exact:true}).fill('9');await page.getByLabel('烈火 攻击倍率',{exact:true}).fill('2.8');await page.getByLabel('攻杀',{exact:true}).uncheck();
   await page.getByRole('button',{name:'重置战斗',exact:true}).click();
   assert.equal(await page.evaluate(()=>window.__project.game.battle.enabled.kaitian),false);
   await page.screenshot({path:path.join(report,channel+'-debug.png')});
   await page.reload();await ready();await page.getByRole('button',{name:'调试',exact:true}).click();assert.equal(await page.getByLabel('开天',{exact:true}).isChecked(),false);assert.equal(await page.getByLabel('烈火 CD 秒',{exact:true}).inputValue(),'9');assert.equal(await page.getByLabel('右戒指',{exact:true}).inputValue(),ring.id);
   await page.getByLabel('开天',{exact:true}).check();await page.getByLabel('攻杀',{exact:true}).check();
   await page.getByRole('button',{name:'调试',exact:true}).click();
   const x=await page.evaluate(()=>window.__project.game.battle.hero.x);await page.keyboard.down('d');await page.waitForTimeout(400);await page.keyboard.up('d');assert.ok(await page.evaluate(x=>window.__project.game.battle.hero.x>x,x));
   await page.keyboard.press('b');assert.equal(await page.locator('#project-debug button').first().getAttribute('aria-expanded'),'false');
   assert.deepEqual(await page.evaluate(()=>window.__project.game.hud.children.filter(n=>n.active).map(n=>n.name)),['BottomNavigation','TopHUD']);
   await page.screenshot({path:path.join(report,channel+'-battle.png')});
   for(const width of [390,320]){
    await page.setViewportSize({width,height:844});await page.getByRole('button',{name:'调试',exact:true}).click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const box=await page.locator('#project-debug').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width);
    await page.getByRole('button',{name:'重置战斗',exact:true}).click();await assertLiveModal(page);
    await page.screenshot({path:path.join(report,`${channel}-${width}.png`)});await page.getByRole('button',{name:'调试',exact:true}).click();
   }
   assert.deepEqual(errors,[]);result.push({channel,equipment:inventory.length,rosters:4,widths:[1280,390,320],liveModals:true,persistence:true,movement:true,errors});
  }finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify(result,null,2));console.log('PASS',JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});
