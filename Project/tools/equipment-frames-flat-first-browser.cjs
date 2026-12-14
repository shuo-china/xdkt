// Run the existing equipment-size regression in a new report destination.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/equipment-frames-flat-first-20261113');
fs.mkdirSync(out,{recursive:true});
// Release each browser's large outfit/weapon catalog before the next viewport.
if(!process.env.EQUIPMENT_FRAME_VIEWPORT){
 const {spawnSync}=require('node:child_process'),all=[];
 for(const size of process.argv.includes('--before')?['390,844']:['1280,900','390,844','320,568']){
  const child=spawnSync(process.execPath,[__filename,...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,EQUIPMENT_FRAME_VIEWPORT:size}});
  if(child.status!==0){process.exitCode=child.status||1;break;}
  const file=path.join(out,process.argv.includes('--before')?'before-validation.json':'size-validation.json');
  const rows=JSON.parse(fs.readFileSync(file));all.push(...rows);
  fs.copyFileSync(file,path.join(out,(process.argv.includes('--before')?'before-':'')+'size-validation-'+size.split(',')[0]+'.json'));
 }
 if(!process.exitCode)fs.writeFileSync(path.join(out,process.argv.includes('--before')?'before-validation.json':'size-validation.json'),JSON.stringify(all,null,2));
}else{
let source=fs.readFileSync(path.join(__dirname,'inventory-redesign-browser-test.cjs'),'utf8');
if(process.env.PROJECT_TEST_URL)source=source.replaceAll('http://127.0.0.1:9400/',process.env.PROJECT_TEST_URL);
source=source.replace("before?[[390,844]]:[[1280,900],[390,844],[320,568]]",'['+JSON.stringify(process.env.EQUIPMENT_FRAME_VIEWPORT.split(',').map(Number))+']');
source=source.replace("const report=path.join(root,'reports',active?active.version:'equipment-independent-scale-20261102');", "const report=path.join(root,'reports/equipment-frames-flat-first-20261113');");
source=source.replace("path.join(report,'alpha-bounds.json')", "path.join(root,'reports',active.version,'alpha-bounds.json')");
// Production sorts by rank; the older harness used catalog insertion order for scrolling.
source=source.replace("const list=catalog.items.filter(i=>i.kind===kind);", "const list=catalog.items.filter(i=>i.kind===kind).sort((a,b)=>a.rank-b.rank);");
source=source.replace('await p.waitForFunction(()=>window.__demoReady);','await p.waitForFunction(()=>window.__demoReady,null,{timeout:60000});');
source=source.replace("await click('InventoryItem-'+item.id);", `await click('InventoryItem-'+item.id);
    if(!await p.evaluate(()=>!!__project.ui.state.detail)){
     await p.screenshot({path:path.join(report,'qa-first-detail-failure.png')});
     const diagnostics=await p.evaluate(()=>({state:__project.ui.snapshot(),screen:{w:innerWidth,h:innerHeight}}));
     fs.writeFileSync(path.join(report,'qa-first-detail-failure.json'),JSON.stringify({item:item.id,width,height,diagnostics},null,2));
     throw Error('Physical detail click did not open '+item.id+' at '+width+'x'+height);
    }`);
const run=new Module(__filename,module);run.filename=__filename;run.paths=module.paths;run._compile(source,__filename);
}
