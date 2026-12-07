const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const root=path.resolve(__dirname,'..');
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const {backpackEquipmentIconLayout:layout,BACKPACK_ICON_BOUNDS:bounds,BACKPACK_SUBJECT_RATIO:ratio}=require('../assets/scripts/BackpackIconLayout.ts');
const settings=require('../assets/scripts/DisplaySettings.ts'),{equipmentIconLayout:shared}=require('../assets/scripts/EquipmentPresentation.ts');
const catalog=require('../assets/resources/data/backpack-catalog.json'),original=JSON.stringify(catalog);
const stones=require('../assets/resources/data/recovery-stones.json').items;
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
assert.equal(Object.keys(bounds).length,catalog.items.length+stones.length);assert.equal(ratio,.60);
for(const item of [...catalog.items,...stones]){
 const png=PNG.sync.read(fs.readFileSync(path.join(root,'assets/resources',item.texture+'.png')));
 let l=png.width,t=png.height,r=0,b=0;
 for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++)if(png.data[4*(y*png.width+x)+3]>3){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1);}
 assert.deepEqual(bounds[item.id],[l,t,r,b],item.id+' bounds must match actual unchanged PNG');
 for(const size of [112,124,210])for(const multiplier of [1,1.1]){
  const saved=settings.DISPLAY_MULTIPLIERS.equipmentIcons;
  settings.DISPLAY_MULTIPLIERS.equipmentIcons=multiplier;
  const g=layout(item,catalog.equipmentDisplay,size);settings.DISPLAY_MULTIPLIERS.equipmentIcons=saved;
  const scale=g.width/png.width;close(scale,g.height/png.height);
  const points=[[l,t],[r,t],[r,b],[l,b]].map(([x,y])=>{const a=g.rotation*Math.PI/180,c=Math.cos(a),s=Math.sin(a),px=(x-png.width/2)*scale,py=(png.height/2-y)*scale;return [px*c-py*s+g.x,px*s+py*c+g.y];});
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  close(Math.max(maxX-minX,maxY-minY),size*(item.kind==='weapon'?.52:ratio)*multiplier);
  close((minX+maxX)/2,0);close((minY+maxY)/2,0);
  assert.equal(g.rotation,item.displayRotation);
  if(multiplier===1)assert(Math.max(Math.abs(minX),Math.abs(maxX),Math.abs(minY),Math.abs(maxY))<=size*.30+1e-8,'20% visible-subject safety margin');
 }
}
const unknown={...catalog.items[0],id:'unknown-future-icon'};
assert.deepEqual(layout(unknown,catalog.equipmentDisplay),shared(unknown,catalog.equipmentDisplay),'Unknown new icons retain compatible fallback');
assert.equal(JSON.stringify(catalog),original,'No equipment or gameplay mutations');
console.log('PASS backpack/worn: '+Object.keys(bounds).length+' actual PNG bounds, three sizes, 52% weapons / 60% other items, centered subjects, aspect/rotation/safety/scale knob/fallback and no mutations');
