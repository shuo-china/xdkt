const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),ts=require('typescript'),crypto=require('crypto');
if(!require('../assets/resources/data/map-catalog.json').maps.some(m=>m.id==='mengzhong')){require('./map-catalog-test.cjs');return;}
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),map=require('../assets/resources/data/map-mengzhong.json'),data=require('../assets/resources/data/original.json');
const b=new Battle(data,map),g=map.collisionGrid;
assert.equal(b.units.length,1);assert.equal(map.reservedSlots.filter(s=>s.kind==='portal').length,12);assert.equal(map.reservedSlots.filter(s=>s.kind==='npc').length,5);
assert.equal(map.reservedSlots.filter(s=>s.kind==='extension').length,4);assert.equal(new Set(map.reservedSlots.map(s=>s.id)).size,21);
for(const slot of map.reservedSlots){assert.equal(slot.enabled,false);assert.equal(slot.targetMap,null);assert.equal(slot.serviceId,null);assert.ok(b.canOccupy(slot.x,slot.y,.65),slot.id+' blocked');}
assert.ok(b.canOccupy(b.hero.x,b.hero.y,.65));assert.equal(b.canOccupy(0,34,.65),false,'hall collision');assert.equal(b.canOccupy(0,3,.65),false,'crystal collision');
// Flood fill with the actual player body, not merely a zero-radius grid point.
const point=id=>({x:g.originX+(id%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(id/g.columns)+.5)*g.cellHeight});
const cell=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth);
const start=cell(map.heroSpawn),seen=new Set([start]),q=[start];
for(let i=0;i<q.length;i++){const id=q[i],r=Math.floor(id/g.columns),c=id%g.columns;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
const x=c+dx,y=r+dy,n=y*g.columns+x;if(x<0||y<0||x>=g.columns||y>=g.rows||seen.has(n))continue;const p=point(n);if(b.canOccupy(p.x,p.y,.65)){seen.add(n);q.push(n);}}}
for(const s of map.reservedSlots)assert.ok(seen.has(cell(s)),s.id+' unreachable');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
for(const a of [...Object.values(map.scene.assets),...map.scene.floorChunks])assert.equal(hash(path.resolve(__dirname,'../assets/resources',a.texture+'.png')),a.sha256);
for(let i=0;i<1000;i++)b.step();assert.equal(b.result,'playing');assert.equal(b.units.length,1);assert.equal(b.kills,0);assert.equal(b.hero.hp,b.hero.maxHp);b.restart();assert.deepEqual({x:b.hero.x,y:b.hero.y},map.heroSpawn);
const result={passed:true,reservedSlots:21,reachableCells:seen.size,collisionRadius:.65,props:map.scene.props.length,floorChunks:map.scene.floorChunks.length,artHashes:true,safeTownSimulationMs:1000*b.stepMs};
fs.writeFileSync(path.resolve(__dirname,'../reports/mengzhong-reserved-20261103/logic.json'),JSON.stringify(result,null,2));console.log('PASS mengzhong',result);
