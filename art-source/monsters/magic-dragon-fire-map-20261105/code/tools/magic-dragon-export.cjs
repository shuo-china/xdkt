// Convert the approved renderer's native mesh motion; no artwork or motion redesign.
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(__dirname,'..'),out=path.join(root,'art-source/monsters/magic-dragon-fire-map-20261105'),source=path.join(out,'approved-source');
const rig=JSON.parse(fs.readFileSync(path.join(source,'rig.json'),'utf8')),parts=JSON.parse(fs.readFileSync(path.join(source,'part-map.json'),'utf8'));
const src=fs.readFileSync(path.join(source,'preview.js'),'utf8');
const ctx={DATA:{rig,parts,refs:[]},Math};vm.createContext(ctx);
vm.runInContext(src.slice(0,src.indexOf('let time='))+src.slice(src.indexOf('function curve('),src.indexOf('// Small WebGL renderer:'))+';this.geometry=geometry;this.bodyT=bodyT;',ctx);
const round=n=>Math.round(n*1e5)/1e5,native=q=>[round((q[0]-rig.origin[0])*rig.globalScale),round((rig.origin[1]-q[1])*rig.globalScale)],meshes={};
for(const p of parts){const cols=p.mesh?14:1,rows=p.mesh?28:1,points=[],uvs=[],triangles=[];
 for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){points.push([p.size[0]*x/cols,p.size[1]*y/rows]);uvs.push(x/cols,y/rows);}
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const a=y*(cols+1)+x,b=a+1,c=a+cols+1,d=c+1;triangles.push(a,b,c,b,d,c);}
 meshes[p.id]={size:p.size,points,uvs,triangles};
}
function sample(action,phase){const g=ctx.geometry(action,phase),vertices={},joints={root:[0,0]};
 for(const p of parts)vertices[p.id]=meshes[p.id].points.flatMap(q=>native(g.transforms[p.id](q)));
 for(const b of rig.bones){if(b.id==='root')continue;let q;
  const m=b.id.match(/^(wing-(?:free|weapon)|arm-(?:free|weapon)|leg-(?:near|far))-(root|joint|tip)$/);
  if(m){const p=parts.find(p=>p.id===m[1]);q=g.transforms[p.id](p[m[2]==='root'?'anchor':m[2]]);}
  else if(b.id==='weapon-grip')q=g.transforms.halberd(parts.find(p=>p.id==='halberd').anchor);
  else if(b.id==='neck'||b.id==='head'){const p=parts.find(p=>p.id==='body-core');q=g.transforms[p.id]([(b.setupWorld[0]-p.position[0])/p.scale+p.anchor[0],(b.setupWorld[1]-p.position[1])/p.scale+p.anchor[1]]);}
  else q=ctx.bodyT(b.setupWorld,g.state);
  joints[b.id]=native(q);
 }
 return {meshes:vertices,joints};
}
const setup=sample('idle',0),actions={};
for(const a of rig.actions){const n=Math.round(a.duration*30);actions[a.id]={duration:a.duration,frames:Array.from({length:n+1},(_,i)=>({time:round(i*a.duration/n),...sample(a.id,i/n)}))};}
fs.writeFileSync(path.join(out,'sampled-meshes.json'),JSON.stringify({fps:30,order:rig.drawOrder,bones:rig.bones,meshes,setup:setup.meshes,setupJoints:setup.joints,actions}));
console.log('Exported approved meshes:',parts.length,'parts,',rig.bones.length,'joint nodes,',Object.values(actions).reduce((n,a)=>n+a.frames.length,0),'sampled poses');
