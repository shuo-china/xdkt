
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const REV='mengzhong-redrawn-town-20261205', mapPath='assets/resources/data/maps/mengzhong.json', out=path.resolve('..','outputs',REV);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const before=read(path.join(out,'baseline-map.json')), active=read(mapPath);
assert([before.revision,REV].includes(active.revision),'Concurrent map edits exist. Reconcile deliberately.');
const m=structuredClone(active.revision===REV?before:active),s=m.scene;
const oldActive=new Set(before.scene.props.map(p=>p.assetId));
const lookup=(a,x,y)=>[a,x,y].join(',');
const sections=[read(path.join(out,'environment-patch.json')),...process.argv.slice(2).map(read)];
const mods=new Set(),floors=[],replaced=[];
for(const patch of sections) {
 for(const t of s.floorChunks)if(patch.floors?.[t.texture]){Object.assign(t,patch.floors[t.texture]);floors.push(t.texture);}
 for(const [code,av] of Object.entries(patch.assets||{})){
    const a=av.asset??av;
    if(av.from&&s.assets[code])assert.equal(s.assets[code].texture,av.from,code+' input changed');
    assert(a.texture&&a.sha256&&a.width&&a.height,code);
    s.assets[code]={...s.assets[code],...a};
    mods.add(code);
 }
 for(const p of s.props){
    if(patch.propPatches?.[p.assetId])Object.assign(p,patch.propPatches[p.assetId]);
    if(patch.propCoordinatePatches?.[lookup(p.assetId,p.x,p.y)])Object.assign(p,patch.propCoordinatePatches[lookup(p.assetId,p.x,p.y)]);
 }
 if(patch.removeProps)s.props=s.props.filter(p=>!patch.removeProps.includes(p.assetId)&&!patch.removeProps.includes(lookup(p.assetId,p.x,p.y)));
 for(const {assetIds,rect:[left,top,right,bottom]} of patch.excludePropRegions??[]){
    s.props=s.props.filter(p=>!assetIds.includes(p.assetId)||p.x<left||p.x>right||p.y<top||p.y>bottom);
 }
 if(patch.addProps)s.props.push(...patch.addProps);
}
 // Visually tuck horizontal wall ends BEHIND the new tower and gate shoulders.
 // No colliders or center lines move; extend inner end 79px, outer end 21px.
 for(const p of s.props)if(/^(north|south)-wall-(east|west)$/.test(p.assetId)){
    p.width+=100;p.x+=p.assetId.endsWith('-west')?29:-29;
 }
for(const k of ['approvedLayout','collisionGrid','heroSpawn','landscape','portalArtRevision'])assert.deepEqual(m[k],before[k],k);
const unchangedPortal='mengzhong-center-teleport-stone';
const unchangedShadow='mengzhong-portal-float-shadow';
const remaining=[];
for(const p of s.props){
 if(p.assetId===unchangedPortal||p.assetId===unchangedShadow){
   assert.deepEqual(p,before.scene.props.find(it=>it.assetId===p.assetId));
   assert.deepEqual(s.assets[p.assetId],before.scene.assets[p.assetId]);
   continue;
 }
 const a=s.assets[p.assetId];
 assert(a&&p.width>0&&p.height>0,p.assetId);
 if(oldActive.has(p.assetId)&&before.scene.assets[p.assetId]?.sha256===a.sha256)remaining.push(p.assetId);
 else if (!replaced.includes(p.assetId))replaced.push(p.assetId);
}
const propAssets=new Set(s.props.map(p=>p.assetId));
const tex=new Map([...s.floorChunks,...[...propAssets].map(k=>s.assets[k])].map(x=>[x.texture,x.sha256]));
for(const [t,h] of tex){
 const p=path.join('assets/resources',t+'.png');
 assert(fs.existsSync(p+'.meta'),p+'.meta');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),h,p);
}
assert.equal(floors.length,before.scene.floorChunks.length);
for (const [i,t] of s.floorChunks.entries()) for(const k of ['x','y','width','height'])assert.equal(t[k],before.scene.floorChunks[i][k]);
const qa={revision:REV,activeSprites:s.props.length,assetChanges:replaced,updatedFloorChunks:floors.length,
    notRedrawn:[...new Set(remaining)],intentionallyUnchanged:[unchangedPortal,unchangedShadow],artInputs:process.argv.slice(2)};
fs.writeFileSync(path.join(out,'coverage.json'),JSON.stringify(qa,null,2));
assert.deepEqual(qa.notRedrawn,[],'Visible assets were not regenerated');
s.terrainSourceRevision=REV;s.registrySha256=crypto.createHash('sha256').update(JSON.stringify([s.floorChunks,s.props,s.assets])).digest('hex');
m.revision=REV;m.detailArtRevision=REV;m.groundArtRevision=REV;m.subjectArtRevision=REV;m.environmentArtRevision=REV;
const stage=mapPath+'.redrawn-town-writing';
fs.writeFileSync(stage,JSON.stringify(m,null,2)+'\n');fs.renameSync(stage,mapPath);
fs.writeFileSync(path.join(out,'installed-map.json'),JSON.stringify(m,null,2)+'\n');
console.log('New town:',replaced.length,'active artwork entries and',floors.length,'floor placements; collision and current portal identical');

