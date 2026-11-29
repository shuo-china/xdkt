/** Freeze each approved page's reference rectangle once; never infer it from an output export. */
const fs=require('fs'),path=require('path'),{loadRig,C,meshes}=require('./monster-hurt-build.cjs');
const {R,save}=require('./monster-catalog-4x.cjs');
const rev='monster-texture-four-pixels-20261105',A=path.join(R,'art-source/monsters',rev);
if(fs.existsSync(path.join(A,'reference-calibration.json')))throw Error('Calibration already frozen');
const items=[];
for(const m of require('../assets/resources/data/monster-catalog.json').monsters.filter(m=>m.skeleton)){
 const base=path.join(R,'assets/resources',m.skeleton+'Pixels'),d=loadRig(base),atlas=fs.readFileSync(base+'.atlas','utf8'),pages=[...atlas.matchAll(/^([^\r\n]+\.png)\r?\nsize: (\d+),\s*(\d+)/gm)];
 if(pages.length!==1)throw Error('Review multiple pages explicitly');
 const [,page,ws,hs]=pages[0],W=+ws,H=+hs,ratios=[];
 // Area-weighted median resists degenerate triangles and locally stretched legacy parts.
 // Existing approved silhouette deviations are preserved, as in the weapon migration.
 for(const m of meshes(C.sample(d,'idle',0))){if(m.alpha<.1)continue;const v=m.vertices,u=m.uv,tr=m.triangles;
  for(let k=0;k<tr.length;k+=3){const [i,j,l]=tr.slice(k,k+3),area=x=>Math.abs((x[2*j]-x[2*i])*(x[2*l+1]-x[2*i+1])-(x[2*j+1]-x[2*i+1])*(x[2*l]-x[2*i])),uvArea=area(u)*W*H,worldArea=area(v);if(uvArea>1&&worldArea>1)ratios.push([Math.sqrt(worldArea/uvArea),uvArea]);}
 }
 ratios.sort((a,b)=>a[0]-b[0]);let accumulated=0,scale;const half=ratios.reduce((a,b)=>a+b[1],0)/2;for(const [r,w]of ratios){accumulated+=w;if(accumulated>=half){scale=r;break;}}
 if(!Number.isFinite(scale))throw Error(m.id);
 items.push({id:m.id,name:m.name,base:path.relative(R,base).replaceAll('\\','/'),runtime:path.relative(R,path.join(path.dirname(base),page)).replaceAll('\\','/'),logicalAtlasSize:[W,H],referenceCanvas:[W*scale/4,H*scale/4],calibration:{pose:'idle at 0',method:'UV-area-weighted median native-coordinate units / stored texel; existing approved per-part density deviations retained',areaSamples:ratios.length,unitsPerStoredTexel:scale}});
}
save(path.join(A,'reference-calibration.json'),{version:rev,pixelsPerReferencePixel:4,policy:'One-time import of legacy artwork into immutable reference rectangles. Production output = round(referenceCanvas * 4). No chain resampling and no runtime size compensation.',items});
console.log('Frozen',items.length,'reference rectangles');
