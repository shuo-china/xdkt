const {rig,parts,refs}=DATA;
const imgs={},refimgs=[];let playing=true,time=0,last=0,mirrored=false,bones=false,speed=1,forced=null;
const tau=Math.PI*2,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t;
const rot=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],length=p=>Math.hypot(...p),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
let poseTime=0;const cards=[];
for(const a of rig.actions){const d=document.createElement('section');d.className='card';d.innerHTML=`<h2>${a.label}</h2><p>${{idle:'轻微呼吸，步足保持支撑',walk:'交替迈步，区分支撑与抬足',attack:'蓄力 → 双钳前探闭合 → 回收',hit:'身体后缩，足部恢复支撑',die:'失去支撑，步足内收倒伏'}[a.id]}</p><canvas width="680" height="680" data-action="${a.id}"></canvas><div class="meta"><span>${a.duration.toFixed(2)} s / ${a.id.toUpperCase()}</span><span>${a.id==='die'?'补制动作':'参考 M 的运动方式'}</span></div>`;document.querySelector('#grid').append(d);cards.push({action:a,canvas:d.querySelector('canvas')})}
const refcard=document.createElement('section');refcard.className='card';refcard.innerHTML='<h2>M · 原工程 1014 蜘蛛</h2><p>原始逐帧素材 · 待机 / 移动 / 攻击 / 受击轮播</p><canvas width="680" height="680" id="reference"></canvas><div class="meta"><span id="refaction">M</span><span>原始帧播放 · 无骨骼资源</span></div>';document.querySelector('#grid').append(refcard);
document.querySelector('#master').src=DATA.master;
for(const p of parts){const d=document.createElement('div');d.className='part';d.innerHTML=`<img src="${p.data}"><small>${p.id}</small>`;document.querySelector('#parts').append(d)}
function state(id,p){let y=0,x=0,head=0,abd=0,fang=0,collapse=0;
 if(id==='idle'){y=Math.sin(p*tau)*1.8;head=-y*.2;}
 if(id==='walk'){y=Math.sin(p*tau*2)*2.1;abd=Math.sin(p*tau)*.015;}
 if(id==='attack'){const wind=smooth(p/.28)*(1-smooth((p-.30)/.15));const strike=smooth((p-.30)/.12)*(1-smooth((p-.61)/.24));y=-wind*9+strike*13;head=-wind*3+strike*9;fang=strike*.18;abd=-wind*.025+strike*.025;}
 if(id==='hit'){const q=Math.sin(Math.min(1,p/.75)*Math.PI)*(1-smooth((p-.65)/.3));y=-q*10;x=q*9;head=-q*4;abd=q*.05;}
 if(id==='die'){collapse=smooth(p/.65);y=collapse*49;head=collapse*12;abd=collapse*.12;fang=-collapse*.16;}
 return {y,x,head,abd,fang,collapse};}
function legPose(l,id,p,st){const root=add(l.anchor,[st.x,st.y]);const baseK=rot(sub(l.knee,l.root).map(v=>v*l.scale),l.rotation);const baseT=rot(sub(l.toe,l.root).map(v=>v*l.scale),l.rotation);let target=add(l.anchor,baseT);const side=l.id.includes('-L')?-1:1;
 if(id==='walk'){const q=(p+l.phase)%1;if(q<.5){const z=q*2;target[0]+=side*8*Math.sin(z*Math.PI);target[1]+=mix(8,-8,z);}else{const z=(q-.5)*2;target[0]-=side*5*Math.sin(z*Math.PI);target[1]+=mix(-8,8,z)-Math.sin(z*Math.PI)*13;}}
 if(id==='attack'){const n=Number(l.id.at(-1));const f=smooth((p-.28)/.12)*(1-smooth((p-.6)/.26));if(n===2){target[1]-=f*21;target[0]+=side*f*9;}}
 if(id==='die'){target[0]=mix(target[0],l.anchor[0]*.65,st.collapse*.80);target[1]=mix(target[1],l.anchor[1]+70,st.collapse);}
 const a=length(baseK),b=length(sub(baseT,baseK));let v=sub(target,root),d=length(v);d=clamp(d,Math.abs(a-b)+.5,a+b-.01);const theta=Math.atan2(v[1],v[0]);const sign=Math.sign(baseK[0]*(baseT[1]-baseK[1])-baseK[1]*(baseT[0]-baseK[0]));const beta=sign*Math.acos(clamp((d*d-a*a-b*b)/(2*a*b),-1,1));const alpha=theta-Math.atan2(b*Math.sin(beta),a+b*Math.cos(beta));const baseAlpha=Math.atan2(baseK[1],baseK[0]);const baseBeta=wrap(Math.atan2(baseT[1]-baseK[1],baseT[0]-baseK[0])-baseAlpha);const hip=wrap(alpha-baseAlpha),knee=wrap(beta-baseBeta);const lower=sub(baseT,baseK),ln=length(lower),dir=lower.map(v=>v/ln);
 function transform(s){let v=rot(sub(s,l.root).map(v=>v*l.scale),l.rotation);let off=sub(v,baseK);const weight=smooth(((off[0]*dir[0]+off[1]*dir[1])+7)/24);const bent=add(baseK,rot(off,knee*weight));v=rot(bent,hip);return add(root,v);}
 return {transform,joints:[root,add(root,rot(baseK,hip)),add(root,rot(add(baseK,rot(lower,knee)),hip))]};}
