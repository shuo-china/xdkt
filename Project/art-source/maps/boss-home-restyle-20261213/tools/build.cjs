const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const sharp=require('sharp');
const O=path.resolve(__dirname,'..'), id=path.basename(O);
const P=path.resolve(O,'../../..'), R=path.join(P,'assets/resources'), out=path.resolve(P,'../outputs',id), work=path.join(out,'work');
const old=require('../before/boss-home.json'), layout=require('../layout.json'), s=old.scene, W=s.sourceWidth,H=s.sourceHeight;
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj,null,2)+'\n');
const original=n=>path.join(O,'originals',n+'.png');
const image=(buffer,w,h,c=3)=>sharp(buffer,{raw:{width:w,height:h,channels:c}});
const rgb=async img=>img.removeAlpha().raw().toBuffer();
const rgba=async img=>{const {data,info}=await img.ensureAlpha().raw().toBuffer({resolveWithObject:true});return {data,w:info.width,h:info.height}};
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const smooth=x=>(x=clamp(x))*x*(3-2*x);
const byte=v=>clamp(Math.round(v),0,255);
const mirror=(x,n)=>n-1-Math.abs(x%(2*n)-(n-.5))+.5|0;
const blob=(n,T)=>{const b=fs.readFileSync(path.join(work,n));return new T(b.buffer,b.byteOffset,b.length/T.BYTES_PER_ELEMENT)};
const D=blob('dist.i16',Int16Array), U=blob('along.f32',Float32Array), guard=blob('clearance.u8',Uint8Array);
assert.equal(D.length,W*H);
const lip=blob('lip.u16',Uint16Array);
const ground=Buffer.alloc(W*H*3);
const tile=path.join(out,'candidate',id);
fs.mkdirSync(tile,{recursive:true});
const texture=(name)=>path.join(tile,name+'.png');
const textureId=name=>'maps/'+id+'/'+name;
const props=structuredClone(s.props), assets=structuredClone(s.assets);
const regions={relics:[[0,0,595,1024],[595,0,304,1024],[899,0,637,1024]],seal:[[0,0,1254,1254]],
 footing:[[0,0,1484,1060]],dressing:Array.from({length:6},(_,i)=>[(i%3)*512,i>=3?512:0,512,512])};
