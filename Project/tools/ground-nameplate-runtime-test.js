/* Run against the current compiled game. Ground names are intentionally hidden. */
window.runGroundNameplateChecks=async function(){
 const p=window.__project,g=p.game,fx=g.equipmentDrops,check=(v,m)=>{if(!v)throw Error(m)},items=[];
 g.pauseController.set('nameplate-test',true);fx.clear();
 try{for(const item of p.store.items){
  const d=fx.spawn(item.id,{x:0,y:0});check(!d.tag.active,'fall name');
  fx.update(.5,false);check(!d.tag.active,'ground name '+item.name);
  fx.update(1.2,false);check(!d.tag.active,'collect name');
  fx.update(.5,false);check(fx.feed.rows.some(r=>r.root.active&&r.label.string===item.name),'left name '+item.name);
  items.push(item.name);fx.clear();
 }return{groundNamesHidden:true,leftEquipmentNames:true,items};}
 finally{fx.clear();g.pauseController.set('nameplate-test',false);}
};
