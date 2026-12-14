// CUA flow reference: paste the function directly after setting up its CUA helpers.
// CUA does not permit eval/code generation from file strings.
(async (width,height) => {
 await viewport.set({width:width*2,height:height*2});await tab.reload();
 await ev('new Promise((resolve,reject)=>{const end=Date.now()+18000;function poll(){if(window.__demoReady&&window.__project?.ui)return resolve(true);if(Date.now()>end)return reject(Error("Game load timeout"));requestAnimationFrame(poll);}poll();})');
 const close=(a,b)=>Math.abs(a-b)<.001;
 if(await ev('__project.ui.state.page')!=='backpack'){await clickName('BottomNav-backpack');await ready();await frames();}
 const bag=await ev(`(()=>{const u=__project.ui,b=u.backpack;u.skin.alignEquipmentFrames();const c=b.cells.find(c=>c.stack&&c.root.active),t=c.root.getComponent('cc.UITransform');return {frameWorldSize:t.width*c.root.worldScale.x,stepWorld:126*b.content.worldScale.x};})()`);
 await io.writeFile(reportRoot+'/final-'+width+'-backpack.png',await tab.screenshot({fullPage:false}));
 await clickName('BottomNav-equipment');await frames();
 const result=await ev(checkSource);if(!close(result.frameWorldSize,bag.frameWorldSize))throw Error('Backpack size mismatch '+JSON.stringify({bag,result:result.frameWorldSize}));
 const details=[],worn=[];
 for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
  await clickName('Category-'+kind);await frames();if(await ev('__project.ui.category')!==kind)throw Error('Wrong category');
  const first=await ev('__project.ui.grid.cells.find(c=>c.root.active&&c.item)?.root.name||null');
  if(first){await clickName(first);await frames();details.push({kind,frames:await measureFrames()});await tab.pressKey(null,'Escape');await frames();}
 }
 for(const slot of ['weapon','outfit','necklace','bloodstone','braceletLeft','braceletRight','ringLeft','ringRight']){
  const item=await ev('__project.store.get('+JSON.stringify(slot)+')?.id||null');await clickName('Worn-'+slot);await frames();
  if(item){if(await ev('__project.ui.state.detail?.itemId')!==item)throw Error('Worn detail mismatch');await measureFrames();await tab.pressKey(null,'Escape');await frames();}worn.push(slot);
 }
 await clickName('Category-weapon');await ev('__project.ui.grid.setItems(__project.store.items.filter(i=>i.kind===\'weapon\'));__project.ui.skin.alignEquipmentFrames();true');await frames();
 await io.writeFile(reportRoot+'/final-'+width+'-five-columns.png',await tab.screenshot({fullPage:false}));await ev('__project.ui.refresh();true');await frames();
 await io.writeFile(reportRoot+'/final-'+width+'-equipment.png',await tab.screenshot({fullPage:false}));
 await clickName('Worn-weapon');await frames();await io.writeFile(reportRoot+'/final-'+width+'-detail.png',await tab.screenshot({fullPage:false}));
 await clickName('DetailReplaceAction');await frames();
 const replacement=await ev(`(()=>{const u=__project.ui,r=u.replacement,C=u.detail.cell.constructor,c=new C(r.content,u.skin,'ReplacementFixture',112,()=>{});try{c.bind(__project.store.items[0]);u.skin.alignEquipmentFrames();return c.root.getComponent('cc.UITransform').width*c.root.worldScale.x;}finally{c.root.destroy();}})()`);
 if(!close(replacement,result.frameWorldSize))throw Error('Replacement size mismatch');await clickName('EquipmentReplacementCancel');await frames();await tab.pressKey(null,'Escape');await frames();
 await ev('__project.ui.showEquipmentEnhancement().then(()=>true)');await frames();if(!await ev('__project.ui.enhancementPanel.active'))throw Error('Enhancement not active');
 const enhancementGrid=await measureFrames(),firstEnhance=await ev('__project.ui.enhancementPanel.cells.find(c=>c.root.active)?.root.name');await clickName(firstEnhance);await frames();
 const enhancementDetail=await measureFrames();await io.writeFile(reportRoot+'/final-'+width+'-enhancement-detail.png',await tab.screenshot({fullPage:false}));
 await clickName('EnhancementDetailClose');await frames();await clickName('BottomNav-equipment');await frames();await ev('__project.ui.showEquipmentRecycle().then(()=>true)');await frames();
 if(!await ev('__project.ui.recyclePanel.active'))throw Error('Recycle not active');
 const recycle=await ev(`(()=>{const u=__project.ui,r=u.recyclePanel;try{r.model.setItems(__project.store.items);r.content.getComponent('cc.UITransform').height=Math.max(r.gridHeight,Math.ceil(r.model.items.length/5)*126-14);r.renderCells();u.skin.alignEquipmentFrames();return r.cells.filter(v=>v.cell.root.active).slice(0,5).map(({cell})=>({width:cell.root.getComponent('cc.UITransform').width*cell.root.worldScale.x,x:cell.root.worldPosition.x,y:cell.root.worldPosition.y}));}finally{r.refresh();}})()`);
 if(recycle.length!==5||recycle.some(c=>!close(c.width,result.frameWorldSize)))throw Error('Recycle size mismatch');for(let i=1;i<5;i++)if(!close(recycle[i].x-recycle[i-1].x,bag.stepWorld))throw Error('Recycle gap mismatch');
 await tab.pressKey(null,'Escape');await frames();await clickName('BottomNav-backpack');await frames();const bagFirst=await ev('__project.ui.backpack.cells.find(c=>c.root.active&&c.stack)?.root.name');
 await clickName(bagFirst);await frames();const backpackDetail=await measureFrames();await tab.pressKey(null,'Escape');await frames();await clickName('BottomNav-equipment');await frames();
 const pose=await ev(`(()=>{const u=__project.ui,l=u.worn.find(w=>w.slot==='outfit').cell.root,r=u.worn.find(w=>w.slot==='braceletLeft').cell.root;return {fit:u.preview.root.scale.x,x:u.preview.root.position.x,y:u.preview.root.position.y,left:l.position.x+l.getComponent('cc.UITransform').width*l.scale.x/2,right:r.position.x-r.getComponent('cc.UITransform').width*r.scale.x/2,top:-16,bottom:u.tabs[0].position.y+28};})()`);
 const unchanged=await storage()===savedStorage;if(!unchanged)throw Error('Storage changed');
 return {width,height,...result,backpack:bag,categoryDetails:details,wornClicks:worn,replacementFrame:replacement,enhancementGrid,enhancementDetail,recycle,backpackDetail,pose,storageUnchanged:unchanged};
})
