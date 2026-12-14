// Only the BOSS gate, its local cast shadow and its own shallow footprint change.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const src=path.resolve(__dirname,'..'),id=path.basename(src),P=path.resolve(src,'../../..'),out=path.resolve(P,'../outputs',id),R=path.join(P,'assets/resources');
const file=path.join(R,'data/maps/mengzhong.json'),prev=path.join(out,'before/mengzhong.json');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')),save=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const key='mengzhong-boss-home-gate',shade=key+'-shadow',place=(map,asset)=>map.scene.props.find(p=>p.assetId===asset);
const base=read(prev),oldArt=base.scene.assets[key],map=structuredClone(base),art=map.scene.assets[key],gate=place(map,key),shadow=place(map,shade);
const before=path.join(R,oldArt.texture+'.png'),dir=path.join(R,'maps',id),next=path.join(dir,'gate.png'),packed=path.join(out,'gate.png');
const pack=read(path.join(out,'packing.json')),original=path.join(src,'originals/timber.png'),icon=path.join(R,'art/mengzhong-approved-service-icons-20261205/boss-home.png');
const oldReg=read(path.join(src,'../',base.revision,'art-register.json'));
assert.equal(sha(prev),oldReg.mapSha256);assert.equal(sha(before),oldArt.sha256);
assert.equal(sha(packed),pack.sha256);assert.equal(sha(original),pack.sourceSha256);
assert.equal(sha(icon),oldReg.files.find(f=>f.path.endsWith('/boss-home.png')).sha256);
assert.equal(sha(path.join(out,'before/mengzhong-npcs.json')),sha(path.join(R,'data/mengzhong-npcs.json')));
const grid=map.collisionGrid,step=grid.cellWidth*64;
assert.equal(grid.cellWidth,grid.cellHeight);assert.equal(grid.cellWidth,.2496);
map.revision=id;
Object.assign(art,pack.frame,{texture:'maps/'+id+'/gate',sha256:sha(packed)});
const width=376,scale=width/art.width;
Object.assign(gate,{x:283*step,y:335*step+5,width,height:art.height*scale,scale,depth:333*step});
const sh=map.scene.assets[shade],k=width*1.116/sh.width;
Object.assign(shadow,{x:gate.x+.076*width,y:gate.y-15,width:sh.width*k,height:sh.height*k,scale:k,depth:gate.y-23});
// Exclusive right and bottom bounds. Remove the old rectangle before inserting a recessed two-part base.
const oldBox=[272,331,286,335],foundation=[273,330,293,334],stairs=[276,334,290,335];
function mark([left,top,right,bottom],from,to){
 for(let y=top;y<bottom;y++){
  const line=grid.passable[y];assert.equal(line.slice(left,right),from.repeat(right-left));
  grid.passable[y]=line.slice(0,left)+to.repeat(right-left)+line.slice(right);
 }
}
mark(oldBox,'0','1');mark(foundation,'1','0');mark(stairs,'1','0');
let raw=fs.readFileSync(prev,'utf8');
const replace=(a,b)=>{const old=JSON.stringify(a);assert.equal(raw.split(old).length,2);raw=raw.replace(old,JSON.stringify(b))};
replace(base.revision,map.revision);replace(oldArt,art);replace(place(base,key),gate);replace(place(base,shade),shadow);
replace(base.collisionGrid.passable,grid.passable);
assert.deepEqual(JSON.parse(raw),map);
// Recompute original-image sprite vertices with a private UUID, leaving the two older sprites intact.
function createMeta(from,to,size){
 const meta=read(from),uuid=fs.existsSync(to)?read(to).uuid:crypto.randomUUID();assert.notEqual(uuid,meta.uuid);
 const obj=JSON.parse(JSON.stringify(meta).replaceAll(meta.uuid,uuid));
 if(size){
  const {width:w,height:h}=size,u=obj.subMetas.f9941.userData,v=u.vertices;
  u.rawWidth=u.width=w;u.rawHeight=u.height=h;
  v.rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0];
  v.minPos=[-w/2,-h/2,0];v.maxPos=[w/2,h/2,0];v.uv=[0,h,w,h,0,0,w,0];
 }
 if(!fs.existsSync(to))fs.writeFileSync(to,JSON.stringify(obj,null,2)+'\n',{flag:'wx'});
 assert.deepEqual(read(to),obj);
}
if(process.argv[2]==='install'&&sha(file)===sha(prev)){
 fs.mkdirSync(dir,{recursive:true});
 createMeta(path.dirname(before)+'.meta',dir+'.meta');
 if(!fs.existsSync(next))fs.copyFileSync(packed,next,fs.constants.COPYFILE_EXCL);
 assert.equal(sha(next),pack.sha256);createMeta(before+'.meta',next+'.meta',pack.frame);
 assert.equal(sha(file),sha(prev));fs.writeFileSync(file,raw);
}
assert.equal(sha(next),pack.sha256);assert.deepEqual(read(file),map,'Unrelated map change');
const files=[original,next,next+'.meta',dir+'.meta',icon,path.join(R,sh.texture+'.png')];
const prompt=read(path.join(src,'originals/prompts.json'));
const record={revision:id,sourceRevision:base.revision,sourceMapSha256:sha(prev),mapSha256:sha(file),source:'host_image',art_source:'host_image',route:'image_gen',model:null,estimateUsd:null,originals:'originals/prompts.json',packing:pack,markerArt:'existing',shadowArt:'existing',gate,shadow,collisionCells:{oldBox,foundation,stairs,endExclusive:true},replaces:oldArt,active:art,references:prompt.referenced_image_paths.map(f=>({file:f,sha256:sha(path.resolve(P,'..',f))})),files:files.map(f=>({path:path.relative(P,f).replaceAll('\\','/'),sha256:sha(f)}))};
if(process.argv[2]==='install')save(path.join(src,'art-register.json'),record);
assert.deepEqual(read(path.join(src,'art-register.json')),record);
console.log({revision:id,gate,shadow,sha:record.mapSha256,footprint:record.collisionCells});
