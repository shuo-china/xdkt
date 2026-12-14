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

const D=blob('dist.i16',Int16Array),guard=blob('guard.u8',Uint8Array),zone=blob('zones.u8',Uint8Array);
const safe=blob('safe.u16',Uint16Array),track=blob('track.u8',Uint8Array),campHub=blob('campHub.u8',Uint8Array);
const roads=blob('trails.u16',Uint16Array),hubs=blob('hubs.u16',Uint16Array),rings=require(path.join(work,'rings.json'));
const ground=Buffer.alloc(W*H*3),background=[24,47,37];
const tile=path.join(out,'candidate',id);
fs.mkdirSync(tile,{recursive:true});
const texture=name=>path.join(tile,name+'.png'),textureId=name=>'maps/'+id+'/'+name;
const props=[],assets={},bank=new Float32Array(W*H);
const occlusion='maps/zuma-open-sanctuary-installed-20261113/contact-shadow';
const index=(x,y)=>clamp(Math.round(y),0,H-1)*W+clamp(Math.round(x),0,W-1);
const near=(x,y)=>guard[index(x,y)],randomInt=n=>Math.floor(rnd()*n);
let seed=4782569;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+(b-a)*rnd(), pick=a=>a[randomInt(a.length)];
const stampRegions={},sprites={},cache=new Map();
const packs={
 canopy:[['oak','grove','linden','pine','elder','birch'],[[0,386,793,1199],[0,337,849,1199]],[15,586,1240]],
 hunters:[['camp','tower','eagle','sign','campfire','standard'],[[10,579,1024,1530],[10,512,1024,1530]],[0,515,1024]],
 wetland:[['lotus','goldLily','pads','reeds','bulrush','sedge','shoal','boulder','driftwood'],Array(3).fill([0,512,1024,1536]),[0,338,683,1024]],
 understory:[['grass','daisy','marigold','lavender','mushroom','fern','berry','shrub','pebbles','rocks','stump','log'],Array(3).fill([0,353,716,1072,1448]),[0,367,717,1086]]
};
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
   const a=await rgba(sharp(original(k)).extract(roi));
   for(let p=3;p<a.data.length;p+=4)if(a.data[p]<8)a.data[p]=0;
   sprites[name]=a;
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
  if(clip)a*=smooth((bank[p]+6)/12);
  if(a<=0)continue;
  for(let c=0;c<3;c++)ground[j+c]=byte(ground[j+c]*(1-a)+data[i+c]*a*light)
 }
}

