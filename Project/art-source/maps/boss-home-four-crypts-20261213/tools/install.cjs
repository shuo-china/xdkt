const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..'),project=path.resolve(src,'../../..'),id=path.basename(src),out=path.resolve(project,'../outputs',id,'candidate');
const R=path.resolve(project,'assets/resources'),mapFile=path.join(R,'data/maps/boss-home-tomb.json'),miniFile=path.join(R,'art/combat-minimap/boss-home-tomb.png');
const old=require('../before/boss-home.json'),data=require(path.join(out,'boss-home-tomb.json')),receipt=require('../art-register.json');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const layout=({id,name,revision,scene,...m})=>{const {sourceWidth,sourceHeight,displayScale,registrySha256}=scene;return {...m,sourceWidth,sourceHeight,displayScale,registrySha256}};
assert.deepEqual(layout(old),layout(data));assert.equal(data.scene.registrySha256,receipt.geometry.contourSha256);
assert.equal(data.id,'bossHomeTomb');assert.equal(data.revision,id);assert.equal(data.scene.floorChunks.length,54);
for(const name of ['data/maps/boss-home.json','art/combat-minimap/boss-home.png']){
 assert.equal(sha(path.join(R,name)),sha(path.join(src,'before',path.basename(name))));
}
assert.equal(sha(path.join(out,'minimap.png')),receipt.mini);
assert.equal(sha(path.join(out,'boss-home-tomb.json')),receipt.map);
for(const t of [...data.scene.floorChunks,...Object.values(data.scene.assets)]){
 assert.equal(path.dirname(t.texture).split(path.sep).join('/'),'maps/'+id);
 const f=path.join(out,id,path.basename(t.texture)+'.png');
 assert.equal(sha(f),t.sha256);
 const {width,height}=JSON.parse(fs.readFileSync(f+'.meta')).subMetas.f9941.userData;
 assert.deepEqual([width,height],[t.width,t.height]);
}
const cat=path.join(R,'data/preview-map-catalog.json'),catalog=fs.readFileSync(cat,'utf8'),rows=JSON.parse(catalog);
const entry={id:data.id,name:data.name,resource:'data/maps/boss-home-tomb',minimapTexture:'art/combat-minimap/boss-home-tomb',mode:'field',previewOnly:true,description:'四象石棺镇守地宫，沿长明灯寻找十个首领。',background:data.scene.background};
let next=catalog;
if(rows.maps.find(v=>v.id===entry.id)){
 assert.deepEqual(rows.maps.find(v=>v.id===entry.id),entry);
}else{
 const eol=catalog.includes('\r\n')?'\r\n':'\n',index=catalog.lastIndexOf('}'+eol+'  ]');
 assert(index>0);
 rows.maps.push(entry);
 const s=JSON.stringify(entry,null,2).replaceAll('\n',eol+'    ');
 next=catalog.slice(0,index+1)+','+eol+'    '+s+catalog.slice(index+1);
 assert.deepEqual(JSON.parse(next),rows);
}
const dest=path.join(R,'maps',id);
if(fs.existsSync(mapFile)){assert.equal(require(mapFile).revision,id);assert.deepEqual(layout(require(mapFile)),layout(old))}
else {for(const p of [dest,dest+'.meta',miniFile,miniFile+'.meta',mapFile+'.meta'])assert(!fs.existsSync(p),p)}
function duplicateMeta(prev,newPath){
 const meta=JSON.parse(fs.readFileSync(prev+'.meta','utf8'));
 const uid=crypto.createHash('sha1').update(id+':'+path.basename(newPath)).digest();
 uid[6]=uid[6]&15|80;uid[8]=uid[8]&63|128;
 const uuid=uid.subarray(0,16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
 const cloned=JSON.stringify(meta,null,2).replaceAll(meta.uuid,uuid).replaceAll('"boss-home"','"boss-home-tomb"');
 fs.writeFileSync(newPath+'.meta',cloned+'\n');
}
fs.cpSync(path.join(out,id),dest,{recursive:true});
fs.copyFileSync(path.join(out,id+'.meta'),dest+'.meta');
fs.copyFileSync(path.join(out,'minimap.png'),miniFile);
fs.copyFileSync(path.join(out,'boss-home-tomb.json'),mapFile);
duplicateMeta(path.join(R,'data/maps/boss-home.json'),mapFile);
duplicateMeta(path.join(R,'art/combat-minimap/boss-home.png'),miniFile);
if(catalog!==next)fs.writeFileSync(cat,next);
console.log('installed preview',id,sha(mapFile),data.scene.props.length,'new scenic props');

