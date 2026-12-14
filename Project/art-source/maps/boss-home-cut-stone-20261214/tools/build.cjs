const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const sharp=require('sharp');
const O=path.resolve(__dirname,'..'), id=path.basename(O);
const P=path.resolve(O,'../../..'), R=path.join(P,'assets/resources'), out=path.resolve(P,'../outputs',id), work=path.join(out,'work');
const old=require('../before/boss-home-tomb.json'), layout=require('../layout.json'), s=old.scene, W=s.sourceWidth,H=s.sourceHeight;
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj,null,2)+'\n');
const previous=path.resolve(O,'../boss-home-four-crypts-20261213');
const original=k=>path.resolve(['angled-gate','corner-kit'].includes(k)?O:previous,'originals',k+'.png');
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
const near=(x,y)=>guard[index(x,y)],randomInt=n=>Math.floor(rnd()*n);
let seed=4782569;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+(b-a)*rnd(), pick=a=>a[randomInt(a.length)];
const stampRegions={},sprites={},cache=new Map();
const packs={
 'angled-gate':[['gate'],[[0,1536]],[0,1024]],
 'corner-kit':[['pier','torch','beacon','guardian'],Array(2).fill([0,627,1254]),[0,620,1254]],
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
  if(!guard[k]){assert(d>42);verified++}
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
   const grade=.49+.37*smooth((335-level)/5)-.2*smooth((359-level)/20)*(1-smooth((330-level)/15));
   set(k,(slate[t]*.53+noise)*grade*a,(slate[t+1]*.95+noise)*grade*a,(slate[t+2]*1.01+noise)*grade*a);
   // Stepped rectangular stone dais. The lower tier is visible around the recessed vault.
   if(level<336&&level>299){
    const lip=level<318?318:336,off=lip-level;
    const top=off>7&&off<18,b=stepUV((x*3.65)%2170,top?2+off*2.6:301+off*2.9);
    const f=(lip===336?.57:.78)*a;
    set(k,trim[b]*.74*f,trim[b+1]*f,trim[b+2]*1.05*f)
   }
  }else{
   const a=.64+.19*smooth((-d-8)/88)+.06*Math.sin(.006*y)+.055*Math.cos(.006*x);
   set(k,trim[stone]*.8*a,trim[stone+1]*1.02*a,trim[stone+2]*1.08*a);
  }
 }
 assert.equal(verified,layout.sourceWalkPixels);
 layout.groundPixels=verified;layout.ledgeOverWalkPixels=0;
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


const features=[],art=[],decals=[],depth=[];
const snaps=(n,s=3)=>Math.max(s,Math.round(n/s)*s);
const signs=['gate'];
function add(n,x,y,w,opts={}){
 const {flip=rnd()<.5,sort=false,alpha=1,light=1,pivot=.9,shadow=.77,foot=.96,clip=0}=opts;
 x=Math.round(x);y=Math.round(y);w=snaps(w);
 const h=Math.round(w*sprites[n].h/sprites[n].w),rec={n,x,y,w,h,flip,sort,alpha,light,pivot,shadow,foot,clip};
 (sort?depth:art).push(rec);
 return rec
}
function detail(n,x,y,w,alpha=1,light=1,clip=1){
 decals.push({n,x,y,w:snaps(w,2),flip:rnd()<.5,alpha,light,clip})
}

