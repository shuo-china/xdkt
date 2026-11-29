// Evaluate through CUA's scoped developer CDP on the isolated QA origin.
(() => {
 const u=__project.ui,g=u.grid,s=u.skin,t=n=>n.getComponent('cc.UITransform');
 const check=(v,m)=>{if(!v)throw Error(m);},close=(a,b)=>Math.abs(a-b)<.001;
 s.alignEquipmentFrames();
 const target=s.equipmentFrameWorldSize,paper=t(u.main.root).width*u.main.root.worldScale.x;
 const rect=n=>({left:n.worldPosition.x-t(n).width*n.worldScale.x/2,right:n.worldPosition.x+t(n).width*n.worldScale.x/2,center:n.worldPosition.x,size:t(n).width*n.worldScale.x});
 check(close(target/paper,124/720),'124px reference scale');check(t(u.main.root).height===1644,'Taller popup retained');
 const worn=u.worn.map(v=>({slot:v.slot,...rect(v.cell.root)}));check(worn.length===8,'Eight worn slots');worn.forEach(v=>check(close(v.size,target),'Worn size'));
 const tabs=u.tabs.map(rect),view=rect(g.root);check(close(tabs[0].left,view.left)&&close(tabs[4].right,view.right),'Category edges aligned');
 const old=g.items,offset=g.getOffset(),selected=g.selectedId,scroll=[],icons=[];
 try {
  g.setItems(__project.store.items);s.alignEquipmentFrames();
  const first=g.cells.filter(c=>c.root.active).slice(0,5).map(c=>rect(c.root));
  check(first.length===5,'Five columns');first.forEach((v,i)=>{check(close(v.size,target),'List size');check(close(v.center,tabs[i].center),'Column aligned');if(i)check(close(v.left-first[i-1].right,target*14/124),'14px gap');});
  check(close(first[0].left,view.left)&&close(first[4].right,view.right),'Frames inside viewport');
  const sample=g.cells[0];
  for(const item of [...__project.store.items,...__project.store.recoveryStones]){
   sample.bind(item);s.alignEquipmentFrames();const n=sample.root.getChildByName('EquipmentIcon'),a=t(n);
   icons.push({id:item.id,width:a.width*n.worldScale.x,height:a.height*n.worldScale.y,x:n.worldPosition.x-sample.root.worldPosition.x,y:n.worldPosition.y-sample.root.worldPosition.y,angle:n.angle});
  }
  for(const requested of [0,138,690,100000]){
   g.setOffset(requested);s.alignEquipmentFrames();const cells=g.cells.filter(c=>c.root.active),start=Math.max(0,Math.floor(g.getOffset()/138)-1)*5;
   cells.forEach((c,i)=>{const index=start+i;check(c.item.id===__project.store.items[index].id,'No skipped/duplicate entries');check(close(c.root.position.x,-276+index%5*138),'Centered columns');check(close(c.root.position.y,-62-Math.floor(index/5)*138),'Row pitch');});
   if(requested===100000)check(cells.at(-1).item.id===__project.store.items.at(-1).id,'Last item reachable');scroll.push({requested,offset:g.getOffset(),count:cells.length});
  }
 } finally {g.setItems(old,offset);g.setSelected(selected);s.alignEquipmentFrames();}
 return {passed:true,target,referenceFrame:124,columns:5,gap:14,tabs,view,worn,icons,scroll,previewFit:u.preview.root.scale.x};
})()
