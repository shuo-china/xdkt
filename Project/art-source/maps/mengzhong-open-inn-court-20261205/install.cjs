const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'), path=require('node:path');
const revision='mengzhong-open-inn-court-20261205', a='art-source/maps/'+revision, f='assets/resources/data/maps/mengzhong.json';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const before=read(f), n=structuredClone(before), b=read(a+'/baseline.json'), z=read(a+'/manifest.json');
assert.equal(before.revision,b.revision);for(const k of ['court-inn-roofs','court-inn-plate']) assert.deepEqual(before.scene.assets[k],b.scene.assets[k]);
const remove=new Set(['court-inn-tables-left','court-inn-tables-right','court-inn-barrels','court-inn-rail-front-west','court-inn-rail-front-east','court-inn-grass-west','court-inn-grass-east']);
assert.equal(n.scene.props.filter(v=>remove.has(v.assetId)).length,7);
n.scene.props=n.scene.props.filter(v=>!remove.has(v.assetId));for(const k of remove)delete n.scene.assets[k];
for(const [k,v] of Object.entries(z.assets))n.scene.assets[k]={...n.scene.assets[k],...v};
const plate=n.scene.props.find(v=>v.assetId==='court-inn-plate'), house=n.scene.props.find(v=>v.assetId==='court-inn-roofs');
Object.assign(plate,{x:5624,y:4252,width:816,height:612,depth:4187,scale:1});
assert.deepEqual(house,before.scene.props.find(v=>v.assetId==='court-inn-roofs'),'Keep existing building size and location');
const grid=n.collisionGrid;let count=0;
for(let r=235;r<=266;r++){
 const y=n.scene.sourceHeight*.5-(grid.originY-(r+.5)*grid.cellHeight)*64;
 if(y<3790||y>4252) continue;
 const row=grid.passable[r].split('');
 for(let c=325;c<=377;c++){
  const x=n.scene.sourceWidth*.5+(grid.originX+(c+.5)*grid.cellWidth)*64;
  if(x<5208||x>6024) continue;
  if(row[c]==='0'){row[c]='1';count++;}
 }
 grid.passable[r]=row.join('');
}
assert(count>=50&&count<=250,count);
assert.equal(grid.passable[283],before.collisionGrid.passable[283]);assert.equal(grid.passable[282],before.collisionGrid.passable[282]);
n.revision=n.detailArtRevision=revision;
const scene=n.scene;scene.registrySha256=crypto.createHash('sha256').update(JSON.stringify([scene.floorChunks,scene.props,scene.assets])).digest('hex');
const out=path.resolve('..','outputs',revision);fs.mkdirSync(out,{recursive:true});fs.copyFileSync(f,path.join(out,'baseline-map.json'));
const tmp=f+'.inn-court-writing';fs.writeFileSync(tmp,JSON.stringify(n,null,2)+'\n');fs.renameSync(tmp,f);
fs.copyFileSync(f,path.join(out,'installed-map.json'));console.log('Cleared old furniture and railing blockers:',count);

