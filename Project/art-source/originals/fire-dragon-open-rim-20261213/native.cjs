const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle,distance}=require('../../../assets/scripts/core/Battle.ts');
const {canPlayerStandAt,reachableGround,resolvePlayerMoveCollision}=require('../../../assets/scripts/core/MapTerrain.ts');
const {applyConfiguredMonsterSpawns}=require('../../../assets/scripts/core/MapMonsterSpawns.ts');
const {approvedDisplayMap}=require('../../../assets/scripts/core/MonsterRoster.ts');
const data=require('../../../assets/resources/data/original.json'),before=require('./before.json'),map=require('../../../assets/resources/data/maps/scorching-canyon.json');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const targets=require(path.join(out,'targets.json'));
const point=([x,y])=>({x,y});
const base=reachableGround(before,.54),current=reachableGround(map,.54);
const report={before:base.count,after:current.count,standable:0,retained:0,cycles:[],manual:[],auto:[],ticks:0,arrivals:0};
for(let r=0;r<432;r++)for(let c=0;c<720;c++){
 const p={x:c*.5-179.75,y:107.75-r*.5};
 if(canPlayerStandAt(before,p.x,p.y)){
   assert(current.contains(p,.54));report.retained++;
 }
 if(canPlayerStandAt(map,p.x,p.y)){
   assert(current.contains(p,.54));report.standable++;
 }
}
assert.equal(current.count,report.standable);
assert.equal(report.retained,40492);
assert.equal(base.count,39540);
assert(current.count>44000);
for(const k of ['width','height','id','name','heroSpawn','safeZone','seed','obstacles'])assert.deepEqual(map[k],before[k]);
for(const k of ['sourceWidth','sourceHeight','displayScale','sourceMapId'])assert.equal(map.scene[k],before.scene[k]);
const walk=new Battle(data,map),h=walk.hero;
assert.equal(walk.units.length,1);assert.equal(h.radius,.54);
const stride=h.speed*walk.stepMs/1000;
const tick=()=>{
 const a={x:h.x,y:h.y};
 walk.step();report.ticks++;
 assert(canPlayerStandAt(map,h.x,h.y,h.radius));
 assert(distance(a,h)<stride+.00001,'overspeed');
};
for(const [name,from,to,side] of [
 ['west camp',[-128.25,10],[-128.25,-14],2],['west cross',[-138,-6.5],[-116,-6.5],1.5],
 ['western cove',[-156.36,17.43],[-144.36,24.63],.65],['northern spur',[24.34,24.64],[42.34,41.64],.45],
 ['east camp',[54,9.5],[70,9.5],2],['east cross',[66,7],[66,25],1.35],
 ['south corner',[-34.71,-74.47],[-21.71,-85.47],1.8]]){
 for(const [a,z] of [[from,to],[to,from]])for(const offset of [-side,-side/2,0,side/2,side]){
  const dx=z[0]-a[0],dy=z[1]-a[1],len=Math.hypot(dx,dy);
  const adj=([x,y])=>({x:x-dy/len*offset,y:y+dx/len*offset});
  const src=adj(a),dest=adj(z);
  walk.relocateHero(src);walk.setInput(dx,dy);
  let steps=0,blockedBefore=false;
  assert(walk.canOccupy(h.x,h.y,h.radius));
  while(distance(h,dest)>stride&&steps<Math.ceil(len/stride)+1){
    const start={x:h.x,y:h.y};
    const expected=resolvePlayerMoveCollision(map,start,{x:h.x+dx*stride/len,y:h.y+dy*stride/len},[]);
    tick();steps++;
    assert(distance(h,expected)<1e-5,name+' client/server collision mismatch');
    if(!canPlayerStandAt(before,h.x,h.y))blockedBefore=true;
  }
  assert(distance(h,dest)<=stride,JSON.stringify({name,src,dest,offset,actual:[h.x,h.y]}));
  report.manual.push({name,src,dest,offset,steps,blockedBefore});
 }
}
walk.setInput(0,0);
function route(name,src,dest){
 walk.relocateHero(src);
 walk.navigateTo(dest);
 let steps=0;const turns=walk.navigationPath.length;
 while(walk.navigationPath.length&&steps<4800){tick();steps++;}
 if(distance(h,dest)>.08)throw Error(JSON.stringify({name,src,dest,at:[h.x,h.y],steps,turns}));
 return {name,src,dest,steps,turns};
}
for(const [name,xy] of Object.entries(targets))report.auto.push(route(name,map.heroSpawn,point(xy)));
const loop=['upper_01','lower_01','lower_02','lower_03','lower_04','lower_05','lower_06','upper_14',
 'upper_13','upper_12','upper_11','upper_10','upper_09','upper_08','upper_07','upper_06','upper_05','upper_04','upper_03','upper_02','upper_01'];
for(const dir of [loop,loop.slice().reverse()])for(let i=1;i<dir.length;i++)report.cycles.push(route(dir[i],point(targets[dir[i-1]]),point(targets[dir[i]])));
const active=approvedDisplayMap(applyConfiguredMonsterSpawns(map)),field=new Battle(data,active),b0=new Battle(data,approvedDisplayMap(applyConfiguredMonsterSpawns(before)));
assert.deepEqual(field.units.map(u=>u.origin.spawnId).sort(),b0.units.map(u=>u.origin.spawnId).sort());
const roll=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};let state=121305;
for(let i=1;i<=100;i++){
 field.restart(map.heroSpawn,i*443);
 const mob=field.units.filter(u=>u.hp>0&&u.kind!=='hero');
 assert.equal(mob.length,89);
 assert.equal(mob.filter(u=>u.kind==='fireDragonGod').length,4);
 for(const u of mob)assert(canPlayerStandAt(map,u.x,u.y,u.radius),u.kind);
 for(let turn=0;turn<10;turn++){
   const q=field.randomArrivalPoint(roll);assert(current.contains(q,h.radius));report.arrivals++;
 }
}
report.normalCounts=Object.fromEntries([...new Set(field.units.map(u=>u.kind))].map(id=>[id,field.units.filter(u=>u.kind===id).length]));
fs.writeFileSync(path.join(out,'native.json'),JSON.stringify(report,null,2));
console.log({...report,cycles:report.cycles.length,manual:report.manual.length,auto:report.auto.length,previouslyBlocked:report.manual.filter(m=>m.blockedBefore).length});
