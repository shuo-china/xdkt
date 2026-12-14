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
const old=require('../mengzhong-front-square-20261204/installed-map.json');
const layout=require('./layout.json');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const scene=map.scene,grid=map.collisionGrid,battle=new Battle(config,map);
const radius=battle.hero.radius, fits=p=>battle.canOccupy(p.x,p.y,radius);
const world=(x,y)=>({x:(x-scene.sourceWidth/2)/64,y:(scene.sourceHeight/2-y)/64});
const ref=(x,y)=>({x:(x-627)*2.6/64,y:(616-y)*2.6/64});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
assert.equal(map.width,124.8);assert.equal(map.height,124.8);
assert.equal(old.scene.displayScale,scene.displayScale);
assert.equal(Object.keys(map.ponds).length,2);
assert.ok(!scene.props.some(p=>p.assetId==='mengzhong-center-teleport-stone'||p.role==='ambience'));
assert.ok(fits(map.plazaTravel.center));
const npcs=scene.props.filter(p=>p.role==='npc');assert.equal(npcs.length,7);
for (const p of npcs) {
    const a=scene.assets[p.assetId].animation,previous=old.scene.assets[p.assetId].animation;
    assert.notEqual(a.texture,previous.texture);
    assert.ok(a.texture.includes(path.basename(__dirname)));
    assert.deepEqual(a.frames.map(f=>f.durationMs),previous.frames.map(f=>f.durationMs));
    const door=layout.doors[p.editorId];
    assert.deepEqual(door.feet,[p.x,p.y]);
    assert.ok(fits(world(...door.feet)),door.shop+' NPC feet intersect the scenery');
    const house=scene.props.find(q=>q.editorId===door.shop);
    assert.ok(p.depth>house.depth && house.assetId===door.asset);
}
assert.equal(scene.props.filter(p=>p.role==='building').length,7);
assert.equal(new Set(Object.values(layout.doors).map(d=>d.asset)).size,7);
assert.equal(scene.props.filter(p=>p.role==='gate').length,4);
for(const [x,y] of [[370,952],[626,90],[626,1120],[68,610],[1180,613]]) assert.ok(!fits(ref(x,y)),'Water or wall is walkable');
for(const door of Object.values(layout.doors)){
    const b=map.landscape.blockers.find(b=>b.id===door.shop);
    const mid=b.points.reduce(([x,y],p)=>[x+p[0]/b.points.length,y+p[1]/b.points.length],[0,0]);
    assert.ok(!fits(world(...mid)),door.shop);
}
const ground=reachableGround(map,radius);
let count=0;
for(let r=0;r<grid.rows;r++)for(let c=0;c<grid.columns;c++){
    if(fits({x:grid.originX+(c+.5)*grid.cellWidth,y:grid.originY-(r+.5)*grid.cellHeight}))count++;
}
assert.equal(ground.count,count,'Disconnected player-sized centres');
let avenueSamples=0;
for(const [end,vertical] of [[157,true],[1068,true],[135,false],[1117,false]]){
    const start=vertical?616:627, direction=Math.sign(end-start);
    for(let k=0;k<=Math.abs(end-start);k+=3)for(let side=-12;side<=12;side+=2){
        const p=vertical?ref(627+side,start+k*direction):ref(start+k*direction,616+side);
        assert.ok(fits(p),'Cross-street passability');avenueSamples++;
    }
}
const routes=[];
for(const [name,target] of Object.entries(layout.goals)){
    battle.restart();
    let approach,best=Infinity;
    for(let i=0;i<ground.count;i++){
        const p=ground.point(i),gap=dist(p,target);
        if(gap<best){best=gap;approach=p;}
    }
    assert.ok(best<.62,name+' misses intended approach by '+best);
    const dest=fits(target)?target:approach;
    battle.navigateTo(dest);
    let ticks=0;
    while(battle.navigationPath.length && ticks<3500){
        battle.step();assert.ok(fits(battle.hero),name+' crossed a collider');ticks++;
    }
    assert.ok(dist(battle.hero,dest)<.3,name+' incomplete at '+JSON.stringify({hero:[battle.hero.x,battle.hero.y],dest}));
    routes.push({name,approach,ticks,offset:best});
}
fs.writeFileSync(path.join(out,'navigation.json'),JSON.stringify({radius,connectedStandCells:count,avenueSamples,routes},null,2));
console.log('PASS',count,'connected stand positions,',routes.length,'native walks,',avenueSamples,'street samples');
