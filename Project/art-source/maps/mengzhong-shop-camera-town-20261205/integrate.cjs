const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const rev='mengzhong-shop-camera-town-20261205', stem='art-source/maps/'+rev;
const file='assets/resources/data/maps/mengzhong.json', read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const baseline=read(stem+'/source-baseline.json'), active=read(file), next=structuredClone(active);
const manifest=read(stem+'/manifest.json'), hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const keys=Object.keys(manifest.assets);a.equal(keys.length,12);
for(const k of keys){
 const old=active.scene.assets[k], n=manifest.assets[k];
 if (old.texture!==n.texture || active.revision!==rev) a.deepEqual(old,baseline.scene.assets[k],'Concurrent building art changes: '+k);
 a.equal(old.width,n.width);a.equal(old.height,n.height);
 const p='assets/resources/'+n.texture+'.png';a(fs.existsSync(p+'.meta'));a.equal(hash(fs.readFileSync(p)),n.sha256);
 next.scene.assets[k]={...old,...n};
}
const originalClone=structuredClone(next);for(const k of keys)originalClone.scene.assets[k]=active.scene.assets[k];
a.deepEqual(originalClone,active); const anvil = next.scene.props.filter(p=>p.assetId === "outdoor-anvil"); a.equal(anvil.length,1); next.scene.props=next.scene.props.filter(p=>p.assetId !== "outdoor-anvil");
next.revision=next.detailArtRevision=rev;const s=next.scene;
s.registrySha256=hash(JSON.stringify([s.floorChunks,s.props,s.assets]));
const out=path.resolve('..','outputs',rev);fs.mkdirSync(out,{recursive:true});
if(!fs.existsSync(path.join(out,'baseline-map.json')))fs.copyFileSync(file,path.join(out,'baseline-map.json'));
const tmp=file+'.architecture-writing';fs.writeFileSync(tmp,JSON.stringify(next,null,2)+'\n');fs.renameSync(tmp,file);
fs.copyFileSync(file,path.join(out,'installed-map.json'));
console.log('Replaced 12 building assets and removed the single ornamental anvil prop. Four existing shops and all placements and layouts unchanged.');



