'use strict';
const $=id=>document.getElementById(id), c=$('canvas'), ctx=c.getContext('2d');
const S={scene:null,all:[],by:new Map(),changed:{},images:new Map(),history:[],future:[],selected:null,filter:new URLSearchParams(location.search).get('type')==='npc'?'npc':'all',panMode:false,showGrid:true,space:false,zoom:.2,fitZoom:.2,ox:0,oy:0,gesture:null,dirty:false};
const categories=['building','npc','tree','decor','fixed'];
const types={all:'全部',building:'建筑',npc:'NPC',tree:'树木',decor:'摆件'};
const precision=x=>Math.round(x*10000)/10000, clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), num=Number.isFinite;
const basePos=p=>[precision(p.x),precision(p.y)], live=p=>S.changed[p.id]||basePos(p), cacheKey=()=> 'mengzhong-layout:'+S.scene.base;
function say(t){$('hint').textContent=t;}
function save(){try{localStorage.setItem(cacheKey(),JSON.stringify(S.changed));}catch{}}
function draft(v){if(v&&typeof v==='object'&&!Array.isArray(v)){return Object.fromEntries(Object.entries(v).filter(([id,xy])=>S.by.get(id)?.type!=='fixed'&&S.by.has(id)&&Array.isArray(xy)&&xy.length===2&&xy.every(num)&&valid(xy)&&different(S.by.get(id),xy)).map(([id,xy])=>[id,xy.map(precision)]));}return {};}
const different=(p,xy)=>{const start=basePos(p);return xy[0]!==start[0]||xy[1]!==start[1];};
function valid([x,y]){const [l,t,r,b]=S.scene.limits;return x>=l&&x<=r&&y>=t&&y<=b;}
function indices(x,y){const g=S.scene.grid;return [Math.floor((x-g.originX)/g.stepX+1e-8),Math.floor((y-g.originY)/g.stepY+1e-8)];}
function center(col,row){const g=S.scene.grid;return [precision(g.originX+(col+.5)*g.stepX),precision(g.originY+(row+.5)*g.stepY)];}
function bound(x,y){const [l,t,r,b]=S.scene.limits,g=S.scene.grid;
 const [col,row]=indices(x,y);
 const lc=Math.max(0,Math.ceil((l-g.originX)/g.stepX-.5)),rc=Math.min(g.cols-1,Math.floor((r-g.originX)/g.stepX-.5));
 const tr=Math.max(0,Math.ceil((t-g.originY)/g.stepY-.5)),br=Math.min(g.rows-1,Math.floor((b-g.originY)/g.stepY-.5));
 return center(clamp(col,lc,rc),clamp(row,tr,br));}
