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
 'four-guardians':[['dragon','tiger','bird','turtle'],Array(2).fill([0,768,1536]),[0,505,1024]],
 'stone-gates':[['redDoor','stoneDoor','lion','pillar','minister','tablet'],Array(2).fill([0,532,1040,1536]),[0,470,1024]],
 'cliffs':[['crag','block','spire','wall','stump','stele','stones','crystal','roof'],Array(3).fill([0,405,837,1261]),[0,414,823,1247]],
 'eternal-lamps':[['flame','lantern','spirit','wax','jars','ding','bell','offering','chips','clay','coins','paper'],Array(3).fill([0,362,724,1086,1448]),[0,365,731,1086]],
 'jade-bi':[['bi'],[[0,1254]],[0,1254]]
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
   let a=await rgba(sharp(original(k)).extract(roi));
   // The broken column has an isolated capital. Only its grounded half is used as a ruin.
   if(name==='stump'){
    const y=585,up={...roi,top:y,height:b-y+1};
    stampRegions[name]={sheet:k,...up};a=await rgba(sharp(original(k)).extract(up))
   }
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
  if(clip===1)a*=smooth((D[p]/16-45)/13);else if(clip===2)a*=face[p]?0:smooth((-D[p]/16-4)/19);else if(clip===3)a*=face[p]?0:smooth((-D[p]/16-16)/17);
  if(a<=0)continue;
  for(let c=0;c<3;c++)ground[j+c]=byte(ground[j+c]*(1-a)+data[i+c]*a*light)
 }
}

const wav=(a,l)=>(l-1-Math.abs((a|0)%(l*2-2)-(l-1)));


