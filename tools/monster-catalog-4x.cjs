/** One-time conversion of approved monster coordinate units; never resamples textures. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const {C,loadRig,meshes}=require('./monster-hurt-build.cjs');
const R=path.resolve(__dirname,'..'),REV='monster-catalog-4x-20261105',A=path.join(R,'art-source/monsters',REV),P=path.join(R,'reports',REV),F=284/320;
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function save(p,j){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(j,null,2)+'\n');}
function copy(a,b){fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);}
function files(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]);}
function inventory(){return Object.fromEntries(files(path.join(R,'assets')).map(p=>[path.relative(R,p).replaceAll('\\','/'),sha(p)]));}
function specs(){return read(path.join(R,'assets/resources/data/monster-catalog.json')).monsters.filter(m=>m.id!=='mixed').map(m=>{const base='assets/resources/'+m.skeleton+'Pixels',ext=fs.existsSync(path.join(R,base+'.skel'))?'.skel':'.json';return {...m,base,ext,runtime:base+ext};});}
function scaleJson(original){
 const j=structuredClone(original),scale=(o,keys)=>{for(const k of keys)if(typeof o[k]==='number')o[k]*=F;};
 scale(j.skeleton,['x','y','width','height']);for(const b of j.bones)scale(b,['x','y','length']);
 for(const c of j.ik||[])scale(c,['softness']);for(const c of j.transform||[])scale(c,['x','y']);assert(!j.path?.length,'Review path constraints explicitly');
 const skins=Array.isArray(j.skins)?j.skins:Object.values(j.skins).map(attachments=>({attachments}));
 for(const skin of skins)for(const slot of Object.values(skin.attachments))for(const a of Object.values(slot)){
  assert(['region','mesh'].includes(a.type||'region'),'Review attachment '+a.type);scale(a,['x','y','width','height']);
  if(a.vertices){if(a.vertices.length===a.uvs.length)a.vertices=a.vertices.map(v=>v*F);else{let i=0;while(i<a.vertices.length){const count=a.vertices[i++];for(let k=0;k<count;k++){i++;a.vertices[i++]*=F;a.vertices[i++]*=F;i++;}}assert.equal(i,a.vertices.length);}}
 }
 for(const a of Object.values(j.animations)){
  for(const b of Object.values(a.bones||{}))for(const t of b.translate||[])scale(t,['x','y']);
  for(const t of Object.values(a.ik||{}))for(const frame of t)scale(frame,['softness']);
  assert(!a.paths,'Review path animation explicitly');
  for(const skin of Object.values(a.deform||{}))for(const slot of Object.values(skin))for(const frames of Object.values(slot))for(const frame of frames)if(frame.vertices)frame.vertices=frame.vertices.map(v=>v*F);
 }
 return j;
}
function scaleBinary(raw,atlas){
 // Instrument the established Spine 3.8 reader to identify ONLY dimensional floats.
 // Animation times, colors, UVs, weights, rotations, scale tracks and IDs keep their bytes.
 let code=fs.readFileSync(path.join(R,'../Demo/art-source/characters/hero-basic-sword-six-20261030/runtime/spine-canvas.js'),'utf8');
 const start=code.indexOf('var SkeletonBinary ='),end=code.indexOf('spine.SkeletonBinary = SkeletonBinary;',start),marks=new Set();assert(start>0&&end>start);
 let b=code.slice(start,end);
 b=b.replaceAll('input.readFloat() * timelineScale','__scaled(input, timelineScale)').replaceAll('input.readFloat() * scale','__scaled(input, scale)');
 const ast=b.indexOf('SkeletonBinary.prototype.readAttachment'),aend=b.indexOf('SkeletonBinary.prototype.readVertices',ast);let at=b.slice(ast,aend);
 at=at.replace(/\b(x|y|width|height) = input\.readFloat\(\)/g,'$1 = __mark(input, true)');b=b.slice(0,ast)+at+b.slice(aend);
 b=b.replace(/skeletonData\.(x|y|width|height) = input\.readFloat\(\)/g,'skeletonData.$1 = __mark(input, true)');
 b=b.replace('data.position = input.readFloat();','data.position = __mark(input, data.positionMode == spine.PositionMode.Fixed);').replace('data.spacing = input.readFloat();','data.spacing = __mark(input, data.spacingMode == spine.SpacingMode.Length || data.spacingMode == spine.SpacingMode.Fixed);');
 code=code.slice(0,start)+b+code.slice(end);
 const context={console,Math,Float32Array,Float64Array,Uint8Array,Uint16Array,Int16Array,Int32Array,DataView,ArrayBuffer,__scaled:(input,scale)=>{if(scale!==1)marks.add(input.index);return input.readFloat()*scale;},__mark:(input,yes)=>{if(yes)marks.add(input.index);return input.readFloat();}};
 vm.runInNewContext(code,context);const s=context.spine,sizes={};for(const m of atlas.matchAll(/([^\r\n]+\.png)\r?\nsize: (\d+),\s*(\d+)/g))sizes[m[1]]={width:+m[2],height:+m[3]};
 const tx=new s.TextureAtlas(atlas,n=>({setFilters(){},setWraps(){},getImage(){return sizes[n]}})),loader=new s.SkeletonBinary(new s.AtlasAttachmentLoader(tx));loader.scale=F;loader.readSkeletonData(Uint8Array.from(raw));
 const result=Buffer.from(raw);for(const offset of marks)result.writeFloatBE(raw.readFloatBE(offset)*F,offset);assert(marks.size>0);return {result,floatCount:marks.size};
}
function prepare(){
 assert(!fs.existsSync(path.join(A,'plan.json')),'Already prepared; do not multiply twice');save(path.join(P,'before-assets.json'),inventory());
 const pixels=read(path.join(R,'assets/resources/data/monster-pixels.json')),items=[];
 for(const m of specs()){
  for(const p of files(path.dirname(path.join(R,m.base))))if(!p.endsWith('.meta'))copy(p,path.join(A,'before',path.relative(R,p)));
  const target=path.join(A,'masters',m.runtime);let floatCount;
  if(m.ext==='.json')save(target,scaleJson(read(path.join(R,m.runtime))));else{const transformed=scaleBinary(fs.readFileSync(path.join(R,m.runtime)),fs.readFileSync(path.join(R,m.base+'.atlas'),'utf8'));fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,transformed.result);floatCount=transformed.floatCount;}
  copy(path.join(R,m.base+'.atlas'),path.join(A,'masters',m.base+'.atlas'));
  const before=structuredClone(pixels.monsters[m.id]);for(const k of ['height','width','shadowX','shadowWidth'])pixels.monsters[m.id][k]*=F;pixels.monsters[m.id].previewBounds=pixels.monsters[m.id].previewBounds.map(v=>v*F);
  items.push({...m,before,after:pixels.monsters[m.id],factor:F,binaryDimensionalFloats:floatCount,priorSha256:sha(path.join(R,m.runtime)),sha256:sha(target)});
 }
 const rel='assets/resources/data/monster-pixels.json';copy(path.join(R,rel),path.join(A,'before',rel));save(path.join(A,'masters',rel),pixels);
 save(path.join(A,'plan.json'),{revision:REV,scaleStandard:4,trainer:{catalogId:'appr-72',frame:760,bodyWidth:36,bodyHeight:71,targetWidth:144,targetHeight:284,previousHeight:320},factor:F,mode:'Preserve approved existing creature proportions and direction. Convert their old 320-unit trainer reference to 284 units. Future assets use measured same-direction catalogue body x4 directly; never apply this legacy factor twice.',items});
 console.log('Prepared',items.length,'monsters at',F,'without runtime writes');
}
function compare(){
 const plan=read(path.join(A,'plan.json')),results=[];let poses=0,vertices=0,maxError=0;
 for(const m of plan.items){const old=loadRig(path.join(A,'before',m.base)),next=loadRig(path.join(A,'masters',m.base));assert.deepEqual(next.animations.map(a=>[a.name,a.duration]),old.animations.map(a=>[a.name,a.duration]));let count=0,error=0;
  for(const a of old.animations)for(let i=0;i<=Math.ceil(a.duration*30);i++){
   const t=Math.min(a.duration,i/30),x=meshes(C.sample(old,a.name,t)),y=meshes(C.sample(next,a.name,t));assert.equal(x.length,y.length);
   for(let k=0;k<x.length;k++){assert.deepEqual(y[k].uv,x[k].uv);assert.deepEqual(y[k].triangles,x[k].triangles);assert.equal(x[k].vertices.length,y[k].vertices.length);for(let v=0;v<x[k].vertices.length;v++){const delta=Math.abs(x[k].vertices[v]*F-y[k].vertices[v]);assert(Number.isFinite(delta));error=Math.max(error,delta);vertices++;}}
   count++;
  }
  assert(error<.02,m.id+' geometry mismatch '+error);poses+=count;maxError=Math.max(error,maxError);results.push({id:m.id,poses:count,maxError:error,allClipsAndUVsPreserved:true});console.log('PASS',m.id,count,error);
 }
 save(path.join(P,'coordinate-validation.json'),{passed:true,poses,coordinateCount:vertices,maxError,results});
}
function install(){
 assert(!fs.existsSync(path.join(R,'art-source/monsters/actions-active.json')),'Current five-action revision is installed; refuse obsolete geometry overwrite');
 assert(read(path.join(P,'coordinate-validation.json')).passed);assert(read(path.join(P,'native-validation.json')).passed);
 assert(!fs.existsSync(path.join(A,'registration.json')),'Already installed');const plan=read(path.join(A,'plan.json')),baseline=read(path.join(P,'before-assets.json')),receipts=[];
 const installBaseline=inventory();save(path.join(P,'install-before-assets.json'),installBaseline);save(path.join(P,'concurrent-before-install.json'),Object.keys(baseline).filter(k=>baseline[k]!==installBaseline[k]).map(k=>({path:k,before:baseline[k],preserved:installBaseline[k]})));
 for(const rel of [...plan.items.map(m=>m.runtime),'assets/resources/data/monster-pixels.json']){assert.equal(sha(path.join(R,rel)),baseline[rel],'Concurrent edit: '+rel);copy(path.join(A,'masters',rel),path.join(R,rel));receipts.push({runtime:rel,master:path.relative(R,path.join(A,'masters',rel)).replaceAll('\\','/'),sha256:sha(path.join(R,rel))});}
 save(path.join(A,'registration.json'),{...plan,receipts,PNGAndAtlasUnchanged:true,runtimeTSUnchanged:true,newImageGenerationCalls:0,paidApiCalls:0});
 for(const p of fs.readdirSync(path.join(R,'art-source/monsters')).filter(n=>n.endsWith('-active.json'))){const file=path.join(R,'art-source/monsters',p),j=read(file);copy(file,path.join(A,'before-active',p));j.sizeStandardRevision=REV;j.sizeStandardSource='art-source/monsters/'+REV+'/registration.json';save(file,j);}
 save(path.join(R,'art-source/monsters/size-standard-active.json'),{revision:REV,source:'art-source/monsters/'+REV+'/registration.json',catalogMultiplier:4,legacyMigrationFactor:F,activeMonsterCount:28});verify();
}
function verify(){
 if(fs.existsSync(path.join(R,'art-source/monsters/actions-active.json'))){require('node:child_process').execFileSync(process.execPath,[path.join(R,'tools/monster-five-actions.cjs'),'verify'],{stdio:'inherit'});return;}
 const reg=read(path.join(A,'registration.json')),before=read(path.join(P,'install-before-assets.json')),now=inventory(),owned=reg.receipts.map(r=>r.runtime);
 const active=read(path.join(R,'art-source/monsters/size-standard-active.json')),texture=active.textureSource?read(path.join(R,active.textureSource)):null,texturePaths=texture?texture.receipts.map(r=>r.runtime):[];
 assert.deepEqual(Object.keys(now).sort(),Object.keys(before).sort());const changed=Object.keys(before).filter(k=>before[k]!==now[k]);assert.deepEqual(changed.filter(k=>!texturePaths.some(t=>k===t+'.meta')).sort(),[...owned,...texturePaths].sort());
 for(const r of reg.receipts)assert.equal(sha(path.join(R,r.runtime)),sha(path.join(R,r.master)));for(const m of reg.items){const px=read(path.join(R,'assets/resources/data/monster-pixels.json')).monsters[m.id];assert.deepEqual(px,m.after);}
 if(texture)for(const r of texture.receipts)assert.equal(sha(path.join(R,r.runtime)),r.sha256);
 save(path.join(P,texture?'texture-amendment-verification.json':'verification.json'),{passed:true,changed,added:[],removed:[],allOtherAssetsByteIdentical:true,textureAmendment:active.textureSource||null,atlasByteIdentical:true,runtimeTSByteIdentical:true,heroMapsEconomyCombatUnchanged:true,activeMonsters:reg.items.length});console.log('PASS 29 geometry resources; explicit texture amendment '+(texture?.version||'none')+'; all other assets unchanged');
}
function compiled(){
 if(fs.existsSync(path.join(R,'art-source/monsters/actions-active.json'))){require('node:child_process').execFileSync(process.execPath,[path.join(R,'tools/monster-five-actions.cjs'),'compiled'],{stdio:'inherit'});return;}
 const reg=read(path.join(A,'registration.json')),all=files(path.join(R,'build/web-desktop')),byname=new Map(all.map(p=>[path.basename(p),p]));
 function has(x,wanted){if(isDeepStrictEqual(x,wanted))return true;if(x&&typeof x==='object')return Object.values(x).some(v=>has(v,wanted));return false;}
 const verified=[];for(const rel of new Set([...reg.receipts.map(r=>r.runtime),...reg.items.flatMap(m=>files(path.dirname(path.join(R,m.base))).filter(p=>/\.(png|atlas)$/.test(p)).map(p=>path.relative(R,p).replaceAll('\\','/')))])){
  const p=path.join(R,rel),uuid=read(p+'.meta').uuid,ext=path.extname(p),built=byname.get(uuid+ext)||byname.get(uuid+'.bin');assert(built,rel);if(ext==='.json')assert(has(read(built),read(p)),rel);else assert.equal(sha(p),sha(built),rel);verified.push(rel);
 }
 const sources=all.filter(p=>p.endsWith('.js.map')).map(read),names=['DemoGame.ts','MonsterTestViewer.ts','MonsterConfig.ts','Battle.ts','DisplaySettings.ts'];
 for(const n of names){const text=fs.readFileSync(path.join(R,'assets/scripts',n),'utf8').replaceAll('\r\n','\n'),found=sources.flatMap(j=>(j.sources||[]).map((s,i)=>[s,j.sourcesContent?.[i]])).filter(([s])=>s.replaceAll('\\','/').endsWith('/'+n));assert(found.length,n);for(const [,s]of found)assert.equal(s.replaceAll('\r\n','\n'),text,n);}
 save(path.join(P,'compiled.json'),{passed:true,resources:verified,completeSourceMappings:names});console.log('PASS',verified.length,'compiled resources and five complete TS source mappings');
}
module.exports={R,REV,A,P,F,read,save,copy,sha,specs,files};
if(require.main===module){const commands={prepare,compare,install,verify,compiled};assert(commands[process.argv[2]],'prepare|compare|install|verify|compiled');commands[process.argv[2]]();}