const wav=(a,l)=>(l-1-Math.abs((a|0)%(l*2-2)-(l-1)));
const waterIndex=(x,y)=>3*(wav(y,401)*1236+wav(x,1236));
// UV projection of the original three material swatches across the whole field before chunking.
// Use low-frequency values from the grass, dirt & pond paint itself to break up path margins.
async function floor(){
 const band=t=>rgb(sharp(original('biomes')).extract({left:9,top:t,width:1236,height:401}));
 const [grass,dirt,water]=await Promise.all([band(8),band(426),band(844)]);
 const small=await rgb(sharp(original('biomes')).extract({left:9,top:8,width:1236,height:401}).blur(5.6));
 let verified=0,wetPixels=0;
 for(let y=0,k=0;y<H;y++){
  const tx=18*Math.sin(.019*y)+51*Math.cos(.003*y),tx2=55*Math.cos(.0083*y);
  for(let x=0;x<W;x++,k++){
   const d=D[k]/16,r=roads[k]/8,h=hubs[k]/8,forest=zone[k]===0;
   const ga=waterIndex(x*1.121+tx+300,y*1.06+23*Math.cos(x*.011)+486);
   const gw=waterIndex(200+x*.63+tx2,450+y*.63+x*.063);
   const gb=waterIndex(1600+x*1.45-y*.21,530+y*1.49+x*.43);
   const dt=waterIndex(x*1.62+tx+105,120+y*1.55+Math.sin(x*.017)*9);
   const wt=waterIndex(x*1.31+tx2*.19+169,y*1.55+5*Math.cos(.01*x)+63);
   const fine=clamp(dirt[gb]-184,-10,11),tuft=grass[ga+1]-100;
   const wind=clamp((small[gw+1]-100)*.19,-1,1);
   const sun=(Math.sin(x*.006+y*.003)+Math.sin(y*.009-x*.0012)+.5*Math.cos(x*.022-y*.02))*.33;
   const shift=clamp(fine*.44+wind*4+(tuft-1)*.45,-7,7);
   const bankUndulation=Math.sin(y*.037+x*.021)*4.2+Math.cos(y*.022-x*.042)*3.5;
   const b=Math.max(15-safe[k]/8,d-40+clamp(wind*5+shift*.35+bankUndulation,-12,12));
   bank[k]=forest?d-48:b;
   if(!guard[k]){assert(forest||b>0);verified++}
   const wood=forest?smooth((d+120)/305):smooth(b/105);
   const glow=9*sun+5*wind+.6*fine+4*smooth((180-r)/176);
   const shade=forest?.68+.32*wood:.89+.11*wood;
   const grade=shade*(.94+.055*Math.sin(.0039*x-.0023*y));
   let cr=(grass[ga]*1.32+glow)*grade,cg=(grass[ga+1]*1.235+glow)*grade,cb=(grass[ga+2]*1.54+glow*.51)*grade;
   if(r<160||h<220||track[k]<122){
    const worn=smooth((139-h+wind*14)/115);
    const edge=r-(29+7*sun+4*Math.cos(.021*x+.016*y)+shift*1.45+11*worn);
    const shoulder=smooth((23-edge)/32),center=smooth((5-edge)/10);
    const dirtiness=.5*smooth((143-h+8*shift)/101);
    let trail=(.37*shoulder+.58*center)*(1-.12*worn);
    trail+=dirtiness*(1-trail);
    const fade=smooth((181-campHub[k])/176);
    const tread=smooth((64-track[k]+shift*3.7+sun*17)/54);
    trail=trail*(1-.71*fade)+fade*.39+(1-trail)*tread*(.28+.12*sun+.08*wind);
    const light=(4*sun+5*wind-4*shoulder+6*center);
    cr+=(dirt[dt]*1.02+light-cr)*trail;cg+=(dirt[dt+1]*1.06+light-cg)*trail;cb+=(dirt[dt+2]*1.1+light-cb)*trail
   }
   if(!forest&&b<30){
    const shallows=smooth((b+152+wind*28)/136),deep=smooth((-b-23)/164);
    const foam=smooth((b+13+shift*.33)/7)*smooth((1-b)/3);
    const soft=smooth((2-b)/5);
    const reflected=water[wt+1]-110;
    const ripples=water[waterIndex(500+x*.56+tx2*.35,y*.87+215)+1]-110;
    const l=reflected*1.29+ripples*.6+wind*2.5+sun*4;
    const edgeShadow=smooth((b+5)/7)*smooth((15-b)/14);
    const shine=(.85+.14*wind)*foam;
    cr=cr*(1-.31*edgeShadow)*(1-soft)+soft*(water[wt]*.92+11*shallows+l*.58+66*shine);
    cg=cg*(1-.26*edgeShadow)*(1-soft)+soft*(109+30*shallows-13*deep+l+47*shine);
    cb=cb*(1-.13*edgeShadow)*(1-soft)+soft*(131+8*shallows-14*deep+l+34*shine);
    if(b<0)wetPixels++;
   }
   let p=k*3;ground[p]=byte(cr);ground[p+1]=byte(cg);ground[p+2]=byte(cb)
  }
 }
 assert.equal(verified,layout.sourceWalkPixels);
 layout.waterOverWalkPixels=0;layout.waterPixels=wetPixels;
 console.log({verified,wetPixels})
}


