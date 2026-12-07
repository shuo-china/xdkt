
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const rev='mengzhong-four-local-shops-20261205';
const file='assets/resources/data/maps/mengzhong.json';
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const map=read(file),before=structuredClone(map),s=map.scene;
assert.equal(before.revision,'mengzhong-shop-alpha-clean-20261205','Do not overwrite a concurrent map update');
const art=read('art-source/maps/'+rev+'/manifest.json').assets;
const expected=['gemshop-building','subject-smith-building','tailor-building','weapon-storefront'];
assert.deepEqual(Object.keys(art).sort(),expected);
for(const key of expected){
 const old=s.assets[key],a=art[key];
 assert.equal(a.width,old.width);
 assert.equal(a.height,old.height);
 assert.notEqual(a.texture,old.texture);
 const png=path.join('assets/resources',a.texture+'.png');
 assert(fs.existsSync(png+'.meta'));
 assert.equal(a.sha256,crypto.createHash('sha256').update(fs.readFileSync(png)).digest('hex'));
 s.assets[key]=a;
}
assert.deepEqual(s.props,before.scene.props,'Door/player positioning cannot change');
assert.deepEqual(s.floorChunks,before.scene.floorChunks);
assert.deepEqual(map.collisionGrid,before.collisionGrid);
assert.equal(map.portalArtRevision,before.portalArtRevision);
map.revision=rev;map.detailArtRevision=rev;
s.registrySha256=crypto.createHash('sha256').update(JSON.stringify([s.floorChunks,s.props,s.assets])).digest('hex');
const out=path.resolve('..','outputs',rev);
fs.mkdirSync(out,{recursive:true});
fs.copyFileSync(file,path.join(out,'baseline-map.json'));
fs.writeFileSync(file+'.four-shops-writing',JSON.stringify(map,null,2)+'\n');
fs.renameSync(file+'.four-shops-writing',file);
fs.copyFileSync(file,path.join(out,'installed-map.json'));
console.log('Only four shop PNG details changed. All placements and collisions match prior map.');

