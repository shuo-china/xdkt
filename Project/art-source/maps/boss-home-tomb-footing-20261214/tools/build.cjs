const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const sharp=require('sharp');
const O=path.resolve(__dirname,'..'), id=path.basename(O);
const P=path.resolve(O,'../../..'), R=path.join(P,'assets/resources'), out=path.resolve(P,'../outputs',id), work=path.join(out,'work');
const old=require('../before/boss-home-tomb.json'), layout=require('../layout.json'), s=old.scene, W=s.sourceWidth,H=s.sourceHeight;
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj,null,2)+'\n');
const previous=path.resolve(O,'../boss-home-four-crypts-20261213');
const original=k=>path.resolve(k==='angled-gate'?path.resolve(O,'../boss-home-cut-stone-20261214'):previous,'originals',k+'.png');
const image=(buffer,w,h,c=3)=>sharp(buffer,{raw:{width:w,height:h,channels:c}});
const rgb=async img=>img.removeAlpha().raw().toBuffer();
const rgba=async img=>{const {data,info}=await img.ensureAlpha().raw().toBuffer({resolveWithObject:true});return {data,w:info.width,h:info.height}};
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
const smooth=x=>(x=clamp(x))*x*(3-2*x);
const byte=v=>clamp(Math.round(v),0,255);
const mirror=(x,n)=>n-1-Math.abs(x%(2*n)-(n-.5))+.5|0;
const blob=(n,T)=>{const b=fs.readFileSync(path.join(work,n));return new T(b.buffer,b.byteOffset,b.length/T.BYTES_PER_ELEMENT)};

