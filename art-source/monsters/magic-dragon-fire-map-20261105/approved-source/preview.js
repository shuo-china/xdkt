'use strict';
const {rig,parts,refs}=DATA, by=Object.fromEntries(parts.map(p=>[p.id,p])), images={}, refImages=[];
const TAU=Math.PI*2, clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)}, add=(a,b)=>[a[0]+b[0],a[1]+b[1]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], mul=(p,s)=>[p[0]*s,p[1]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1], len=p=>Math.hypot(...p), unit=p=>mul(p,1/Math.max(.0001,len(p)));
const rot=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)];
let time=0,last=0,playing=true,forced=null,mirrored=false,showBones=false,speed=1;
const cards=[];
for(const a of rig.actions){const el=document.createElement('section');el.className='card';el.dataset.action=a.id;el.innerHTML=`<h2>${a.label}</h2><p>${a.basis}</p><canvas width="1000" height="750" aria-label="${a.label}动作"></canvas><div class="meta"><span>${a.duration.toFixed(2)} 秒</span><span>${a.id==='special'||a.id==='die'?'图鉴适配创作':'M1084动作参考'}</span></div>`;document.querySelector('#grid').append(el);cards.push({action:a,canvas:el.querySelector('canvas')});}
document.querySelector('#master').src=DATA.master;
for(const p of parts){const el=document.createElement('div');el.className='part';el.innerHTML=`<img src="${p.data}" alt="${p.anatomy}"><small>${p.anatomy}</small>`;document.querySelector('#parts').append(el);}

