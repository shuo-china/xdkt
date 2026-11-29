const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const C=require('../../Demo/tools/hero-basic-sword-core.cjs'),s=C.runtime(),root=path.resolve(__dirname,'../..');
function read(base){const txt=fs.readFileSync(base+'.atlas','utf8'),sizes={};for(const m of txt.matchAll(/([^\r\n]+\.png)\r?\nsize: (\d+),\s*(\d+)/g))sizes[m[1]]={width:+m[2],height:+m[3]};const atlas=new s.TextureAtlas(txt,name=>({name,setFilters(){},setWraps(){},getImage(){return sizes[name]}}));return new s.SkeletonJson(new s.AtlasAttachmentLoader(atlas)).readSkeletonData(JSON.parse(fs.readFileSync(base+'.json')));}
const out=[];
for(const [slug,base]of [['steel-fang-spider','SteelFangSpider'],['evil-centipede','EvilCentipede'],['flower-kiss-spider','FlowerKissSpider']]){
 const dir=process.argv[2]?path.resolve(process.argv[2],slug):path.join(root,'outputs',slug+'-sideview-20261105'),nativeDir=process.argv[2]?dir:path.join(dir,'native-spine'),d=read(path.join(nativeDir,base+'Pixels')),bounds=[Infinity,Infinity,-Infinity,-Infinity],poses=[];
 let vertices=0;
 for(const a of d.animations)for(let i=0;i<=Math.ceil(a.duration*30);i++){
  const t=Math.min(a.duration,i/30),sk=C.sample(d,a.name,t),meshes=C.meshes(sk);assert(sk.bones.every(b=>[b.a,b.b,b.c,b.d,b.worldX,b.worldY].every(Number.isFinite)));
  for(const m of meshes)for(let j=0;j<m.vertices.length;j+=2){const x=m.vertices[j],y=m.vertices[j+1];assert(Number.isFinite(x+y));bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);vertices++;}
 }
 for(const [action,time]of [['idle',0],['move',.25],['attack',.4],['hurt',.15],['die',1.4]])poses.push({action,time,meshes:C.meshes(C.sample(d,action,time))});
 const data={slug,base,bounds,poses,texture:path.join(nativeDir,base+'.png'),vertices,actions:d.animations.map(a=>({name:a.name,duration:a.duration}))};fs.writeFileSync(path.join(dir,'geometry-validation.json'),JSON.stringify(data));out.push({slug,bounds,vertices});
}
console.log(JSON.stringify(out));