const D=blob('dist.i16',Int16Array),guard=blob('guard.u8',Uint8Array),zone=blob('zones.u8',Uint8Array);
const roads=blob('path.u16',Uint16Array),U=blob('atlas.f32',Float32Array),rings=require(path.join(work,'rings.json'));
const ground=Buffer.alloc(W*H*3),background=[14,30,42];
const tile=path.join(out,'candidate',id);
fs.mkdirSync(tile,{recursive:true});
const texture=name=>path.join(tile,name+'.png'),textureId=name=>'maps/'+id+'/'+name;
const props=[],assets={},face=new Uint8Array(W*H);
const occlusion='maps/zuma-open-sanctuary-installed-20261113/contact-shadow';
const index=(x,y)=>clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1);
const near=(x,y)=>guard[index(x,y)];
const stampRegions={},sprites={},cache=new Map();
const packs={
 'angled-gate':[['gate'],[[0,1536]],[0,1024]],
 'four-guardians':[['dragon','tiger','bird','turtle'],Array(2).fill([0,768,1536]),[0,505,1024]],
 'cliffs':[['crag','block','spire','wall','stump','stele','stones','crystal','roof'],Array(3).fill([0,405,837,1261]),[0,414,823,1247]],
 'eternal-lamps':[['flame','lantern','spirit','wax','jars','ding','bell','offering','chips','clay','coins','paper'],Array(3).fill([0,362,724,1086,1448]),[0,365,731,1086]],
 'jade-bi':[['bi'],[[0,1254]],[0,1254]]
};
// Project the door threshold from its source slope of .322 to the same .65
// run as the walls. Keep the vertical posts and their original relative height.
async function gateView(cut){
 const pitch=.65-.322;
 const shot=await rgba(image(cut.data,cut.w,cut.h,4).affine([[1,0],[-pitch,1]],{background:{r:0,g:0,b:0,alpha:0}}));
 const y0=[],y1=[];
 for(let x=0;x<shot.w;x++){
  let lo=0,hi=shot.h-1;
  while(lo<shot.h&&shot.data[(lo*shot.w+x)*4+3]<140)lo++;
  while(hi>lo&&shot.data[(hi*shot.w+x)*4+3]<140)hi--;
  y0.push(lo);y1.push(hi);
 }
 const base=y1.slice(shot.w/2-150,shot.w/2+150).map((v,i)=>v+.65*(i-150));
 const pivot=base.reduce((a,b)=>a+b,0)/base.length/shot.h;
 const spread=Math.max(...base)-Math.min(...base);
 console.log('Projected doorway', shot.w,shot.h,pivot,spread);
 assert(spread<14 && pivot>.64 && pivot<.88);
 layout.gate={pitch,projectedSize:[shot.w,shot.h],pivot,spread};
 return shot;
}
async function atlas(){
 for(const [k,[ids,xs,ys]] of Object.entries(packs)){
  const {data,w,h}=await rgba(sharp(original(k)));
  for(let m=0;m<ids.length;m++){
   const name=ids[m],cols=xs[0].length-1,i=m%cols,j=m/cols|0;
   let l=w,t=h,r=0,b=0;
   for(let y=ys[j];y<ys[j+1];y++)for(let x=xs[j][i];x<xs[j][i+1];x++){
    if(data[4*(y*w+x)+3]<80)continue;
    if(x<l)l=x;if(y<t)t=y;if(x>r)r=x;if(y>b)b=y;
   }
   assert(r>l&&b>t,name);const roi={left:l,top:t,width:r-l+1,height:b-t+1};
   stampRegions[name]={sheet:k,...roi};
   let a=await rgba(sharp(original(k)).extract(roi));
   // The broken column has an isolated capital. Only its grounded half is used as a ruin.
   if(name==='stump'){
    const y=585,up={...roi,top:y,height:b-y+1};
    stampRegions[name]={sheet:k,...up};a=await rgba(sharp(original(k)).extract(up))
   }
   for(let p=3;p<a.data.length;p+=4)if(a.data[p]<8)a.data[p]=0;
   sprites[name]=name==='gate'?await gateView(a):a;
  }
 }
 sprites.shadow=await rgba(sharp(path.join(R,occlusion+'.png')));
 console.log('Cutouts',Object.keys(stampRegions).length)
}
async function sprite(name,width,flip=false,height=0){
 const src=sprites[name];width=Math.max(3,Math.round(width));height=Math.max(2,Math.round(height||src.h*width/src.w));
 const key=[name,width,height,flip].join('/');
 if(!cache.has(key)){
  let z=image(src.data,src.w,src.h,4).resize(width,height,{fit:'fill'});
  if(flip)z=z.flop();
  cache.set(key,await rgba(z))
 }
 return cache.get(key)
}
function stamp({data,w,h},x0,y0,opacity=1,clip=false,light=1){
 x0=Math.round(x0);y0=Math.round(y0)
 for(let y=Math.max(0,-y0);y<Math.min(h,H-y0);y++)for(let x=Math.max(0,-x0);x<Math.min(w,W-x0);x++){
  const i=4*(y*w+x),p=(y+y0)*W+x+x0,j=3*p;
  let a=data[i+3]/255*opacity;
  if(clip===1)a*=smooth((D[p]/16-45)/13);else if(clip===2)a*=face[p]?0:smooth((-D[p]/16-4)/19);else if(clip===3)a*=face[p]?0:smooth((-D[p]/16-16)/17);
  if(a<=0)continue;
  for(let c=0;c<3;c++)ground[j+c]=byte(ground[j+c]*(1-a)+data[i+c]*a*light)
 }
}

const wav=(a,l)=>(l-1-Math.abs((a|0)%(l*2-2)-(l-1)));


