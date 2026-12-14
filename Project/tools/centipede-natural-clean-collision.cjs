const fs=require('fs'),path=require('path'),ts=require('typescript'),crypto=require('crypto');require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {Battle}=require('../assets/scripts/Battle.ts'),root=path.resolve(__dirname,'..'),file=path.join(root,'art-source/maps/centipede-natural-20261114/collision-grid.json'),out=path.join(root,'reports/centipede-natural-20261114/qa'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const original=fs.readFileSync(file),g=JSON.parse(original),map={...read('assets/resources/data/maps/centipede-cave.json'),width:384,height:384,collisionGrid:g},layout=read('art-source/maps/centipede-natural-20261114/layout.json'),b=new Battle(read('assets/resources/data/original.json'),map),radius=.65,N=g.rows*g.columns;
const point=i=>({x:g.originX+(i%g.columns+.5)*g.cellWidth,y:g.originY-(Math.floor(i/g.columns)+.5)*g.cellHeight}),cell=p=>Math.floor((g.originY-p.y)/g.cellHeight)*g.columns+Math.floor((p.x-g.originX)/g.cellWidth),neighbors=i=>[i-1,i+1,i-g.columns,i+g.columns].filter(n=>n>=0&&n<N&&Math.abs(n%g.columns-i%g.columns)<=1);
const changes=[],iterations=[];let done=false;
for(let iteration=0;iteration<30;iteration++){
 const safe=Uint8Array.from({length:N},(_,i)=>{const p=point(i);return b.canOccupy(p.x,p.y,radius)?1:0}),start=cell(map.heroSpawn),seen=new Uint8Array(N),q=[start];if(!safe[start])throw Error('Hero start became unsafe');seen[start]=1;
 for(let h=0;h<q.length;h++)for(const n of neighbors(q[h]))if(safe[n]&&!seen[n]){seen[n]=1;q.push(n)}
 const isolated=[];for(let i=0;i<N;i++)if(safe[i]&&!seen[i])isolated.push(i);iterations.push({iteration,safeCells:safe.reduce((a,v)=>a+v,0),reachable:q.length,isolated:isolated.length});
 if(!isolated.length){done=true;break}
 const rows=g.passable.map(r=>r.split(''));for(const i of isolated){rows[Math.floor(i/g.columns)][i%g.columns]='0';changes.push({cell:i,world:point(i)})}g.passable=rows.map(r=>r.join(''));
}
if(!done)throw Error('No convergence');
for(const u of b.units)if(!b.canOccupy(u.x,u.y,Math.max(radius,u.radius)))throw Error('Spawn became unsafe: '+u.kind);
for(const p of layout.landmarks)if(!b.canOccupy(p.world.x,p.world.y,radius))throw Error('Landmark became unsafe: '+p.name);
for(const s of layout.solids){const p={x:s.referenceCenter[0]/1254*384-192,y:192-s.referenceCenter[1]/1254*384};if(b.canOccupy(p.x,p.y,0))throw Error('Solid center passable: '+s.id)}
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex'),backup=path.join(out,'collision-before-exact-clean-'+hash(original).slice(0,12)+'.json');if(!fs.existsSync(backup))fs.writeFileSync(backup,original);const after=Buffer.from(JSON.stringify(g,null,2)+'\n');fs.writeFileSync(file,after);
const report={passed:true,radius,method:'Battle.canOccupy exact circle versus cells; only block isolated safe cell centers until one component remains',beforeSHA256:hash(original),afterSHA256:hash(after),iterations,changedPassableCells:changes.length,changes,allSpawnsSafe:true,allLandmarksSafe:true,allSolidCentersBlocked:true,runtimeAssetsChanged:false};fs.writeFileSync(path.join(out,'collision-exact-clean.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,changes:changes.slice(0,5)},null,2));
