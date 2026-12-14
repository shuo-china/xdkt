const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..'),project=path.resolve(src,'../../..'),id=path.basename(src),out=path.resolve(project,'../outputs',id,'candidate');
const R=path.resolve(project,'assets/resources'),mapFile=path.join(R,'data/maps/boss-home.json'),miniFile=path.join(R,'art/combat-minimap/boss-home.png');
const old=require('../before/boss-home.json'),data=require(path.join(out,'boss-home.json')),receipt=require('../art-register.json');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const layout=({revision,scene,...m})=>{const {sourceMapId,floorChunks,assets,...fields}=scene;return {...m,...fields,chunks:floorChunks.map(({texture,sha256,...r})=>r),propsizes:Object.fromEntries(Object.entries(assets).map(([k,{width,height}])=>[k,[width,height]]))}};
assert.deepEqual(layout(old),layout(data));assert.equal(data.scene.registrySha256,receipt.geometry.contourSha256);
assert.equal(data.revision,id);assert.equal(data.scene.floorChunks.length,49);
assert([old.revision,id].includes(require(mapFile).revision));assert.deepEqual(layout(require(mapFile)),layout(old));
if(require(mapFile).revision===old.revision){
 assert.equal(sha(mapFile),receipt.originalJson);
 assert.equal(sha(miniFile),sha(path.join(src,'before/boss-home.png')));
}
assert.equal(sha(path.join(out,'minimap.png')),receipt.mini);
for(const t of [...data.scene.floorChunks,...Object.values(data.scene.assets)]){
 assert.equal(path.dirname(t.texture).replaceAll('\\','/'),'maps/'+id);
 const f=path.join(out,id,path.basename(t.texture)+'.png');
 assert.equal(sha(f),t.sha256);
 const {width,height}=JSON.parse(fs.readFileSync(f+'.meta')).subMetas.f9941.userData;
 assert.deepEqual([width,height],[t.width,t.height]);
}
const dest=path.join(R,'maps',id);
fs.cpSync(path.join(out,id),dest,{recursive:true});
fs.copyFileSync(path.join(out,id+'.meta'),dest+'.meta');
fs.copyFileSync(path.join(out,'minimap.png'),miniFile);
fs.copyFileSync(path.join(out,'boss-home.json'),mapFile);
console.log('installed',id,sha(mapFile),data.scene.props.length,'unchanged placements');