// Time-normalized cubic Hermite curves: shared slopes are continuous at key poses.
function curve(keys,t,col){
  if(t<=0)return keys[0][col];if(t>=1)return keys.at(-1)[col];
  let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
  const a=keys[i],b=keys[i+1],dt=b[0]-a[0],u=(t-a[0])/dt;
  const slope=j=>j===0||j===keys.length-1?0:(keys[j+1][col]-keys[j-1][col])/(keys[j+1][0]-keys[j-1][0]);
  return (2*u**3-3*u*u+1)*a[col]+(u**3-2*u*u+u)*dt*slope(i)+(-2*u**3+3*u*u)*b[col]+(u**3-u*u)*dt*slope(i+1);
}
function state(id,p){
  const s={id,p,x:0,y:0,r:0,head:0,free:0,freeElbow:0,weapon:0,weaponElbow:0,wrist:0,wing:0,wingFlex:0,leg:0,knee:0,fall:0};
  if(id==='idle'){const q=Math.sin(p*TAU);s.y=q*1.8;s.head=q*.008;s.free=q*.008;s.wing=q*.018;s.wingFlex=q*.012;}
  if(id==='move'){const q=Math.sin(p*TAU);s.y=-7+7*Math.cos(p*TAU);s.r=q*.012;s.head=-q*.014;s.free=q*.05;s.freeElbow=q*.025;s.weapon=-q*.025;s.weaponElbow=q*.035;s.wing=q*.12;s.wingFlex=q*.09;}
  if(rig.motionKeys[id]){const keys=rig.motionKeys[id];[s.weapon,s.weaponElbow,s.r,s.x,s.y]=[1,2,3,4,5].map(c=>curve(keys,p,c));s.free=-s.r*2;s.freeElbow=s.r*1.8;s.head=-s.r*.45;s.wing=s.r*1.1;s.wingFlex=-s.r*.6;s.wrist=Math.sin(p*TAU)*.025;}
  if(id==='hit'){const q=Math.sin(Math.PI*smooth(p));s.x=-q*19;s.y=q*5;s.r=-q*.055;s.head=-q*.075;s.free=-q*.12;s.weapon=-q*.12;s.weaponElbow=q*.16;s.wing=-q*.07;}
  if(id==='die'){const f=smooth((p-.06)/.80);s.fall=f;s.r=f*1.22;s.x=f*45;s.y=f*0;s.head=f*.22;s.free=f*-.40;s.freeElbow=f*.60;s.weapon=-f*.70;s.weaponElbow=f*.05;s.wing=-f*.20;s.wingFlex=-f*.16;s.leg=f*.38;s.knee=-f*.40;}
  return s;
}
function bodyT(p,s){return add(add(rig.pivot,rot(sub(p,rig.pivot),s.r)),[s.x,s.y]);}
function footTarget(p,s){let out=add(p.position,mul(sub(p.tip,p.anchor),p.scale));if(s.id==='move'){const side=p.id==='leg-near'?0:.5,q=(s.p+side)%1;out=add(out,[Math.sin(q*TAU)*10,-Math.max(0,Math.sin(q*TAU))*10]);}return out;}
function limbPose(p,s){
  const isArm=p.id.startsWith('arm'),isWeapon=p.id==='arm-weapon',isNear=p.id==='leg-near';
  let upper=s.r+(isArm?(isWeapon?s.weapon:s.free):(isNear?s.leg:-s.leg)),lower=upper+(isArm?(isWeapon?s.weaponElbow:s.freeElbow):s.knee);
  const root=bodyT(p.position,s),v1=mul(sub(p.joint,p.anchor),p.scale),v2=mul(sub(p.tip,p.joint),p.scale);
  let joint=add(root,rot(v1,upper)),tip=add(joint,rot(v2,lower));
  if(!isArm&&s.id!=='die'){
    tip=footTarget(p,s);const v=sub(tip,root),L1=len(v1),L2=len(v2),d=clamp(len(v),Math.abs(L1-L2)+.001,L1+L2-.001),u=unit(v),a=(L1*L1-L2*L2+d*d)/(2*d),h=Math.sqrt(Math.max(0,L1*L1-a*a));
    const total=add(v1,v2),side=Math.sign(total[0]*v1[1]-total[1]*v1[0])||1;
    joint=add(root,[u[0]*a-u[1]*h*side,u[1]*a+u[0]*h*side]);
    upper=Math.atan2(joint[1]-root[1],joint[0]-root[0])-Math.atan2(v1[1],v1[0]);
    lower=Math.atan2(tip[1]-joint[1],tip[0]-joint[0])-Math.atan2(v2[1],v2[0]);
  }
  const tangent=unit(add(unit(sub(p.joint,p.anchor)),unit(sub(p.tip,p.joint))));
  const transform=q=>{const A=add(root,rot(mul(sub(q,p.anchor),p.scale),upper)),B=add(joint,rot(mul(sub(q,p.joint),p.scale),lower)),w=smooth((dot(sub(q,p.joint),tangent)+p.blendRadius)/(2*p.blendRadius));return [mix(A[0],B[0],w),mix(A[1],B[1],w)];};
  return {transform,root,joint,tip:transform(p.tip),upper,lower};
}
function geometry(id,p){
  const s=state(id,p),poses={};for(const part of parts.filter(v=>v.id.startsWith('arm')||v.id.startsWith('leg')))poses[part.id]=limbPose(part,s);
  const tr={};for(const part of parts){
    if(poses[part.id]){tr[part.id]=poses[part.id].transform;continue;}
    if(part.id==='body-core'){tr[part.id]=q=>{const v=sub(q,part.neck),b=rot(v,s.head),w=smooth((part.neck[1]+part.neckBlend-q[1])/(2*part.neckBlend)),adjusted=add(part.neck,[mix(v[0],b[0],w),mix(v[1],b[1],w)]);return bodyT(add(part.position,mul(sub(adjusted,part.anchor),part.scale)),s);};continue;}
    if(part.id==='halberd'){const grip=poses['arm-weapon'].tip,a=part.rotation+poses['arm-weapon'].lower+s.wrist;tr[part.id]=q=>add(grip,rot(mul(sub(q,part.anchor),part.scale),a));continue;}
    if(part.id.startsWith('wing')){
      const side=part.id==='wing-free'?-1:1,root=bodyT(part.position,s),a=s.r+s.wing*side;
      tr[part.id]=q=>{const v=sub(q,part.anchor),j=sub(part.joint,part.anchor);const spread=clamp(Math.abs(v[0])/Math.max(1,part.size[0]*.6));const bent=add(j,rot(sub(v,j),s.wingFlex*side*spread));return add(root,rot(mul([mix(v[0],bent[0],spread)*(1-s.fall*.48),mix(v[1],bent[1],spread)*(1-s.fall*.22)],part.scale),a));};continue;
    }
    const root=bodyT(part.position,s),a=s.r+(part.id==='head'?s.head:0);tr[part.id]=q=>add(root,rot(mul(sub(q,part.anchor),part.scale),a));
  }
  return {state:s,poses,transforms:tr};
}

