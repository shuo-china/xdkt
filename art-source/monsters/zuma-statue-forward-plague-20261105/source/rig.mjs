// Continuous two-joint skins referenced to Lets Go Legends 1039 frame anatomy.
// This is a newly authored rig, not a falsely claimed original skeletal export.
export const rad=Math.PI/180;
export const durations={idle:1.6,move:1.08,attack:1,hurt:.45,die:1.35};
export const labels={idle:'待机',move:'移动',attack:'攻击',hurt:'受击',die:'死亡'};
const sm=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
const mix=(a,b,t)=>a+(b-a)*t;
function track(t,keys){for(let i=1;i<keys.length;i++)if(t<=keys[i][0])return mix(keys[i-1][1],keys[i][1],sm((t-keys[i-1][0])/(keys[i][0]-keys[i-1][0])));return keys.at(-1)[1];}
export function point(p,x,y){let c=Math.cos(p.r*rad),s=Math.sin(p.r*rad);return [p.x+x*c-y*s,p.y+x*s+y*c];}
export function inverse(p,x,y){let c=Math.cos(p.r*rad),s=Math.sin(p.r*rad);return [(x-p.x)*c+(y-p.y)*s,-(x-p.x)*s+(y-p.y)*c];}
const ang=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])/rad;
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const P=(x,y,r=0)=>({x,y,r});
const rest={root:P(0,0),body:P(0,158),head:P(0,228),nearUpper:P(-68,223),nearLower:P(-106,171.7),nearWrist:P(-122.34,126.1),farUpper:P(58,222),farLower:P(74.96,182),farWrist:P(92.88,156.4),nearThigh:P(-55,94),nearShin:P(-54.4,61.6),nearFoot:P(-64,22),farThigh:P(54,90),farShin:P(63,57),farFoot:P(69,21)};
for(const [a,b]of [['nearUpper','nearLower'],['nearLower','nearWrist'],['farUpper','farLower'],['farLower','farWrist'],['nearThigh','nearShin'],['nearShin','nearFoot'],['farThigh','farShin'],['farShin','farFoot']])rest[a].r=ang([rest[a].x,rest[a].y],[rest[b].x,rest[b].y]);
const gp=point(rest.farWrist,12.8,-7.04);rest.weapon=P(...gp,-55);
export const parents={root:null,body:'root',head:'body',nearUpper:'body',nearLower:'nearUpper',nearWrist:'nearLower',farUpper:'body',farLower:'farUpper',farWrist:'farLower',nearThigh:'body',nearShin:'nearThigh',nearFoot:'nearShin',farThigh:'body',farShin:'farThigh',farFoot:'farShin',weapon:'farWrist'};
export const boneNames=Object.keys(parents);
export const setup=rest;
// Screen-space projection of the facing direction (right and toward camera).
// The two foot lanes are staggered in depth; this is not the idle's wide stance.
export const walk={duration:1.08,support:.56,stride:16,lift:8,forward:[1,-.35],
 hips:{near:[-44,94],far:[27,117]},feet:{near:[-38,26],far:[30,47]}};
