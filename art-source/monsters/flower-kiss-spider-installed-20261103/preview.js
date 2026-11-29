const {rig,parts,refs}=DATA,images={},reference=[];
let playing=true,time=0,last=0,mirrored=false,bones=false,speed=1,forced=null;
const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=p=>Math.hypot(...p),rot=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)];
const cards=[];
for(const a of rig.actions){const e=document.createElement('section');e.className='card';e.innerHTML=`<h2>${a.label}</h2><p>${{idle:'腹甲呼吸，八足支撑',walk:'对侧交替迈步，抬足后落地',attack:'后收蓄力 → 前探咬击 → 回位',hit:'后缩偏转，恢复支撑',die:'失去支撑，收足并压低倒伏'}[a.id]}</p><canvas width="660" height="550"></canvas><div class="meta"><span>${a.duration.toFixed(2)} s</span><span>${a.id==='die'?'补制倒伏动作':'参考 M 的动作组织'}</span></div>`;document.querySelector('#grid').append(e);cards.push({action:a,canvas:e.querySelector('canvas')})}
const ref=document.createElement('section');ref.className='card';ref.innerHTML='<h2>M · 原工程蜘蛛 1014</h2><p>原始逐帧素材：待机 / 移动 / 攻击 / 受击</p><canvas width="660" height="550" id="reference"></canvas><div class="meta"><span id="refaction"></span><span>原素材无骨骼</span></div>';document.querySelector('#grid').append(ref);
document.querySelector('#master').src=DATA.master;
for(const p of parts){const e=document.createElement('div');e.className='part';e.innerHTML=`<img src="${p.file}"><small>${p.id}</small>`;document.querySelector('#parts').append(e)}
function state(id,p){const s={x:0,y:0,head:0,fang:0,abd:0,collapse:0,drop:0,squash:1,roll:0};
 if(id==='idle'){s.y=Math.sin(p*TAU)*2;s.head=-s.y*.25;}
 if(id==='walk'){s.y=Math.sin(p*TAU*2)*3.5;s.abd=Math.sin(p*TAU)*.018;}
 if(id==='attack'){const wind=smooth(p/.25)*(1-smooth((p-.28)/.14)),bite=smooth((p-.30)/.15)*(1-smooth((p-.58)/.31));s.y=-wind*15+bite*28;s.head=-wind*4+bite*14;s.fang=wind*.10-bite*.28;s.abd=-wind*.025+bite*.02;}
 if(id==='hit'){const q=Math.sin(Math.min(1,p/.8)*Math.PI)*(1-smooth((p-.7)/.3));s.x=9*q;s.y=-17*q;s.head=-5*q;s.abd=.045*q;}
 if(id==='die'){s.collapse=smooth(p/.78);s.drop=205*s.collapse;s.squash=1-.5*s.collapse;s.roll=.075*s.collapse;s.y=10*s.collapse;s.head=8*s.collapse;s.fang=-.2*s.collapse;}
 return s;
}
function project(p,s){const r=rot(sub(p,[0,260]),s.roll);return [r[0],(r[1]+260)*s.squash+s.drop]}
function ik(root,knee,toe,target){const a=len(sub(knee,root)),b=len(sub(toe,knee)),v=sub(target,root),d=clamp(len(v),Math.abs(a-b)+.05,a+b-.05),theta=Math.atan2(v[1],v[0]);const cross=(knee[0]-root[0])*(toe[1]-knee[1])-(knee[1]-root[1])*(toe[0]-knee[0]);const ang=theta-Math.sign(cross)*Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));return [root,add(root,[a*Math.cos(ang),a*Math.sin(ang)]),add(root,[d*Math.cos(theta),d*Math.sin(theta)])]}
function legPose(l,id,p,s){const [br,bk,bt]=l.bindJoints,root=add(br,[s.x,s.y]),side=l.id.includes('-L')?-1:1;let target=[...bt];
 if(id==='walk'){const q=(p+l.phase)%1;if(q<.55){target[1]+=mix(15,-15,q/.55);}else{const t=(q-.55)/.45;target[0]+=side*12*Math.sin(t*Math.PI);target[1]+=mix(-15,15,t)-24*Math.sin(t*Math.PI);}}
 if(id==='attack'&&l.id.endsWith('3')){const q=smooth((p-.23)/.15)*(1-smooth((p-.57)/.3));target[0]+=side*q*18;target[1]-=q*38;}
 if(id==='die'){target[0]*=1-.22*s.collapse;target[1]-=(target[1]-260)*.12*s.collapse;}
 const joints=ik(root,add(bk,[s.x,s.y]),add(bt,[s.x,s.y]),target),[sr,sk,st]=l.sourceJoints;
 const seg=(v,a,b)=>{const d=sub(b,a),n=len(d),u=d.map(x=>x/n),q=sub(v,a),t=clamp((q[0]*u[0]+q[1]*u[1])/n);return {distance:len(sub(v,add(a,d.map(x=>x*t)))),t,n}};
 const mapSegment=(v,a,b,c,d)=>{const src=sub(b,a),dst=sub(d,c),n=len(src),m=len(dst),q=sub(v,a),along=(q[0]*src[0]+q[1]*src[1])/(n*n),across=(-q[0]*src[1]+q[1]*src[0])/n;return [c[0]+dst[0]*along-dst[1]/m*across*l.widthScale,c[1]+dst[1]*along+dst[0]/m*across*l.widthScale]};
 const transform=v=>{const u=seg(v,sr,sk),d=seg(v,sk,st),arc=u.distance<d.distance?-(1-u.t)*u.n:d.t*d.n,w=smooth((arc+l.jointBlendPixels)/(2*l.jointBlendPixels));const a=mapSegment(v,sr,sk,joints[0],joints[1]),b=mapSegment(v,sk,st,joints[1],joints[2]);return project([mix(a[0],b[0],w),mix(a[1],b[1],w)],s)};
 return {joints:joints.map(p=>project(p,s)),transform};
}
const surface=document.createElement('canvas');surface.width=660;surface.height=550;
const gl=surface.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});if(!gl)throw Error('WebGL unavailable');
function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 pos;attribute vec2 uv;varying vec2 vuv;void main(){gl_Position=vec4((pos.x+330.)/330.-1.,1.-(pos.y+42.)/275.,0.,1.);vuv=uv;}'));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D tex;varying vec2 vuv;void main(){gl_FragColor=texture2D(tex,vuv);}'));gl.linkProgram(program);gl.useProgram(program);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
const vb=gl.createBuffer(),ib=gl.createBuffer(),pos=gl.getAttribLocation(program,'pos'),uv=gl.getAttribLocation(program,'uv');gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(uv);
const order=[...rig.legs.map(l=>l.id),'abdomen','head','fang-L','fang-R'];const meshes={};
for(const id of order){const part=parts.find(p=>p.id===id),leg=id.startsWith('leg'),nx=leg?10:1,ny=leg?20:1,points=[],indices=[];for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++)points.push([i*part.size[0]/nx,j*part.size[1]/ny]);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+2,d=a+nx+1;indices.push(a,b,c,a,c,d)}meshes[id]={part,points,indices:new Uint16Array(indices)};}
function transforms(id,p,s){const out={};for(const l of rig.legs)out[l.id]=legPose(l,id,p,s).transform;for(const name of ['abdomen','head','fang-L','fang-R']){const b=rig.body[name],part=meshes[name].part,center=[part.size[0]/2,part.size[1]*.2],r=name==='abdomen'?s.abd:name.startsWith('fang')?(name.endsWith('L')?1:-1)*s.fang:0;out[name]=v=>{const q=rot(sub(v,center).map(x=>x*b.scale),r);return project([b.x+center[0]*b.scale+q[0]+s.x,b.y+center[1]*b.scale+q[1]+s.y+(name==='head'||name.startsWith('fang')?s.head:0)],s)}}return out;}
function draw(canvas,id,p,{transparent=false,showBones=bones,flip=mirrored}={}){const s=state(id,p),ts=transforms(id,p,s);gl.viewport(0,0,660,550);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
 for(const name of order){const m=meshes[name],data=new Float32Array(m.points.length*4);m.points.forEach((pt,i)=>{const q=ts[name](pt);data.set([q[0]*(flip?-1:1),q[1],(m.part.crop[0]+pt[0])/1448,(m.part.crop[1]+pt[1])/1086],i*4)});gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,16,0);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,16,8);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.indices,gl.STATIC_DRAW);gl.drawElements(gl.TRIANGLES,m.indices.length,gl.UNSIGNED_SHORT,0);}
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);if(!transparent){ctx.fillStyle='#303a32';ctx.fillRect(0,0,canvas.width,canvas.height)}ctx.drawImage(surface,0,0,canvas.width,canvas.height);
 if(showBones){ctx.save();ctx.scale(canvas.width/660,canvas.height/550);ctx.translate(330,42);ctx.scale(flip?-1:1,1);ctx.lineWidth=1.5;ctx.strokeStyle='#80dfce';for(const l of rig.legs){const j=legPose(l,id,p,s).joints;ctx.beginPath();j.forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));ctx.stroke();for(const v of j){ctx.beginPath();ctx.arc(...v,3,0,TAU);ctx.fillStyle='#ffe5a5';ctx.fill()}}ctx.restore();}
}
function drawRef(){const kind=['Idle','Move','Attack','Hit'][Math.floor(time/2)%4],arr=reference.filter(r=>r.action===kind),r=arr[Math.floor((time%2)/2*arr.length*2)%arr.length],c=document.querySelector('#reference'),ctx=c.getContext('2d');ctx.fillStyle='#303a32';ctx.fillRect(0,0,660,550);ctx.imageSmoothingEnabled=false;ctx.drawImage(r.img,330-r.img.width*3,390-r.img.height*6,r.img.width*6,r.img.height*6);document.querySelector('#refaction').textContent=kind;}
function render(){for(const {canvas,action:a}of cards){const span=a.duration+(a.id==='die'?.65:0);draw(canvas,a.id,forced??Math.min(1,(time%span)/a.duration))}drawRef()}
function tick(t){if(last&&playing)time+=Math.min(.08,(t-last)/1000)*speed;last=t;render();requestAnimationFrame(tick)}
document.querySelector('#play').onclick=()=>{playing=!playing;forced=null;document.querySelector('#play').textContent=playing?'暂停':'播放'};
document.querySelector('#reset').onclick=()=>{playing=true;forced=null;time=0;document.querySelector('#play').textContent='暂停'};
document.querySelector('#mirror').onclick=e=>{mirrored=!mirrored;e.target.classList.toggle('active',mirrored)};
document.querySelector('#bones').onclick=e=>{bones=!bones;e.target.classList.toggle('active',bones)};
document.querySelector('#speed').onchange=e=>speed=Number(e.target.value);
document.querySelector('#seek').oninput=e=>{forced=Number(e.target.value);playing=false;document.querySelector('#play').textContent='播放'};
window.preview={draw,rig,sample(id,p){const s=state(id,p);return {state:s,legs:rig.legs.map(l=>({id:l.id,joints:legPose(l,id,p,s).joints}))}},setPhase(p){forced=p;playing=false;render()},setMirror(v){mirrored=v;render()},setBones(v){bones=v;render()},pause(){playing=false},play(){forced=null;playing=true},get ready(){return window.__ready===true}};
Promise.all([new Promise(ok=>{const im=new Image();im.onload=()=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);ok()};im.src=DATA.atlas}),...refs.map(r=>new Promise(ok=>{const im=new Image();im.onload=()=>{reference.push({...r,img:im});ok()};im.src=r.data}))]).then(()=>{reference.sort((a,b)=>a.frame-b.frame);window.__ready=true;requestAnimationFrame(tick)});
