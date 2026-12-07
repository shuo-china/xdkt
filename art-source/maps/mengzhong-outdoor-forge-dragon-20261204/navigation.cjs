const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../../../assets/scripts/Battle.ts');
const {reachableGround}=require('../../../assets/scripts/MapTerrain.ts');
const config=require('../../../assets/resources/data/original.json');
const map=require('./installed-map.json'), layout=require('./layout.json');
const old=require('../mengzhong-reference-replica-20261204/installed-map.json');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const ref=(x,y)=>({x:(x-627)*2.6/64,y:(616-y)*2.6/64});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const battle=new Battle(config,map),radius=battle.hero.radius;
const fits=p=>battle.canOccupy(p.x,p.y,radius);
const scene=map.scene;
const person=scene.props.find(p=>p.editorId==='smith-npc');
const baselineActors=old.scene.props.filter(p=>p.role==='npc'&&p.editorId!=='smith-npc');
assert.deepEqual(scene.props.filter(p=>p.role==='npc'&&p.editorId!=='smith-npc'),baselineActors);
for(const p of baselineActors)assert.deepEqual(scene.assets[p.assetId],old.scene.assets[p.assetId]);
assert.deepEqual(scene.floorChunks,old.scene.floorChunks);
assert.deepEqual(old.heroSpawn,map.heroSpawn);assert.deepEqual(old.plazaTravel,map.plazaTravel);
assert.equal(scene.displayScale,old.scene.displayScale);
const decal=scene.props.find(p=>p.assetId==='courtyard-sandstone-dragon');
assert.ok(decal.layer==='rear' && decal.x===scene.sourceWidth/2 && decal.y===scene.sourceHeight/2);
assert.ok(person.depth>old.scene.props.find(p=>p.editorId==='smith-building').depth);
assert.ok(layout.forgeWorkstation.strike[1]>781,'Hammer should hit outside the storefront and full stair');
assert.ok(fits(ref(...layout.forgeWorkstation.feet)),'The working smith must have a walkable foothold');
assert.ok(!fits(ref(...layout.forgeWorkstation.center)),'The stump should have a physical base');
assert.ok(fits(ref(340,783)),'Store steps should stay accessible');
const delta=[];
for(let r=0;r<map.collisionGrid.rows;r++)for(let c=0;c<map.collisionGrid.columns;c++){
    const a=old.collisionGrid.passable[r][c],b=map.collisionGrid.passable[r][c];
    if(a!==b){assert.ok(a==='1'&&b==='0');delta.push([c,r]);}
}
assert.equal(delta.length,layout.forgeWorkstation.blockedCells);
const ground=reachableGround(map,radius),grid=map.collisionGrid;
let count=0,diskSamples=0;
for(let r=0;r<grid.rows;r++)for(let c=0;c<grid.columns;c++)
    if(fits({x:grid.originX+(c+.5)*grid.cellWidth,y:grid.originY-(r+.5)*grid.cellHeight}))count++;
assert.equal(ground.count,count,'Disconnected player-sized ground');
for(let y=-105;y<=105;y+=4)for(let x=-105;x<=105;x+=4){
    if(x*x+y*y>105*105)continue;
    assert.ok(fits(ref(627+x,616+y)));diskSamples++;
}
const [anvilX,anvilY]=layout.forgeWorkstation.center;
const goals={...layout.goals,'anvil-front':ref(anvilX,anvilY+27),'anvil-west':ref(anvilX-35,anvilY),'anvil-east':ref(anvilX+35,anvilY)};
const routes=[];
for(const [name,goal] of Object.entries(goals)){
    let best=Infinity,approach;
    for(let i=0;i<ground.count;i++){
        const q=ground.point(i),d=distance(q,goal);
        if(d<best){best=d;approach=q;}
    }
    assert.ok(best<.55,name+' unreachable');
    battle.restart();
    const target=fits(goal)?goal:approach;
    battle.navigateTo(target);let ticks=0;
    while(battle.navigationPath.length && ticks<3500){battle.step();assert.ok(fits(battle.hero));ticks++;}
    assert.ok(distance(battle.hero,target)<.3,name+' failed to arrive');
    routes.push({name,approach,ticks});
}
fs.writeFileSync(path.join(out,'navigation.json'),JSON.stringify({radius,connectedStandCells:count,changedCells:delta,diskSamples,routes},null,2));
console.log('PASS',routes.length,'native walks,',count,'connected stand positions,',diskSamples,'walkable points on the dragon,',delta.length,'newly blocked stump cells');