const tombs=[null,...layout.centres.map(([x,y],i)=>({x,y,n:['turtle','tiger','dragon','bird'][i]}))];
const set=(k,r,g,b)=>{const p=k*3;ground[p]=byte(r);ground[p+1]=byte(g);ground[p+2]=byte(b)};
const matte=(k,r,g,b,a)=>{const p=k*3;ground[p]=byte(ground[p]+(r-ground[p])*a);ground[p+1]=byte(ground[p+1]+(g-ground[p+1])*a);ground[p+2]=byte(ground[p+2]+(b-ground[p+2])*a)};
let slate,trim,coping,bandStrip,frieze;
const mip=(sheet,u,v,w,h,c)=>{
 u=u%w;v=clamp(v,0,h-1.001);
 const x=Math.floor(u),y=Math.floor(v),a=u-x,b=v-y;
 const l=(x+y*w)*3+c,r=l+(x===w-1?3-3*w:3);
 return (sheet[l]*(1-a)+sheet[r]*a)*(1-b)+(sheet[l+w*3]*(1-a)+sheet[r+w*3]*a)*b;
};
const stepUV=(u,v)=>3*(Math.round(v)*2172+clamp(Math.round(u),0,2171));
const lectern=(x,y,t)=>Math.abs(x-t.x)*.65+Math.abs(y-t.y-43);
async function floor(){
 slate=await rgb(sharp(original('jade-floor')).extract({left:0,top:0,width:1254,height:1197}).resize(860,830,{fit:'fill'}));
 trim=await rgb(sharp(original('terraces')));
 const row=async(top,h,w,height)=>rgb(sharp(original('terraces')).extract({left:1,top,width:2170,height:h}).resize(w,height,{fit:'fill'}));
 coping=await row(0,240,812,37);bandStrip=await row(74,85,761,22);frieze=await row(74,85,812,26);
 let verified=0;
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
  const d=D[k]/16,z=zone[k],j=k*3;
  // World-anchored UV projection into the two diagonal directions. All regions use the same slab scale.
  const u=x*.661+1.016*y+21,v=x*.661-1.016*y+4980;
  const t=3*(((v|0)%830)*860+((u|0)%860));
  const stone=stepUV(wav(x*.83+y*.12,2168),484+wav(y*.98+24*Math.sin(.008*x)+420,238));
  const noise=(trim[stone+1]-49)*.25;
  const light=4.9*Math.sin(.004*x+.003*y)+3.25*Math.cos(.003*x-.008*y)+2.7*Math.cos(.012*x+.016*y);
  if(!guard[k]){assert(d>=42-layout.maxCellError);verified++}
  if(d>=8){
   const shade=.61+.16*smooth((d-40)/13)+.23*smooth((d-45)/81);
   const s=light+noise;
   const tile=mip(slate,u,v%830,860,830,0)+s,green=mip(slate,u,v%830,860,830,1)+s,blue=mip(slate,u,v%830,860,830,2)+s;
   const high=smooth((140-roads[k]/8)/135);
   set(k,(tile*.96+5*high)*shade,(green*1.005+5*high)*shade,(blue*1.036+3*high)*shade);
   // Faded paired strips of the artist's bronze inlay are flush with the crossing, including under the jade bi.
   const band=roads[k]/8;
   if(band<54){
    const dist=Math.abs(band-27);
    const alpha=.43*clamp(.89+.02*noise+.01*light,.44,1)*smooth((12-dist)/3.5);
    const su=x*1.74+101,sv=band-16;
    const m=.91*alpha;
    matte(k,mip(bandStrip,su,sv,761,22,0)*1.23+32,mip(bandStrip,su,sv,761,22,1)*1.24+33,mip(bandStrip,su,sv,761,22,2)*1.18+34,m);
   }
   if(d<42){
    const q=(d-8)/34;
    
    const edge=(.95+.13*(D[k+1]-D[k-1])/32+.09*(D[k+W]-D[k-W])/32);
    const highlight=1.1*smooth((q-.55)*9)*smooth((1-q)*11)+2.65*clamp(2.3-(d-8))+1.74*clamp(d-39.5);
    const a=clamp(42-d);
    matte(k,mip(coping,U[k],36*q,812,37,0)*edge*1.27+10*highlight,mip(coping,U[k],36*q,812,37,1)*edge*1.27+8*highlight,mip(coping,U[k],36*q,812,37,2)*edge*1.19+7*highlight,a)
   }
  }else if(z){
   const a=.66+.34*smooth((-d-4)/142);
   const level=lectern(x,y,tombs[z]);
   const grade=.46+.34*smooth((335-level)/5)-.2*smooth((359-level)/20)*(1-smooth((330-level)/15));
   set(k,(slate[t]*.53+noise)*grade*a,(slate[t+1]*.95+noise)*grade*a,(slate[t+2]*1.01+noise)*grade*a);
   // Stepped rectangular stone dais. The lower tier is visible around the recessed vault.
   if(level<336&&level>299){
    const lip=level<318?318:336,off=lip-level;
    const top=off>7&&off<18,b=stepUV((x*3.65)%2170,top?2+off*2.6:301+off*2.9);
    const f=(lip===336?.57:.78)*a;
    set(k,trim[b]*.74*f,trim[b+1]*f,trim[b+2]*1.05*f)
   }
   // Reflected jade colour follows the lower stone course, inside the vault.
   const bounce=a*smooth((level-143)/135)*smooth((374-level)/57);
   if(bounce>0)matte(k,25,144,148,bounce*(level>299&&level<308?.55:.22));
  }else{
   const a=.64+.19*smooth((-d-8)/88)+.06*Math.sin(.006*y)+.055*Math.cos(.006*x);
   set(k,trim[stone]*.8*a,trim[stone+1]*1.02*a,trim[stone+2]*1.08*a);
  }
 }
 assert.equal(verified,layout.sourceWalkPixels);
 layout.groundPixels=verified;layout.centreOverCoping=0;
 // Extrude the back sides of the five rims in screen Y to expose stonework under the paving.
 for(let y=1;y<H-1;y++)for(let x=0,k=y*W;x<W;x++,k++){
  if(D[k]>=128||D[k-W]<128)continue;
  const a=U[k-W]%812/812,depth=zone[k]?132:111;
  const light=1+.18*clamp((D[k-W+1]-D[k-W-1])/32,-1,1);
  const edge=clamp((D[k-W]-128)/(D[k-W]-D[k]),0,1);
  for(let dy=0,p=k;dy<depth+24&&y+dy<H&&D[p]<128;dy++,p+=W){
   let h=dy+1-edge;
   if(h>=depth){const ao=.49*smooth((depth+24-h)/24);matte(p,6,23,29,ao);continue}
   const upper=h<17,hi=h>=62&&h<85;
   const b=stepUV(a*2171,upper?157+h*4.8:hi?74+(h-62)*3.58:241+((h-17)*1.81+243)%239);
   const f=(upper?.97:hi?.5:.92-.39*h/depth)*light;
   face[p]=1;
   if(hi)set(p,mip(frieze,a*812,h-61,812,26,0)*f*.84,mip(frieze,a*812,h-61,812,26,1)*f+4,mip(frieze,a*812,h-61,812,26,2)*f+7);
   else set(p,trim[b]*f*(upper?.96:.73),trim[b+1]*f+4,trim[b+2]*f+7);
  }
 }
 // Engraved bi disks use original art with the same foreshortening as the stone floor.
 for(const [u,v,size,opacity] of [[0,0,399,.81],[-33,21.7,188,.55],[33,21.7,188,.55],[-33,-21.7,188,.55],[33,-21.7,188,.55],...layout.inlays.slice(3).map(a=>[...a[1],164,.63])]){
   const b=await sprite('bi',size,false,Math.round(size*.68));
   stamp(b,3360+40*u-b.w/2,2240-40*v-b.h/2,opacity,1,.85)
 }
 console.log('Ground and ledges verified',verified);
}


