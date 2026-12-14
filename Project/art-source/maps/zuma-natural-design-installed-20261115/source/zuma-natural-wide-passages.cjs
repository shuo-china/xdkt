const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..'),rev='zuma-natural-design-installed-20261115',read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const {Battle}=require('../assets/scripts/Battle.ts'),map=read('assets/resources/data/maps/woma-temple.json'),data=read('assets/resources/data/original.json'),layout=read(`art-source/maps/${rev}/placements.json`);
assert.equal(map.revision,rev);const battle=new Battle(data,map);battle.units=[battle.hero];const radius=layout.widePassageRadiusWorld,results=[];let samples=0,ticks=0,distance=0;
const world=p=>({x:p[0]/1254*256-128,y:128-p[1]/1254*256});
for(const [index,route] of layout.wideRoutesReference.entries()){
 const points=route.map(world);Object.assign(battle.hero,points[0]);let routeSamples=0,routeTicks=0,routeDistance=0;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],count=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.25);
  for(let j=0;j<=count;j++){
   const t=j/count,p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
   assert.ok(battle.canOccupy(p.x,p.y,radius),`wide band ${index}/${i}/${j} blocked at ${JSON.stringify(p)} radius ${radius}`);samples++;routeSamples++;
   let tries=0;
   while(Math.hypot(battle.hero.x-p.x,battle.hero.y-p.y)>.055&&tries++<20){
    const old={x:battle.hero.x,y:battle.hero.y};battle.move(battle.hero,{x:p.x-old.x,y:p.y-old.y},30);const moved=Math.hypot(battle.hero.x-old.x,battle.hero.y-old.y);distance+=moved;routeDistance+=moved;ticks++;routeTicks++;assert.ok(battle.canOccupy(battle.hero.x,battle.hero.y,battle.hero.radius),'native moving body');
   }
   assert.ok(Math.hypot(battle.hero.x-p.x,battle.hero.y-p.y)<.095,'actual native move reached corridor sample');
  }
 }
 results.push({index,clearDiscRadius:radius,minimumTravelBandWidth:radius*2,samples:routeSamples,physicalTicks:routeTicks,distance:routeDistance,passed:true});
}
const report={passed:true,revision:rev,actualHeroRadius:battle.hero.radius,clearDiscRadius:radius,minimumTravelBandWidth:radius*2,widthInHeroDiameters:radius/battle.hero.radius,centrelineSampleSpacingMax:.25,samples,physicalTicks:ticks,distance,routes:results};
fs.writeFileSync(path.join(root,'reports',rev,'wide-passages.json'),JSON.stringify(report,null,2)+'\n');console.log('PASS actual Battle 6-world-wide approach bands',JSON.stringify({...report,routes:results.length}));
