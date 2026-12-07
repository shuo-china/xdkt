const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const rev='mengzhong-original-shops-remaster-20261205';
const f='assets/resources/data/maps/mengzhong.json';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const active=read(f), next=structuredClone(active);
const keys=['weapon-storefront','subject-smith-building','gemshop-building','tailor-building'];
const rec=read('art-source/maps/'+rev+'/manifest.json').assets;
assert.deepEqual(Object.keys(rec).sort(),keys.slice().sort());
for(const k of keys){
 const a=active.scene.assets[k], n=rec[k];
 assert.equal(a.texture,'maps/mengzhong-four-local-shops-20261205/'+k,'Another change replaced this shop: '+k);
 assert.equal(a.width,n.width);assert.equal(a.height,n.height);
 const p='assets/resources/'+n.texture+'.png';assert(fs.existsSync(p+'.meta'));assert.equal(hash(fs.readFileSync(p)),n.sha256);
 next.scene.assets[k]={...a,...n};
}
assert.deepEqual(next.scene.props,active.scene.props);assert.deepEqual(next.scene.floorChunks,active.scene.floorChunks);assert.deepEqual(next.collisionGrid,active.collisionGrid);
assert.equal(Object.keys(next.scene.assets).length,Object.keys(active.scene.assets).length);
for(const k of Object.keys(active.scene.assets))if(!keys.includes(k))assert.deepEqual(next.scene.assets[k],active.scene.assets[k]);
next.revision=next.detailArtRevision=rev;
const scene=next.scene;
scene.registrySha256=hash(JSON.stringify([scene.floorChunks,scene.props,scene.assets]));
const out=path.resolve('..','outputs',rev);
fs.mkdirSync(out,{recursive:true});
fs.copyFileSync(f,path.join(out,'baseline-map.json'));
const tmp=f+'.'+rev+'.tmp';fs.writeFileSync(tmp,JSON.stringify(next,null,2)+'\n');fs.renameSync(tmp,f);
fs.copyFileSync(f,path.join(out,'installed-map.json'));
console.log('Installed four PNG assets; same world dimensions, placement and collision.');
