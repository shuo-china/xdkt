const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const root=__dirname;
const context={console,Math,Float32Array,Float64Array,Uint8Array,Uint16Array,Int16Array,Int32Array,DataView,ArrayBuffer};
vm.runInNewContext(fs.readFileSync(path.join(root,'runtime/spine-canvas.js'),'utf8'),context);
const s=context.spine,oldCurve=s.CurveTimeline.prototype.setCurve,oldStep=s.CurveTimeline.prototype.setStepped;
s.CurveTimeline.prototype.setCurve=function(i,...v){(this.exportCurves??={})[i]=v;return oldCurve.call(this,i,...v);};
s.CurveTimeline.prototype.setStepped=function(i){(this.exportCurves??={})[i]='stepped';return oldStep.call(this,i);};
const catalog=JSON.parse(fs.readFileSync('E:/game/prompts/references/monsters/structure-catalog.json','utf8').replace(/^\uFEFF/,'')),q=catalog.monsters.find(x=>x.name==='SRBB');
const atlasText=fs.readFileSync(q.atlases[0],'utf8'),atlas=new s.TextureAtlas(atlasText,()=>({setFilters(){},setWraps(){},getImage(){return {width:1024,height:256};}}));
const data=new s.SkeletonBinary(new s.AtlasAttachmentLoader(atlas)).readSkeletonData(new Uint8Array(fs.readFileSync(q.skeletons[0])));
const color=c=>[c.r,c.g,c.b,c.a].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
const fields=(x,names)=>Object.fromEntries(names.filter(n=>x[n]!==undefined).map(n=>[n,x[n]]));
const json={skeleton:{spine:'3.8.99',hash:'SRBB-adapted',images:'./'},bones:data.bones.map(b=>({name:b.name,...b.parent?{parent:b.parent.name}:{},...fields(b,['length','x','y','rotation','scaleX','scaleY','shearX','shearY']),transform:['normal','onlyTranslation','noRotationOrReflection','noScale','noScaleOrReflection'][b.transformMode]})),slots:data.slots.map(x=>({name:x.name,bone:x.boneData.name,color:color(x.color)})),ik:data.ikConstraints.map(x=>({name:x.name,order:x.order,bones:x.bones.map(b=>b.name),target:x.target.name,...fields(x,['mix','softness','compress','stretch','uniform']),bendPositive:x.bendDirection>0})),transform:data.transformConstraints.map(x=>({name:x.name,order:x.order,bones:x.bones.map(b=>b.name),target:x.target.name,...fields(x,['rotateMix','translateMix','scaleMix','shearMix','relative','local']),rotation:x.offsetRotation,x:x.offsetX,y:x.offsetY,scaleX:x.offsetScaleX,scaleY:x.offsetScaleY,shearY:x.offsetShearY})),skins:[{name:'default',attachments:{}}],animations:{}};
const removed={};
for(const a of data.animations){const out={bones:{},slots:{},ik:{},transform:{}};removed[a.name]={deform:0,attachment:0};
 for(const t of a.timelines){const kind=t.constructor.name,f=Array.from(t.frames||[]),curves=t.exportCurves||{},rows=(stride,fn)=>Array.from({length:f.length/stride},(_,i)=>({time:f[i*stride],...fn(f.slice(i*stride+1,(i+1)*stride)),...curves[i]!==undefined?(curves[i]==='stepped'?{curve:'stepped'}:{curve:curves[i][0],c2:curves[i][1],c3:curves[i][2],c4:curves[i][3]}):{}}));
  if(['RotateTimeline','TranslateTimeline','ScaleTimeline','ShearTimeline'].includes(kind)){const type={RotateTimeline:'rotate',TranslateTimeline:'translate',ScaleTimeline:'scale',ShearTimeline:'shear'}[kind];(out.bones[data.bones[t.boneIndex].name]??={})[type]=rows(kind==='RotateTimeline'?2:3,v=>kind==='RotateTimeline'?{angle:v[0]}:{x:v[0],y:v[1]});}
  else if(kind==='IkConstraintTimeline')out.ik[data.ikConstraints[t.ikConstraintIndex].name]=rows(6,v=>({mix:v[0],softness:v[1],bendPositive:v[2]>0,compress:!!v[3],stretch:!!v[4]}));
  else if(kind==='TransformConstraintTimeline')out.transform[data.transformConstraints[t.transformConstraintIndex].name]=rows(5,v=>({rotateMix:v[0],translateMix:v[1],scaleMix:v[2],shearMix:v[3]}));
  else if(kind==='ColorTimeline')(out.slots[data.slots[t.slotIndex].name]??={}).color=rows(5,v=>({color:v.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('')}));
  else if(kind==='DrawOrderTimeline')out.drawOrder=f.map((time,i)=>({time,offsets:t.drawOrders[i]?data.slots.map((slot,k)=>({slot:slot.name,offset:Array.from(t.drawOrders[i]).indexOf(k)-k})):[]}));
  else if(kind==='AttachmentTimeline')removed[a.name].attachment++;
  else if(kind==='DeformTimeline')removed[a.name].deform++;
  else throw Error('Unsupported '+kind);
 }json.animations[a.name]=out;
}
const converted=new s.SkeletonJson(new s.AtlasAttachmentLoader(atlas)).readSkeletonData(json);let max=0;
function sample(d,n,t){const sk=new s.Skeleton(d);sk.setToSetupPose();d.findAnimation(n).apply(sk,0,t,false,[],1,s.MixBlend.replace,s.MixDirection.mixIn);sk.updateWorldTransform();return sk;}
const idle=sample(data,'idle',0),nativeBones=idle.bones.map(b=>({name:b.data.name,matrix:[b.a,b.b,b.c,b.d,b.worldX,b.worldY]}));
for(const a of data.animations)for(let i=0;i<=60;i++){const time=a.duration*i/60,A=sample(data,a.name,time),B=sample(converted,a.name,time);for(let j=0;j<A.bones.length;j++)for(const k of ['a','b','c','d','worldX','worldY'])max=Math.max(max,Math.abs(A.bones[j][k]-B.bones[j][k]));}
if(!Number.isFinite(max)||max>.001)throw Error('Converted native bone drift '+max);
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(path.join(root,'reference/srbb-template.json'),JSON.stringify(json));
fs.writeFileSync(path.join(root,'reference/srbb-idle-bones.json'),JSON.stringify(nativeBones));
fs.writeFileSync(path.join(root,'reference/source.json'),JSON.stringify({M:{name:'SRBB',skinId:60175,bones:32,slots:15,source:q,hashes:Object.fromEntries([...q.skeletons,...q.atlases,...q.textures].map(p=>[p,sha(p)]))},actions:data.animations.map(a=>({name:a.name,duration:a.duration})),export:{maxWorldMatrixDifference:max,samples:427,originalCurvesPreserved:true,removedOriginalArtTimelines:removed}},null,2));
console.log(JSON.stringify({maxWorldMatrixDifference:max,actions:data.animations.map(a=>a.name)}));