// Place only on a constructed section, with all anchors on the blocked side.
function fixture(n,x,y,w,flip=false,opts={}){
 const p=add(n,x,y,w,{sort:true,flip,pivot:.86,shadow:1.27,foot:.95,...opts});
 assert(near(p.x,p.y)>0 && p.y>p.h*p.pivot,n+' '+x+','+y);
 features.push(p);
 return p;
}
function ceremony(){
 // Two entrance recesses on the *outer* diagonal of the two northern arms.
 for(const dir of [-1,1]){
  const x=3360+dir*2390, y=421.35+.65*(2390-2161)+33;
  fixture('gate',x,y,438,dir===1,{pivot:layout.gate.pivot,shadow:.67,foot:.52});
 }
}
function reliquaries(){
 for(let i=1;i<tombs.length;i++){
  const {x,y,n}=tombs[i];
  // A lower square plinth with one casket and four illuminated corners.
  const p=add(n,x,y+126,501,{flip:i===3||i===4,pivot:.79,shadow:1.62,light:.89,foot:1.42});
  p.y=Math.round(y+6+(p.pivot-.5)*p.h);
  for(const [dx,dy,w] of [[-355,71,85],[355,71,85],[-103,246,75],[103,246,75]]){
   add('spirit',x+dx,y+dy,w,{shadow:1.07,foot:1.1});
  }
  for(const side of [-1,1]){
   for(let j=0;j<5;j++)detail(pick(['chips','chips','coins']),x+side*range(245,458),y+range(-44,118),range(12,34),.5,.75,3);
  }
 }
}
function rims(){
 // Repeating bays on opposite sides; the axial end faces of the crypts carry the lights.
 for(const {x,y} of tombs.slice(1)){
  fixture('beacon',x-607,y,60);
  fixture('beacon',x+607,y,60,true);
  fixture('torch',x,y+402,68);
  fixture('pier',x,y-398,55);
 }
 for(const side of [-1,1]){
  for(const north of [-1,1]){
   const position=(x,y)=>[3360+side*x,2240+north*y];
   // Set back from the lip, where the two runs turn into a flat cap.
   for(const [x,y,w,n] of [[1364,1240,64,'beacon'],[2077,1798,61,'pier'],[2047,1051,62,'pier'],[2572,469,61,'torch'],[681,1701,57,'pier'],[2645,1435,60,'beacon']]){
    fixture(n,...position(x,y),w,side===1);
   }
  }
  fixture('torch',3360+side*3274,2240,64,side===1);
  fixture('torch',3360+side*291,2240-2011,94,side===1);
  fixture('torch',3360+side*291,2240+2011,56,side===1);
 }
}
function cavern(){
 // The returns of the seal gates nest in the enclosing cliff.
 for(const p of features.filter(f=>f.n==='gate')){
  const dir=p.flip?1:-1;
  for(const [u,v,n,size] of [[-195,-202,'block',286],[14,-152,'crag',345],[176,-60,'block',356],[243,83,'stones',227]]){
   add(n,p.x+dir*u,p.y+v,size,{clip:2,light:.72,shadow:1.4,flip:p.flip,pivot:.87});
  }
 }
 // The cave is rock only. Use varying, layered outcrops and leave clear space for the door returns.
 for(let y=0;y<H+293;y+=173)for(let x=-150;x<W+273;x+=223){
  const xx=x+range(-76,76),yy=y+range(-58,58),k=index(xx,yy);
  if(zone[k]||D[k]/16>-112||rnd()<.12)continue;
  const n=pick(['crag','crag','block','block','block','spire','stones','spire']);
  const w=snaps(range(235,419),12);
  add(n,xx,yy,w,{light:range(.41,.66),clip:2,shadow:1.45,pivot:.91});
 }
 for(const s of [-1,1])for(const t of [-1,1]){
  for(const [u,v,size] of [[1147,1577,116],[2154,794,128],[2645,1115,87],[411,2119,92],[2741,1614,103]]){
   let x=3360+s*u,y=2240+t*v;
   if(D[index(x,y)]>-135*16)continue;
   add('block',x-s*26,y-21,size*2.4,{light:.67,clip:2,pivot:.86});
   add('crystal',x,y,size,{flip:s<0,clip:2,pivot:.87,light:.81});
  }
 }
}
function details(){
 // Chips of stone and tiny residues around the edges, leave the room centers open.
 for(let j=0;j<846;j++){
  const x=randomInt(W),y=randomInt(H),k=index(x,y),d=D[k]/16;
  if(d<61||roads[k]<380||d>241&&rnd()>.14)continue;
  const n=d>152?'chips':pick(['chips','chips','chips','chips','clay','paper','coins']);
  const size=n==='chips'?range(19,49):range(24,46);
  detail(n,x,y,size,range(.45,.72),1,1);
  if(rnd()<.46)detail('chips',x+range(-34,34),y+range(-26,27),range(15,26),.71,.93,1)
 }
 for(const f of features){
  for(let j=0;j<2;j++){
   const x=f.x+range(-61,61),y=f.y+range(-56,65),k=index(x,y);
   if(D[k]/16>64&&Math.hypot(x-f.x,y-f.y)>f.w*.81)detail(pick(['coins','chips','chips','chips']),x,y,range(19,35),.74,.96)
  }
 }
}


