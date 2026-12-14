const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto');
const {chromium}=require(path.resolve(__dirname,'../../../node_modules/playwright'));
const {pathToFileURL}=require('url');const root=__dirname,regions=JSON.parse(fs.readFileSync(path.join(root,'regions.json'),'utf8'));
const expansions=JSON.parse(fs.readFileSync(path.join(root,'expansion-slots.json'),'utf8'));
assert.equal(regions.length,9);assert.equal(new Set(regions.map(r=>r.id)).size,9);assert.equal(expansions.length,3);
const html=fs.readFileSync(path.join(root,'design.template.html'),'utf8').replace('/*REGIONS*/',JSON.stringify(regions)).replace('/*EXPANSIONS*/',JSON.stringify(expansions));fs.writeFileSync(path.join(root,'design.html'),html);
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});const results=[];try{
for(const [name,width,height] of [['desktop',1536,1024],['mobile',390,844],['mobile-small',320,568]]){
const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<650});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(pathToFileURL(path.join(root,'design.html')).href);await page.waitForFunction(()=>window.designReady&&document.querySelector('img').complete);await page.evaluate(()=>document.fonts.ready);
assert.equal(await page.locator('.region').count(),9);assert.equal(await page.locator('.reserve').count(),3);assert.equal(await page.locator('#name').textContent(),'祖玛');assert.equal(await page.locator('.travel').isDisabled(),true);
const selected=await page.locator('.region[data-id="zuma"]').boundingBox(),card=await page.locator('.detail').boundingBox();assert.ok(selected.x>=0&&selected.x+selected.width<=width,'selected label fits');assert.ok(selected.y+selected.height<card.y,'selected label is not under card');assert.ok(card.x>=0&&card.y>=0&&card.x+card.width<=width&&card.y+card.height<=height,'card fits');
await page.screenshot({path:path.join(root,name==='desktop'?'world-map-design.png':name+'-design.png')});
await page.locator('#listButton').click();for(const r of regions){await page.locator('#regionList button').filter({hasText:r.name}).click();assert.equal(await page.locator('#name').textContent(),r.name);assert.equal(await page.locator('.travel').isDisabled(),true);await page.locator('#listButton').click()};await page.locator('#listButton').click();assert.deepEqual(errors,[]);
results.push({viewport:[width,height],markers:9,expansionSlots:3,selectedLabelFits:true,detailCardFits:true,selectionPreview:true,teleportDisabled:true,errors});await context.close();}
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
fs.writeFileSync(path.join(root,'validation.json'),JSON.stringify({passed:true,checks:results,baseImageSha256:hash('world-map-base.png'),scope:'Standalone visual design only; no runtime integration or teleport logic'},null,2));console.log(JSON.stringify(results,null,2));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
