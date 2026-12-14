const {chromium}=require('../node_modules/playwright');
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const ROOT=path.resolve(__dirname,'..'),REV='town-plot-building-style-20261113',ART=path.join(ROOT,'art-source/maps',REV),REPORT=path.join(ROOT,'reports',REV),PUB=path.join(ROOT,'tools/town-map-editor/versions/town-editor-reference-axis-20261113/public');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),scene=read(path.join(PUB,'scene.json')),grid=require(path.join(PUB,'grid.js')).model(scene),latest=read(path.join(ART,'references/latest-user-layout-17.json'));
let browser;
(async()=>{
  browser=await chromium.launch({channel:'chrome',headless:true});const errors=[],results=[];
  const request=await browser.newContext();const health=await request.request.get('http://127.0.0.1:18774/api/health');assert.equal((await health.json()).revision,REV);
  const hashes=[];
  for(const [key,a] of Object.entries(read(path.join(ART,'asset-receipts.json')))){
    const r=await request.request.get('http://127.0.0.1:18768/'+a.src);assert.equal(r.status(),200);const sha=crypto.createHash('sha256').update(await r.body()).digest('hex');assert.equal(sha,a.sha256);hashes.push({key,sha256:sha});
  }
  for(const width of [1280,390,320]){
    const c=await browser.newContext({viewport:{width,height:900}}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:18768/');await p.waitForFunction(()=>window.townEditor);
    const data=await p.evaluate(()=>townEditor.exportData());assert.deepEqual(await p.evaluate(()=>townEditor.getState().entities),grid.validate(scene.initialLayout).entities);assert.equal(data.map.buildingStyleRevision,REV);assert.equal(data.entities.length,17);assert.equal(data.map.renderPlacements.filter(e=>e.groundFootprint).length,6);
    for(const id of ['smith-building','weapon-seller-npc','smith-npc'])assert.equal(data.entities.find(e=>e.id===id).flip,false);
    assert.equal(scene.fixedProps.filter(p=>p.role==='lamp').length,0);
    const validation=await p.evaluate(async doc=>{const r=await fetch('http://127.0.0.1:18774/api/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(doc)});return{httpStatus:r.status,body:await r.json()}},data);assert.equal(validation.httpStatus,200);assert.equal(validation.body.ok,true);
    await p.screenshot({path:path.join(REPORT,'installed-'+width+'.png')});
    await p.goto('http://127.0.0.1:18768/previous/');await p.waitForFunction(()=>window.townEditor);const prev=await p.evaluate(()=>townEditor.getState());assert.deepEqual(prev.entities.map(e=>[e.id,e.col,e.row,e.flip]),latest.entities.map(e=>[e.id,e.col,e.row,e.flip]));
    await p.goto('http://127.0.0.1:18768/preview/');await p.waitForFunction(()=>window.townWalkPreview);assert.equal(await p.evaluate(()=>townWalkPreview.getData().routes.length),11);
    results.push({width,entities:17,groundParcels:6,lamps:0,weaponGroupRightDown:true,latestSavedLayoutMigrated:true,previousLayoutPreserved:true,validation,previewRoutes:11});await c.close();
  }
  const legacyContext=await browser.newContext(),legacyPage=await legacyContext.newPage();legacyPage.on('pageerror',e=>errors.push(e.message));await legacyPage.goto('http://127.0.0.1:18778/');await legacyPage.waitForFunction(()=>window.townEditor);await legacyPage.locator('#file-input').setInputFiles(path.join(ART,'references/uploaded-layout-37.json'));await legacyPage.waitForFunction(()=>document.getElementById('status').textContent.includes('已按新建筑基座归格'));const imported=await legacyPage.evaluate(()=>townEditor.getState());assert.equal(imported.entities.length,17);const old37=read(path.join(ART,'references/uploaded-layout-37.json'));let transferred=0;for(const e of imported.entities){const q=old37.entities.find(q=>q.id===e.id);if(q){const d=scene.entities.find(q=>q.id===e.id).groundBuilding?1:0;assert.equal(e.col,q.col+d);assert.equal(e.row,q.row+d);transferred++}}await legacyContext.close();
  await request.close();await browser.close();assert.deepEqual(errors,[]);const result={status:'pass',scope:'Independent Chrome only; read-only public entry, HTTP assets, CORS validate; no save to user directories',results,httpAssets:hashes,uploaded37EntityLayoutImport:{status:'pass',supportedObjectsTransferred:transferred,currentObjectCount:17,deletedClutterRestored:false},errors};fs.writeFileSync(path.join(REPORT,'installed-browser-verification.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
})().catch(async e=>{console.error(e);await browser?.close();process.exitCode=1});