function illumination(o,flamePass=false){
 const {n,x,y,w,h,pivot}=o;
 const type=({flame:'gold',lantern:'gold',wax:'wax',crystal:'crystal',spirit:'jade',gate:'door',torch:'gold',beacon:'gold'})[n];
 if(!type)return;
 const heat=type==='jade'||type==='crystal';
 const midY=y-h*(pivot-(n==='beacon'?.34:n==='lantern'?.47:n==='flame'||n==='torch'||n==='spirit'?.27:n==='wax'?.34:.67));
 const size=type==='door'?w*.77:type==='crystal'?w*1.22:type==='wax'?w*2.2:w*2.33;
 const amount=flamePass?1:({jade:1.04,gold:1.05,crystal:.72,door:.34,wax:.67})[type];
 if(flamePass&&(type==='door'||type==='crystal'))return;
 const radius=flamePass?w*(type==='wax'?.62:.76):size;
 const y0=flamePass?midY:y;
 const ry=flamePass?radius:radius*.72;
 const warm=heat?[14,117,129]:[157,85,16];
 for(let yy=Math.max(0,Math.floor(y0-ry));yy<=Math.min(H-1,y0+ry);yy++){
  const q=(yy-y0)/ry;
  for(let xx=Math.max(0,x-Math.floor(radius));xx<Math.min(W,x+radius);xx++){
   const u=(xx-x)/radius,r=u*u+q*q;if(r>=1)continue;
   const k=yy*W+xx,p=3*k;
   const a=((1-r)**3)/(1+4*r)*amount*(!flamePass&&n==='beacon'?.48:1);
   for(let c=0;c<3;c++){
    const v=ground[p+c];
    ground[p+c]=byte(v+warm[c]*a*(1-v/260)*(flamePass?.83:1))
   }
  }
 }
}

