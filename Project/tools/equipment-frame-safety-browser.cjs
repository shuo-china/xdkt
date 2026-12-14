// Reuse the six-color GPU and category/storage checks with this revision's before atlas.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/equipment-frame-safety-20261113');
fs.mkdirSync(out,{recursive:true});
let source=fs.readFileSync(path.join(__dirname,'equipment-frames-flat-first-gpu.cjs'),'utf8');
source=source.replaceAll('equipment-frames-flat-first-20261113','equipment-frame-safety-20261113');
source=source.replace("assert.equal(await storage(p),initial,'Read-only category browsing storage');", `assert.equal(await storage(p),initial,'Read-only category browsing storage');
  if(!beforeStyle){
   const id=await p.evaluate(()=>__project.ui.grid.cells.find(c=>c.root.active)?.item?.id);
   if(id){await click(p,'InventoryItem-'+id);assert.equal(await p.evaluate(()=>__project.ui.state.detail?.itemId),id);
    await p.screenshot({path:path.join(out,width+'-detail.png')});await p.keyboard.press('Escape');await frame(p);
    assert.equal(await p.evaluate(()=>__project.ui.state.depth),1);assert.equal(await storage(p),initial);}
  }`);
source=source.replace("ui.worn.find(w=>w.slot==='ringLeft').cell.root.children.forEach(c=>c.active=false);", `ui.worn.find(w=>w.slot==='ringLeft').cell.root.children.forEach(c=>c.active=false);
   ui.grid.cells.find(c=>c.root.active).setSelected(true);`);
const run=new Module(__filename,module);run.filename=__filename;run.paths=module.paths;run._compile(source,__filename);