export function footStep(side,t){
 const cycle=((t/walk.duration+(side==='far'?.5:0))%1+1)%1;
 let distance,lift=0,pitch=0;
 if(cycle<walk.support){
  const u=cycle/walk.support;distance=walk.stride*(1-2*u);
  // Brief heel settle, flat support, then a small toe-off.
  pitch=u<.12?4*(1-sm(u/.12)):u>.82?-5*sm((u-.82)/.18):0;
 }else{
  const u=(cycle-walk.support)/(1-walk.support);
  // Match the support velocity at lift-off and touchdown, avoiding a lateral snap.
  const tangent=-2*walk.stride*(1-walk.support)/walk.support;
  distance=walk.stride*(-1+2*sm(u))+tangent*u*(1-u)*(1-2*u);
  lift=walk.lift*Math.sin(Math.PI*u)**2;
  pitch=track(u,[[0,-5],[.32,-7],[.76,4],[1,4]]);
 }
 const base=walk.feet[side];return{cycle,support:cycle<walk.support,distance,lift,pitch,x:base[0]+distance,y:base[1]+distance*walk.forward[1]+lift};
}
export function pose(clip,t){
 const q=t/durations[clip],phase=q*2*Math.PI,p=structuredClone(rest);let by=0,bx=0,br=0,headR=0,nu=0,nl=0,fu=0,fl=0,fw=0,death=0;
 if(clip==='idle'){by=Math.sin(phase)*.65;headR=Math.sin(phase)*.6;nu=Math.sin(phase)*.55;nl=Math.sin(phase+.2)*.65;fu=-Math.sin(phase)*.35;fl=-Math.sin(phase)*.5;fw=fl;}
 if(clip==='move'){
  by=-9+.7*Math.sin(phase*2);bx=3;br=-4;headR=1.2;
  // Arm recoil opposes the advancing leg without swinging the whole body sideways.
  const stride=footStep('near',t).distance/walk.stride;
  nu=-stride*5;nl=-stride*6;fu=stride*2;fl=stride*2.5;fw=fl;
 }
 if(clip==='attack'){
  fu=track(q,[[0,0],[.23,95],[.36,100],[.54,-25],[.72,-18],[1,0]]);
  fl=track(q,[[0,0],[.23,100],[.36,110],[.54,20],[.72,-8],[1,0]]);
  fw=track(q,[[0,0],[.23,50],[.36,60],[.54,-60],[.72,-45],[1,0]]);
  nu=track(q,[[0,0],[.3,-10],[.54,12],[.75,6],[1,0]]);nl=nu*.65;
  br=track(q,[[0,0],[.3,4],[.54,-7],[.72,-4],[1,0]]);bx=track(q,[[0,0],[.3,-3],[.54,9],[.72,6],[1,0]]);by=track(q,[[0,0],[.3,-3],[.54,-7],[.72,-4],[1,0]]);headR=-br*.35;
 }
 if(clip==='hurt'){let a=track(q,[[0,0],[.22,1],[.55,.45],[1,0]]);br=6*a;bx=-6*a;by=-4*a;headR=4*a;nu=-8*a;nl=-5*a;fu=8*a;fl=5*a;fw=5*a;}
 if(clip==='die'){death=sm(Math.min(1,q/.78));br=track(q,[[0,0],[.2,5],[1,0]]);by=-8*sm(q/.3);nu=50*death;nl=65*death;fu=10*death;fl=15*death;fw=40*death;headR=10*death;}
 p.body=P(bx,158+by,br);let v=point(p.body,0,70);p.head=P(...v,br+headR);
 for(const [side,ud,ld,wd]of [['near',nu,nl,nl],['far',fu,fl,fw]]){
  let a=side+'Upper',b=side+'Lower',c=side+'Wrist',v=point(p.body,rest[a].x,rest[a].y-158);p[a]=P(...v,rest[a].r+br+ud);
  let l1=dist([rest[a].x,rest[a].y],[rest[b].x,rest[b].y]),l2=dist([rest[b].x,rest[b].y],[rest[c].x,rest[c].y]);
  v=point(p[a],l1,0);p[b]=P(...v,rest[b].r+br+ld);v=point(p[b],l2,0);p[c]=P(...v,br+wd);
 }
 for(const [side,offset]of [['near',0],['far',Math.PI]]){
  let a=side+'Thigh',b=side+'Shin',c=side+'Foot',hip=point(p.body,rest[a].x,rest[a].y-158),foot=[rest[c].x,rest[c].y];let lift=0;
  let pitch=0;
  // Contact recedes along one projected forward axis while the body advances;
  // the returning foot bends forward at the knee and clears the same lane.
  if(clip==='move'){
   hip=point(p.body,walk.hips[side][0],walk.hips[side][1]-158);
   const step=footStep(side,t);foot=[step.x,step.y];lift=step.lift;pitch=step.pitch;
  }
  const l1=dist([rest[a].x,rest[a].y],[rest[b].x,rest[b].y]),l2=dist([rest[b].x,rest[b].y],[rest[c].x,rest[c].y]),dx=foot[0]-hip[0],dy=foot[1]-hip[1],d=Math.min(Math.hypot(dx,dy),l1+l2-.01);
  let base=Math.atan2(dy,dx),k=Math.acos(Math.max(-1,Math.min(1,(l1*l1+d*d-l2*l2)/(2*l1*d))));
  const restCross=(rest[b].x-rest[a].x)*(rest[c].y-rest[b].y)-(rest[b].y-rest[a].y)*(rest[c].x-rest[b].x);let r1=base+(restCross>0?-k:k),knee=[hip[0]+l1*Math.cos(r1),hip[1]+l1*Math.sin(r1)];
  p[a]=P(...hip,r1/rad);p[b]=P(...knee,ang(knee,foot));p[c]=P(...foot,clip==='move'?pitch:0);
 }
 v=point(p.farWrist,12.8,-7.04);p.weapon=P(...v,p.farWrist.r-55);
 if(death){const root=P(-8*death,122*death,-78*death);for(const name of boneNames){if(name==='root')continue;let a=p[name],v=point(root,a.x,a.y);p[name]=P(...v,a.r+root.r);}p.root=root;}
 return p;
}
function blend(a,b,t){t=sm(t);return [[a,1-t],[b,t]].filter(x=>x[1]>.00001);}
export function makeMeshes(parts){
 let meshes=[];
 for(const part of Object.values(parts)){
  const vertices=[],uvs=[],weights=[],triangles=[],nx=Math.max(4,Math.ceil(part.width/19)),ny=Math.max(4,Math.ceil(part.height/19));
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   let x=i/nx*part.width,y=j/ny*part.height,wx=(x-part.anchor[0])*part.scale+part.at[0],wy=-(y-part.anchor[1])*part.scale+part.at[1],w=[[part.bone,1]];
   if(part.id==='near_arm')w=blend('nearUpper','nearLower',(y-185)/100);
   if(part.id==='far_arm'){w=blend('farUpper','farLower',(y-155)/90);if(y>260)w=blend('farLower','farWrist',(y-260)/60);}
   if(part.id==='near_leg'){w=blend('nearThigh','nearShin',(y-105)/85);if(y>250)w=blend('nearShin','nearFoot',(y-250)/65);}
   if(part.id==='far_leg'){w=blend('farThigh','farShin',(y-110)/85);if(y>230)w=blend('farShin','farFoot',(y-230)/65);}
   if(part.id==='near_hand'){const a=rest.nearWrist;wx+=a.x;wy+=a.y;}
   if(part.id==='weapon'){[wx,wy]=point(rest.weapon,(x-part.anchor[0])*part.scale,-(y-part.anchor[1])*part.scale);}
   vertices.push(wx,wy);uvs.push(i/nx,j/ny);weights.push(w.map(([b,k])=>({bone:b,weight:k,local:inverse(rest[b],wx,wy)})));
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;triangles.push(a,c,b,b,c,d);}
  const mesh={id:part.id,textureId:part.id,vertices,uvs,weights,triangles,width:part.width,height:part.height};
  if(part.id==='far_arm'){
   let back=[],front=[];for(let k=0;k<triangles.length;k+=3){let t=triangles.slice(k,k+3);let y=t.reduce((s,i)=>s+uvs[i*2+1]*part.height,0)/3;(y<155?back:front).push(...t);}
   meshes.push({...mesh,id:'far_arm_back',triangles:back},{...mesh,id:'far_arm_front',triangles:front});
  }else meshes.push(mesh);
 }
 const order=['far_leg','near_leg','far_arm_back','torso','weapon','far_arm_front','head','near_arm','near_hand'];return meshes.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
}
export function deform(mesh,p){const v=new Float32Array(mesh.vertices.length);for(let i=0;i<mesh.weights.length;i++)for(const w of mesh.weights[i]){const q=point(p[w.bone],...w.local);v[i*2]+=q[0]*w.weight;v[i*2+1]+=q[1]*w.weight;}return v;}
