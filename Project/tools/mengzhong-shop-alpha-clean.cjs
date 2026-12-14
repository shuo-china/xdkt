
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const file='assets/resources/data/maps/mengzhong.json';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const out=path.resolve('..','outputs','mengzhong-shop-alpha-clean-20261205');
const active=read(file);
assert.equal(active.revision,'mengzhong-final-edges-20261205','Map was changed in parallel: reconcile against current state');
const m=structuredClone(active),s=m.scene;
const keys=['gemshop-building','tailor-building','subject-smith-building','weapon-storefront'];
const patches=['art-source/maps/mengzhong-building-mattes-r2-20261205/manifest.json',...process.argv.slice(2)];
for(const f of patches){
 const v=read(f).assets;
 for(const [k,row] of Object.entries(v)){
  assert(keys.includes(k),k);
  const r=row.asset??row;
  const old=s.assets[k];
  assert.equal(r.width,old.width);
  assert.equal(r.height,old.height);
  const tex=path.join('assets/resources',r.texture+'.png');
  assert(fs.existsSync(tex+'.meta'));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(tex)).digest('hex'),r.sha256,k);
  s.assets[k]={...old,...r};
 }
}
for(const k of keys)assert.notEqual(s.assets[k].texture,active.scene.assets[k].texture,k+' must use cleaned alpha');
assert.deepEqual(s.props,active.scene.props);
assert.deepEqual(s.floorChunks,active.scene.floorChunks);
assert.deepEqual(m.collisionGrid,active.collisionGrid);
m.revision='mengzhong-shop-alpha-clean-20261205';m.detailArtRevision=m.revision;
s.registrySha256=crypto.createHash('sha256').update(JSON.stringify([s.floorChunks,s.props,s.assets])).digest('hex');
fs.mkdirSync(out,{recursive:true});
fs.copyFileSync(file,path.join(out,'baseline-map.json'));
fs.writeFileSync(file+'.shop-alpha-writing',JSON.stringify(m,null,2)+'\n');
fs.renameSync(file+'.shop-alpha-writing',file);
fs.copyFileSync(file,path.join(out,'installed-map.json'));
console.log('Swapped only four shop mattes. Layout, positions, floor and collision untouched.');

