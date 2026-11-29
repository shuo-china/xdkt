const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const project=path.resolve(__dirname,'../../..'),out=path.resolve(project,'../outputs',path.basename(__dirname));
const {Battle}=require(path.join(project,'assets/scripts/Battle.ts'));
const map=require(path.join(project,'assets/resources/data/maps/mengzhong.json'));
const actors=require(path.join(project,'assets/resources/data/mengzhong-npcs.json')).npcs;
const original=require(path.join(project,'assets/resources/data/original.json'));
const battle=new Battle(original,map),g=map.collisionGrid,n=g.rows*g.columns,radius=battle.hero.radius;
function point(id) {return {x:g.originX+(id%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(id/g.columns)+.5)*g.cellHeight};}
const index=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth);
const root=index(map.heroSpawn), parents=new Int32Array(n).fill(-1),queue=[root],allowed=new Uint8Array(n);
for(let i=0;i<n;i++){const p=point(i);allowed[i]=battle.canOccupy(p.x,p.y,radius)?1:0;}
assert(allowed[root]);parents[root]=root;
for(let q=0;q<queue.length;q++){
    const i=queue[q],p=point(i),col=i%g.columns,row=Math.floor(i/g.columns);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const c=col+dx,r=row+dy,j=r*g.columns+c;
        if(c<0||r<0||c>=g.columns||r>=g.rows||!allowed[j]||parents[j]>=0)continue;
        const next=point(j);
        if(!battle.canOccupy((p.x+next.x)/2,(p.y+next.y)/2,radius))continue;
        queue.push(j);parents[j]=i;
    }
}
assert.equal(queue.length,allowed.reduce((a,b)=>a+b,0));
const routes=[];
for(const [name,key] of [...actors.map(a=>[a.id,a.assetId]),['portal','mengzhong-center-teleport-stone'],['board','town-noticeboard'],
    ...map.scene.props.filter(p=>p.role==='ambience').map(p=>[p.assetId,p.assetId])]){
    const prop=map.scene.props.find(p=>p.assetId===key);
    const target={x:(prop.x-3072)/64,y:(3072-prop.y-65)/64};
    let best=root,distance=Infinity;
    for(const i of queue){const p=point(i),d=Math.hypot(p.x-target.x,p.y-target.y);if(d<distance){best=i;distance=d;}}
    assert(distance<2.5,name);
    const ids=[];for(let i=best;i!==root;i=parents[i])ids.push(i);
    battle.restart();let ticks=0;
    for(const id of [root,...ids.reverse()]){
        const q=point(id);let steps=0;
        while(Math.hypot(q.x-battle.hero.x,q.y-battle.hero.y)>.10){
            const dx=q.x-battle.hero.x,dy=q.y-battle.hero.y,d=Math.hypot(dx,dy);
            battle.setInput(dx/d,dy/d);battle.step();ticks++;
            assert(++steps<40 && battle.canOccupy(battle.hero.x,battle.hero.y,radius),name);
        }
    }
    routes.push({name,approach:point(best),distance,cells:ids.length,ticks});
}
fs.writeFileSync(path.join(out,'navigation.json'),JSON.stringify({map:map.id,reachable:queue.length,radius,routes},null,2));
console.log('PASS',queue.length,'connected body positions,',routes.length,'native walking routes');