const tombs=[null,{x:3356,y:1395,n:'turtle'},{x:2066,y:2230,n:'tiger'},{x:4628,y:2246,n:'dragon'},{x:3370,y:3075,n:'bird'}];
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
const lectern=(x,y,t)=>Math.abs(x-t.x)*.635+Math.abs(y-t.y-69);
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
   const shade=.72+.28*smooth((d-31)/105);
   const s=light+noise;
   const tile=mip(slate,u,v%830,860,830,0)+s,green=mip(slate,u,v%830,860,830,1)+s,blue=mip(slate,u,v%830,860,830,2)+s;
   const high=smooth((140-roads[k]/8)/135);
   set(k,(tile*.96+5*high)*shade,(green*1.005+5*high)*shade,(blue*1.036+3*high)*shade);
   // Faded paired strips of the artist's bronze inlay are flush with the crossing, including under the jade bi.
   const band=roads[k]/8;
   if(band<54){
    const dist=Math.abs(band-27);
    const alpha=.41*clamp(.89+.02*noise+.01*light,.44,1)*smooth((12-dist)/3.5);
    const su=x*1.74+101,sv=band-16;
    const m=.91*alpha;
    matte(k,mip(bandStrip,su,sv,761,22,0)*1.23+32,mip(bandStrip,su,sv,761,22,1)*1.24+33,mip(bandStrip,su,sv,761,22,2)*1.18+34,m);
   }
   if(d<42){
    const q=(d-8)/34;
    const m=stepUV((U[k]%812)*2171/812,238*q);
    const edge=(.95+.13*(D[k+1]-D[k-1])/32+.09*(D[k+W]-D[k-W])/32);
    const highlight=smooth((q-.52)*6)*smooth((1-q)*9);
    const a=clamp(Math.min(d-8,42-d));
    matte(k,mip(coping,U[k],36*q,812,37,0)*edge*1.18+10*highlight,mip(coping,U[k],36*q,812,37,1)*edge*1.17+8*highlight,mip(coping,U[k],36*q,812,37,2)*edge*1.08+7*highlight,a)
   }
  }else if(z){
   const a=.66+.34*smooth((-d-4)/142);
   const level=lectern(x,y,tombs[z]);
   const grade=.53+.37*smooth((327-level)/6)-.17*smooth((356-level)/32)*(1-smooth((322-level)/19));
   set(k,(slate[t]*.53+noise)*grade*a,(slate[t+1]*.95+noise)*grade*a,(slate[t+2]*1.01+noise)*grade*a);
   // Stepped rectangular stone dais. The lower tier is visible around the recessed vault.
   if(level<328&&level>246){
    const lip=level<271?270:level<298?297:327,off=lip-level;
    const top=off>5&&off<22,b=stepUV((x*3.65)%2170,top?2+off*2.6:301+off*2.9);
    const f=(lip===327?.62:lip===297?.77:.91)*a;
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
  const a=U[k-W]%812/812,depth=zone[k]?155:109;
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
 for(const [u,v,size,opacity] of [[0,0,399,.81],[-33,21.7,188,.55],[33,21.7,188,.55],[-33,-21.7,188,.55],[33,-21.7,188,.55]]){
   const b=await sprite('bi',size,false,Math.round(size*.68));
   stamp(b,3360+40*u-b.w/2,2240-40*v-b.h/2,opacity,1,.85)
 }
 console.log('Ground and ledges verified',verified);
}


const features=[],art=[],decals=[],depth=[];
const snaps=(n,s=3)=>Math.max(s,Math.round(n/s)*s);
const rim=(i,pos,offset=0)=>{
 const a=rings[i],l=a.length,j=((pos%l)+l)%l,[x,y]=a[j],before=a[(j+l-5)%l],after=a[(j+5)%l];
 let dx=after[1]-before[1],dy=before[0]-after[0],len=Math.hypot(dx,dy);
 dx/=len;dy/=len;
 if(D[index(x+dx*12,y+dy*12)]<D[index(x-dx*12,y-dy*12)]){dx*=-1;dy*=-1}
 let ax=x,ay=y;for(let r=0;r<3;r++){const step=offset-D[index(ax,ay)]/16;ax+=dx*step;ay+=dy*step}return [ax,ay,dx,dy]
};
const signs=['redDoor','stoneDoor','lion','minister','pillar','tablet'];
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
const freeOfLandmarks=(x,y,w)=>!features.some(a=>Math.abs(a.x-x)<a.w*.48+w*.51&&Math.abs(a.y-y)<a.h*.45+w*.42);

const raised=(x,y,w)=>x-w*.58>0&&x+w*.58<W&&y-w*2>0&&y+w*.2<H;
function mark(n,wx,wy,w,flip=false,offset=24,opts={}){
 let x=(84+wx)*40,y=(56-wy)*40;
 while(y>0&&D[index(x,y)]>offset*16)y--;
 const p=add(n,x,y,w,{sort:true,flip,pivot:n==='redDoor'||n==='stoneDoor'?.936:.881,foot:1.06,shadow:1.13,...opts});
 assert(near(x,y)>0&&y>p.h*p.pivot,n+' '+x+','+y);
 features.push(p);
 return p
}
function ceremony(){
 // The four red gates mark the outer corners. The east and west recesses have round jade seals.
 for(const [x,y,door,w,escort] of [[-52.25,36,'redDoor',344,'lantern'],[51.3,36,'redDoor',336,'lantern'],[-52,-34,'redDoor',330,'flame'],[51.6,-34,'redDoor',333,'flame'],[-66,.1,'stoneDoor',315,'flame'],[66,0,'stoneDoor',315,'flame']]){
  const gate=mark(door,x,y,w,x>0,6);
  for(const dir of [-1,1])add('block',gate.x+dir*w*.53,gate.y+58,169,{clip:2,flip:dir<0,light:.73,pivot:.8,shadow:1.3});
  for(const side of [-1,1]){
   mark(escort,x+side*(w/80+1.23),y,escort==='lantern'?94:81,side===1,31);
  }
 }
 mark('lion',-6.25,43,171,true);
 mark('lion',6.25,43,171,false);
 mark('flame',-2.94,43,85);
 mark('flame',2.94,43,85,true);
 mark('tablet',0,43,82,false,32);
 mark('minister',-34,22,117,true,20);
 mark('minister',34,22,117,false,20);
 mark('lantern',-31,22,78);mark('lantern',31,22,78,true);
 mark('pillar',-32.65,-22,104,true);
 mark('pillar',32.65,-22,104);
 mark('lantern',-1.91,0,82);mark('lantern',1.91,0,82,true);
 mark('lion',-1.9,-43,116,true);mark('lion',1.9,-43,116);
}
function reliquaries(){
 for(let i=1;i<tombs.length;i++){
  const {x,y,n}=tombs[i];
  // One large sculpted lid and four lamps in the lower chamber. Alternating diagonals face the nave.
  const p=add(n,x,y+156,i===1?537:558,{flip:i===3||i===4,pivot:.79,shadow:1.65,light:.84,foot:1.42});
  p.y=Math.round(y+35+(p.pivot-.5)*p.h);
  for(const [dx,dy,w] of [[-390,113,98],[390,113,98],[-125,287,81],[125,287,81]]){
   add('spirit',x+dx,y+dy,w,{shadow:.94,foot:1.22});
  }
  for(const dx of [-250,250]){
   add('stump',x+dx,y-157,111,{shadow:1,light:.66});
   add('wax',x+dx,y-211,36,{shadow:.29});
  }
  for(const side of [-1,1]){
   add('jars',x+side*518,y+range(34,51),range(57,85),{light:.74});
   add('offering',x+side*489,y+range(64,79),61,{light:.82});
   for(let j=0;j<10;j++){
    detail(pick(['chips','chips','clay','coins']),x+side*range(220,511),y+range(-65,143),range(14,45),.6,.81,3);
   }
  }
 }
}
function rims(){
 for(let i=0;i<rings.length;i++){
  const len=rings[i].length;
  // Pair lantern and offering groups, keeping the other side relatively quiet.
  const n=i?9:Math.round(len*5/457);
  for(let j=0;j<n;j++){
   let at=Math.round((j+(i?.29:.61))*len/n);
   const [x,y,dx,dy]=rim(i,at,25);
   const key=j%3===1?pick(['jars','offering','ding','wax','bell']):j%3===2?pick(['stump','tablet','jars','wax']):pick(['flame','lantern','lantern']);
   const w={stump:72,tablet:68,jars:65,offering:61,wax:40,flame:71,lantern:78,bell:94,ding:59}[key];
   if(!freeOfLandmarks(x,y,w+98)||near(x,y)<5)continue;
   const p=add(key,x,y,w,{sort:raised(x,y,w),flip:dx<0,pivot:.85,foot:1.12,shadow:.81});
   features.push(p);
   if(j%3===1||key==='tablet'){
    const [cx,cy]=rim(i,at+12,31);
    if(near(cx,cy)>0&&freeOfLandmarks(cx,cy,26))add('wax',cx,cy,30,{shadow:.75,pivot:.87})
   }
  }
 }
}
function cavern(){
 // Break up the far wall into dark recesses with the largest architectural ruins at the back.
 for(let y=51;y<H+250;y+=159)for(let x=-70;x<W+170;x+=213){
  const xx=x+range(-70,70),yy=y+range(-51,51),k=index(xx,yy);
  if(zone[k]||D[k]/16>-168||rnd()<.18)continue;
  const n=pick(['crag','crag','block','block','block','spire','spire','stones']);
  const w=snaps(range(182,352),12);
  add(n,xx,yy,w,{light:range(.47,.76),clip:2,shadow:1.39,pivot:.88});
 }
 const len=rings[0].length;
 for(let j=18;j<len;j+=randomInt(48)+20){
  const [x,y,dx,dy]=rim(0,j,-range(110,233));
  if(!freeOfLandmarks(x,y,170))continue;
  const n=pick(['wall','wall','wall','block','roof','stones','stump','crystal','stele','stones','block']);
  add(n,x,y,range(101,210),{flip:dx<0,shadow:1.24,clip:2,pivot:.79,light:n==='crystal'?.95:range(.62,.81)});
 }
 // Distinct silhouettes in the four triangular grottoes. Large guardians look towards the corridors.
 for(const [wx,wy,n,size,flip] of [[-29,40,'lion',281,false],[29,40,'lion',281,true],[-28,-36.7,'minister',158,false],[28,-36.7,'minister',158,true],[-59,22,'pillar',140,true],[59,22,'pillar',140,false],[-60,-24,'tablet',173,true],[60,-24,'tablet',173,false]]){
  const x=(84+wx)*40,y=(56-wy)*40;
  add(n,x,y,size,{flip,shadow:1.75,pivot:.88,clip:2,light:.64});
  add('crystal',x+size*.49,y+13,127,{clip:2,light:.85});
  add('wall',x-size*.6,y+42,212,{flip,clip:2,light:.71})
 }
}
function details(){
 // Chips of stone and tiny residues around the edges, leave the room centers open.
 for(let j=0;j<1310;j++){
  const x=randomInt(W),y=randomInt(H),k=index(x,y),d=D[k]/16;
  if(d<61||roads[k]<380||d>241&&rnd()>.14)continue;
  const n=d>152?'chips':pick(['chips','chips','chips','chips','clay','paper','coins']);
  const size=n==='chips'?range(19,49):range(24,46);
  detail(n,x,y,size,range(.45,.72),1,1);
  if(rnd()<.46)detail('chips',x+range(-34,34),y+range(-26,27),range(15,26),.71,.93,1)
 }
 for(const f of features){
  for(let j=0;j<4;j++){
   const x=f.x+range(-61,61),y=f.y+range(-56,65),k=index(x,y);
   if(D[k]/16>49)detail(pick(['coins','chips','paper','chips','clay']),x,y,range(19,35),.74,.96)
  }
 }
}


function illumination(o,flamePass=false){
 const {n,x,y,w,h,pivot}=o;
 const type=({flame:'gold',lantern:'gold',wax:'wax',crystal:'crystal',spirit:'jade',redDoor:'door',stoneDoor:'door'})[n];
 if(!type)return;
 const heat=type==='jade'||type==='crystal';
 const midY=y-h*(pivot-(n==='lantern'?.47:n==='flame'||n==='spirit'?.27:n==='wax'?.34:.67));
 const size=type==='door'?w*1.07:type==='crystal'?w*1.22:type==='wax'?w*2.2:w*2.76;
 const amount=flamePass?1:({jade:1.04,gold:1.15,crystal:.72,door:.6,wax:.67})[type];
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
   const a=((1-r)**3)/(1+4*r)*amount;
   for(let c=0;c<3;c++){
    const v=ground[p+c];
    ground[p+c]=byte(v+warm[c]*a*(1-v/260)*(flamePass?.83:1))
   }
  }
 }
}
// Carry the masonry under both jambs down to the rock shelf, with a low threshold between them.
function footing({x,y,w,h}){
 const left=x-w/2-10,right=x+w/2+10,top=Math.round(y+.04*h);
 for(let j=0;j<84;j++)for(let xx=Math.ceil(left);xx<right;xx++){
   const k=index(xx,top+j);
   const cutoff=D[k]/16;
   const side=Math.min(xx-left,right-xx);
   const step=Math.min(1,side/5);
   const blend=j<17?1:smooth((13-cutoff)/12)*smooth((83-j)/10);
   const b=stepUV((xx*3.03)%2168,j<15?c2(j):241+(j-15)*3.3);
   const strength=j<15?.94+.15*step:(.75+.23*step)*(1-.63*smooth(j/74));
   matte(k,trim[b]*strength*1.04,trim[b+1]*strength,trim[b+2]*strength*.94,blend*clamp(side/1.6));
  }
 function c2(j){return j<7?3+j*9.5:159+(j-7)*10.5}
}
async function bake(){
 // Only the six foreground lanterns whose roof silhouette reached a player sample are low lamps.
 const low=new Set(['3659,1009','232,2348','1421,3007','4123,3757','923,3801','5178,3886']);
 for(const p of depth)if(p.n==='lantern'&&low.has([p.x,p.y].join(','))){
  p.w=57;p.h=Math.round(p.w*sprites.lantern.h/sprites.lantern.w);
 }
 layout.lowLanterns=[...low];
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
  if(['spirit','lantern','flame','bell','offering','jars','wax'].includes(n))stamp(z,x-z.w*.49,y-z.h*.48,1.47,clip,1)
 }
 for(const {n,x,y,w,h,flip,alpha,light,pivot,clip} of art){
  const z=await sprite(n,w,flip);
  stamp(z,x-w*.5,y-h*pivot,alpha,clip,light)
 }
 for(const p of depth)if(p.n==='redDoor'||p.n==='stoneDoor')footing(p);
 for(const p of [...art,...depth])illumination(p,true);
 for(const {n,x,y,w,h,flip,pivot} of depth){
  if(!assets[n]){
   const raw=sprites[n],width=Math.min(raw.w,signs.includes(n)?359:187),height=Math.round(width*raw.h/raw.w);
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
 let text=fs.readFileSync(path.join(O,'before/boss-home.json'),'utf8');
 const eol=text.includes('\r\n')?'\r\n':'\n';
 const a=text.indexOf('"scene": ')+9,z=text.indexOf(eol+'  "corpseKingSpawns":');
 assert(a>0&&z>a);
 text=(text.slice(0,a)+JSON.stringify(scene,null,2).replaceAll('\n',eol+'  ')+','+text.slice(z)).replace('"'+old.revision+'"','"'+id+'"');
 text=text.replace('"id": "bossHome"','"id": "bossHomeTomb"').replace('"name": "BOSS之家"','"name": "BOSS之家·四象古墓"');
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
 for(const [name,x,y] of [['center',3360,2240],['bend',2050,1665],['north',3630,405],['terrace',4000,2040],['east',5210,2500],['corner',1180,675],['vault',3360,1350],['west',2050,2200],['gate',5500,580],['junction',2040,1360]]){
  await sharp(full).extract({left:x-440,top:y-390,width:880,height:780}).png().toFile(path.join(work,name+'.png'));
 }
 // Verify that every runtime chunk exactly reconstructs the same, single world-space raster.
 const assembled=Buffer.alloc(W*H*3,Buffer.from(s.background));
 for(const {x,y,width:w,height:h,texture:t} of chunks){
  const buf=await rgb(sharp(texture(path.basename(t))));
  for(let r=0;r<h;r++)buf.copy(assembled,3*((y+r)*W+x),3*r*w,3*(r+1)*w);
 }
 assert(assembled.equals(ground),'Incorrect chunk extent or gap at a join');

 const sources=['tomb-plan','four-guardians','stone-gates','jade-floor','terraces','eternal-lamps','cliffs','jade-bi'].map(k=>({name:k,art_source:'host_image',route:'image_gen',model:null,estimateUsd:null,sha256:sha(original(k)),image:'originals/'+k+'.png',request:'originals/'+k+'.json'}));
 sources.push({image:occlusion+'.png',art_source:'existing',sha256:sha(path.join(R,occlusion+'.png'))});
 const textures=[...chunks,...Object.values(assets)].map(q=>({...q,art_source:'host_image',bytes:fs.statSync(texture(path.basename(q.texture))).size}));
 const receipt={revision:id,sourceMap:old.revision,confirmed:sha(path.join(O,'before/confirmed.png')),originalJson:sha(path.join(O,'before/boss-home.json')),sources,stampRegions,geometry:layout,groundPixelsVerified:W*H,bytes:textures.reduce((a,t)=>a+t.bytes,0),textures,mini:sha(path.join(out,'candidate/minimap.png')),map:sha(path.join(out,'candidate/boss-home-tomb.json'))};
 save(path.join(O,'art-register.json'),receipt);
 console.log(JSON.stringify({bytes:receipt.bytes,textures:textures.length,revision:id}))
}

(async()=>{await atlas();await floor();ceremony();reliquaries();rims();cavern();details();await bake();await finish()})().catch(e=>{console.error(e);process.exitCode=1})