const features=[],art=[],decals=[],depth=[];
const snaps=(n,s=3)=>Math.max(s,Math.round(n/s)*s);
const rim=(i,pos,offset=0)=>{
 const a=rings[i],l=a.length,j=((pos%l)+l)%l,[x,y]=a[j],before=a[(j+l-5)%l],after=a[(j+5)%l];
 let dx=after[1]-before[1],dy=before[0]-after[0],len=Math.hypot(dx,dy);
 dx/=len;dy/=len;
 if(D[index(x+dx*12,y+dy*12)]<D[index(x-dx*12,y-dy*12)]){dx*=-1;dy*=-1}
 return [x+dx*offset,y+dy*offset,dx,dy]
};
const signs=['sign','standard','eagle','camp','tower','campfire'];
function add(n,x,y,w,opts={}){
 const {flip=rnd()<.5,sort=false,alpha=1,light=1,pivot=.9,shadow=.62,foot=.96}=opts;
 x=Math.round(x);y=Math.round(y);w=snaps(w);
 const h=Math.round(w*sprites[n].h/sprites[n].w),rec={n,x,y,w,h,flip,sort,alpha,light,pivot,shadow,foot};
 (sort?depth:art).push(rec);
 return rec
}
function detail(n,x,y,w,alpha=1,light=1,clip=true){
 decals.push({n,x,y,w:snaps(w,2),flip:rnd()<.5,alpha,light,clip})
}
const freeOfLandmarks=(x,y,w)=>!features.some(a=>Math.abs(a.x-x)<a.w*.48+w*.51&&Math.abs(a.y-y)<a.h*.45+w*.42);
function landmark(n,wx,wy,w,margin=32,flip=false){
 let x=(84+wx)*40,y=(56-wy)*40;
 while(y>0&&near(x,y)<margin)y--;
 const p=add(n,x,y,w,{sort:true,flip,pivot:n==='camp'?.86:.91,foot:n==='camp'?1.16:.9,shadow:.82});
 assert(near(x,y)>0&&y>p.h*p.pivot,n+' '+x+','+y);
 features.push(p);
 return p
}
function camps(){
 // A different silhouette at each perimeter stop. Everything at the back edge of the clearing.
 landmark('camp',-54.3,36,219,57);
 landmark('campfire',-50.35,36,86,12,true);
 landmark('standard',-47.95,36,80,28);
 landmark('tower',5.6,43,146,31,true);
 landmark('standard',2.56,43,76,20);
 landmark('eagle',-6,43,132,32);
 landmark('eagle',49,36,175,54);
 landmark('camp',53.7,36,196,45,true);
 landmark('tower',-68.35,0,161,49);
 landmark('sign',-64.85,0,63,21,true);
 landmark('standard',62,0,92,18);
 landmark('camp',65.9,0,217,61);
 landmark('campfire',69.9,0,94,12);
 landmark('camp',-54,-34,212,47,true);
 landmark('standard',-50.4,-34,91,26);
 landmark('campfire',-47.4,-34,84,14);
 landmark('tower',54,-34,158,49,true);
 landmark('eagle',49.9,-34,127,31);
 // Lake tips at the south and central intersections have a narrow grassy shelf.
 landmark('standard',-.95,-43,80,9);
 landmark('sign',.65,0,67,8,true);
 landmark('sign',-33.8,22,65,19);
 landmark('sign',33.5,22,68,18,true);
 for(const a of features)for(let j=0;j<4;j++){
  const dx=pick([-1,1])*a.w*range(.34,.73);
  detail(pick(['grass','grass','daisy','pebbles','marigold']),a.x+dx,a.y+range(-3,43),range(21,44),.88)
 }
}
function meadow(){
 const occupied=new Set();
 // Open pockets of tiny blooms with occasional gravel at the edges of foot traffic.
 for(let i=0;i<2350;i++){
  const x=randomInt(W),y=randomInt(H),k=index(x,y);
  if(bank[k]<13||hubs[k]<430||roads[k]<330)continue;
  const tag=Math.floor(x/75)+','+Math.floor(y/48);
  if(occupied.has(tag))continue;
  occupied.add(tag);
  const options=['daisy','daisy','grass','grass','grass','pebbles','marigold',x>3550?'marigold':'lavender'];
  const n=pick(options),r=range(28,53),group=1+randomInt(4),slope=pick([-.55,.45]);
  for(let j=0;j<group;j++){
   const a=(j%2?-1:1)*j*r*range(.45,.92);
   const px=x+a,py=y+a*slope+range(-14,14),p=index(px,py);
   if(bank[p]<9||roads[p]<278)continue;
   const key=j===0||rnd()<.54?n:pick(['grass','daisy','grass',n]);
   detail(key,px,py,r*(j===0?1:range(.43,.79)),range(.65,.98),key==='grass'?1.12:1);
  }
 }
 for(let i=0;i<3550;i++){
  const x=randomInt(W),y=randomInt(H),k=index(x,y),r=roads[k]/8;
  if(r>85||r<17||bank[k]<12)continue;
  detail(r<29||rnd()<.34?'pebbles':pick(['grass','grass','daisy']),x,y,range(14,29),r<36?.48:.79,1.04)
 }
}
function lakes(){
 const lilypattern=[null,'lotus','goldLily','pads','lotus'];
 for(let i=1;i<5;i++){
  const length=rings[i].length;
  for(let j=randomInt(11);j<length;j+=randomInt(11)+6){
   const [x,y]=rim(i,j,range(45,68));
   if(!freeOfLandmarks(x,y,40))continue;
   detail(pick(['grass','grass','grass','daisy','lavender']),x,y,range(25,46),.86,1.08)
  }
  for(let j=randomInt(51);j<length;j+=randomInt(36)+23){
   const [x,y,dx,dy]=rim(i,j,41);
   if(!freeOfLandmarks(x,y,100))continue;
   const n=pick(['boulder','boulder','sedge','rocks','reeds','sedge','bulrush','driftwood','reeds']);
   const size=range(67,119)*(n==='driftwood'?1.22:n==='reeds'||n==='bulrush'?.81:1);
   add(n,x,y,size,{pivot:.84,shadow:.42});
   for(let m=1;m<4;m++){
    const [px,py]=rim(i,j+(m%2?-1:1)*m*randomInt(13),range(31,61));
    if(!freeOfLandmarks(px,py,54))continue;
    add(pick(['fern','bulrush','reeds','grass','sedge']),px,py,range(26,59),{shadow:.24,pivot:.84});
   }
   if(rnd()<.45)detail(pick(['pads','shoal']),x-dx*range(74,118),y-dy*range(74,118),range(46,88),.94,1,false)
  }
  for(let j=randomInt(62);j<length;j+=randomInt(83)+64){
   const [x,y]=rim(i,j,-range(34,212));
   const n=pick([lilypattern[i],lilypattern[i],'pads','pads','goldLily','lotus','shoal']);
   detail(n,x,y,range(65,118),1,1,false);
   if(rnd()<.68){
    const [xx,yy]=rim(i,j+pick([-20,18]),-range(36,128));
    detail('pads',xx,yy,range(38,65),.97,1,false)
   }
  }
 }
}


