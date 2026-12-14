const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/town-reference-interior-20261112');
const candidate=process.env.TOWN_CANDIDATE==='1';
const map=JSON.parse(fs.readFileSync(candidate?path.resolve(root,'../outputs/town-reference-interior-20261112/map.json'):path.join(root,'assets/resources/data/maps/mengzhong.json'),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),data=require('../assets/resources/data/original.json');
const b=new Battle(data,map),g=map.collisionGrid,radius=Math.max(.65,b.hero.radius),N=g.columns*g.rows;
assert.equal(map.revision,'town-reference-interior-20261112');assert.equal(b.units.length,1);assert(map.safeZone);
assert(b.canOccupy(b.hero.x,b.hero.y,radius),'spawn body clearance');
const point=id=>({x:g.originX+(id%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(id/g.columns)+.5)*g.cellHeight});
const index=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth);
const world=(x,y)=>({x:(x-3072)/64,y:(3072-y)/64});
const occupiable=new Uint8Array(N),parents=new Int32Array(N).fill(-1);
for(let id=0;id<N;id++){const p=point(id);occupiable[id]=b.canOccupy(p.x,p.y,radius)?1:0;}
const start=index(map.heroSpawn),queue=[start];assert(occupiable[start]);parents[start]=start;
for(let qi=0;qi<queue.length;qi++){
 const id=queue[qi],r=Math.floor(id/g.columns),c=id%g.columns,p=point(id);
 for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){
  const nc=c+dc,nr=r+dr,n=nr*g.columns+nc;
  if(nc<0||nc>=g.columns||nr<0||nr>=g.rows||parents[n]>=0||!occupiable[n])continue;
  const q=point(n);if(!b.canOccupy((p.x+q.x)/2,(p.y+q.y)/2,radius))continue;
  parents[n]=id;queue.push(n);
 }
}
const disconnected=[...occupiable].flatMap((ok,i)=>ok&&parents[i]<0?[i]:[]);
fs.writeFileSync(path.join(out,'navigation-cells.json'),JSON.stringify({columns:192,rows:192,reachable:queue,walkable:[...occupiable],disconnected}));
assert.equal(disconnected.length,0,'unreachable body-passable cells: '+disconnected.map(id=>JSON.stringify(point(id))).join(','));
const prop=id=>{const p=map.scene.props.find(p=>p.editorId===id||p.assetId===id);assert(p,'Missing '+id);return p;};
const targets=[['strengthen','smith-npc',90],['bloodstone','bloodstone-npc',90],['membership','vip-npc',90],['recycle','recycle-npc',100],
 ['portal','portal',135],['tavern','tavern',145],['tailor','tailor',145],['gemshop','gemshop',145],['market','market-stall',145],['pond-rest','pond-rest-bench',100]];
const routes=[];
for(const [name,id,offset] of targets){
 const a=prop(id),target=world(a.x,a.y+offset);let best=-1,dist=Infinity;
 for(const id of queue){const p=point(id),d=(p.x-target.x)**2+(p.y-target.y)**2;if(d<dist){best=id;dist=d;}}
 assert(Math.sqrt(dist)<2,name+' approach too far');
 const ids=[];let id2=best;while(id2!==start){ids.push(id2);id2=parents[id2];}ids.push(start);ids.reverse();
 b.restart();let ticks=0;
 for(const id of ids){const t=point(id);let count=0;while(Math.hypot(b.hero.x-t.x,b.hero.y-t.y)>.10){
  const dx=t.x-b.hero.x,dy=t.y-b.hero.y,d=Math.hypot(dx,dy);b.setInput(dx/d,dy/d);b.step();ticks++;count++;
  assert(count<35,name+' native movement stalled');assert(b.canOccupy(b.hero.x,b.hero.y,radius),name+' crossed collision');
 }}
 b.setInput(0,0);routes.push({name,assetId:a.assetId,source:{x:a.x,y:a.y},approach:point(best),cells:ids.length,ticks,approachOffset:Math.sqrt(dist)});
}
let blocked=0;for(const a of map.landscape.blockers){const p=world(a.x,a.y);assert(!b.canOccupy(p.x,p.y,0),a.assetId+' base can be walked through');blocked++;}
b.restart();for(let i=0;i<12000;i++)b.step();assert.equal(b.result,'playing');assert.equal(b.units.length,1);assert.equal(b.hero.hp,b.hero.maxHp);assert.equal(b.kills,0);
const report={status:'pass',candidate,nativeHeroRadius:b.hero.radius,radius,reachableCells:queue.length,totalBodyPassableCells:occupiable.reduce((n,v)=>n+v,0),disconnected:0,routes,blockedBases:blocked,safeSimulationMs:12000*b.stepMs,zeroMonsters:true};
fs.writeFileSync(path.join(out,'navigation.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