function tri(ctx,img,s,d){const [s0,s1,s2]=s,[d0,d1,d2]=d;const ax=s1[0]-s0[0],ay=s1[1]-s0[1],bx=s2[0]-s0[0],by=s2[1]-s0[1],det=ax*by-ay*bx;
 const ux=d1[0]-d0[0],uy=d1[1]-d0[1],vx=d2[0]-d0[0],vy=d2[1]-d0[1],a=(ux*by-vx*ay)/det,b=(uy*by-vy*ay)/det,c=(vx*ax-ux*bx)/det,e=(vy*ax-uy*bx)/det;
 ctx.save();ctx.beginPath();const cx=(d0[0]+d1[0]+d2[0])/3,cy=(d0[1]+d1[1]+d2[1])/3;for(let i=0;i<3;i++){const q=d[i],dx=q[0]-cx,dy=q[1]-cy,n=Math.hypot(dx,dy),xx=q[0]+dx/n*.18,yy=q[1]+dy/n*.18;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy)}ctx.closePath();ctx.clip();ctx.transform(a,b,c,e,d0[0]-a*s0[0]-c*s0[1],d0[1]-b*s0[0]-e*s0[1]);ctx.drawImage(img,0,0);ctx.restore();}
function drawLeg(ctx,l,pose){drawLegGPU(ctx,l,pose,imgs[l.id]);}
function piece(ctx,id,st){const b=rig.body[id],im=imgs[id];let x=b.x+st.x,y=b.y+st.y,r=0;if(id==='abdomen')r=0;if(id.startsWith('feeler'))r=Math.sin(poseTime*tau)*.025;if(id.startsWith('fang'))r=(id.endsWith('L')?-1:1)*st.fang;ctx.save();const pv=b.pivot||[im.width/2,im.height*.25];ctx.translate(x+pv[0]*b.scale,y+pv[1]*b.scale);ctx.rotate(r);ctx.scale(b.scale,b.scale);ctx.drawImage(im,-pv[0],-pv[1]);ctx.restore()}
function draw(canvas,id,p,{transparent=false,showBones=bones,flip=mirrored}={}){const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);if(!transparent){ctx.fillStyle='#303a32';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#ffffff08';for(let y=50;y<680;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(680,y);ctx.stroke()}}
 ctx.save();ctx.translate(canvas.width/2,38);ctx.scale(flip?-1:1,1);poseTime=p;const st=state(id,p),poses=rig.legs.map(l=>legPose(l,id,p,st));for(let i=0;i<rig.legs.length;i++)drawLeg(ctx,rig.legs[i],poses[i]);piece(ctx,'abdomen',st);piece(ctx,'fang-L',st);piece(ctx,'fang-R',st);
 if(showBones){ctx.strokeStyle='#86e4cf';ctx.lineWidth=1.5;for(const po of poses){ctx.beginPath();po.joints.forEach((q,i)=>i?ctx.lineTo(...q):ctx.moveTo(...q));ctx.stroke();for(const q of po.joints){ctx.beginPath();ctx.arc(...q,3,0,tau);ctx.fillStyle='#f4dc91';ctx.fill()}}}ctx.restore();}
function drawRef(){const kinds=['Idle','Move','Attack','Hit'],kind=kinds[Math.floor(time/2.4)%4],a=refimgs.filter(x=>x.action===kind),p=forced??(time%2.4)/2.4,frame=a[Math.floor(p*a.length*3)%a.length],c=document.querySelector('#reference'),ctx=c.getContext('2d');ctx.fillStyle='#303a32';ctx.fillRect(0,0,680,680);ctx.imageSmoothingEnabled=false;const im=frame.img;ctx.drawImage(im,340-im.width*2.3,310-im.height*4.6,im.width*4.6,im.height*4.6);document.querySelector('#refaction').textContent=`${kind} · ${frame.frame}/${a.length}`;}
function render(){for(const {canvas,action:a} of cards){const span=a.duration+(a.id==='die'?.65:0);const p=forced??Math.min(1,(time%span)/a.duration);draw(canvas,a.id,p)}drawRef()}
function tick(t){if(last&&playing)time+=Math.min((t-last)/1000,.08)*speed;last=t;render();requestAnimationFrame(tick)}
document.querySelector('#play').onclick=()=>{playing=!playing;forced=null;document.querySelector('#play').textContent=playing?'暂停':'播放'};
document.querySelector('#reset').onclick=()=>{time=0;forced=null;playing=true;document.querySelector('#play').textContent='暂停'};
document.querySelector('#mirror').onclick=e=>{mirrored=!mirrored;e.target.classList.toggle('active',mirrored)};
document.querySelector('#bones').onclick=e=>{bones=!bones;e.target.classList.toggle('active',bones)};
document.querySelector('#speed').onchange=e=>speed=Number(e.target.value);
document.querySelector('#seek').oninput=e=>{forced=Number(e.target.value);playing=false;document.querySelector('#play').textContent='播放'};
window.preview={draw,rig,sample(id,p){const st=state(id,p);return {body:st,legs:rig.legs.map(l=>({id:l.id,joints:legPose(l,id,p,st).joints}))}},setPhase(p){forced=p;playing=false;render()},setMirror(v){mirrored=v;render()},setBones(v){bones=v;render()},pause(){playing=false},play(){forced=null;playing=true},get ready(){return window.__ready===true}};
Promise.all([...parts.map(p=>new Promise(ok=>{const im=new Image();im.onload=()=>{imgs[p.id]=im;ok()};im.src=p.data})),...refs.map(r=>new Promise(ok=>{const im=new Image();im.onload=()=>{refimgs.push({...r,img:im});ok()};im.src=r.data}))]).then(()=>{refimgs.sort((a,b)=>a.frame-b.frame);window.__ready=true;requestAnimationFrame(tick)});
