const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..'),project=path.resolve(src,'../../..'),id=path.basename(src),out=path.resolve(project,'../outputs',id,'candidate');
const R=path.resolve(project,'assets/resources'),mapFile=path.join(R,'data/maps/boss-home-tomb.json'),miniFile=path.join(R,'art/combat-minimap/boss-home-tomb.png');
const old=require('../before/boss-home-tomb.json'),data=require(path.join(out,'boss-home-tomb.json')),receipt=require('../art-register.json');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const layout=({id,name,revision,scene,collisionGrid,...m})=>{const {sourceWidth,sourceHeight,displayScale}=scene;const {passable,...grid}=collisionGrid;return {...m,sourceWidth,sourceHeight,displayScale,grid}};
assert.deepEqual(layout(old),layout(data));assert.equal(data.scene.registrySha256,receipt.geometry.contourSha256);
assert.deepEqual(data.collisionGrid.passable,require(path.join(out,'../work/passable.json')));
assert.equal(crypto.createHash('sha256').update(data.collisionGrid.passable.join('')).digest('hex'),receipt.geometry.collisionSha256);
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
assert.deepEqual(rows,require('../before/preview-map-catalog.json'));
assert.deepEqual(rows.maps.find(v=>v.id===entry.id),entry);
const dest=path.join(R,'maps',id);
const prev=require(mapFile);
assert.deepEqual(layout(prev),layout(old));
if(prev.revision!==id){
 assert.equal(sha(mapFile),sha(path.join(src,'before/boss-home-tomb.json')));
 assert.equal(sha(miniFile),sha(path.join(src,'before/boss-home-tomb.png')));
}
fs.mkdirSync(dest,{recursive:true});
for(const t of [...data.scene.floorChunks,...Object.values(data.scene.assets)]){
 for(const suffix of ['.png','.png.meta']){
  const file=path.basename(t.texture)+suffix;
  fs.copyFileSync(path.join(out,id,file),path.join(dest,file));
 }
}
fs.copyFileSync(path.join(out,id+'.meta'),dest+'.meta');
fs.copyFileSync(path.join(out,'minimap.png'),miniFile);
fs.copyFileSync(path.join(out,'boss-home-tomb.json'),mapFile);
console.log('installed preview',id,sha(mapFile),data.scene.props.length,'new scenic props');
