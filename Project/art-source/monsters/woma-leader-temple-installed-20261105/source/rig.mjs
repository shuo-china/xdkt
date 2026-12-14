// New weighted rig inferred from LGL5008 sprite anatomy, not extracted native bones.
export const durations={idle:1.6,move:1,attack:1,hurt:.4,die:1.4};
export const labels={idle:'待机',move:'移动',attack:'攻击',hurt:'受击',die:'死亡'};
export const rad=Math.PI/180;
export const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
export function track(t,k){for(let i=1;i<k.length;i++)if(t<=k[i][0]){let u=smooth((t-k[i-1][0])/(k[i][0]-k[i-1][0]));return k[i-1][1]+(k[i][1]-k[i-1][1])*u}return k.at(-1)[1]}
export const P=(x,y,r=0)=>({x,y,r});
export function point(p,x,y){let c=Math.cos(p.r*rad),s=Math.sin(p.r*rad);return[p.x+x*c-y*s,p.y+x*s+y*c]}
export function inverse(p,x,y){let c=Math.cos(p.r*rad),s=Math.sin(p.r*rad);return[(x-p.x)*c+(y-p.y)*s,-(x-p.x)*s+(y-p.y)*c]}
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)/rad;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const setup={root:P(0,0),body:P(0,250),pelvis:P(5,164),head:P(20,305),nearUpper:P(-100,312),nearLower:P(-125,235),nearWrist:P(-135,166),farUpper:P(100,309),farLower:P(126,237),farWrist:P(143,170),nearThigh:P(-54,170),nearShin:P(-68,95),nearFoot:P(-75,25),farThigh:P(58,168),farShin:P(75,94),farFoot:P(89,25),nearWing:P(-40,290),nearWingFold:P(-88,402),nearWingTip:P(-95,507),farWing:P(40,290),farWingFold:P(88,402),farWingTip:P(95,507),tailRoot:P(-20,170),tailMid:P(-105,60),tailTip:P(-155,85),fx:P(0,0)};
export const parents={root:null,body:'root',pelvis:'body',head:'body',nearUpper:'body',nearLower:'nearUpper',nearWrist:'nearLower',farUpper:'body',farLower:'farUpper',farWrist:'farLower',nearThigh:'pelvis',nearShin:'nearThigh',nearFoot:'nearShin',farThigh:'pelvis',farShin:'farThigh',farFoot:'farShin',nearWing:'body',nearWingFold:'nearWing',nearWingTip:'nearWingFold',farWing:'body',farWingFold:'farWing',farWingTip:'farWingFold',tailRoot:'pelvis',tailMid:'tailRoot',tailTip:'tailMid',fx:'root'};
export const boneNames=Object.keys(parents);
for(const[a,b]of[['nearUpper','nearLower'],['nearLower','nearWrist'],['farUpper','farLower'],['farLower','farWrist'],['nearThigh','nearShin'],['nearShin','nearFoot'],['farThigh','farShin'],['farShin','farFoot']])setup[a].r=angle(setup[a],setup[b]);
export function appearance(clip,t){let q=t/durations[clip];return{head:clip==='attack'&&q>=.22&&q<.82?'head_attack':clip==='die'&&q>=.18?'head_dead':'head',swipe:clip==='attack'?track(q,[[0,0],[.42,0],[.53,.8],[.63,.7],[.8,0],[1,0]]):0,dust:clip==='die'?track(q,[[0,0],[.55,0],[.66,.65],[.82,.4],[1,0]]):0}}
export function pose(clip,t){
 const q=Math.max(0,Math.min(1,t/durations[clip])),phase=q*Math.PI*2,p=structuredClone(setup);let bx=0,by=0,br=0,hr=0,nu=0,nl=0,nw=0,fu=0,fl=0,fw=0,wave=0,fall=0;
 if(clip==='idle'){by=Math.sin(phase)*2;hr=Math.sin(phase)*.7;nu=Math.sin(phase+.2)*1.1;nl=nu;fu=-nu*.6;fl=fu;wave=Math.sin(phase)*1.2;}
 if(clip==='move'){by=8+Math.sin(phase)*7;br=-3;bx=2;wave=12*Math.sin(phase);nu=5+3*Math.sin(phase+.4);nl=3+2*Math.sin(phase+.4);fu=-3-2*Math.sin(phase+.4);fl=-2;}
 if(clip==='attack'){
  const charge=track(q,[[0,0],[.25,1],[.38,1],[.6,0],[1,0]]),strike=track(q,[[0,0],[.38,0],[.6,1],[.75,.45],[1,0]]);
  nu=-115*charge+40*strike;nl=-95*charge+24*strike;nw=-30*charge+12*strike;fu=105*charge-35*strike;fl=85*charge-26*strike;fw=30*charge-12*strike;
  bx=-6*charge+14*strike;by=-5*charge-12*strike;br=5*charge-7*strike;hr=-br*.4;wave=10*charge-4*strike;
 }
 if(clip==='hurt'){let a=track(q,[[0,0],[.22,1],[.5,.55],[1,0]]);bx=-13*a;by=-7*a;br=8*a;hr=6*a;nu=-12*a;nl=-8*a;fu=13*a;fl=8*a;wave=-7*a;}
 if(clip==='die'){fall=track(q,[[0,0],[.2,.1],[.65,1],[1,1]]);by=-14*fall;br=-8*fall;hr=-12*fall;nu=45*fall;nl=25*fall;fu=-30*fall;fl=-20*fall;wave=-15*fall;}
 p.body=P(bx,250+by,br);for(const name of ['pelvis','head']){let s=setup[name],v=point(p.body,s.x,s.y-250);p[name]=P(...v,br+(name==='head'?hr:0))}
 for(const[side,a,b,c]of[['near',nu,nl,nw],['far',fu,fl,fw]]){
  const n=side+'Upper',m=side+'Lower',k=side+'Wrist',v=point(p.body,setup[n].x,setup[n].y-250);p[n]=P(...v,setup[n].r+br+a);
  let v2=point(p[n],distance(setup[n],setup[m]),0);p[m]=P(...v2,setup[m].r+br+b);v2=point(p[m],distance(setup[m],setup[k]),0);p[k]=P(...v2,br+c);
 }
 for(const[side,shift]of[['near',0],['far',Math.PI]]){
  const n=side+'Thigh',m=side+'Shin',k=side+'Foot';let hip=point(p.pelvis,setup[n].x-5,setup[n].y-164),foot=[setup[k].x,setup[k].y],pitch=0;
  if(clip==='move'){foot[0]+=5*Math.sin(phase+shift);foot[1]+=8+Math.max(0,Math.sin(phase+shift))*8;pitch=Math.sin(phase+shift)*5;}
  if(clip==='die'){foot[0]+=side==='near'?-15*fall:12*fall;foot[1]+=6*fall;pitch=-15*fall;}
  const l1=distance(setup[n],setup[m]),l2=distance(setup[m],setup[k]),dx=foot[0]-hip[0],dy=foot[1]-hip[1],d0=Math.hypot(dx,dy),d=Math.min(l1+l2-.001,Math.max(Math.abs(l1-l2)+.001,d0));
  // Keep the IK chain physically reachable; preserve the whole foot contact plane.
  if(d!==d0){hip=[foot[0]-dx/d0*d,foot[1]-dy/d0*d]}
  let base=Math.atan2(foot[1]-hip[1],foot[0]-hip[0]),a=Math.acos(Math.max(-1,Math.min(1,(l1*l1+d*d-l2*l2)/(2*l1*d)))),r1=base+(side==='near'?-a:a),knee=[hip[0]+l1*Math.cos(r1),hip[1]+l1*Math.sin(r1)];
  p[n]=P(...hip,r1/rad);p[m]=P(...knee,angle(P(...knee),P(...foot)));p[k]=P(...foot,pitch);
 }
 for(const[side,sign]of[['near',1],['far',-1]]){
  const names=[side+'Wing',side+'WingFold',side+'WingTip'];let v=point(p.body,setup[names[0]].x,setup[names[0]].y-250);p[names[0]]=P(...v,br+sign*(wave+20));
  for(let i=1;i<3;i++){let a=setup[names[i-1]],b=setup[names[i]],v=point(p[names[i-1]],b.x-a.x,b.y-a.y);p[names[i]]=P(...v,br+sign*(wave+20)*(i===1?1.25:.8))}
 }
 let v=point(p.pelvis,setup.tailRoot.x-5,setup.tailRoot.y-164);p.tailRoot=P(...v,br+Math.sin(phase)*2);v=point(p.tailRoot,setup.tailMid.x-setup.tailRoot.x,setup.tailMid.y-setup.tailRoot.y);p.tailMid=P(...v,br+Math.sin(phase+.4)*4);v=point(p.tailMid,setup.tailTip.x-setup.tailMid.x,setup.tailTip.y-setup.tailMid.y);p.tailTip=P(...v,br+Math.sin(phase+.8)*5);
 if(fall){const ground=P(26*fall,42*fall,-68*fall);for(const n of boneNames){if(n==='root'||n==='fx')continue;let b=p[n],v=point(ground,b.x,b.y);p[n]=P(...v,b.r+ground.r)}}
 return p;
}
const blend=(a,b,t)=>{t=smooth(t);return[[a,1-t],[b,t]].filter(x=>x[1]>1e-8)};
export const drawOrder=['far_wing','near_wing','tail','far_arm','lower_body','torso','near_arm','head','swipe','dust'];
export function makeMeshes(parts){return Object.values(parts).map(part=>{
 const vertices=[],uvs=[],weights=[],triangles=[],nx=Math.max(4,Math.ceil(part.width/16)),ny=Math.max(4,Math.ceil(part.height/16));
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  let u=i/nx,v=j/ny,x=u*part.width,y=v*part.height,wx=(x-part.anchor[0])*part.scale+part.at[0],wy=-(y-part.anchor[1])*part.scale+part.at[1],w=[[part.bone,1]];
  if(part.id.endsWith('_arm')){let side=part.id.split('_')[0];w=v<.62?blend(side+'Upper',side+'Lower',(v-.33)/.29):blend(side+'Lower',side+'Wrist',(v-.65)/.16);if(v<.15)w=blend('body',side+'Upper',v/.15)}
  if(part.id.endsWith('_leg')){let side=part.id.split('_')[0];w=v<.64?blend(side+'Thigh',side+'Shin',(v-.30)/.29):blend(side+'Shin',side+'Foot',(v-.60)/.18);if(v<.12)w=blend('pelvis',side+'Thigh',v/.12)}
  // One connected skin across pelvis and both thighs; no overlapping thigh caps.
  if(part.id==='lower_body'){
   const sideBlend=smooth((wx+16)/32),hip=smooth((210-wy)/65),knee=smooth((120-wy)/50),ankle=smooth((60-wy)/32);
   w=[['pelvis',1-hip]];
   for(const [side,f] of [['near',1-sideBlend],['far',sideBlend]])w.push([side+'Thigh',f*hip*(1-knee)],[side+'Shin',f*hip*knee*(1-ankle)],[side+'Foot',f*hip*knee*ankle]);
   w=w.filter(x=>x[1]>1e-8);
  }
  if(part.id.endsWith('_wing')){let side=part.id.split('_')[0];w=v>.44?blend(side+'WingFold',side+'Wing',(v-.44)/.3):blend(side+'WingTip',side+'WingFold',v/.44)}
  if(part.id==='tail'){w=u>.55?blend('tailMid','tailRoot',(u-.55)/.3):blend('tailTip','tailMid',u/.55)}
  vertices.push(wx,wy);uvs.push(u,v);weights.push(w.map(([b,weight])=>({bone:b,weight,local:inverse(setup[b],wx,wy)})));
 }
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;triangles.push(a,c,b,b,c,d)}
 return{id:part.id,textureId:part.id,width:part.width,height:part.height,vertices,uvs,weights,triangles};
})}
export function deform(mesh,p){const out=new Float32Array(mesh.weights.length*2);mesh.weights.forEach((ws,i)=>{for(const w of ws){let v=point(p[w.bone],...w.local);out[i*2]+=v[0]*w.weight;out[i*2+1]+=v[1]*w.weight}});return out}
export function activeMeshes(meshes,clip,t,bodyOnly=false){const a=appearance(clip,t),by=Object.fromEntries(meshes.map(m=>[m.id,m]));return drawOrder.filter(id=>!bodyOnly||!['swipe','dust'].includes(id)).map(id=>({mesh:by[id==='head'?a.head:id],alpha:id==='swipe'?a.swipe:id==='dust'?a.dust:1})).filter(x=>x.alpha>0)}
