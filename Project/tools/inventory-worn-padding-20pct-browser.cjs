// Reuse real backpack browsing coverage and add all worn-slot subject-fit checks.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
let source=fs.readFileSync(path.join(__dirname,'backpack-subject-browser.cjs'),'utf8');
source=source.replaceAll('backpack-subject-unified-20261113','inventory-worn-padding-20pct-20261113');
source=source.replace('v.size*.76','v.size*.60');
source=source.replace('trim:s.trim,quantity:cell.quantity.string','trim:s.trim,quantity:cell.quantity.string,ownedCount:cell.stack.quantity,detailCount:detail?b.detailCount.string:null');
source=source.replace('function validate(v){',`function validate(v){
 if(v.ownedCount!==undefined){assert(!v.quantity.includes('未拥有'));if(v.ownedCount===0)assert.equal(v.quantity,'');}
 if(v.detailCount!==null&&v.detailCount!==undefined)assert(!v.detailCount.includes('未拥有'));`);
source=source.replace("assert.equal(await p.evaluate(()=>__project.ui.worn.length),8);",`assert.equal(await p.evaluate(()=>__project.ui.worn.length),8);
   const wornRows=await p.evaluate(()=>{
    const {ui,store}=__project,rows=[];
    for(const item of [...store.items,...store.recoveryStones]){
     for(const worn of ui.worn.filter(w=>w.slot.replace(/Left|Right/,'')===item.kind)){
      worn.cell.bind(item);const n=worn.cell.root.getChildByName('EquipmentIcon'),t=n.getComponent('cc.UITransform'),s=n.getComponent('cc.Sprite');
      rows.push({id:item.id,slot:worn.slot,width:t.width,height:t.height,x:n.position.x,y:n.position.y,rotation:n.angle,size:worn.cell.size,trim:s.trim});
     }
    }
    ui.refresh();
    for(const worn of ui.worn){const kind=worn.slot.replace(/Left|Right/,'');const choices=kind==='bloodstone'?store.recoveryStones:store.items.filter(i=>i.kind===kind);worn.cell.bind(worn.slot.endsWith('Right')?choices.at(-1):choices[0]);}
    return rows;
   });
   if(!before)wornRows.forEach(validate);await frame(p);
   await p.screenshot({path:path.join(out,(before?'before-':'')+width+'-worn-filled.png')});
   await p.evaluate(()=>__project.ui.refresh());await frame(p);
   const actualWorn=await p.evaluate(()=>__project.ui.snapshot().worn);
   for(const worn of actualWorn){
    await click(p,'Worn-'+worn.slot);
    if(worn.item){assert.equal(await p.evaluate(()=>__project.ui.state.detail?.itemId),worn.item);await p.keyboard.press('Escape');await frame(p);}
   }`);
source=source.replace('storageUnchanged:true,errors,warnings','storageUnchanged:true,wornRows,errors,warnings');
const run=new Module(__filename,module);run.filename=__filename;run.paths=module.paths;run._compile(source,__filename);
