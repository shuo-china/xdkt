const fs=require('fs'),path=require('path');
const {root,C,loadRig}=require('./monster-hurt-build.cjs');
const version='red-snake-appearance-compare-20261104',art=path.join(root,'art-source/monsters',version);
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const current=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-catalog.json'))).monsters.find(m=>m.id==='redSnake');
const configs=[{id:'old',label:'旧版红蛇（已接入）',resource:'spine/red-snake/RedSnake',flip:-1,size:[166,189]},{id:'new',label:'试做版红蛇',resource:'spine/red-snake-compact-20261104/RedSnakeCompact',flip:1,size:[180,185]}];
const monsters=configs.map(m=>{const base=path.join(root,'assets/resources',m.resource),data=loadRig(base+'Pixels'),atlas=fs.readFileSync(base+'Pixels.atlas','utf8'),textureFile=path.resolve(path.dirname(base),atlas.trim().split(/\r?\n/)[0]),geometry=[],keys=new Map(),clips={};
 for(const name of ['idle','walk','attack','hurt','die']){const a=data.findAnimation(name);if(!a)throw Error('Missing '+m.id+'/'+name);const count=Math.ceil(a.duration*30)+1;clips[name]={duration:a.duration,frames:Array.from({length:count},(_,i)=>{const sk=C.sample(data,name,i*a.duration/(count-1));return sk.drawOrder.flatMap(slot=>{const p=slot.getAttachment();if(!p?.region)return[];const uv=b64(Float32Array.from(p.uvs)),indices=b64(Uint16Array.from(p.triangles||[0,1,2,2,3,0])),key=uv+indices;if(!keys.has(key)){keys.set(key,geometry.length);geometry.push({uv,indices})}const v=new Float32Array(p.worldVerticesLength||8);if(p.worldVerticesLength)p.computeWorldVertices(slot,0,v.length,v,0,2);else p.computeWorldVertices(slot.bone,v,0,2);return[{geometry:keys.get(key),vertices:b64(v),color:['r','g','b','a'].map(k=>slot.color[k]*p.color[k])}]})})}}
 return{...m,texture:'data:image/png;base64,'+fs.readFileSync(textureFile).toString('base64'),geometry,clips};
});
fs.mkdirSync(art,{recursive:true});
const html=fs.readFileSync(path.join(__dirname,'red-snake-appearance-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify(monsters));
fs.writeFileSync(path.join(art,'index.html'),html);const build=path.join(root,'build/web-desktop');if(fs.existsSync(build))fs.writeFileSync(path.join(build,'red-snake-appearance-compare.html'),html);
console.log('Built old/new red snake appearance comparison using installed Spine assets at one shared pixel density.');
