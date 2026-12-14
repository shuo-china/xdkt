const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const map=require('../../../assets/resources/data/maps/mengzhong.json');
const services=require('../../../assets/resources/data/mengzhong-npcs.json').npcs;
const {Battle}=require('../../../assets/scripts/Battle.ts');
const battle=new Battle(require('../../../assets/resources/data/original.json'),map);
const layout=require('./layout.json'),grid=map.collisionGrid,radius=battle.hero.radius;
const output=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const world=(x,y)=>({x:(x-3072)/64,y:(3072-y)/64});
function fromStreet(u,v){
    return world(layout.center[0]+layout.sourceAxes[0][0]*(u-v),
        layout.center[1]+layout.sourceAxes[0][1]*(u+v));
}
const point=id=>({x:grid.originX+(id%grid.columns+.5)*grid.cellWidth,
    y:grid.originY-(Math.floor(id/grid.columns)+.5)*grid.cellHeight});
const index=p=>Math.floor((grid.originY-p.y)/grid.cellHeight)*grid.columns+Math.floor((p.x-grid.originX)/grid.cellWidth);
const allowed=new Uint8Array(grid.rows*grid.columns),parent=new Int32Array(allowed.length).fill(-1);
const start=index(map.heroSpawn),queue=[start];parent[start]=start;
for(let i=0;i<allowed.length;i++){const p=point(i);allowed[i]=Number(battle.canOccupy(p.x,p.y,radius));}
assert(allowed[start]);
for(let i=0;i<queue.length;i++){
    const id=queue[i],row=Math.floor(id/grid.columns),col=id%grid.columns,p=point(id);
    for(const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
        const r=row+dr,c=col+dc,j=r*grid.columns+c;
        if(r<0||r>=grid.rows||c<0||c>=grid.columns||!allowed[j]||parent[j]>=0)continue;
        const q=point(j);
        if(battle.canOccupy((q.x+p.x)/2,(q.y+p.y)/2,radius)){queue.push(j);parent[j]=id;}
    }
}
assert.equal(queue.length,allowed.reduce((sum,n)=>sum+n,0));
const routes=[];
function walk(name,target,maxOffset=1.4){
    let best=start,distance=Infinity;
    for(const id of queue){const p=point(id),d=Math.hypot(p.x-target.x,p.y-target.y);if(d<distance){best=id;distance=d;}}
    assert(distance<maxOffset,name+' approach distance '+distance);
    const cells=[];for(let i=best;i!==start;i=parent[i])cells.push(i);
    battle.restart();let ticks=0;
    for(const id of [start,...cells.reverse()]){
        const p=point(id);let n=0;
        while(Math.hypot(p.x-battle.hero.x,p.y-battle.hero.y)>.10){
            const x=p.x-battle.hero.x,y=p.y-battle.hero.y,d=Math.hypot(x,y);
            battle.setInput(x/d,y/d);battle.step();ticks++;
            assert(++n<40 && battle.canOccupy(battle.hero.x,battle.hero.y,radius),name+' stalled');
        }
    }
    routes.push({name,approach:point(best),cells:cells.length,ticks,offset:distance});
}
for(const service of services){
    const p=map.scene.props.find(p=>p.assetId===service.assetId);
    walk(service.id,world(p.x,p.depth+52));
}
walk('portal',world(...[layout.center[0],layout.center[1]+140]));
for(const [name,u,v] of [['smith-door',-5.68,-3.13],['bloodstone-door',-2.59,-7.7],
    ['membership-door',4.75,-4.8],['tailor-gate',-3.72,5.75],['jeweller-gate',5.99,6.27],
    ['merchant-door',7.91,4.71],['board',6.48,-2.7]])walk(name,fromStreet(u,v));
for(const p of map.scene.props.filter(p=>p.role==='ambience'))walk(p.assetId,world(p.x,p.depth+60),2.5);
let corridorSamples=0;
for(const [name,du,dv] of [['SE',1,0],['NW',-1,0],['SW',0,1],['NE',0,-1]]){
    for(let a=36;a<=105;a++)for(let b=-10;b<=10;b++){
        const p=fromStreet(du*a/10+dv*b/10,dv*a/10+du*b/10);
        assert(battle.canOccupy(p.x,p.y,radius),name+' obstructed '+a+','+b);corridorSamples++;
    }
    walk('avenue-'+name,fromStreet(du*10.5,dv*10.5));
}
const result={status:'pass',reachable:queue.length,actorRadius:radius,corridorSamples,routes};
fs.writeFileSync(path.join(output,'navigation.json'),JSON.stringify(result,null,2));
console.log('PASS',queue.length,'connected positions,',routes.length,'walked routes,',corridorSamples,'avenue samples');
