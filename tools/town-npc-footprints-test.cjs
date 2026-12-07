const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts');
const {circleFitsGrid,mengzhongNpcFootprints}=require('../assets/scripts/MapTerrain.ts');
const town=require('../assets/resources/data/maps/mengzhong.json');
const data=require('../assets/resources/data/original.json');
const visible=town.scene.props.filter(p=>p.role==='npc'&&(town.scene.hideTownNpcs!==true||town.scene.visibleTownNpcAssetIds.includes(p.assetId)));
const footprints=mengzhongNpcFootprints(town);
assert(visible.length>=4,'expected placed functional NPCs in town');
assert.equal(footprints.length,visible.length,'all visible placed NPCs must block, nothing else');
assert.equal(new Set(footprints.map(o=>o.kind)).size,footprints.length);
const battle=new Battle(data,town);
assert.equal(battle.map.obstacles.length,town.obstacles.length+visible.length,'compose rather than modify original terrain');
assert.notEqual(battle.map.obstacles,town.obstacles);
assert.equal(battle.map.collisionGrid,town.collisionGrid,'retain authoritative town tiles unchanged');
assert(battle.canOccupy(town.heroSpawn.x,town.heroSpawn.y,battle.hero.radius),'arrival is not blocked');
const radius=battle.hero.radius;
const dirs=[[1,0],[0,1],[.707,.707],[.707,-.707],[-1,0],[0,-1],[-.707,-.707],[-.707,.707]];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const zero=()=>battle.setInput(0,0);
const runUntil=(n,check)=>{for(let t=0;t<n;t++){battle.step();assert(battle.canOccupy(battle.hero.x,battle.hero.y,radius),'never penetrates any body or map collision');if(check?.())return t+1;}return n};
const cases=[];
for(let i=0;i<footprints.length;i++){
  const o=footprints[i],p=visible[i],min=radius+o.radius;
  assert.equal(o.kind,'town-npc:'+p.assetId);
  assert.equal(o.x,(p.x-town.scene.sourceWidth/2)*(town.width/town.scene.sourceWidth));
  assert.equal(o.y,(town.scene.sourceHeight/2-p.y)*(town.height/town.scene.sourceHeight));
  assert(o.radius>=.25&&o.radius<=.36);
  assert(circleFitsGrid(town.collisionGrid,o.x,o.y,0),'the NPC centre was walkable terrain before overlay');
  assert(!battle.canOccupy(o.x,o.y,0),'its feet now block');
  const bodyPoint=(v,t)=>({x:o.x+v[0]*t,y:o.y+v[1]*t});
  const stand=p=>battle.canOccupy(p.x,p.y,radius);
  const reach=min+1.25;
  const lane=dirs.find(d=>{
      const from=bodyPoint(d,-reach),to=bodyPoint(d,reach);
      return stand(from)&&stand(to)&&[-reach,-min,0,min,reach].every(t=>{const p=bodyPoint(d,t);return circleFitsGrid(town.collisionGrid,p.x,p.y,radius)});
  });
  const approach=lane||dirs.find(d=>stand(bodyPoint(d,-reach))&&stand(bodyPoint(d,-min-.08)));
  assert(approach,'players can stand next to NPC '+p.assetId);
  const from=bodyPoint(approach,-reach);
  battle.restart(from);battle.setInput(approach[0],approach[1]);runUntil(48);zero();
  assert(distance(battle.hero,from)>.75,'movement advances towards the NPC beforehand');
  assert(distance(battle.hero,o)>=min-1e-6&&distance(battle.hero,o)<=min+.14,'walk cannot go through NPC '+p.assetId);
  assert((battle.hero.x-o.x)*approach[0]+(battle.hero.y-o.y)*approach[1]<0,'blocked on the original side');
  if(lane){
     const target=bodyPoint(lane,reach);
     battle.restart(from);
     battle.navigateTo(target);
     assert(battle.navigationPath.length>=2,'tap-to-walk should take the detour');
     const ticks=runUntil(180,()=>distance(battle.hero,target)<.18);
     assert(ticks<180,'NPC detour completes in time');
  }
  cases.push([p.assetId,o.radius,!!lane]);
}
const sample=visible[0];
const hypothetical={...sample,assetId:'test-hidden-npc'};
const hidden={...town,scene:{...town.scene,hideTownNpcs:true,assets:{...town.scene.assets,[hypothetical.assetId]:town.scene.assets[sample.assetId]},props:[...town.scene.props,hypothetical]}};
assert(mengzhongNpcFootprints(hidden).every(o=>o.kind!=='town-npc:test-hidden-npc'),'hidden decorative actors do not create invisible blockers');
assert.deepEqual(mengzhongNpcFootprints({...town,id:'not-mengzhong'}),[],'field and other current maps unaffected');
console.log(JSON.stringify({playersRadius:radius,footprints:cases,allWalkRoutes:cases.every(c=>c[2])}));

