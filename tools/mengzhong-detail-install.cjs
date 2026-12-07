
// Stages art-only changes for all eight screenshots, retaining frozen travel and collision data.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const mapPath='assets/resources/data/maps/mengzhong.json';
const rev='mengzhong-detail-review-20261205',out=path.resolve('..','outputs',rev);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const current=read(mapPath), baseline=read(path.join(out,'baseline-map.json'));
assert([baseline.revision,rev].includes(current.revision),'Another town edit landed; reconcile instead of overwriting');
const m=structuredClone(current.revision===rev?baseline:current),s=m.scene;
const terr=read(path.join(out,'terrain-manifest.json'));
const endpoints=[...Object.keys(terr.floors)];
assert.equal(endpoints.length,12);
for(const t of s.floorChunks){if(terr.floors[t.texture])Object.assign(t,terr.floors[t.texture]);}
Object.assign(s.assets,terr.assets);
const rocks=new Map([
 // Shift rocks off the wall's shadow and away from shop/door sight lines into planting.
 ['4330.56,3219.84',[4378.56,3383.84]],
 ['3703.44,6567.6',[3662.44,6699.6]],
 ['6377.28,3974.88',[6279.28,4014.88]],
 ['6396,5606.64',[6296,5548.64]],
 ['3219.84,3382.08',[3281.84,3404.08]],
]);
const trees={'pond-north-tree':1.19,'pond-west-tree':1.18,'pond-south-tree':1.16,'residence-north-tree':1.17,'residence-east-tree':1.19};
let grassI=0;
for(const item of s.props) {
    if(item.assetId==='field-rock') {
        const pos=rocks.get([item.x,item.y].join(','));
        if(pos) {item.x=pos[0]; item.depth=item.y=pos[1];}
    }
    if(item.assetId==='field-tree'||trees[item.assetId]){
        const beforeH=item.height;
        const factor=trees[item.assetId]??(item.height<140?1.47:1.40);
        item.width=+(item.width*factor).toFixed(2);
        item.height=+(item.height*factor).toFixed(2);
        assert(item.height>beforeH);
    }
    if(item.assetId==='field-tuft' && Object.keys(terr.assets).length) {
        const code=[1,3,2,4,2,1,4,3,2,3,4,1][grassI++%12];
        item.assetId='field-grass-'+code;
        item.width*=code===4?.84:1.10;
        item.height*=code===4?1.02:1.20;
    }
}
for(const f of process.argv.slice(2)) {
    const part=read(f);
    Object.assign(s.assets,part.assets||{});
    for(const p of s.props){
        if(part.propPatches?.[p.assetId])Object.assign(p,part.propPatches[p.assetId]);
        if(part.propCoordinatePatches?.[[p.assetId,p.x,p.y].join(',')])Object.assign(p,part.propCoordinatePatches[[p.assetId,p.x,p.y].join(',')]);
    }
    if(part.removeProps)s.props=s.props.filter(p=>!part.removeProps.includes(p.assetId)&&!part.removeProps.includes([p.assetId,p.x,p.y].join(',')));
    for(const {assetIds,rect:[left,top,right,bottom]} of part.excludePropRegions??[]){
        s.props=s.props.filter(p=>!assetIds.includes(p.assetId)||p.x<left||p.x>right||p.y<top||p.y>bottom);
    }
    if(part.addProps)s.props.push(...part.addProps);
}
s.props.forEach((p,i)=>assert(s.assets[p.assetId],`unregistered prop ${i}: ${p.assetId}`));
s.terrainSourceRevision=rev;
s.registrySha256=crypto.createHash('sha256').update(JSON.stringify([s.props,s.floorChunks,s.assets])).digest('hex');
m.revision=rev;m.groundArtRevision=rev;m.detailArtRevision=rev;
for(const k of ['collisionGrid','heroSpawn','landscape','approvedLayout','portalArtRevision'])assert.deepEqual(m[k],baseline[k]);
for(const [i,p] of s.floorChunks.entries()){
    for(const k of ['x','y','width','height'])assert.equal(p[k],baseline.scene.floorChunks[i][k]);
}
const tex=new Map(Object.values(s.assets).concat(s.floorChunks).map(a=>[a.texture,a.sha256]));
for(const [t,hash] of tex){
    const file=path.join('assets/resources',t+'.png');
    assert(fs.existsSync(file+'.meta'),file+'.meta');
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);
}
const dest=mapPath+'.detail-review-writing';
fs.writeFileSync(dest,JSON.stringify(m,null,2)+'\n');
fs.renameSync(dest,mapPath);
fs.writeFileSync(path.join(out,'installed-map.json'),JSON.stringify(m,null,2)+'\n');
console.log('Installed',rev,'floor chunks',s.floorChunks.length,'registered textures',tex.size,'grass placements',grassI,'props',s.props.length);

