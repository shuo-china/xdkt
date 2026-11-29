// Transfer the approved Canvas geometry into root-space Spine meshes.
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),out=path.join(root,'art-source/monsters/fire-dragon-god-installed-20261105');
const source=path.join(out,'approved-source'),src=fs.readFileSync(path.join(source,'viewer.js'),'utf8'),ctx={Math};vm.createContext(ctx);
vm.runInContext(src.slice(src.indexOf('const lerp='),src.indexOf('function triangle('))+';this.pose=pose;this.warp=warp;this.BASE=BASE;',ctx);
const scale=1120/1338,round=x=>+x.toFixed(5),native=p=>[round((p[0]-610)*scale),round((1338-p[1])*scale)];
const rotate=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)],add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
const front=[[0,165],[35,190],[70,205],[100,199],[126,200],[145,209],[160,219],[178,215],[200,217],[225,228],[243,242],[270,238],[292,243],[310,252],[350,245],[395,230],[440,212],[475,188],[510,175],[540,205],[540,403],[0,403]];
// Ear clipping retains the concave occlusion boundary of the front coil.
function triangulate(p){const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),ids=p.map((_,i)=>i),out=[];while(ids.length>3){let found=false;for(let j=0;j<ids.length;j++){const a=ids[(j+ids.length-1)%ids.length],b=ids[j],c=ids[(j+1)%ids.length];if(cross(p[a],p[b],p[c])<=0)continue;if(ids.some(k=>k!==a&&k!==b&&k!==c&&cross(p[a],p[b],p[k])>=0&&cross(p[b],p[c],p[k])>=0&&cross(p[c],p[a],p[k])>=0))continue;out.push(a,b,c);ids.splice(j,1);found=true;break;}if(!found)throw Error('Bad polygon');}return out.concat(ids);}
const order=['coil','arm-far','arm-near-back','neck','coil-front','arm-near','jaw','head','flame'];const meshes={};
for(const id of order){const part=id==='coil-front'?'coil':id==='arm-near-back'?'arm-near':id==='flame'?'flame-0':id,png=fs.readFileSync(path.join(source,'parts',part+'.png')),w=png.readUInt32BE(16),h=png.readUInt32BE(20);let points=[],triangles=[];
 if(id==='coil-front'){points=front;triangles=triangulate(points);}else{const nx=id==='neck'?6:1,ny=id==='neck'?16:1;for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++)points.push([x*w/nx,y*h/ny]);for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const a=y*(nx+1)+x;triangles.push(a,a+1,a+nx+2,a,a+nx+2,a+nx+1);}}
 meshes[id]={part,size:[w,h],points,triangles,uvs:points.flatMap(p=>[p[0]/w,p[1]/h])};}
function sample(action,p){const q=ctx.pose(action,p),B=ctx.BASE,hp=ctx.warp(497.5,450,q),head=p=>add(hp,rotate([p[0]-217.5,p[1]-450],q.rot)),result={},joints={};
 for(const id of order){let f;if(id.startsWith('coil'))f=p=>[B.coil.x+p[0]*2.2+q.coil,B.coil.y+p[1]*2.2];else if(id==='neck')f=p=>ctx.warp(B.neck.x+p[0]*1.6,B.neck.y+p[1]*1.6,q);else if(id.startsWith('arm')){const b=id==='arm-far'?B.far:B.near;f=p=>add(ctx.warp(b.x,b.y,q),rotate([(p[0]-b.px)*b.s,(p[1]-b.py)*b.s],id==='arm-far'?-q.arm:q.arm));}else if(id==='head')f=p=>head([p[0]*1.5,p[1]*1.5]);else if(id==='jaw')f=p=>head(add([405,337],rotate([(p[0]-40)*.9,(p[1]-35)*.9],q.jaw)));else f=p=>head([669+p[0]*.9,138+p[1]*.9]);result[id]=meshes[id].points.flatMap(p=>native(f(p)));}
 const marks={coil:[530+q.coil,1050],neckBase:ctx.warp(560,800,q),neckUpper:ctx.warp(500,590,q),head:hp,jaw:head([405,337]),near:ctx.warp(B.near.x,B.near.y,q),far:ctx.warp(B.far.x,B.far.y,q),mouth:head([714,390])};for(const[n,p]of Object.entries(marks))joints[n]=native(p);
 return {meshes:result,joints,flame:q.flame,flameFrame:p<.51?0:p>.77?3:1+Math.floor(p*35)%2};}
const setup=sample('Idle',0),actions={};for(const[name,duration]of [['Idle',2.4],['Move',1.2],['Attack',1.6],['Hit',.65],['Die',2]]){const n=Math.round(duration*40);actions[name]={duration,frames:Array.from({length:n+1},(_,i)=>({time:round(i*duration/n),...sample(name,i/n)}))};}
fs.writeFileSync(path.join(out,'sampled-meshes.json'),JSON.stringify({scale,ground:[610,1338],order,meshes,setup:setup.meshes,setupJoints:setup.joints,actions}));console.log('Transferred 9 meshes, 8 anatomical joint markers, 319 authored poses.');