const stampRegions={};
async function readSprite(n,i){
 const [left,top,width,height]=regions[n][i];
 const {data:b,w,h}=await rgba(sharp(original(n)).extract({left,top,width,height}));
 let x0=w,x1=0,y0=h,y1=0;
 for(let y=0,j=3;y<h;y++)for(let x=0;x<w;x++,j+=4)if(b[j]>=15){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
 x0=Math.max(x0-2,0);x1=Math.min(x1+2,w-1);y0=Math.max(y0-2,0);y1=Math.min(y1+2,h-1);
 const box={left:left+x0,top:top+y0,width:x1-x0+1,height:y1-y0+1};
 stampRegions[n+'-'+i]=box;
 return sharp(original(n)).extract(box)
}
async function atlas(){
 for(const [key,i] of Object.entries({urns:0,torch:1,broken:2})){
  const a=assets[key],sprite=await readSprite('relics',i);
  await sprite.resize(a.width,a.height,{fit:'fill'}).png().toFile(texture(key));
  Object.assign(a,{texture:textureId(key),sha256:sha(texture(key))})
 }
}
// Measure the nearest repeat in the hand-painted tile and overlap one row and column.
async function paving(){
 const raw=await rgb(sharp(original('slate'))),n=1254;
 function best(horizontal,lo,hi) {
  let pick=-1,error=Infinity;
  for(let i=lo;i<=hi;i++){
   let mse=0,num=0;
   for(let y=12;y<n-(horizontal?0:i)-12;y+=3)
    for(let x=12;x<n-(horizontal?i:0)-12;x+=3){
      let a=3*(y*n+x),b=a+3*i*(horizontal?1:n);mse+=(raw[a]-raw[b])**2;num++;
    }
   if(mse/num<error){error=mse/num;pick=i}
  }
  return pick
 }
 const w=best(true,975,1024),h=best(false,978,1040);
 const t=Buffer.alloc(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const a=smooth((n-w-x)/(n-w)),b=smooth((n-h-y)/(n-h));
  for(let c=0;c<3;c++){
   const i=3*(y*n+x)+c;
   t[3*(y*w+x)+c]=byte((raw[i]*(1-a)+(raw[i+3*w]||0)*a)*(1-b)+
    ((raw[i+3*h*n]||0)*(1-a)+(raw[i+3*h*n+3*w]||0)*a)*b);
  }
 }
 const tw=556,th=582;
 console.log('Paving UV repeat',w,h,'=>',tw,th)
 return {w:tw,h:th,b:await rgb(image(t,w,h).resize(tw,th,{fit:'fill'}))}
}
const legacyFloor='maps/zuma-natural-design-installed-20261115/floor-a70213a95ebe1c7d';
const occlusion='maps/zuma-open-sanctuary-installed-20261113/contact-shadow';
async function floor(){
 const tile=await paving(),fine=await rgb(sharp(path.join(R,legacyFloor+'.png')));
 const macro=await rgb(sharp(path.join(R,legacyFloor+'.png')).blur(7).resize(832,832));
 const coarse=await rgb(sharp(original('slate')).blur(24).resize(1568,1568));
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
  const j=k*3,d=D[k]/32;
  if(d<0){ground[j]=38;ground[j+1]=40;ground[j+2]=49;continue}
  const idx=((x+39)%tile.w+tile.w*((y+154)%tile.h))*3;
  const z=((x%512)+512*(y%512))*3;
  const a=(mirror(x,832)+832*mirror(y,832))*3,m=(mirror(x+316,1568)+1568*mirror(y+552,1568))*3;
  const dust=clamp((macro[a]-72)*.046+.20+.022*(coarse[m]-95),.05,.72);
  const wear=(fine[z]-74)*.65+(macro[a]-74)*.62;
  const distance=smooth((d-20)/160);
  const tint=(.79+distance*.21)*(1-.09*smooth((d-330)/200));
  const fall=1-.34*Math.exp(-Math.max(0,d-29)/14);
  const noise=(coarse[m]-95)*.54+wear;
  for(let c=0;c<3;c++){
   const base=c===0?89:c===1?84:89;
   const sample=tile.b[idx+c]-(c===0?95:c===1?83:86);
   const v=base+sample*(1.43-dust*.95)+noise;
   ground[j+c]=byte(v*tint*fall+(1-distance)*(c===2?12:c===1?7:5));
  }
 }
}
// The registered stamps all lie in the old wall shoulder. Draw them in ground space.
function stamp({data,w,h},x0,y0,opacity=1,clip=false,light=1){
 x0=Math.round(x0);y0=Math.round(y0)
 for(let y=Math.max(0,-y0);y<Math.min(h,H-y0);y++)for(let x=Math.max(0,-x0);x<Math.min(w,W-x0);x++){
  const i=4*(y*w+x),p=(y+y0)*W+x+x0,j=3*p;
  let a=data[i+3]/255*opacity;
  if(clip)a*=smooth((D[p]/32-23)/16);
  if(a<=0)continue;
  for(let c=0;c<3;c++)ground[j+c]=byte(ground[j+c]*(1-a)+data[i+c]*a*light)
 }
}
const decalIds={moss:0,rock:1,slab:3,cluster1:2,cluster2:5,gravel:4,cobble:1,stone:4};
async function dressing(){
 const seal=await rgba((await readSprite('seal',0)).resize(412,249,{fit:'fill'}));
 stamp(seal,W/2-seal.w/2,H/2-seal.h/2,.72,false,.95)
 await floorDecals(false)
}
const frontWall=(x,y)=>{const k=Math.round(y)*W+Math.round(x); return D[k+W]<D[k-W]};
async function floorDecals(back){
 const cache=[];
 for(let i=0;i<6;i++)cache.push(await (await readSprite('dressing',i)).png().toBuffer());
 for(const [id,x,y,scale,flip] of layout.rear){
  if(frontWall(x,y)===back)continue;
  const n=decalIds[id],width=Math.round([108,72,102,64,118,84][n]*scale);
  let r=sharp(cache[n]).resize(width);if(flip)r=r.flop();
  const t=await rgba(r);
  stamp(t,x-t.w/2,y-t.h*(back?.61:.82),n===1?.74:.95,!back,n===3?.76:.87)
 }
 if(!back)return;
 const pier=await (await readSprite('footing',0)).png().toBuffer();
 for(const p of props){
  if(frontWall(p.x,p.y)){
   const size=Math.round(p.width*(p.assetId==='torch'?1.62:p.assetId==='urns'?1.39:1.18));
   const block=await rgba(sharp(pier).resize(size));
   stamp(block,p.x-block.w/2,p.y-block.h*.35,1,false,.88)
  }
  const w=Math.round(p.width*1.22),h=Math.round(w*.52);
  const sh=await rgba(sharp(path.join(R,occlusion+'.png')).resize(w,h,{fit:'fill'}));
  stamp(sh,p.x-w/2,p.y-h*.46,1,false);
  stamp(sh,p.x-w*.45,p.y-h*.4,.8,false);
 }
}
// UV sampling under the curved parapet. The U coordinate is arclength on the original five loops.
const mix=(k,r,g,b,a)=>{const j=k*3;ground[j]=byte(ground[j]+(r-ground[j])*a);ground[j+1]=byte(ground[j+1]+(g-ground[j+1])*a);ground[j+2]=byte(ground[j+2]+(b-ground[j+2])*a)};
const uv=(w,h,x,y)=>((y|0)*w+(x|0))*3;
function strength(k){return Math.min(D[k]/32-6.5,(lip[k]-D[k])/32)}
function sample(b,w,h,u,v,c){
 const x=u|0,y=v|0,a=u-x,q=v-y,z=3*(y*w+x)+c,d=z+(x+1<w?3:0),e=y+1<h?w*3:0;
 return (b[z]*(1-a)+b[d]*a)*(1-q)+(b[z+e]*(1-a)+b[d+e]*a)*q;
}
const mirrorU=(u,w)=>w-1-Math.abs(u%(2*(w-1))-(w-1));
async function wall(){
 const rise=layout.info.wallHeight;
 const masonry=await rgb(sharp(original('stone')).resize(324,288,{fit:'fill'}));
 const frieze=await rgb(sharp(original('frieze')).extract({left:0,top:237,width:2172,height:260}).resize(648,108,{fit:'fill'}));
 const coping=await rgb(sharp(original('stone')).resize(648,396,{fit:'fill'}));
 for(let x=0;x<W;x++){
  let bottom=null;
  for(let y=1;y<H-1;y++){
   const k=y*W+x,d=D[k]/32;
   if(d>=0&&D[k+W]<0)bottom=y+d/(d-D[k+W]/32);
   if(d<0&&bottom!==null&&y-bottom<91){
    const z=y-bottom,t=smooth(1-z/91);
    const edge=U[Math.floor(bottom)*W+x],i=uv(324,288,mirror(edge*.5,324),z*1.6+97);
    const f=(.54-.20*smooth(z/46));
    mix(k,8+masonry[i]*f*.86,11+masonry[i+1]*f*.95,18+masonry[i+2]*f*1.11,t);
   }
   if(strength(k)<0||strength(k+W)>=0)continue;
   const side=clamp(strength(k)/(strength(k)-strength(k+W)));
   const dx=(D[k+1]-D[k-1])/64,dy=(D[k+W]-D[k-W])/64;
   const edge=U[k]+side*clamp(U[k+W]-U[k],-2,2);
   const light=.95+.075*dx*Math.sign(dy)-.16*(1-Math.abs(dy));
   for(let iz=0;iz<=rise;iz++){
    const p=k-iz*W;if(p<0)continue;
    const z=iz+side, v=clamp((rise-z)/rise);
    const fx=mirrorU(edge*647/648,648);
    const a=light*(1-.29*smooth((v-.66)/.34));
    const r=sample(frieze,648,108,fx,v*107,0),g=sample(frieze,648,108,fx,v*107,1),b=sample(frieze,648,108,fx,v*107,2);
    const c=(r+g+b)/3,brass=smooth((r-b-16)/52);
    const patina=.67+.20*Math.cos(edge*Math.PI/324);
    const chroma=1-brass*(1-patina),m=1-.12*brass;
    const opacity=clamp(z+.5)*clamp(rise-z+1.25);
    mix(p,((r-c)*chroma+c)*a*m+2,((g-c)*chroma+c)*a*m+4,((b-c)*chroma+c)*a*m+8,opacity);
   }
  }
 }
 for(let k=rise*W;k<W*H;k++){
  const edge=strength(k);
  if(edge<=-.85||!guard[k])continue;
  const d=D[k]/32,t=clamp((d-6.5)/(lip[k]/32-6.5));
  const u=U[k];
  const dx=(D[k+1]-D[k-1])/64,dy=(D[k+W]-D[k-W])/64;
  const v=clamp(t,0,1);
  const i=uv(648,396,mirror(u*2,648),v*64+1);
  const l=uv(648,396,mirror(u*2+160,648),v*64+133);
  const a=clamp(.5+.65*Math.sin(u*Math.PI/216));
  const f=.90+.04*dy-.08*dx+.045*Math.sin(u*Math.PI/324);
  const r=(coping[i]*a+coping[l]*(1-a))*f,g=(coping[i+1]*a+coping[l+1]*(1-a))*f,b=(coping[i+2]*a+coping[l+2]*(1-a))*f;
  mix(k-rise*W,r*.92+4,g*.95+5,b*.98+11,smooth((edge+.85)/1.7))
 }
}
// Light is baked in the same world coordinates as the existing torch anchors.
function lighting(){
 for(const p of props){
  if(p.assetId!=='torch')continue;
  const size=p.height/165;
  for(let y=Math.max(0,Math.floor(p.y-372));y<Math.min(H,p.y+330);y++)for(let x=Math.max(0,Math.floor(p.x-470));x<Math.min(W,p.x+470);x++){
   const k=y*W+x,dx=(x-p.x)/size,dy=(y-p.y)/size;
   const f=Math.exp(-((dx/172)**2+((dy+20)/123)**2));
   const hot=Math.exp(-((dx/75)**2+((dy+108)/74)**2));
   const hit=smooth((ground[3*k]+ground[3*k+1]-80)/40);
   const weight=f*(.02+hit*.98);
   const j=k*3;
   ground[j]=byte(ground[j]+weight*(26+ground[j]*.23)+hot*52);
   ground[j+1]=byte(ground[j+1]+weight*(6+ground[j+1]*.13)+hot*21);
   ground[j+2]=byte(ground[j+2]*(1-weight*.085)+hot*2);
  }
 }
}
function uuidFor(name){
 const v=crypto.createHash('sha1').update('boss-home:'+id+':'+name).digest();
 v[6]=v[6]&15|80;v[8]=v[8]&63|128;
 return v.subarray(0,16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
}
function meta(name,prior,alpha){
 const src=JSON.parse(fs.readFileSync(path.join(R,prior+'.png.meta'))),uid=uuidFor(name);
 const obj=JSON.parse(JSON.stringify(src).replaceAll(src.uuid,uid));
 for(const s of Object.values(obj.subMetas))s.displayName=name;
 obj.userData.hasAlpha=alpha;
 save(texture(name)+'.meta',obj)
}
async function finish(){
 const chunks=[];
 for(const c of s.floorChunks){
  const name=path.basename(c.texture);
  await image(ground,W,H).extract({left:c.x,top:c.y,width:c.width,height:c.height}).png({compressionLevel:7}).toFile(texture(name));
  chunks.push({...c,texture:textureId(name),sha256:sha(texture(name))});
  meta(name,c.texture,false)
 }
 for(const [k,a] of Object.entries(s.assets))meta(k,a.texture,true);
 const root=JSON.parse(fs.readFileSync(path.join(R,'maps',old.revision+'.meta')));
 root.uuid=uuidFor('.');save(tile+'.meta',root);
 const scene={...s,assets,sourceMapId:id,floorChunks:chunks};
 const candidate={...old,scene,revision:id};
 // Preserve the original number formatting and line endings of every game-data field.
 let text=fs.readFileSync(path.join(O,'before/boss-home.json'),'utf8');
 for(const [a,b] of [...s.floorChunks.map((a,i)=>[a,chunks[i]]),...Object.keys(assets).map(k=>[s.assets[k],assets[k]])]){
  text=text.replace('"'+a.texture+'"','"'+b.texture+'"').replace(a.sha256,b.sha256);
 }
 text=text.replaceAll('"'+old.revision+'"','"'+id+'"');
 assert.deepEqual(JSON.parse(text),candidate);
 fs.writeFileSync(path.join(out,'candidate/boss-home.json'),text);
 const flat=await image(ground,W,H).png({compressionLevel:4}).toBuffer();
 fs.writeFileSync(path.join(work,'terrain.png'),flat);
 const layers=[];
 for(const p of props){
  const w=Math.round(p.width),h=Math.round(p.height);
  let fig=sharp(texture(p.assetId)).resize(w,h,{fit:'fill'});if(p.flipX)fig=fig.flop();
  layers.push({input:await fig.png().toBuffer(),left:Math.round(p.x-w*p.pivot[0]),top:Math.round(p.y-h*p.pivot[1])});
 }
 const full=await sharp(flat).composite(layers).png({compressionLevel:4}).toBuffer();
 fs.writeFileSync(path.join(out,'full.png'),full);
 await sharp(full).resize(1512,1008).png().toFile(path.join(out,'overview.png'));
 await sharp(full).resize(768,512).png().toFile(path.join(out,'candidate/minimap.png'));
 for(const [name,x,y] of [['center',3360,2240],['bend',2050,1665],['north',3630,405],['wall',4000,2040],['east',5210,2500],['corner',1180,675]]){
  await sharp(full).extract({left:x-440,top:y-390,width:880,height:780}).png().toFile(path.join(work,name+'.png'));
 }
 // Verify that every runtime chunk exactly reconstructs the same, single world-space raster.
 const assembled=Buffer.alloc(W*H*3,Buffer.from(s.background));
 for(const {x,y,width:w,height:h,texture:t} of chunks){
  const buf=await rgb(sharp(texture(path.basename(t))));
  for(let r=0;r<h;r++)buf.copy(assembled,3*((y+r)*W+x),3*r*w,3*(r+1)*w);
 }
 assert(assembled.equals(ground),'Incorrect chunk extent or gap at a join');
 const sources=['slate','seal','relics','dressing','stone','frieze','footing'].map(k=>({name:k,art_source:'host_image',route:'image_gen',model:null,estimateUsd:null,sha256:sha(original(k)),image:'originals/'+k+'.png',request:'originals/'+k+'.json'}));
 sources.push(...[legacyFloor,occlusion].map(k=>({image:k+'.png',art_source:'existing',sha256:sha(path.join(R,k+'.png'))})))
 const textures=[...chunks,...Object.values(assets)].map(q=>({...q,art_source:'host_image',bytes:fs.statSync(texture(path.basename(q.texture))).size}));
 const receipt={revision:id,sourceMap:old.revision,confirmed:sha(path.join(O,'before/confirmed.png')),originalJson:sha(path.join(O,'before/boss-home.json')),sources,stampRegions,geometry:layout.info,groundPixelsVerified:W*H,bytes:textures.reduce((a,t)=>a+t.bytes,0),textures,mini:sha(path.join(out,'candidate/minimap.png')),map:sha(path.join(out,'candidate/boss-home.json'))};
 save(path.join(O,'art-register.json'),receipt);
 console.log(JSON.stringify({bytes:receipt.bytes,textures:textures.length,revision:id}))
}
(async()=>{await atlas();await floor();await dressing();await wall();await floorDecals(true);lighting();await finish()})().catch(e=>{console.error(e);process.exitCode=1})