function set(p,xy){if(!different(p,xy)){delete S.changed[p.id];return;}S.changed[p.id]=xy;}
function snapshot(){return structuredClone(S.changed);}
function equal(a,b){const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(id=>b[id]?.[0]===a[id][0]&&b[id]?.[1]===a[id][1]);}
function record(old){if(!equal(old,S.changed)){S.history.push(old);if(S.history.length>80)S.history.shift();S.future=[];save();}sync();}
function history(dir){const from=dir<0?S.history:S.future,to=dir<0?S.future:S.history;if(!from.length)return;to.push(snapshot());S.changed=from.pop();save();sync();say(dir<0?'已撤销':'已重做');}
function schedule(){if(S.dirty)return;S.dirty=true;requestAnimationFrame(()=>{S.dirty=false;draw();});}
function sync(renderList=true){
 if(renderList)list();
 const p=S.by.get(S.selected);$('details').hidden=!p;$('empty').hidden=!!p;
 if(p){$('selection').textContent=p.n;const [x,y]=live(p);$('x').value=x;$('y').value=y;$('reset').disabled=!S.changed[p.id];const [col,row]=indices(x,y);$('cell').textContent='第 '+(col+1)+' 列 / 第 '+(row+1)+' 行';}
 $('undo').disabled=!S.history.length;$('redo').disabled=!S.future.length;
 $('status').textContent=Object.keys(S.changed).length?'已移动 '+Object.keys(S.changed).length+' 项':'暂无移动';
 $('zoom').textContent=Math.round(100*S.zoom/S.fitZoom)+'%';schedule();
}
function create(tag,t,cls){const n=document.createElement(tag);if(t)n.textContent=t;if(cls)n.className=cls;return n;}
function chips(){const f=$('filters');f.replaceChildren();for(const [v,k] of Object.entries(types)){const b=create('button',k);b.setAttribute('aria-pressed',String(v===S.filter));b.addEventListener('click',()=>{S.filter=v;chips();list();schedule();});f.append(b);}}
function chosen(p){return p.type!=='fixed'&&(S.filter==='all'||p.type===S.filter);}
function list(){const box=$('list'),scroll=box.scrollTop,search=$('search').value.trim().toLowerCase(),shown=S.all.filter(p=>chosen(p)&&(!search||(p.n+' '+p.assetId).toLowerCase().includes(search)));
 box.replaceChildren();$('count').textContent=shown.length+' 项';if(!shown.length){box.append(create('p','没有匹配的物件'));return;}
 for(const p of shown){const b=create('button',null,'row');b.dataset.id=p.id;b.setAttribute('aria-pressed',String(S.selected===p.id));const img=create('img');img.src=p.url;img.alt='';img.loading='lazy';b.append(img,create('span',p.n));if(S.changed[p.id])b.append(create('i','•'));b.onclick=()=>select(p,true);box.append(b);}box.scrollTop=scroll;
}
function select(p,focus=false){S.selected=p?.id??null;
 if(focus&&p){const [x,y]=live(p);S.zoom=Math.max(S.zoom,Math.min(.7,S.fitZoom*2.2));S.ox=c.clientWidth/2-x*S.zoom;S.oy=c.clientHeight*.63-y*S.zoom;say('已定位 '+p.n+'，拖动调整位置');}
 sync();
}
function fit(){const [l,t,r,b]=S.scene.bounds;S.zoom=S.fitZoom=Math.min(c.clientWidth/(r-l),c.clientHeight/(b-t))*.94;S.ox=(c.clientWidth-(r+l)*S.zoom)/2;S.oy=(c.clientHeight-(b+t)*S.zoom)/2;sync(false);}
function zoom(f,x=c.clientWidth/2,y=c.clientHeight/2){const old=S.zoom;S.zoom=clamp(old*f,S.fitZoom*.64,Math.max(1.5,S.fitZoom*7));S.ox=x-(x-S.ox)*S.zoom/old;S.oy=y-(y-S.oy)*S.zoom/old;sync(false);}
function pScreen(e){const r=c.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
function world([x,y]){return [(x-S.ox)/S.zoom,(y-S.oy)/S.zoom];}
function isVisible(x,y,w,h){return x+w> -S.ox/S.zoom && y+h> -S.oy/S.zoom&&x<(c.clientWidth-S.ox)/S.zoom&&y<(c.clientHeight-S.oy)/S.zoom;}
function sorted(){return [...S.all].sort((a,b)=>(b.rear-a.rear)||((a.depth+live(a)[1]-a.y)-(b.depth+live(b)[1]-b.y))||a.propIndex-b.propIndex);}
function drawGrid(){
 const g=S.scene.grid;if(!S.showGrid)return;
 const [left,top,right,bottom]=S.scene.limits,[vL,vT]=world([0,0]),[vR,vB]=world([c.clientWidth,c.clientHeight]);
 ctx.save();ctx.beginPath();ctx.rect(left,top,right-left,bottom-top);ctx.clip();ctx.lineWidth=.75/S.zoom;
 const stride=g.stepX*S.zoom>=8?1:8;
 for(const [horizontal,origin,step,lo,hi,edge,far] of [[false,g.originX,g.stepX,Math.max(left,vL),Math.min(right,vR),top,bottom],[true,g.originY,g.stepY,Math.max(top,vT),Math.min(bottom,vB),left,right]]){
  const k0=Math.ceil((lo-origin)/step/stride)*stride,k1=Math.floor((hi-origin)/step);
  for(let i=k0;i<=k1;i+=stride){const a=origin+i*step;ctx.strokeStyle=i%8===0?'rgba(255,244,196,.27)':'rgba(255,245,203,.15)';ctx.beginPath();
   if(horizontal){ctx.moveTo(edge,a);ctx.lineTo(far,a);}else{ctx.moveTo(a,edge);ctx.lineTo(a,far);}ctx.stroke();}
 }
 ctx.restore();
}
function draw(){
 const w=c.clientWidth,h=c.clientHeight,d=Math.min(window.devicePixelRatio||1,2);if(!w||!h)return;
 if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);}
 ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#152019';ctx.fillRect(0,0,w,h);if(!S.scene)return;
 ctx.translate(S.ox,S.oy);ctx.scale(S.zoom,S.zoom);ctx.imageSmoothingQuality='high';
 if(S.floor){const f=S.floor;ctx.drawImage(f.canvas,f.x,f.y,f.w,f.h);}
 for(const v of S.scene.tiles){if(S.floor?.tiles.has(v.url))continue;if(!isVisible(v.x,v.y,v.w,v.h))continue;const a=S.images.get(v.url);if(a?.img)ctx.drawImage(a.img,v.x,v.y,v.w+.4,v.h+.4);}
 drawGrid();
 for(const p of sorted()){const [x,y]=live(p);if(!isVisible(x-p.w,y-p.h,p.w*2,p.h*2))continue;const a=S.images.get(p.url);if(!a?.img)continue;
 ctx.save();ctx.translate(x,y);ctx.rotate(-p.angle*Math.PI/180);if(p.flip)ctx.scale(-1,1);const [bx,by]=p.visualBleed||[0,0];ctx.drawImage(a.img,-(p.pivot[0]+bx)*p.w,-(p.pivot[1]+by)*p.h,p.w*(1+2*bx),p.h*(1+2*by));ctx.restore();}
 const p=S.by.get(S.selected);if(p){const [x,y]=live(p);
 if(S.showGrid){const [col,row]=indices(x,y),g=S.scene.grid,gx=g.originX+col*g.stepX,gy=g.originY+row*g.stepY;ctx.fillStyle='rgba(255,205,120,.32)';ctx.fillRect(gx,gy,g.stepX,g.stepY);ctx.strokeStyle='#ffd884';ctx.lineWidth=1/S.zoom;ctx.strokeRect(gx,gy,g.stepX,g.stepY);}
 ctx.save();ctx.translate(x,y);ctx.rotate(-p.angle*Math.PI/180);if(p.flip)ctx.scale(-1,1);
 ctx.strokeStyle='#ffcd78';ctx.lineWidth=1.5/S.zoom;ctx.setLineDash([5/S.zoom,4/S.zoom]);ctx.strokeRect(-p.pivot[0]*p.w,-p.pivot[1]*p.h,p.w,p.h);ctx.setLineDash([]);ctx.fillStyle='#ffe4a8';ctx.beginPath();ctx.arc(0,0,4/S.zoom,0,Math.PI*2);ctx.fill();ctx.restore();}
}
function hit([x,y]){
 for(const p of sorted().reverse()){if(!chosen(p))continue;const [px,py]=live(p),a=S.images.get(p.url);if(!a?.alpha)continue;
 const angle=p.angle*Math.PI/180,u=x-px,v=y-py;const lx=(u*Math.cos(angle)-v*Math.sin(angle))*(p.flip?-1:1)+p.pivot[0]*p.w,ly=u*Math.sin(angle)+v*Math.cos(angle)+p.pivot[1]*p.h;
 if(lx<0||ly<0||lx>=p.w||ly>=p.h)continue;const [bx,by]=p.visualBleed||[0,0];const xx=Math.floor((lx/p.w+bx)*a.w/(1+2*bx)),yy=Math.floor((ly/p.h+by)*a.h/(1+2*by));if(a.alpha[(yy*a.w+xx)*4+3]>42)return p;}
 return null;
}
function end(e,cancel=false){const q=S.gesture;if(!q||q.pointer!==e.pointerId)return;S.gesture=null;
 if(q.kind==='move'){if(cancel){S.changed=q.before;sync();}else{record(q.before);if(q.active)say('已按格移动 '+q.p.n+'。布局未写入游戏。');}}
}
c.addEventListener('pointerdown',e=>{if(!S.scene||S.gesture||e.button===2)return;e.preventDefault();c.focus({preventScroll:true});
 const point=pScreen(e),at=world(point),p=(!S.panMode&&!S.space&&e.button===0)?hit(at):null;
 if(p){select(p);const [x,y]=live(p);S.gesture={kind:'move',p,dx:at[0]-x,dy:at[1]-y,old:[x,y],before:snapshot(),start:point,pointer:e.pointerId};}
 else{S.gesture={kind:'pan',start:point,ox:S.ox,oy:S.oy,pointer:e.pointerId};}c.setPointerCapture(e.pointerId);
});
c.addEventListener('pointermove',e=>{const q=S.gesture;if(!q||q.pointer!==e.pointerId)return;const p=pScreen(e),dx=p[0]-q.start[0],dy=p[1]-q.start[1];if(q.kind==='pan'){S.ox=q.ox+dx;S.oy=q.oy+dy;schedule();}else if(q.active||Math.hypot(dx,dy)>3){q.active=true;const [x,y]=world(p);set(q.p,bound(x-q.dx,y-q.dy));sync(false);}});
c.addEventListener('pointerup',e=>end(e));c.addEventListener('pointercancel',e=>end(e,true));
c.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0014),...pScreen(e));},{passive:false});
function commit(p,x,y){if(!p||!num(x)||!num(y))return;const old=snapshot();set(p,bound(x,y));record(old);}
for(const id of ['x','y'])$(id).addEventListener('change',()=>{const p=S.by.get(S.selected);if(p&&$('x').value!==''&&$('y').value!=='')commit(p,Number($('x').value),Number($('y').value));else sync(false);});
window.addEventListener('keydown',e=>{
 if(['INPUT','TEXTAREA','BUTTON'].includes(document.activeElement?.tagName)||!S.scene)return;
 if(e.code==='Space'){S.space=true;e.preventDefault();}
 if(e.key.toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();history(e.shiftKey?1:-1);return;}
 if(e.key.toLowerCase()==='y'&&(e.ctrlKey||e.metaKey)){e.preventDefault();history(1);return;}
 if(e.key==='Escape')return select(null);
 const move={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key],p=S.by.get(S.selected);
 if(move&&p){e.preventDefault();const [x,y]=live(p),step=e.shiftKey?5:1,[col,row]=indices(x,y),[nx,ny]=center(col+move[0]*step,row+move[1]*step);commit(p,nx,ny);}
});
window.addEventListener('keyup',e=>{if(e.code==='Space')S.space=false;});window.addEventListener('blur',()=>{S.space=false;});
function documentData(){return {schema:'xiaodao-town-layout.v1',mapId:S.scene.mapId,baseRevision:S.scene.revision,baseRegistrySha256:S.scene.base,coordinateSpace:'Cocos map source pixels; x increases right, y increases down',grid:{...S.scene.grid},exportedAt:new Date().toISOString(),changes:S.all.filter(p=>S.changed[p.id]).map(p=>{const [x,y]=live(p);return {id:p.id,propIndex:p.propIndex,assetId:p.assetId,editorId:p.editorId,name:p.n,from:{x:p.x,y:p.y,depth:p.depth},to:{x,y,depth:precision(p.depth+y-p.y),cell:(()=>{const [col,row]=indices(x,y),[cx,cy]=center(col,row);return cx===x&&cy===y?{col,row}:null;})()}};})};}
$('export').onclick=()=>{if(!S.scene)return;const data=documentData();const a=create('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));a.download='盟重布局-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);say('已导出 '+data.changes.length+' 项移动，把下载的 JSON 发给我即可。');};
$('file').onchange=async e=>{const f=e.target.files?.[0];e.target.value='';if(!f||!S.scene)return;try{
 if(f.size>500000)throw Error('布局文件过大');const j=JSON.parse(await f.text());
 if(j.schema!=='xiaodao-town-layout.v1'||j.mapId!==S.scene.mapId||j.baseRegistrySha256!==S.scene.base||!Array.isArray(j.changes))throw Error('文件不是这版盟重地图的布局');
 const next={},seen=new Set();for(const r of j.changes){const p=S.by.get(r.id);if(!p||p.type==='fixed'||p.assetId!==r.assetId||p.propIndex!==r.propIndex||seen.has(p.id)||!num(r.to?.x)||!num(r.to?.y)||!valid([r.to.x,r.to.y]))throw Error('有无效的物件或坐标');seen.add(p.id);next[p.id]=[r.to.x,r.to.y];}
 const old=snapshot();S.changed=draft(next);record(old);say('已导入 '+j.changes.length+' 项移动');
 }catch(err){say('导入失败：'+err.message);}
};
$('import').onclick=()=>$('file').click();$('undo').onclick=()=>history(-1);$('redo').onclick=()=>history(1);
$('grid').onclick=()=>{S.showGrid=!S.showGrid;$('grid').setAttribute('aria-pressed',String(S.showGrid));say(S.showGrid?'格线已显示。放大可看到每一小格。':'格线已隐藏，仍按游戏网格吸附。');schedule();};
$('fit').onclick=fit;$('minus').onclick=()=>zoom(.80);$('plus').onclick=()=>zoom(1.25);
$('mode').onclick=()=>{S.panMode=!S.panMode;$('mode').setAttribute('aria-pressed',String(S.panMode));say(S.panMode?'正在平移地图。再点一下可继续摆放。':'拖动按格吸附 · 方向键走一格 · 滚轮缩放');};
$('search').oninput=list;$('reset').onclick=()=>{const p=S.by.get(S.selected);if(p){const old=snapshot();delete S.changed[p.id];record(old);say('已恢复 '+p.n+' 的原位置');}};
async function load(url,mask){const img=new Image();img.src=url;await img.decode();let data={img};if(mask){let v=create('canvas'),w=v.width=Math.min(img.naturalWidth,192),h=v.height=Math.max(1,Math.round(img.naturalHeight*w/img.naturalWidth)),g=v.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,w,h);data={...data,w,h,alpha:g.getImageData(0,0,w,h).data};}S.images.set(url,data);}
(async()=>{
 const r=await fetch('/scene.json');if(!r.ok)throw Error('地图数据暂时不可用');S.scene=await r.json();S.all=[...S.scene.entities].sort((a,b)=>categories.indexOf(a.type)-categories.indexOf(b.type)||a.propIndex-b.propIndex);S.by=new Map(S.all.map(v=>[v.id,v]));
 try{S.changed=draft(JSON.parse(localStorage.getItem(cacheKey())||'{}'));}catch{}
 chips();fit();
 const near=S.scene.tiles.filter(v=>v.x<S.scene.bounds[2]&&v.x+v.w>S.scene.bounds[0]&&v.y<S.scene.bounds[3]&&v.y+v.h>S.scene.bounds[1]);
 const rest=S.scene.tiles.filter(v=>!near.includes(v));
 const main=new Map(near.map(v=>[v.url,false]));for(const v of S.all)main.set(v.url,!!main.get(v.url)||v.type!=='fixed');
 await Promise.all([...main].map(([u,a])=>load(u,a)));
 const fx=Math.min(...near.map(v=>v.x)),fy=Math.min(...near.map(v=>v.y)),fw=Math.max(...near.map(v=>v.x+v.w))-fx,fh=Math.max(...near.map(v=>v.y+v.h))-fy;
 const pitch=1024/near[0].w,canvas=create('canvas');canvas.width=Math.round(fw*pitch);canvas.height=Math.round(fh*pitch);
 const ground=canvas.getContext('2d',{alpha:false});for(const v of near){ground.drawImage(S.images.get(v.url).img,Math.round((v.x-fx)*pitch),Math.round((v.y-fy)*pitch),Math.round(v.w*pitch),Math.round(v.h*pitch));}
 S.floor={x:fx,y:fy,w:fw,h:fh,canvas,tiles:new Set(near.map(v=>v.url))};
 $('loading').hidden=true;sync();say('拖动按格吸附 · 方向键走一格 · 滚轮缩放');
 void Promise.allSettled(rest.map(v=>load(v.url,false))).then(schedule);
 new ResizeObserver(()=>schedule()).observe($('view'));
})().catch(e=>{$('loading').textContent='加载失败：'+e.message;say('请刷新，或重新启动本地布局网页。');});