// Small WebGL renderer: a real independently deforming mesh for each limb/wing.
const renderers=new WeakMap();
function program(gl,vs,fs){const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
function renderer(canvas){
  if(renderers.has(canvas))return renderers.get(canvas);
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:true});if(!gl)throw Error('WebGL unavailable');
  const textured=program(gl,'attribute vec2 a_pos;attribute vec2 a_uv;uniform vec2 u_size;varying vec2 v_uv;void main(){gl_Position=vec4(a_pos.x/u_size.x*2.0-1.0,1.0-a_pos.y/u_size.y*2.0,0,1);v_uv=a_uv;}','precision mediump float;uniform sampler2D u_tex;varying vec2 v_uv;void main(){gl_FragColor=texture2D(u_tex,v_uv);}');
  const flat=program(gl,'attribute vec2 a_pos;uniform vec2 u_size;void main(){gl_Position=vec4(a_pos.x/u_size.x*2.0-1.0,1.0-a_pos.y/u_size.y*2.0,0,1);gl_PointSize=7.0;}','precision mediump float;uniform vec4 u_color;void main(){gl_FragColor=u_color;}');
  const meshes={};
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  for(const p of parts){
    const deform=p.mesh,cols=deform?14:1,rows=deform?28:1,uv=[],coords=[],indices=[];
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){uv.push(x/cols,y/rows);coords.push([p.size[0]*x/cols,p.size[1]*y/rows]);}
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const a=y*(cols+1)+x,b=a+1,c=a+cols+1,d=c+1;indices.push(a,b,c,b,d,c);}
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[p.id]);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    const u=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,u);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(uv),gl.STATIC_DRAW);
    const idx=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,idx);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    meshes[p.id]={tex,coords,uv:u,idx,pos:gl.createBuffer(),count:indices.length};
  }
  const r={gl,textured,flat,meshes,lineBuffer:gl.createBuffer()};renderers.set(canvas,r);return r;
}
function draw(canvas,id,phase,options={}){
  const r=renderer(canvas),{gl,textured,flat,meshes}=r,g=geometry(id,clamp(phase)),flip=options.flip??mirrored;
  const project=q=>[rig.frameOrigin[0]+(q[0]-rig.origin[0])*rig.globalScale*(flip?-1:1),rig.frameOrigin[1]+(q[1]-rig.origin[1])*rig.globalScale];
  gl.viewport(0,0,canvas.width,canvas.height);options.transparent?gl.clearColor(0,0,0,0):gl.clearColor(37/255,48/255,55/255,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(textured);gl.uniform2f(gl.getUniformLocation(textured,'u_size'),...rig.frameSize);gl.uniform1i(gl.getUniformLocation(textured,'u_tex'),0);
  for(const id of rig.drawOrder){if(options.hideWeapon&&id==='halberd')continue;const m=meshes[id],coords=new Float32Array(m.coords.length*2);m.coords.forEach((q,i)=>{const p=project(g.transforms[id](q));coords[i*2]=p[0];coords[i*2+1]=p[1];});
    gl.bindBuffer(gl.ARRAY_BUFFER,m.pos);gl.bufferData(gl.ARRAY_BUFFER,coords,gl.DYNAMIC_DRAW);let loc=gl.getAttribLocation(textured,'a_pos');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,m.uv);loc=gl.getAttribLocation(textured,'a_uv');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,m.tex);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.idx);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
  }
  if(options.showBones??showBones){
    const lines=[],points=[];for(const pose of Object.values(g.poses)){const a=project(pose.root),b=project(pose.joint),c=project(pose.tip);lines.push(...a,...b,...b,...c);points.push(...a,...b,...c);}
    for(const id of ['wing-free','wing-weapon']){const p=by[id],tr=g.transforms[id],a=project(tr(p.anchor)),b=project(tr(p.joint)),c=project(tr(p.tip));lines.push(...a,...b,...b,...c);points.push(...a,...b,...c);}
    {const p=by['body-core'],tr=g.transforms['body-core'],a=project(tr(p.anchor)),b=project(tr(p.neck)),c=project(tr([397,190]));lines.push(...a,...b,...b,...c);points.push(...a,...b,...c);}
    const line=(data,type,color)=>{gl.useProgram(flat);gl.uniform2f(gl.getUniformLocation(flat,'u_size'),...rig.frameSize);gl.uniform4f(gl.getUniformLocation(flat,'u_color'),...color);gl.bindBuffer(gl.ARRAY_BUFFER,r.lineBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);const loc=gl.getAttribLocation(flat,'a_pos');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.drawArrays(type,0,data.length/2);};
    line(lines,gl.LINES,[.2,.95,.85,1]);line(points,gl.POINTS,[1,.7,.15,1]);
  }
  return g;
}
function drawReference(){const c=document.querySelector('#reference'),ctx=c.getContext('2d'),act=document.querySelector('#ref-action').value,arr=refImages.filter(r=>r.action===act);ctx.clearRect(0,0,c.width,c.height);if(!arr.length)return;const index=forced===null?Math.floor(time*8)%arr.length:Math.min(arr.length-1,Math.floor(forced*arr.length)),r=arr[index],scale=Math.min(2,450/r.img.width,430/r.img.height);ctx.drawImage(r.img,(600-r.img.width*scale)/2,(480-r.img.height*scale)/2,r.img.width*scale,r.img.height*scale);document.querySelector('#ref-label').textContent=`M1084 · ${act} · 原始帧 ${r.frame}/${arr.length}`;}
function render(){for(const c of cards){const a=c.action,span=a.duration+(a.id==='die'?.7:0),p=forced===null?Math.min(1,(time%span)/a.duration):forced;draw(c.canvas,a.id,p);}drawReference();}
function tick(t){if(last&&playing)time+=Math.min(.1,(t-last)/1000)*speed;last=t;render();requestAnimationFrame(tick);}
document.querySelector('#play').onclick=()=>{playing=!playing;forced=null;document.querySelector('#play').textContent=playing?'暂停':'播放';};
document.querySelector('#reset').onclick=()=>{time=0;forced=null;playing=true;document.querySelector('#play').textContent='暂停';};
document.querySelector('#mirror').onclick=e=>{mirrored=!mirrored;e.target.classList.toggle('active',mirrored);};
document.querySelector('#bones').onclick=e=>{showBones=!showBones;e.target.classList.toggle('active',showBones);};
document.querySelector('#speed').onchange=e=>speed=Number(e.target.value);
document.querySelector('#seek').oninput=e=>{forced=Number(e.target.value);playing=false;document.querySelector('#play').textContent='播放';};
document.querySelector('#ref-action').onchange=drawReference;
window.preview={draw,geometry,rig,setPhase(p){forced=clamp(p);playing=false;render();},setMirror(v){mirrored=v;render();},setBones(v){showBones=v;render();},pause(){playing=false;},play(){forced=null;playing=true;},get ready(){return window.__ready===true;},get status(){return{playing,time,phase:forced,mirrored,bones:showBones,speed};},sample(id,p){const g=geometry(id,p),grip=g.poses['arm-weapon'].tip,weapon=g.transforms.halberd(by.halberd.anchor);return{state:g.state,joints:Object.fromEntries(Object.entries(g.poses).map(([k,v])=>[k,[v.root,v.joint,v.tip]])),grip,weaponGrip:weapon,gripError:len(sub(grip,weapon))};}};
Promise.all([...parts.map(p=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>{images[p.id]=im;ok();};im.onerror=no;im.src=p.data;})),...refs.map(r=>new Promise((ok,no)=>{const im=new Image();im.onload=()=>{refImages.push({...r,img:im});ok();};im.onerror=no;im.src=r.data;}))]).then(()=>{refImages.sort((a,b)=>a.frame-b.frame);window.__ready=true;render();requestAnimationFrame(tick);}).catch(e=>{console.error(e);document.querySelector('h1').textContent='资源加载失败：'+e;});
