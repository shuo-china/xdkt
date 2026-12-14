// Run through CUA developer CDP on the isolated QA origin. Renderer fixtures are restored.
(() => {
 const u=__project.ui,g=u.grid,skin=u.skin,t=n=>n.getComponent('cc.UITransform');
 const assert=(v,m)=>{if(!v)throw Error(m);},close=(a,b)=>Math.abs(a-b)<.001;
 const side=n=>t(n).width*Math.abs(n.worldScale.x),target=skin.equipmentFrameWorldSize;
 const frame=n=>{assert(close(side(n),target),n.name+' frame width');assert(close(t(n).height*Math.abs(n.worldScale.y),target),n.name+' frame height');};
 skin.alignEquipmentFrames();
 const tabs=u.tabs.map(n=>({x:n.position.x,width:t(n).width})),paperWidth=t(u.main.root).width/u.main.content.scale.x-32;
 assert(close(tabs[0].x-tabs[0].width/2,-paperWidth/2),'Category left alignment');
 assert(close(tabs[4].x+tabs[4].width/2,paperWidth/2),'Category right alignment');
 assert(tabs.every(v=>close(v.width,tabs[0].width)),'Equal category widths');
 assert(close(u.preview.body.scale.x,.58),'Keep character scale');
 assert(u.preview.root.children.filter(n=>n.name==='Shadow').length===1,'One shadow');
 const worn=u.worn.map(v=>({slot:v.slot,x:v.cell.root.worldPosition.x,y:v.cell.root.worldPosition.y,frame:side(v.cell.root)}));
 assert(worn.length===8,'Eight worn slots');u.worn.forEach(v=>frame(v.cell.root));
 const positions=Object.fromEntries(worn.map(v=>[v.slot,v]));
 assert(close(positions.outfit.x-positions.weapon.x,target*126/112),'Worn horizontal backpack gap');
 assert(close(positions.weapon.y-positions.necklace.y,target*126/112),'Worn vertical backpack gap');
 assert(!u.equipmentPage.children.some(n=>/Backdrop|Courtyard/.test(n.name)),'Plain character background');
 const items=g.items,offset=g.getOffset(),selected=g.selectedId,rows=[],icons=[];
 try {
  const fixture=__project.store.items;assert(fixture.length===63,'Actual catalog fixture');
  g.setItems(fixture);skin.alignEquipmentFrames();
  assert(close(t(g.root).width,616),'Same five-column width as backpack');
  assert(close(t(g.root).width*Math.abs(g.root.worldScale.x),target*616/112),'Same rendered grid span');
  const sample=g.cells[0];
  for(const item of [...fixture,...__project.store.recoveryStones]) {
   sample.bind(item);skin.alignEquipmentFrames();frame(sample.root);
   const n=sample.root.getChildByName('EquipmentIcon'),a=t(n);
   icons.push({id:item.id,width:a.width*n.worldScale.x,height:a.height*n.worldScale.y,x:n.worldPosition.x-sample.root.worldPosition.x,y:n.worldPosition.y-sample.root.worldPosition.y,angle:n.angle});
  }
  for(const requested of [0,126,630,100000]) {
   g.setOffset(requested);skin.alignEquipmentFrames();
   const cells=g.cells.filter(c=>c.root.active),actualOffset=g.getOffset(),start=Math.max(0,Math.floor(actualOffset/126)-1)*5;
   assert(cells[0].item.id===fixture[start].id,'Scroll reuse start');
   cells.forEach((c,i)=>{const index=start+i,x=c.root.position.x,y=c.root.position.y;frame(c.root);
    assert(c.item.id===fixture[index].id,'No missing/duplicate/stale items');
    assert(close(x,-252+index%5*126),'Exactly five backpack-spaced columns');
    assert(close(y,-56-Math.floor(index/5)*126),'Backpack-spaced rows');
    assert(x-56>=-308-.001&&x+56<=308+.001,'Frame inside mask');
   });
   if(requested===100000)assert(cells.at(-1).item.id===fixture.at(-1).id,'Last item reachable');
   rows.push({requested,offset:actualOffset,first:cells[0].item.id,last:cells.at(-1).item.id,count:cells.length});
  }
  g.setItems([]);assert(!g.cells.some(c=>c.root.active),'Empty category hides reused cells');
 } finally {g.setItems(items,offset);g.setSelected(selected);skin.alignEquipmentFrames();}
 return {passed:true,columns:5,frameWorldSize:target,tabs,worn,scrollChecks:rows,icons,catalogFixtureOnly:true};
})()
