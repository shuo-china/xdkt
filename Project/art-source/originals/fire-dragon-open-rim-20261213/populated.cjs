// From server/ run with node --require tsx/cjs. Loads the same in-memory field definitions as the room process.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {fieldMaps,originalData}=require('../../../../server/src/ws/fieldModel.ts');
const {Battle}=require('../../../assets/scripts/core/Battle.ts');
const {canPlayerStandAt,segmentFitsGrid}=require('../../../assets/scripts/core/MapTerrain.ts');
const {fireDragonCoilObstacles}=require('../../../assets/scripts/core/MonsterConfig.ts');
const field=fieldMaps.get('scorchingCanyon').config,orig=require('./candidate.json');
assert.deepEqual(field.collisionGrid,orig.collisionGrid);
assert.equal(field.normalMonsterLimit,85);
assert.equal(field.revision,path.basename(__dirname));
const battle=new Battle(originalData,field),R=battle.hero.radius,cols=720,rows=432;
const out=path.resolve(__dirname,'../../../../outputs',field.revision),raw=require(path.join(out,'native.json'));
for(const {src,dest} of raw.manual)assert(segmentFitsGrid(field.collisionGrid,src,dest));
const map=new Uint8Array(rows*cols),queue=new Int32Array(rows*cols);
for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
 map[r*cols+c]=Number(canPlayerStandAt(field,c*.5-179.75,107.75-r*.5,R));
}
const at=(x,y)=>Math.floor(216-y*2)*cols+Math.floor(360+x*2);
const start=at(field.heroSpawn.x,field.heroSpawn.y);
const goals=Object.entries(require(path.join(out,'targets.json')));
const report={mapId:field.id,revision:field.revision,seeds:0,freeTargets:0,occupied:0,cutOff:[],maxPocket:0,blockages:[]};
for(let i=1;i<=100;i++){
 battle.restart(field.heroSpawn,i*443);
 const dragons=battle.units.filter(u=>u.kind==='fireDragonGod'&&u.hp>0);
 assert.equal(dragons.length,4);
 const cells=map.slice();
 const fixed=dragons.flatMap(d=>[{x:d.x,y:d.y,radius:(d.radius+R)*.82-R},...fireDragonCoilObstacles(d,R)]);
 for(const {x,y,radius} of fixed){
    const border=(radius+R)*2+1,cx=(x+179.75)*2,cy=(107.75-y)*2;
    for(let r=Math.floor(cy-border);r<=cy+border;r++)for(let c=Math.floor(cx-border);c<=cx+border;c++){
      if((c-cx)**2+(r-cy)**2<4*(radius+R)**2)cells[r*cols+c]=0;
    }
 }
 assert(cells[start]);
 let len=1;
 queue[0]=start;cells[start]=2;
 for(let t=0;t<len;t++){
   const id=queue[t];
   for(const n of [id-1,id+1,id-cols,id+cols])if(cells[n]===1){cells[n]=2;queue[len++]=n}
 }
 let count=0;
 for(let c of cells)if(c===1)count++;
 if(count>0)report.blockages.push({seed:i*443,lost:count});
 report.maxPocket=Math.max(report.maxPocket,count);
 for(const [name,[x,y]] of goals){
    const cell=cells[at(x,y)];
    if(cell===2)report.freeTargets++;
    else if(!cell)report.occupied++;
    else report.cutOff.push({seed:i*443,name});
 }
 report.seeds++;
}
fs.writeFileSync(path.join(out,'boss-routes.json'),JSON.stringify(report,null,2));
console.log({...report,blockages:report.blockages.length,cutOff:report.cutOff.slice(0,5)});
assert(!report.cutOff.length);
