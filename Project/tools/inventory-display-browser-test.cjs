const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../reports/inventory-margin12-20261110');fs.mkdirSync(dir,{recursive:true});
(async()=>{const results=[];const browser=await chromium.launch({channel:'chrome',headless:true});try{
for(const [width,height] of [[1280,900],[390,844],[320,568]]){
 const context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:9400/?test=1&rev=inventory-display-20261110');await page.waitForFunction(()=>window.__demoReady);
 await page.evaluate(()=>window.__project.ui.open('backpack'));await page.waitForFunction(()=>window.__project.ui.phase==='ready'&&window.__project.ui.backpack);
 const before=await page.evaluate(()=>JSON.stringify({...localStorage}));
 const result=await page.evaluate(()=>{const u=window.__project.ui,b=u.backpack,s=window.__project.store;const ids=b.snapshot().owned.map(i=>i.id);return {ids,expected:s.items.map(i=>i.id),unowned:b.snapshot().owned.filter(i=>i.quantity===0).length};});
 assert.deepEqual(result.ids,result.expected);assert.equal(result.ids.length,63);assert.ok(result.unowned>0);
 const rows=[];for(let i=0;i<63;i++){
  const row=await page.evaluate(i=>{const b=window.__project.ui.backpack;b.scroll.scrollToOffset({x:0,y:Math.min(Math.floor(i/5)*126,b.scroll.getMaxScrollOffset().y)},0);b.renderCells();const stack=b.stacks[i],cell=b.cells.find(c=>c.stack?.item.id===stack.item.id);if(!cell)throw Error('Missing '+stack.item.id);b.showDetail(stack.item);const t=cell.icon.getComponent('cc.UITransform');const r={id:stack.item.id,kind:stack.item.kind,width:t.width,height:t.height,x:cell.icon.position.x,y:cell.icon.position.y,detail:b.detailName.string,owned:cell.quantity.string};b.closeDetail();return r;},i);
  {assert.ok(Math.abs(row.width-85.12)<1e-4);assert.equal(row.y,0);assert.equal(row.width,row.height);}rows.push(row);
 }
 await page.evaluate(()=>{const b=window.__project.ui.backpack;b.scroll.scrollToOffset({x:0,y:378},0);b.renderCells();});await page.screenshot({path:path.join(dir,`backpack-${width}.png`)});
 const after=await page.evaluate(()=>JSON.stringify({...localStorage}));assert.equal(after,before,'Preview must not mutate saves');
 await page.evaluate(()=>window.__project.ui.back());assert.equal(await page.evaluate(()=>window.__project.ui.state.page),null);
 await page.evaluate(()=>window.__project.ui.open('backpack'));await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>window.__project.ui.backpack.snapshot().owned.length),63);
 assert.deepEqual(errors,[]);results.push({width,height,rows,unowned:result.unowned,saveUnchanged:true,errors});await context.close();console.log('PASS backpack',width,63,'catalog previews; saves unchanged');
}fs.writeFileSync(path.join(dir,'browser-validation.json'),JSON.stringify(results,null,2));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
