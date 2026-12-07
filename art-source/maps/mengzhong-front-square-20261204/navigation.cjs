const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../../../assets/scripts/Battle.ts');
const {reachableGround}=require('../../../assets/scripts/MapTerrain.ts');
const config=require('../../../assets/resources/data/original.json');
const map=require('./installed-map.json');
const before=require('../mengzhong-doorsteps-20261204/installed-map.json');
const layout=require('./layout.json');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const scene=map.scene,grid=map.collisionGrid;
const battle=new Battle(config,map);
const radius=battle.hero.radius;
const fits=(p)=>battle.canOccupy(p.x,p.y,radius);
const world=(x,y)=>({x:(x-scene.sourceWidth/2)/64,y:(scene.sourceHeight/2-y)/64});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
assert.equal(map.width,124.8);
assert.equal(map.height,124.8);
assert.equal(before.scene.displayScale,scene.displayScale);
for (const p of scene.props.filter(p=>p.role==='npc')) {
    assert.deepEqual(scene.assets[p.assetId].animation,before.scene.assets[p.assetId].animation);
    const door=layout.doors[p.editorId];
    assert.deepEqual(door.feet,[p.x,p.y]);
    assert.ok(dist(world(...door.feet),world(...door.step))<.60);
    assert.ok(fits(world(...door.feet)),door.shop+' standing on the step');
    const house=scene.props.find(q=>q.editorId===door.shop);
    assert.ok(p.depth>house.depth && house.assetId===door.asset);
}
assert.equal(scene.props.filter(p=>p.role==='building').length,7);
assert.equal(new Set(Object.values(layout.doors).map(door=>door.asset)).size,7);
const gates=Object.fromEntries(scene.props.filter(p=>p.role==='gate').map(p=>[p.editorId,p]));
assert.equal(Object.keys(gates).length,4);
assert.equal(gates['north-gate'].x,gates['south-gate'].x);
assert.equal(gates['west-gate'].y,gates['east-gate'].y);
for(const q of [{x:0,y:0},{x:-18.8,y:-21.5},{x:-10.2,y:-25.5},{x:36,y:0},{x:-36,y:0},{x:0,y:36},{x:0,y:-36}])
    assert.equal(fits(q),false,JSON.stringify(q)+' must be blocked');
for(const key of Object.values(layout.doors).map(d=>d.shop)){
    const body=map.landscape.blockers.find(b=>b.id===key);
    const mid=body.points.reduce(([x,y],p)=>[x+p[0]/body.points.length,y+p[1]/body.points.length],[0,0]);
    assert.equal(fits(world(...mid)),false,key);
}
const ground=reachableGround(map,radius);
let count=0;
for(let r=0;r<grid.rows;r++) for(let c=0;c<grid.columns;c++) {
    const q={x:grid.originX+(c+.5)*grid.cellWidth,y:grid.originY-(r+.5)*grid.cellHeight};
    if(fits(q)) count++;
}
assert.equal(ground.count,count,'Disconnected player-sized stand positions');
let avenueSamples=0;
for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0]]) {
    for(let along=4;along<=30;along+=.125) for(let side=-1.55;side<=1.56;side+=.155) {
        assert.ok(fits({x:along*dx+side*dy,y:along*dy+side*dx}),'Blocked cross street');
        avenueSamples++;
    }
}
const routes=[];
for(const [name,target] of Object.entries(layout.goals)){
    battle.restart();
    let approach;
    // Include the exact authored threshold when it can fit, and use the nearest reachable centre for the browser walker.
    let best=Infinity;
    for(let i=0;i<ground.count;i++){
        const p=ground.point(i),gap=dist(p,target);
        if(gap<best){best=gap;approach=p;}
    }
    assert.ok(best<.70,name+' is too far from its intended approach: '+best);
    const dest=fits(target)?target:approach;
    battle.navigateTo(dest);
    let ticks=0;
    while(battle.navigationPath.length && ticks<3600){
        battle.step();
        assert.ok(fits(battle.hero),name+' intersected collision');
        ticks++;
    }
    assert.ok(dist(battle.hero,dest)<.30,name+' walk ended at '+JSON.stringify([battle.hero.x,battle.hero.y])+' goal '+JSON.stringify(dest));
    routes.push({name,approach,ticks,offset:best});
}
fs.writeFileSync(path.join(out,'navigation.json'),JSON.stringify({radius,connectedStandCells:count,avenueSamples,routes},null,2));
console.log('PASS',count,'connected stand positions,',routes.length,'native walks,',avenueSamples,'avenue checks');
