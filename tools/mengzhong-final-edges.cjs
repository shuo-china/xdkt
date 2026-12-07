
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const rev='mengzhong-final-edges-20261205',out=path.resolve('..','outputs',rev);
const mapPath='assets/resources/data/maps/mengzhong.json';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const cur=read(mapPath),base=read(path.join(out,'baseline-map.json'));
assert([base.revision,rev].includes(cur.revision),'Integrate with concurrent changes before publishing');
const m=structuredClone(cur.revision===rev?base:cur),s=m.scene;
const ground=read(path.join(out,'terrain-patch.json'));
const lookup=(a,x,y)=>[a,x,y].join(',');
const big={
    'courtyard-west-tree':245,'courtyard-side-tree':244,'inn-north-tree':280,'inn-east-tree':285,
    'pond-west-tree':286,'pond-south-tree':264,'residence-north-tree':300,'residence-east-tree':286,
};
let repairs=0;
for(const t of s.floorChunks)if(ground.floors[t.texture]){Object.assign(t,ground.floors[t.texture]);repairs++;}
assert.equal(repairs,Object.keys(ground.floors).length);
const field=s.assets['field-tree'];
for(const item of s.props){
    const height=item.assetId==='field-tree'?Math.round(item.height*1.33):big[item.assetId];
    if(height){
        // Reuse the native large canopy sprite for the former undersized crops.
        // Logical ID, trunk contact, interaction, collision and sorting are unchanged.
        if(item.assetId!=='field-tree')s.assets[item.assetId]={...field};
        item.height=height;item.width=+(height*field.width/field.height).toFixed(2);
    }
    if(lookup(item.assetId,item.x,item.y)==='field-rock,5191.68,5993.52'){
        item.x=5018.88;item.y=item.depth=6049.68;
    }
}
let architecture=0;
for(const f of process.argv.slice(2)){
    const patch=read(f);
    for(const [k,v] of Object.entries(patch.assets||{})){
        assert(s.assets[k],k);
        if(v.from)assert.equal(base.scene.assets[k].texture,v.from,k+' input changed');
        Object.assign(s.assets[k],v.asset??v);
        architecture++;
    }
    for(const p of s.props){
        if(patch.propPatches?.[p.assetId])Object.assign(p,patch.propPatches[p.assetId]);
        if(patch.propCoordinatePatches?.[lookup(p.assetId,p.x,p.y)])Object.assign(p,patch.propCoordinatePatches[lookup(p.assetId,p.x,p.y)]);
    }
}
for(const key of ['approvedLayout','collisionGrid','heroSpawn','landscape','portalArtRevision'])assert.deepEqual(m[key],base[key],key);
assert.deepEqual(s.props.find(p=>p.editorId==='portal'),base.scene.props.find(p=>p.editorId==='portal'));
const tex=new Map([...m.scene.floorChunks,...Object.values(s.assets)].map(e=>[e.texture,e.sha256]));
for(const [t,h] of tex) {
    const p=path.join('assets/resources',t+'.png');
    assert(fs.existsSync(p+'.meta'),p+'.meta');
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),h,p);
}
m.revision=rev;m.detailArtRevision=rev;m.groundArtRevision=rev;s.terrainSourceRevision=rev;
s.registrySha256=crypto.createHash('sha256').update(JSON.stringify([s.floorChunks,s.props,s.assets])).digest('hex');
const stage=mapPath+'.final-edges-writing';
fs.writeFileSync(stage,JSON.stringify(m,null,2)+'\n');
fs.renameSync(stage,mapPath);
fs.writeFileSync(path.join(out,'installed-map.json'),JSON.stringify(m,null,2)+'\n');
console.log('Updated',repairs,'material chunks and',architecture,'architecture textures; map collision and portal preserved');