function forest(){
 // The far trees and their occlusion are baked. Reserve the front row and all camp pieces for the engine.
 const species=(x,y)=>{
   const northeast=x>4420&&y<1780, west=x<2900, southwest=west&&y>2640;
   return pick(northeast?['linden','linden','birch','grove','oak','birch','elder']:
    southwest?['pine','pine','grove','oak','elder','grove']:
    west?['grove','elder','oak','linden','grove','oak','birch']:
    ['oak','grove','linden','elder','grove','oak','pine','oak'])
 };
 let number=0;
 const tree=(x,y,w,close=false)=>{
  let n=species(x,y);
  if(n==='elder')w*=1.22;if(n==='pine'||n==='birch')w*=.83;
  const h=w*sprites[n].h/sprites[n].w;
  if(zone[index(x,y)]||near(x,y)<28||!freeOfLandmarks(x,y,w*.88))return;
  const dark=smooth((-D[index(x,y)]/16-37)/450);
  if(y>0&&y<H&&x>0&&x<W){
   const footprint=near(x,y-h*.72);
   if(footprint===0&&(near(x,y-h*.45)===0||near(x,y-h*.94)===0))return;
  }
  const sort=close&&x>w&&x<W-w&&y>h&&y<H-h*.18&&rnd()<.46;
  add(n,x,y,w,{pivot:.939,foot:.92,shadow:.8,sort,light:range(.87,1.03)*(1-.28*dark)});
  number++;
 };
 for(let y=-80,row=0;y<H+260;y+=74,row++)for(let x=-116+(row%2)*42;x<W+132;x+=99){
  const a=x+range(-39,39),b=y+range(-30,30),k=index(a,b);
  if(zone[k]||D[k]/16>-15)continue;
  tree(a,b,range(125,192))
 }
 for(let j=0;j<rings[0].length;j+=randomInt(17)+15){
  const [x,y,dx,dy]=rim(0,j,range(-41,28));
  const w=range(112,176);
  tree(x-dx*27,y-Math.min(0,dy)*w*.59,w,dy>-.3)
 }
 for(let j=0;j<rings[0].length;j+=randomInt(17)+8){
  const [x,y,dx,dy]=rim(0,j,range(17,51));
  if(near(x,y)<8||!freeOfLandmarks(x,y,100))continue;
  const key=pick(['shrub','shrub','berry','boulder','rocks','stump','shrub','log','shrub','shrub','berry','fern']);
  const w=range(63,111)*(key==='stump'?.71:key==='log'?1.16:1);
  const active=x>150&&x<W-150&&y>180&&y<H-50&&near(x,y)<46&&rnd()<.32;
  add(key,x,y,w,{pivot:.84,sort:active,foot:1.12,shadow:.75,light:range(.84,1.03)});
  for(let p=0;p<1+randomInt(4);p++){
   const [xx,yy]=rim(0,j+randomInt(25)-12,range(-7,64));
   if(!freeOfLandmarks(xx,yy,56)||near(xx,yy)<4)continue;
   add(pick(['fern','berry','shrub','mushroom','shrub','rocks','fern','grass']),xx,yy,range(36,74),{pivot:.79,shadow:.53,light:.95})
  }
  for(let p=0;p<2;p++)detail(pick(['grass','grass','daisy','mushroom','marigold']),x+dx*range(48,108),y+dy*range(47,90),range(21,44),.9)
 }
 layout.trees=number;
}
function borders(){
 for(const a of features){
  if(zone[index(a.x,a.y)])continue;
  for(const dir of [-1,1]){
   let x=a.x+a.w*dir*.51,y=a.y-42;
   if(near(x,y)<14)continue;
   add(pick(['shrub','boulder','berry','fern']),x,y,range(68,103),{shadow:.68});
   if(y>275&&signs.slice(1,5).includes(a.n)&&near(x,y-87)>110)
    add(pick(['grove','oak','elder']),x-dir*26,y-78,range(153,188),{shadow:.86,light:.83,pivot:.95});
  }
 }
 // Larger groups of blooms and low ferns bind the little silhouettes to the waterline.
 for(let i=1;i<5;i++){
  const length=rings[i].length;
  for(let j=randomInt(40);j<length;j+=randomInt(66)+72){
   const [x,y]=rim(i,j,56);
   if(!freeOfLandmarks(x,y,110))continue;
   const n=pick(['shrub','berry','fern','boulder','shrub']);
   add(n,x,y,range(79,115),{shadow:.68,pivot:.87});
   for(let p=-2;p<=2;p++){
    const [xx,yy]=rim(i,j+p*8,range(42,54));
    add(pick(['grass','fern','sedge','reeds','bulrush']),xx,yy,range(36,65),{shadow:.46,pivot:.81})
   }
   for(let p=0;p<9;p++){
    const [xx,yy]=rim(i,j+randomInt(46)-23,range(70,131));
    detail(pick(['grass','daisy','daisy','marigold']),xx,yy,range(19,52),.95,1.13)
   }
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
 for(const {n,x,y,w,h,foot,shadow,pivot} of [...art,...depth]){
  const l=snaps(foot*w*1.74,8),z=await sprite('shadow',l,false,snaps(l*.44,4));
  stamp(z,x-z.w*.49,y-z.h*.53,shadow*1.34,false,1)
 }
 for(const {n,x,y,w,h,flip,alpha,light,pivot} of art){
  const z=await sprite(n,w,flip);
  stamp(z,x-w*.5,y-h*pivot,alpha,false,light)
 }
 for(const {n,x,y,w,h,flip,pivot} of depth){
  if(!assets[n]){
   const raw=sprites[n],width=Math.min(raw.w,signs.includes(n)?336:244),height=Math.round(width*raw.h/raw.w);
   await image(raw.data,raw.w,raw.h,4).resize(width,height,{fit:'fill'}).png().toFile(texture(n));
   assets[n]={texture:textureId(n),width,height,sha256:sha(texture(n))}
  }
  assert(near(x,y)>0&&x>=w*.5&&x<W-w*.5&&y>=h*pivot&&y<H-h*(1-pivot),n+' '+[x,y]);
  props.push({assetId:n,x,y,scale:1,pivot:[.5,pivot],rotation:0,layer:'objects',depth:y,width:w,height:h,flipX:flip})
 }
 // Fade only deep woods and the outermost camera margin into the same green as the scene clear color.
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
  if(zone[k])continue;
  const fog=.63*smooth((-D[k]/16-186)/636),margin=smooth((116-Math.min(x,W-1-x,y,H-1-y))/115);
  const a=1-(1-fog)*(1-margin);if(a===0)continue;
  for(let c=0;c<3;c++)ground[3*k+c]=byte(ground[3*k+c]*(1-a)+background[c]*a);
 }
 layout.details=decals.length+art.length;layout.interactiveDepthProps=props.length;layout.campProps=features.length;layout.anchorWalkOverlap=0;
 console.log({trees:layout.trees,details:layout.details,props:props.length,assets:Object.keys(assets).length});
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
 const scene={...s,background,assets,props,sourceMapId:id,floorChunks:chunks};
 const candidate={...old,scene,revision:id};
 let text=fs.readFileSync(path.join(O,'before/boss-home.json'),'utf8');
 const eol=text.includes('\r\n')?'\r\n':'\n';
 const a=text.indexOf('"scene": ')+9,z=text.indexOf(eol+'  "corpseKingSpawns":');
 assert(a>0&&z>a);
 text=(text.slice(0,a)+JSON.stringify(scene,null,2).replaceAll('\n',eol+'  ')+','+text.slice(z)).replace('"'+old.revision+'"','"'+id+'"');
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
 for(const [name,x,y] of [['center',3360,2240],['bend',2050,1665],['north',3630,405],['lakeshore',4000,2040],['east',5210,2500],['corner',1180,675]]){
  await sharp(full).extract({left:x-440,top:y-390,width:880,height:780}).png().toFile(path.join(work,name+'.png'));
 }
 // Verify that every runtime chunk exactly reconstructs the same, single world-space raster.
 const assembled=Buffer.alloc(W*H*3,Buffer.from(s.background));
 for(const {x,y,width:w,height:h,texture:t} of chunks){
  const buf=await rgb(sharp(texture(path.basename(t))));
  for(let r=0;r<h;r++)buf.copy(assembled,3*((y+r)*W+x),3*r*w,3*(r+1)*w);
 }
 assert(assembled.equals(ground),'Incorrect chunk extent or gap at a join');

 const sources=['vision','biomes','canopy','hunters','understory','wetland'].map(k=>({name:k,art_source:'host_image',route:'image_gen',model:null,estimateUsd:null,sha256:sha(original(k)),image:'originals/'+k+'.png',request:'originals/'+k+'.json'}));
 sources.push({image:occlusion+'.png',art_source:'existing',sha256:sha(path.join(R,occlusion+'.png'))});
 const textures=[...chunks,...Object.values(assets)].map(q=>({...q,art_source:'host_image',bytes:fs.statSync(texture(path.basename(q.texture))).size}));
 const receipt={revision:id,sourceMap:old.revision,confirmed:sha(path.join(O,'before/confirmed.png')),originalJson:sha(path.join(O,'before/boss-home.json')),sources,stampRegions,geometry:layout,groundPixelsVerified:W*H,bytes:textures.reduce((a,t)=>a+t.bytes,0),textures,mini:sha(path.join(out,'candidate/minimap.png')),map:sha(path.join(out,'candidate/boss-home.json'))};
 save(path.join(O,'art-register.json'),receipt);
 console.log(JSON.stringify({bytes:receipt.bytes,textures:textures.length,revision:id}))
}

(async()=>{await atlas();await floor();camps();meadow();lakes();forest();borders();await bake();await finish()})().catch(e=>{console.error(e);process.exitCode=1})

