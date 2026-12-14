const fs=require('node:fs'),path=require('node:path');
const P=path.resolve(__dirname,'../../../..'), id=path.basename(path.resolve(__dirname,'..')),out=path.resolve(P,'../outputs',id),stage=path.join(P,'temp',id);
const R=path.join(P,'assets/resources'),res=k=>require(path.join(R,k+'.json'));
const maps=[...res('data/map-catalog').maps,...res('data/preview-map-catalog').maps];
// The town UI loads this sprite outside the map's placement registry.
const art=new Set(['maps/mengzhong-original-art/ui-panel.png']);
for(const map of maps){
 const {scene}=res(map.resource);
 if(!scene)continue;
 for(const sub of [...scene.floorChunks,...Object.values(scene.assets)])for(const p of [sub.texture,sub.animation?.texture])if(p)art.add(p+'.png')
}
const include=p=>{
 const key=path.relative(R,p).replaceAll('\\','/').replace(/\.meta$/,'');
 if(key.startsWith('maps/')&&key.endsWith('.png'))return art.has(key);
 return true;
};
fs.mkdirSync(stage,{recursive:true});
for(const name of ['package.json','tsconfig.json','settings','extensions','assets'])fs.cpSync(path.join(P,name),path.join(stage,name),{recursive:true,filter:include});
const config={...require(path.join(P,'build-config.json')),buildPath:path.join(P,'build').replaceAll('\\','/'),debug:false,sourceMaps:false,outputName:'boss-home-gate-review'};
fs.writeFileSync(path.join(out,'creator-config.json'),JSON.stringify(config,null,2)+'\n');
console.log('Isolated preview includes',art.size,'map textures',stage,config.buildPath);

