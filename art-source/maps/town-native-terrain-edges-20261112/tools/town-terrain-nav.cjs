const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/town-native-terrain-edges-20261112');
const {Battle}=require('../assets/scripts/Battle.ts'),map=require('../assets/resources/data/maps/mengzhong.json'),data=require('../assets/resources/data/original.json');
const b=new Battle(data,map),grid=map.collisionGrid,radius=Math.max(.65,b.hero.radius),N=grid.columns*grid.rows;
assert.equal(b.units.length,1);assert.equal(map.safeZone,true);assert.equal(map.width,96);
assert(b.canOccupy(b.hero.x,b.hero.y,radius),'spawn body clearance');
const point=id=>({x:grid.originX+(id%grid.columns+.5)*grid.cellWidth,y:grid.originY-(Math.floor(id/grid.columns)+.5)*grid.cellHeight});
const index=p=>Math.floor((grid.originY-p.y)/grid.cellHeight)*grid.columns+Math.floor((p.x-grid.originX)/grid.cellWidth);
const world=(x,y)=>({x:(x-3072)/64,y:(3072-y)/64});
const occupiable=new Uint8Array(N),parent=new Int32Array(N).fill(-1);
for(let id=0;id<N;id++){const p=point(id);occupiable[id]=b.canOccupy(p.x,p.y,radius)?1:0}
const start=index(map.heroSpawn),queue=[start];parent[start]=start;
for(let qi=0;qi<queue.length;qi++){
 const id=queue[qi],r=Math.floor(id/grid.columns),c=id%grid.columns,p=point(id);
 for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const nc=c+dc,nr=r+dr,n=nr*grid.columns+nc;
  if(nc<0||nc>=grid.columns||nr<0||nr>=grid.rows||parent[n]>=0||!occupiable[n])continue;
  const next=point(n);if(!b.canOccupy((p.x+next.x)/2,(p.y+next.y)/2,radius))continue;
  parent[n]=id;queue.push(n);
 }
}
const entities=Object.fromEntries(map.approvedLayout.entities.map(e=>[e.id,e]));
const targets=[['strengthen',entities['smith-building'].x+190,entities['smith-building'].y+55],['bloodstone',entities['bloodstone-npc'].x,entities['bloodstone-npc'].y+85],
 ['membership',entities['vip-npc'].x,entities['vip-npc'].y+85],['recycle',entities['recycle-npc'].x,entities['recycle-npc'].y+85],['portal',entities.portal.x,entities.portal.y+125],
 ['north-grove',3234,2411],['west-grove',1776,3303],['south-meadow',3072,4095],['east-bank',4341,3683]];
function closest(x,y){const target=world(x,y);let best=-1,dist=Infinity;for(const id of queue){const p=point(id),d=(p.x-target.x)**2+(p.y-target.y)**2;if(d<dist){best=id;dist=d}}assert(Math.sqrt(dist)<2,'target district unreachable');return {id:best,distance:Math.sqrt(dist)}}
const routes=[];
for(const [name,x,y] of targets){
 const goal=closest(x,y),ids=[];let id=goal.id;while(id!==start){ids.push(id);id=parent[id]}ids.push(start);ids.reverse();
 b.restart();let ticks=0;
 for(const id of ids){
  const target=point(id);let count=0;
  while(Math.hypot(b.hero.x-target.x,b.hero.y-target.y)>.10){
   const dx=target.x-b.hero.x,dy=target.y-b.hero.y,d=Math.hypot(dx,dy);b.setInput(dx/d,dy/d);b.step();ticks++;count++;
   assert(count<35,name+' movement stalled');assert(b.canOccupy(b.hero.x,b.hero.y,radius),name+' crossed collision');
  }
 }
 b.setInput(0,0);routes.push({name,cells:ids.length,ticks,approach:point(goal.id),approachOffset:goal.distance});
}
for(const blocker of map.landscape.blockers){const p=world(blocker.x,blocker.y);assert(!b.canOccupy(p.x,p.y,0),blocker.kind+' base can be crossed')}
for(const [x,y] of [[0,0],[3072,1450],[300,3171],[5900,3171],[3072,4900]]){const p=world(x,y);assert(!b.canOccupy(p.x,p.y,radius),'enclosed wall boundary')}
b.restart();for(let i=0;i<12000;i++)b.step();assert.equal(b.result,'playing');assert.equal(b.units.length,1);assert.equal(b.kills,0);assert.equal(b.hero.hp,b.hero.maxHp);
const report={status:'pass',actorRadius:radius,reachableCells:queue.length,totalBodyPassableCells:occupiable.reduce((a,b)=>a+b,0),routes,totalMovementTicks:routes.reduce((n,r)=>n+r.ticks,0),blockedGroundBases:map.landscape.blockers.length,safeSimulationMs:12000*b.stepMs,zeroMonsters:true};
fs.writeFileSync(path.join(out,'navigation.json'),JSON.stringify(report,null,2));fs.writeFileSync(path.join(out,'navigation-cells.json'),JSON.stringify({columns:192,rows:192,reachable:queue,walkable:[...occupiable]}));console.log(JSON.stringify(report));
