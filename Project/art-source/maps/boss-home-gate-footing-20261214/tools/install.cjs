// Keep the chosen stone gate and all gameplay data intact. Install three independent trim sprites.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {id,key,P,R,out,src,make,old,sha,pack}=require('./layout.cjs');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),save=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');
const prev=read(old),map=make('grounded'),file=path.join(R,'data/maps/mengzhong.json'),dir=path.join(R,'maps',id);
const gate=path.join(R,map.scene.assets[key].texture+'.png'),marker=path.join(R,'art/mengzhong-approved-service-icons-20261205/boss-home.png');
const baseline=read(path.join(src,'..',prev.revision,'art-register.json'));
assert.equal(sha(old),baseline.mapSha256);assert.equal(sha(gate),baseline.active.sha256);
assert.equal(sha(marker),baseline.files.find(f=>f.path.endsWith('/boss-home.png')).sha256);
assert.equal(sha(path.join(src,pack.source)),pack.sha256);assert.equal(sha(path.join(src,pack.dust.source)),pack.dust.sourceSha256);
const parts=[...pack.pieces,pack.dust],shadow=key+'-shadow',prop=(m,k)=>m.scene.props.find(p=>p.assetId===k);
const normalized=structuredClone(map);
normalized.revision=prev.revision;normalized.scene.props.splice(prev.scene.props.length);
Object.assign(prop(normalized,shadow),prop(prev,shadow));
normalized.scene.assets[shadow]=prev.scene.assets[shadow];
for(const {name} of parts)delete normalized.scene.assets[key+'-seam-'+name];
assert.deepEqual(normalized,prev);
let raw=fs.readFileSync(old,'utf8');
function replace(a,b){
 const from=JSON.stringify(a);assert.equal(raw.split(from).length,2);
 raw=raw.replace(from,JSON.stringify(b));
}
replace(prev.revision,id);replace(prev.scene.assets,map.scene.assets);
// Replace only the last placement, preserving the original serialized precision of every earlier entry.
assert.equal(prev.scene.props.at(-1).assetId,shadow);
const token=JSON.stringify(prop(prev,shadow));assert.equal(raw.split(token).length,2);
raw=raw.replace(token,map.scene.props.slice(prev.scene.props.length-1).map(v=>JSON.stringify(v)).join(','));
assert.deepEqual(JSON.parse(raw),map);
function meta(from,to,size){
 const template=read(from),uuid=fs.existsSync(to)?read(to).uuid:crypto.randomUUID();assert.notEqual(template.uuid,uuid);
 const obj=JSON.parse(JSON.stringify(template).replaceAll(template.uuid,uuid));
 if(size){
  const [w,h]=size,u=obj.subMetas.f9941.userData,v=u.vertices;
  for(const sub of Object.values(obj.subMetas))sub.displayName=path.basename(to,'.png.meta');
  u.rawWidth=u.width=w;u.rawHeight=u.height=h;
  v.rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0];
  v.minPos=[-w/2,-h/2,0];v.maxPos=[w/2,h/2,0];v.uv=[0,h,w,h,0,0,w,0];
 }
 if(!fs.existsSync(to))fs.writeFileSync(to,JSON.stringify(obj,null,2)+'\n',{flag:'wx'});
 assert.deepEqual(read(to),obj);
}
if(process.argv[2]==='install'&&sha(file)===sha(old)){
 fs.mkdirSync(dir,{recursive:true});meta(path.dirname(gate)+'.meta',dir+'.meta');
 for(const piece of parts){
  const name=piece.name+'.png',target=path.join(dir,name),packed=path.join(out,name);
  assert.equal(sha(packed),piece.sha256);if(!fs.existsSync(target))fs.copyFileSync(packed,target,fs.constants.COPYFILE_EXCL);
  assert.equal(sha(target),piece.sha256);meta(gate+'.meta',target+'.meta',piece.frame);
 }
 assert.equal(sha(file),sha(old));fs.writeFileSync(file,raw);
}
assert.deepEqual(read(file),map);
const all=parts.map(p=>key+'-seam-'+p.name).concat(shadow,key);
for(const k of all)assert.equal(sha(path.join(R,map.scene.assets[k].texture+'.png')),map.scene.assets[k].sha256);
const floor=map.scene.floorChunks.find(f=>f.texture.endsWith('/floor-10')&&f.x===3594.24);
assert.equal(sha(path.join(R,floor.texture+'.png')),floor.sha256);
const files=[gate,marker,path.join(R,floor.texture+'.png'),path.join(R,map.scene.assets[shadow].texture+'.png'),dir+'.meta',...parts.flatMap(p=>[path.join(dir,p.name+'.png'),path.join(dir,p.name+'.png.meta')])];
const registration={revision:id,sourceRevision:prev.revision,sourceMapSha256:sha(old),mapSha256:sha(file),source:'host_image',art_source:'host_image',route:'image_gen',model:null,estimateUsd:null,originals:['originals/prompts.json','originals/dust-prompt.json'],packing:pack,choice:'grounded',gateArt:'existing',markerArt:'existing',pavement:'existing',shadowArt:'existing',files:files.map(f=>({path:path.relative(P,f).replaceAll('\\','/'),sha256:sha(f)})),placement:all.map(k=>prop(map,k))};
if(process.argv[2]==='install')save(path.join(src,'art-register.json'),registration);
assert.deepEqual(read(path.join(src,'art-register.json')),registration);
const geometry={revision:id,sourceRevision:prev.revision,gateSha256:sha(gate),floorSha256:floor.sha256,markerSha256:sha(marker),sameGate:prop(map,key),preservedProps:prev.scene.props.length-1,collisionGridEqual:true,groundTilesEqual:true,allOtherFieldsEqual:true,changes:[shadow,...all.slice(0,3)],bytes:parts.reduce((n,p)=>n+p.bytes,0)};
save(path.join(out,'geometry.json'),geometry);console.log(geometry)
