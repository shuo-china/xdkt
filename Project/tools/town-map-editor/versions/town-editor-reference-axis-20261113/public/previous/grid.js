(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TownGrid=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const copy=v=>JSON.parse(JSON.stringify(v)),EPS=1e-6;
 function model(scene){
  const axis=!!scene.directionPolicy,g=scene.grid,byId=new Map(scene.entities.map(e=>[e.id,e]));
  const blocked=new Map(g.blockedCells.map(c=>[c.col+','+c.row,c.reason]));
  const det=g.u[0]*g.v[1]-g.v[0]*g.u[1];
  function world(col,row){return {x:g.origin[0]+g.u[0]*col+g.v[0]*row,y:g.origin[1]+g.u[1]*col+g.v[1]*row}}
  function tile(x,y){const dx=x-g.origin[0],dy=y-g.origin[1];return {col:(dx*g.v[1]-dy*g.v[0])/det,row:(dy*g.u[0]-dx*g.u[1])/det}}
  function spec(id){const e=byId.get(id);if(!e)throw Error('未知物件');return e.placement}
  function cells(e){const p=spec(e.id),out=[];for(let row=e.row;row<e.row+p.depth;row++)for(let col=e.col;col<e.col+p.width;col++)out.push({col,row});return out}
  function located(e,col=e.col,row=e.row){
   if(!Number.isInteger(col)||!Number.isInteger(row))throw Error('位置必须是整数格');
   const p=spec(e.id),person=p.mode==='cell-center',a=world(col+(person?.5:p.mode==='footprint-center'?p.width/2:p.width),row+(person?.5:p.mode==='footprint-center'?p.depth/2:p.depth));
   const offset=p.groundAnchor;return {...e,col,row,x:a.x-offset[0]*(e.flip?-1:1),y:a.y-offset[1],scale:1,...(axis?{facingAxis:e.flip?'v+':'u+',rotation:0}:{})};
  }
  function anchor(e){const p=spec(e.id);return {x:e.x+p.groundAnchor[0]*(e.flip?-1:1),y:e.y+p.groundAnchor[1]}}
  function nearest(e){const p=spec(e.id),a=anchor(e),t=tile(a.x,a.y),person=p.mode==='cell-center';return located(e,Math.round(t.col-(person?.5:p.mode==='footprint-center'?p.width/2:p.width)),Math.round(t.row-(person?.5:p.mode==='footprint-center'?p.depth/2:p.depth)))}
  function reason(e,entities){
   const p=spec(e.id);
   if(e.col<g.min||e.row<g.min||e.col+p.width>g.max||e.row+p.depth>g.max)return '超出城墙内的可摆放范围';
   if(g.allowOccupiedPlacement||e.hidden)return null;
   const occupied=new Set(cells(e).map(c=>c.col+','+c.row));
   for(const key of occupied)if(blocked.has(key))return '该格有'+blocked.get(key)+'，请换一格';
   for(const other of entities){if(other.id===e.id||other.hidden)continue;for(const c of cells(other))if(occupied.has(c.col+','+c.row))return '与'+byId.get(other.id).label+'的占地重叠'}
   return null;
  }
  function validRow(e){
   if(axis&&((e.rotation!==undefined&&e.rotation!==0)||(e.facingAxis!==undefined&&e.facingAxis!==(e.flip?'v+':'u+'))))throw Error('人物和建筑只能朝向贴片的正交轴，禁止自由旋转');
   if(!e||!byId.has(e.id)||!Number.isInteger(e.col)||!Number.isInteger(e.row)||e.scale!==1||typeof e.flip!=='boolean'||typeof e.hidden!=='boolean')throw Error('物件格坐标、比例或状态无效');
   const q=located({id:e.id,col:e.col,row:e.row,x:e.x,y:e.y,scale:1,flip:e.flip,hidden:e.hidden});if(!Number.isFinite(e.x)||!Number.isFinite(e.y)||Math.abs(e.x-q.x)>EPS||Math.abs(e.y-q.y)>EPS)throw Error('物件必须对齐网格；不能保存自由坐标');return q;
  }
  function validate(data){
   if(data.schema!=='top-heroes-town-editor.v1'||data.gridPolicy?.version!==1||data.gridPolicy.id!==g.id)throw Error('不是当前整格编辑器的布局');
   if(!Array.isArray(data.entities)||data.entities.length!==byId.size||new Set(data.entities.map(e=>e.id)).size!==byId.size)throw Error('物件数量或编号不匹配');
   const entities=data.entities.map(validRow);for(const e of entities){const why=reason(e,entities);if(why)throw Error(byId.get(e.id).label+'：'+why)}return {entities};
  }
  function migrate(data){
   if(!data||!Array.isArray(data.entities)||data.entities.length!==byId.size||new Set(data.entities.map(e=>e.id)).size!==byId.size)throw Error('旧布局物件数量或编号不匹配');
   const source=data.entities.map(e=>{if(!byId.has(e.id)||!Number.isFinite(e.x)||!Number.isFinite(e.y)||Math.abs(e.x)>32768||Math.abs(e.y)>32768)throw Error('旧布局坐标无效');return {id:e.id,x:e.x,y:e.y,scale:1,flip:!!e.flip,hidden:!!e.hidden}});
   const order=[...source].sort((a,b)=>(a.hidden?3:byId.get(a.id).kind==='landmark'?0:byId.get(a.id).kind==='building'?1:2)-(b.hidden?3:byId.get(b.id).kind==='landmark'?0:byId.get(b.id).kind==='building'?1:2));
   const placed=[],changes=[];
   for(const e of order){const target=nearest(e),candidates=[];for(let row=g.min;row<g.max;row++)for(let col=g.min;col<g.max;col++)candidates.push({col,row,d:(col-target.col)**2+(row-target.row)**2});
    candidates.sort((a,b)=>a.d-b.d||a.row-b.row||a.col-b.col);let best=null;
    for(const c of candidates){const q=located(e,c.col,c.row);if(!reason(q,placed)){best=q;break}}
    if(!best)throw Error('没有足够空格放置 '+byId.get(e.id).label);placed.push(best);
    if(Math.hypot(best.x-e.x,best.y-e.y)>EPS)changes.push({id:e.id,from:{x:e.x,y:e.y},to:{col:best.col,row:best.row,x:best.x,y:best.y}});
   }
   return {entities:source.map(e=>placed.find(q=>q.id===e.id)),migration:changes};
  }
  function move(state,id,col,row,extra={}){const e=state.entities.find(e=>e.id===id);if(!e)throw Error('先选择物件');const next=located({...e,...extra},col,row),why=reason(next,state.entities);return why?{ok:false,reason:why}:{ok:true,entity:next}}
  return {grid:g,spec,world,tile,cells,located,anchor,nearest,validate,migrate,move,reason,copy};
 }
 return {model};
});