// A projecting stone corbel supports the base of each lamp. Front faces return
// into the masonry below. The cap stops on the unwalkable side of the footprint.
function support({x,y,w,n}){
 if(n==='gate')return;
 const r=Math.round(w*.57),q=r*.59;
 for(let du=-r;du<=r;du++){
  const hh=(1-Math.abs(du)/r)*q;
  const front=y+hh,back=y-hh;
  // Only a shallow return is visible above the uninterrupted wall face.
  for(let yy=Math.floor(back);yy<=Math.ceil(front+13)&&yy<H;yy++){
   const k=index(x+du,yy);
   const dy=yy-front;
   if(!guard[k]||yy<back)continue;
   if(dy<=0){
    const z=stepUV(55+(du+r)*1.79,15+Math.max(0,yy-back)*.99);
    const strength=(dy>-1.75?.99:yy-back<1.5?.83:.72);
    set(k,trim[z]*strength,trim[z+1]*strength,trim[z+2]*strength);
    continue;
   }
   if(dy>7){matte(k,10,21,26,.5*smooth((13-dy)/6));continue}
   const v=186+dy*7;
   const l=(du<0?.94:.76)*(dy<5?.7:.47);
   const c=stepUV(52+Math.abs(du)*2.98,v);
   set(k,trim[c]*l*.83,trim[c+1]*l,trim[c+2]*l*1.05)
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
   if(!guard[k])continue;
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
 for(const p of depth)support(p);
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
  if(['spirit','beacon','torch','pier'].includes(n))stamp(z,x-z.w*.49,y-z.h*.48,1.47,clip,1)
 }
 for(const {n,x,y,w,h,flip,alpha,light,pivot,clip} of art){
  const z=await sprite(n,w,flip);
  if(['dragon','tiger','turtle','bird'].includes(n))contact(z,Math.round(x-w*.5),Math.round(y-h*pivot));
  stamp(z,x-w*.5,y-h*pivot,alpha,clip,light)
 }
 for(const p of depth)if(p.n==='gate')sill(p);
 for(const p of [...art,...depth])illumination(p,true);
 for(const {n,x,y,w,h,flip,pivot} of depth){
  if(!assets[n]){
   const raw=sprites[n],width=Math.min(raw.w,signs.includes(n)?510:187),height=Math.round(width*raw.h/raw.w);
   await image(raw.data,raw.w,raw.h,4).resize(width,height,{fit:'fill'}).png().toFile(texture(n));
   assets[n]={texture:textureId(n),width,height,sha256:sha(texture(n))}
  }
  assert(near(x,y)>0&&x>=w*.5&&x<W-w*.5&&y>=h*pivot&&y<H-h*(1-pivot),n+' '+[x,y]);
  props.push({assetId:n,x,y,scale:1,pivot:[.5,pivot],rotation:0,layer:'objects',depth:y,width:w,height:h,flipX:flip})
 }
 // Fade only distant stone and the outermost camera margin into the same blue as the scene clear color.
 for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
  if(zone[k])continue;
  const fog=.63*smooth((-D[k]/16-186)/636),margin=smooth((116-Math.min(x,W-1-x,y,H-1-y))/115);
  const a=1-(1-fog)*(1-margin);if(a===0)continue;
  for(let c=0;c<3;c++)ground[3*k+c]=byte(ground[3*k+c]*(1-a)+background[c]*a);
 }
 layout.details=decals.length+art.length;layout.depthProps=props.length;layout.edgeProps=features.length;layout.crypts=tombs.slice(1);layout.anchorWalkOverlap=0;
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
 const scene={...s,background,assets,props,sourceMapId:id,floorChunks:chunks};
 const candidate={...old,id:'bossHomeTomb',name:'BOSS之家·四象古墓',scene,revision:id};
 let text=fs.readFileSync(path.join(O,'before/boss-home-tomb.json'),'utf8');
 const eol=text.includes('\r\n')?'\r\n':'\n';
 const a=text.indexOf('"scene": ')+9,z=text.indexOf(eol+'  "corpseKingSpawns":');
 assert(a>0&&z>a);
 text=(text.slice(0,a)+JSON.stringify(scene,null,2).replaceAll('\n',eol+'  ')+','+text.slice(z)).replace('"'+old.revision+'"','"'+id+'"');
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
 const sources=Object.keys(packs).concat(['jade-floor','terraces']).map(k=>({name:k,art_source:'host_image',route:'image_gen',model:null,estimateUsd:null,sha256:sha(original(k)),image:portable(original(k)),request:portable(original(k)).replace('.png','.json')}));
 sources.push({image:occlusion+'.png',art_source:'existing',sha256:sha(path.join(R,occlusion+'.png'))});
 const textures=[...chunks,...Object.values(assets)].map(q=>({...q,art_source:'host_image',bytes:fs.statSync(texture(path.basename(q.texture))).size}));
 const receipt={revision:id,sourceMap:old.revision,confirmed:sha(path.join(O,'before/confirmed.png')),originalJson:sha(path.join(O,'before/boss-home-tomb.json')),sources,stampRegions,geometry:layout,groundPixelsVerified:W*H,bytes:textures.reduce((a,t)=>a+t.bytes,0),textures,mini:sha(path.join(out,'candidate/minimap.png')),map:sha(path.join(out,'candidate/boss-home-tomb.json'))};
 save(path.join(O,'art-register.json'),receipt);
 console.log(JSON.stringify({bytes:receipt.bytes,textures:textures.length,revision:id}))
}

(async()=>{await atlas();await floor();ceremony();reliquaries();rims();cavern();details();await bake();await finish()})().catch(e=>{console.error(e);process.exitCode=1})