const prior=require('../before/placement.json');
const depth=prior.depth.filter(p=>p.n==='gate');
const art=prior.art.filter(p=>p.n!=='spirit');
const decals=prior.decals.filter(p=>p.n==='chips'||p.n==='coins');
const snaps=(n,s=3)=>Math.max(s,Math.round(n/s)*s);
assert.equal(depth.length,2);
assert.equal(prior.art.length-art.length,16);
assert.equal(prior.depth.length-depth.length,46);
// Keep the subdued spill of the door recesses and the crystals behind the cliffs.
function illumination({n,w,x,y}){
 if(n!=='gate' && n!=='crystal')return;
 const heat=n==='crystal';
 const radius=w*(heat?1.07:.69),ry=radius*.67;
 const factor=heat?.50:.28,warm=heat?[14,117,129]:[157,85,16];
 for(let yy=Math.max(0,Math.floor(y-ry));yy<Math.min(H,y+ry);yy++){
  const v=(yy-y)/ry;
  for(let xx=Math.max(0,x-Math.floor(radius));xx<Math.min(W,x+radius);xx++){
   const u=(xx-x)/radius,r=u*u+v*v;if(r>=1)continue;
   const a=((1-r)**3)/(1+4*r)*factor;
   for(let c=0,p=3*(yy*W+xx);c<3;c++){
    const z=ground[p+c];
    ground[p+c]=byte(z+warm[c]*a*(1-z/260));
   }
  }
 }
}
// The closed door runs along one continuous bevel. Bed both ends into the
// same dark shelf, following its projected threshold under the stone returns.
function sill({x,y,w,flip}){
 for(let i=-Math.floor(w/2);i<=Math.floor(w/2);i++){
  const along=flip?-i:i, yy=y-.65*along;
  const r=along/w;
  const depth=35+Math.max(0,Math.abs(r)-.30)*230;
  for(let j=-Math.floor(depth);j<14;j++){
   const k=index(x+i,yy+j);
   if(D[k]/16>48)continue;
   const blend=smooth((w*.5-Math.abs(i))/26)*smooth((j+depth)/16);
   const c=stepUV(25+(along+w/2)*3.4,249+((j+120)*2)%210);
   const l=j<0?.68:j<8?.55:.44;
   matte(k,trim[c]*l,trim[c+1]*l,trim[c+2]*l,blend*smooth((14-j)/7));
  }
 }
}
// Contact shade on the two visible lower courses of a stone casket.
function contact(z,x,y){
 for(let i=2;i<z.w-2;i++){
  let j=z.h-1;
  while(j>0 && z.data[4*(j*z.w+i)+3]<172)j--;
  if(j<z.h*.36)continue;
  const fade=smooth(Math.min(i,z.w-i)/22);
  for(let v=-1;v<28;v++){
   const k=index(x+i,y+j+v);
   matte(k,4,16,22,fade*(.34*Math.exp(-Math.max(0,v)*.21)+.29*smooth((27-v)/29)));
  }
 }
}
async function bake(){
 for(const {n,x,y,w,flip,alpha,light,clip} of decals){
  const z=await sprite(n,w,flip);
  stamp(z,x-z.w/2,y-z.h/2,alpha,clip,light)
 }
 art.sort((a,b)=>a.y-b.y);
 depth.sort((a,b)=>a.y-b.y);
 for(const p of [...art,...depth])illumination(p);
 for(const {n,x,y,w,h,foot,shadow,pivot,clip} of [...art,...depth]){
  const l=snaps(foot*w*1.74,8),z=await sprite('shadow',l,false,snaps(l*.44,4));
  stamp(z,x-z.w*.49,y-z.h*.53,shadow*1.42,clip,1)
 }
 for(const {n,x,y,w,h,flip,alpha,light,pivot,clip} of art){
  const z=await sprite(n,w,flip);
  if(['dragon','tiger','turtle','bird'].includes(n))contact(z,Math.round(x-w*.5),Math.round(y-h*pivot));
  stamp(z,x-w*.5,y-h*pivot,alpha,clip,light)
 }
 for(const p of depth)if(p.n==='gate')sill(p);
 for(const {n,x,y,w,h,flip,pivot} of depth){
  if(!assets[n]){
   const raw=sprites[n],width=Math.min(raw.w,510),height=Math.round(width*raw.h/raw.w);
   await image(raw.data,raw.w,raw.h,4).resize(width,height,{fit:'fill'}).png().toFile(texture(n));
   assets[n]={texture:textureId(n),width,height,sha256:sha(texture(n))}
  }
  assert(near(x,y)>0&&x>=w*.5&&x<W-w*.5&&y>=h*pivot&&y<H-h*(1-pivot),n+' '+[x,y]);
  props.push({assetId:n,x,y,scale:1,pivot:[.5,pivot],rotation:0,layer:'rear',depth:Math.floor(y-w*.325),width:w,height:h,flipX:flip})
 }
 // Fade only distant stone and the outermost camera margin into the same blue as the scene clear color.
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
  if(zone[k])continue;
  const fog=.63*smooth((-D[k]/16-186)/636),margin=smooth((116-Math.min(x,W-1-x,y,H-1-y))/115);
  const a=1-(1-fog)*(1-margin);if(a===0)continue;
  for(let c=0;c<3;c++)ground[3*k+c]=byte(ground[3*k+c]*(1-a)+background[c]*a);
 }
 layout.details=decals.length+art.length;layout.depthProps=props.length;layout.removedFixtures=prior.depth.length-depth.length;layout.removedBowls=prior.art.length-art.length;layout.crypts=tombs.slice(1);layout.anchorWalkOverlap=0;
 console.log({guardians:layout.crypts.length,details:layout.details,props:props.length,assets:Object.keys(assets).length});
 save(path.join(work,'placement.json'),{art,decals,depth});
}

