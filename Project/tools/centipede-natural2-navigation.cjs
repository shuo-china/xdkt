const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='centipede-cave-natural-integration-20261115',art=`art-source/maps/${rev}`,out=`reports/${rev}`,read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),{approvedDisplayMap}=require('../assets/scripts/MonsterRoster.ts');
const map=read(process.argv.includes('--installed')?'assets/resources/data/maps/centipede-cave.json':`${art}/candidate-map.json`),old=read(`${art}/before/assets/resources/data/maps/centipede-cave.json`),landmarks=read(`${art}/landmarks.json`),data=read('assets/resources/data/original.json');
const battle=new Battle(data,map),prior=new Battle(data,old),g=map.collisionGrid,n=g.rows*g.columns,cw=g.cellWidth,radius=battle.hero.radius;
const cell=p=>Math.floor((g.originY-p.y)/cw)*g.columns+Math.floor((p.x-g.originX)/cw);
const point=i=>({x:g.originX+(i%g.columns+.5)*cw,y:g.originY-(Math.floor(i/g.columns)+.5)*cw});
assert.equal(map.name,'蜈蚣洞');assert.equal(map.width,96);assert.equal(map.height,96);assert.equal(map.scene.displayScale,old.scene.displayScale);
assert.equal(battle.enemyCount,prior.enemyCount);assert.equal(battle.units.length,prior.units.length);
for(const [i,u]of battle.units.entries()){
 const p=prior.units[i];assert.equal(u.kind,p.kind);
 for(const k of ['unitId','hp','maxHp','radius','hurtRadius','speed','attrs'])assert.deepEqual(u[k],p[k],u.kind+'.'+k);
 assert.ok(battle.canOccupy(u.x,u.y,u.radius),u.kind+' clear spawn');
}
for(const k of Object.keys(old).filter(k=>k.endsWith('Spawns')))assert.equal(map[k].length,old[k].length,k);
const effective=new Battle(data,approvedDisplayMap(map)),effectiveOld=new Battle(data,approvedDisplayMap(old));assert.equal(effective.enemyCount,effectiveOld.enemyCount);
const safe=Uint8Array.from({length:n},(_,i)=>{const p=point(i);return battle.canOccupy(p.x,p.y,radius)?1:0});
const offsets=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
function neighbours(i){
 const a=point(i),row=Math.floor(i/g.columns),col=i%g.columns,out=[];
 for(const [dx,dy]of offsets){const c=col+dx,r=row+dy,j=r*g.columns+c;if(c<0||r<0||c>=g.columns||r>=g.rows||!safe[j])continue;
  if(dx&&dy){const b=point(j);if(!battle.canOccupy((a.x+b.x)/2,(a.y+b.y)/2,radius))continue;}out.push(j);
 }return out;
}
const start=cell(map.heroSpawn),seen=new Uint8Array(n),queue=[start];assert.equal(safe[start],1);seen[start]=1;
for(let i=0;i<queue.length;i++)for(const j of neighbours(queue[i]))if(!seen[j]){seen[j]=1;queue.push(j);}
const isolated=safe.reduce((total,v,i)=>total+(v&&!seen[i]?1:0),0);if(isolated){const bad=[];for(let i=0;i<n;i++)if(safe[i]&&!seen[i])bad.push({index:i,...point(i)});fs.writeFileSync(path.join(root,out,'native-isolated.json'),JSON.stringify(bad,null,2));}assert.equal(isolated,0,'Every native standable point connected');
for(const z of [...landmarks,...battle.units.map(u=>({name:u.kind,world:u}))])assert.ok(seen[cell(z.world)],z.name+' reachable');
for(const [x,y]of [[-48,0],[48,0],[0,-48],[0,48]])assert.equal(battle.canOccupy(x,y,radius),false,'border blocks');
for(const [x,y]of [[-25.72,18.53],[26.87,-1.76]])assert.equal(battle.canOccupy(x,y,radius),false,'water blocks');
const walk=new Battle(data,map);walk.units=[walk.hero];let ticks=0,distance=0;
for(const z of landmarks){
 const a=cell(walk.hero),b=cell(z.world),parent=new Int32Array(n);parent.fill(-2);parent[a]=-1;const q=[a];
 for(let h=0;h<q.length&&parent[b]===-2;h++)for(const j of neighbours(q[h]))if(parent[j]===-2){parent[j]=q[h];q.push(j);}
 assert.notEqual(parent[b],-2,z.name);const route=[];for(let i=b;i!==a;i=parent[i])route.push(point(i));route.reverse();
 for(const p of route){
  for(let tries=0;tries<16&&Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)>.055;tries++){
   const x=walk.hero.x,y=walk.hero.y;walk.move(walk.hero,{x:p.x-x,y:p.y-y},30);distance+=Math.hypot(walk.hero.x-x,walk.hero.y-y);ticks++;
   assert.ok(walk.canOccupy(walk.hero.x,walk.hero.y,radius),'physical footprint');
  }
  assert.ok(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)<.095,z.name+' physical route');
 }
}
walk.restart();assert.deepEqual({x:walk.hero.x,y:walk.hero.y},map.heroSpawn);
const result={passed:true,world:[96,96],actualHeroRadius:radius,standableCells:safe.reduce((n,v)=>n+v,0),connectedCells:queue.length,isolatedStandableCells:isolated,
 landmarks:landmarks.length,physicalTicks:ticks,walkedDistance:distance,baseEnemies:battle.enemyCount,approvedEnemies:effective.enemyCount,
 spawnCountsAndCombatValuesPreserved:true,actorAndSceneScalePreserved:true};
fs.writeFileSync(path.join(root,out,'native-navigation.json'),JSON.stringify(result,null,2)+'\n');console.log('PASS '+JSON.stringify(result));
