const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='zuma-natural-design-installed-20261115',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),{approvedDisplayMap}=require('../assets/scripts/MonsterRoster.ts');
const map=read('assets/resources/data/maps/woma-temple.json'),old=read(`art-source/maps/${rev}/before/assets/resources/data/maps/woma-temple.json`),reg=read(`art-source/maps/${rev}/registration.json`),data=read('assets/resources/data/original.json');
assert.equal(map.revision,rev);assert.equal(map.id,'womaTemple');assert.equal(map.name,'祖玛寺庙');assert.equal(map.width,256);assert.equal(map.height,256);
assert.equal(map.width,256); // Other maps have their separately approved extents.
assert.deepEqual(map.heroSpawn,old.heroSpawn);
for(const key of Object.keys(old).filter(k=>k.endsWith('Spawns')))assert.deepEqual(map[key],old[key],key+' spawn/cooldown identity');
const battle=new Battle(data,map),prior=new Battle(data,old),g=map.collisionGrid,n=g.rows*g.columns,cw=g.cellWidth,radius=battle.hero.radius;
assert.equal(radius,.54);assert.equal(battle.enemyCount,prior.enemyCount);
for(const u of battle.units){
 const p=prior.units.find(p=>p.kind===u.kind);assert.ok(p);
 for(const k of ['unitId','hp','maxHp','radius','hurtRadius','speed','attrs','origin'])assert.deepEqual(u[k],p[k],u.kind+'.'+k);
 assert.ok(battle.canOccupy(u.x,u.y,u.radius),u.kind+' clear spawn');
}
const effective=approvedDisplayMap(map),effectiveOld=approvedDisplayMap(old);
assert.deepEqual(Object.keys(effective).filter(k=>k.endsWith('Spawns')).map(k=>[k,effective[k].length]),Object.keys(effectiveOld).filter(k=>k.endsWith('Spawns')).map(k=>[k,effectiveOld[k].length]));
const cell=p=>Math.floor((g.originY-p.y)/cw)*g.columns+Math.floor((p.x-g.originX)/cw);
const point=i=>({x:g.originX+(i%g.columns+.5)*cw,y:g.originY-(Math.floor(i/g.columns)+.5)*cw});
console.log('Checking every native hero body position...');
const safe=Uint8Array.from({length:n},(_,i)=>{const p=point(i);return battle.canOccupy(p.x,p.y,radius)?1:0});
const seen=new Uint8Array(n),start=cell(map.heroSpawn),queue=new Int32Array(n);let end=1;queue[0]=start;seen[start]=1;assert.equal(safe[start],1);
const offsets=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
function neighbours(i,visit){
 const row=Math.floor(i/g.columns),col=i%g.columns;
 for(const [dx,dy]of offsets){const c=col+dx,r=row+dy,j=r*g.columns+c;if(c<0||r<0||c>=g.columns||r>=g.rows||!safe[j])continue;
  if(dx&&dy){const a=point(i),b=point(j);if(!battle.canOccupy((a.x+b.x)/2,(a.y+b.y)/2,radius))continue;}
  visit(j);
 }
}
for(let h=0;h<end;h++)neighbours(queue[h],j=>{if(!seen[j]){seen[j]=1;queue[end++]=j;}});
const total=safe.reduce((s,v)=>s+v,0),isolated=total-end;
assert.equal(isolated,0,'all body-safe positions connected');
for(const z of reg.landmarks)assert.ok(seen[cell(z.world)],z.name+' reachable');
for(const [x,y]of [[-128,0],[128,0],[0,-128],[0,128]])assert.equal(battle.canOccupy(x,y,radius),false,'outer boundary');
const atRef=(x,y)=>({x:x/1536*256-128,y:128-y/1536*256});
for(const [x,y]of [[265,185],[1300,860],[1300,1180]]){const p=atRef(x,y);assert.equal(battle.canOccupy(p.x,p.y,radius),false,'water solid');}
for(const z of ['southwest-cleared-entry','southwest-shrine-entry','northwest-forest-gap','between-guardians']){
 const p=reg.landmarks.find(v=>v.name===z).world;
 for(const [dx,dy]of [[0,0],[-.5,0],[.5,0],[0,-.5],[0,.5]])assert.ok(battle.canOccupy(p.x+dx,p.y+dy,radius),z+' entrance clearance');
}
const walk=new Battle(data,map);walk.units=[walk.hero];let ticks=0,distance=0;const routes=[];
console.log('Walking every native landmark route...');
for(const z of reg.landmarks){
 const from={x:walk.hero.x,y:walk.hero.y},a=cell(from),b=cell(z.world),parent=new Int32Array(n);parent.fill(-2);parent[a]=-1;
 const q=new Int32Array(n);q[0]=a;let tail=1;
 for(let h=0;h<tail&&parent[b]===-2;h++)neighbours(q[h],j=>{if(parent[j]===-2){parent[j]=q[h];q[tail++]=j;}});
 assert.notEqual(parent[b],-2,z.name);const route=[];for(let i=b;i!==a;i=parent[i])route.push(point(i));route.reverse();
 let routeTicks=0;
 for(const p of route){
  for(let tries=0;tries<20&&Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)>.055;tries++){
   const x=walk.hero.x,y=walk.hero.y;walk.move(walk.hero,{x:p.x-x,y:p.y-y},30);distance+=Math.hypot(walk.hero.x-x,walk.hero.y-y);ticks++;routeTicks++;
   assert.ok(walk.canOccupy(walk.hero.x,walk.hero.y,radius),'physical body');
  }
  assert.ok(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)<.095,z.name+' real move reached '+JSON.stringify(p));
 }
 routes.push({name:z.name,from,to:z.world,points:route.length,ticks:routeTicks,passed:true});
 console.log('PASS route '+z.name+' ('+routeTicks+' ticks)');
}
walk.restart();assert.deepEqual({x:walk.hero.x,y:walk.hero.y},map.heroSpawn);
const result={passed:true,revision:rev,world:[256,256],actualHeroRadius:radius,standableCells:total,connectedCells:end,isolatedStandableCells:isolated,landmarks:reg.landmarks.length,physicalTicks:ticks,walkedDistance:distance,routes,baseEnemies:battle.enemyCount,approvedEnemies:new Battle(data,effective).enemyCount,allSpawnsAndEconomyIdentitiesPreserved:true};
fs.writeFileSync(path.join(root,'reports',rev,'native-navigation.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS native navigation '+JSON.stringify({...result,routes:routes.length}));