function uuidFor(name){
 const v=crypto.createHash('sha1').update('boss-home:'+id+':'+name).digest();
 v[6]=v[6]&15|80;v[8]=v[8]&63|128;
 return v.subarray(0,16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');
}

function meta(name,w,h,alpha){
 const src=JSON.parse(fs.readFileSync(path.join(R,s.floorChunks[0].texture+'.png.meta'))),uid=uuidFor(name);
 const obj=JSON.parse(JSON.stringify(src).replaceAll(src.uuid,uid));
 for(const a of Object.values(obj.subMetas))a.displayName=name;
 obj.userData.hasAlpha=alpha;obj.userData.fixAlphaTransparencyArtifacts=alpha;
 const u=obj.subMetas.f9941.userData;
 Object.assign(u,{width:w,rawWidth:w,height:h,rawHeight:h,trimType:'none'});
 Object.assign(u.vertices,{rawPosition:[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],uv:[0,h,w,h,0,0,w,0],minPos:[-w/2,-h/2,0],maxPos:[w/2,h/2,0]});
 save(texture(name)+'.meta',obj);
}
async function finish(){
 const chunks=[];
 for(let y=0,row=0;y<H;y+=800,row++)for(let x=0,col=0;x<W;x+=800,col++){
  const name='ground-'+String(col).padStart(2,'0')+'-'+String(row).padStart(2,'0');
  const width=Math.min(W-x,800),height=Math.min(H-y,800);
  await image(ground,W,H).extract({left:x,top:y,width,height}).png({compressionLevel:5}).toFile(texture(name));
  chunks.push({x,y,texture:textureId(name),width,height,sha256:sha(texture(name))});
  meta(name,width,height,false)
 }
 for(const [k,a] of Object.entries(assets))meta(k,a.width,a.height,true);
 const root=JSON.parse(fs.readFileSync(path.join(R,'maps',old.revision+'.meta')));
 root.uuid=uuidFor('.');save(tile+'.meta',root);
 const scene={...s,background,assets,props,sourceMapId:id,registrySha256:layout.visualContourSha256,floorChunks:chunks};
 const candidate={...old,id:'bossHomeTomb',name:'BOSS之家·四象古墓',scene,revision:id};

 const passable=require(path.join(work,'passable.json'));
 candidate.collisionGrid={...old.collisionGrid,passable};
 const text=JSON.stringify(candidate,null,2)+'\n';
 assert.deepEqual(JSON.parse(text),candidate);
 fs.writeFileSync(path.join(out,'candidate/boss-home-tomb.json'),text);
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
 for(const [name,x,y] of [['center',3360,2240],['bend',2050,1665],['north',3630,405],['terrace',3960,1398],['east',5210,2500],['corner',964,517],['vault',3360,1350],['west',2050,2200],['gate',5748,500],['junction',2040,1360]]){
  await sharp(full).extract({left:x-440,top:y-390,width:880,height:780}).png().toFile(path.join(work,name+'.png'));
 }
 // Verify that every runtime chunk exactly reconstructs the same, single world-space raster.
 const assembled=Buffer.alloc(W*H*3,Buffer.from(s.background));
 for(const {x,y,width:w,height:h,texture:t} of chunks){
  const buf=await rgb(sharp(texture(path.basename(t))));
  for(let r=0;r<h;r++)buf.copy(assembled,3*((y+r)*W+x),3*r*w,3*(r+1)*w);
 }
 assert(assembled.equals(ground),'Incorrect chunk extent or gap at a join');

 const portable=p=>path.relative(O,p).replaceAll('\\','/');
 const sources=Object.keys(packs).concat(['jade-floor','terraces']).map(k=>({name:k,art_source:'existing',route:'existing',originalRoute:'image_gen',model:null,estimateUsd:null,sha256:sha(original(k)),image:portable(original(k)),request:portable(original(k)).replace('.png','.json')}));
 sources.push({image:occlusion+'.png',art_source:'existing',sha256:sha(path.join(R,occlusion+'.png'))});
 const textures=[...chunks,...Object.values(assets)].map(q=>({...q,art_source:'existing',bytes:fs.statSync(texture(path.basename(q.texture))).size}));
 const receipt={revision:id,sourceMap:old.revision,confirmed:sha(path.join(O,'before/confirmed.png')),originalJson:sha(path.join(O,'before/boss-home-tomb.json')),sources,stampRegions,geometry:layout,groundPixelsVerified:W*H,bytes:textures.reduce((a,t)=>a+t.bytes,0),textures,mini:sha(path.join(out,'candidate/minimap.png')),map:sha(path.join(out,'candidate/boss-home-tomb.json'))};
 save(path.join(O,'art-register.json'),receipt);
 console.log(JSON.stringify({bytes:receipt.bytes,textures:textures.length,revision:id}))
}

(async()=>{await atlas();await floor();await bake();await finish()})().catch(e=>{console.error(e);process.exitCode=1})

