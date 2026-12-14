from pathlib import Path
from PIL import Image, ImageEnhance,ImageFilter,ImageDraw
import numpy as np,cv2,hashlib,json,uuid,random,math
from concurrent.futures import ThreadPoolExecutor
P=Path.cwd(); R=P/'assets/resources'; O=Path(__file__).parent
N='boss-home-rounded-walls-20261130'; PX=40; W,H=168*PX,112*PX; STEP=800
S=64*.7692307692307693/PX
existing=json.loads((O/'previous-map.json').read_text(encoding='utf-8-sig'))
z=json.loads((R/'data/maps/woma-temple.json').read_text(encoding='utf-8-sig'))['scene']
g=existing['collisionGrid']; clear=np.array([[i=='1' for i in row] for row in g['passable']],dtype=np.uint8)
D=cv2.distanceTransform(1-clear,cv2.DIST_L2,5); edge=(D<=7.05).astype(np.uint8)
cont=cv2.findContours(edge,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)[0]
rawpaths=[cv2.approxPolyDP(c,4.25,True).reshape(-1,2).astype(float)*10+5 for c in cont if cv2.contourArea(c)>350]
rawpaths.sort(key=lambda q:-abs(cv2.contourArea(q.astype('float32'))));assert len(rawpaths)==5
def rounded(poly):
 out=[]
 for a,b,c in zip(np.roll(poly,1,axis=0),poly,np.roll(poly,-1,axis=0)):
  ba=a-b;bc=c-b
  a=b+ba*min(.43,127/np.linalg.norm(ba));c=b+bc*min(.43,127/np.linalg.norm(bc))
  out.extend((1-t)**2*a+2*(1-t)*t*b+t*t*c for t in np.linspace(0,1,20))
 return np.array(out)
paths=[rounded(q) for q in rawpaths]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def art(path):return Image.open(R/(path+'.png')).convert('RGBA')
def tex_rgb(name,box,offset=0):
 im=art(name).convert('RGB').crop(box)
 return im
def shift(m,y):
 result=np.zeros_like(m)
 if y>0:result[y:]=m[:-y]
 elif y<0:result[:y]=m[-y:]
 else:return m
 return result
# Rasterize the continuous geometric edge, not the collision cell outline.
hi=np.zeros((H*2,W*2),np.uint8)
for i,q in enumerate(paths):cv2.fillPoly(hi,[np.round(q*2).astype(np.int32)],0 if i else 255)
F=cv2.resize(hi,(W,H),interpolation=cv2.INTER_AREA);del hi
fb=(F>=128).astype(np.uint8)
assert np.all(fb[5::10,5::10][clear==1]),"Visual extent must cover all playable cells"
inside=cv2.distanceTransform(fb,cv2.DIST_L2,5)
outside=cv2.distanceTransform(1-fb,cv2.DIST_L2,5)
outsideSoft=cv2.GaussianBlur(outside,(0,0),3.0)
# Use the reference's layered shoreline treatment: round footprint, wide muted lip,
# a recessed rounded shoulder, and irregular texture only inside the material.
bottom=shift(F,40)
outsideTone=cv2.GaussianBlur(shift(F,20),(0,0),28)
sep=cv2.connectedComponents((1-fb).astype(np.uint8),connectivity=4)[0]
assert sep==6,(sep,'outer area and four pits must remain separate')
assert float(np.percentile(inside[5::10,5::10][clear==1],1))>40
# All five parapets follow the preceding terrain loops. The wall footprint hugs
# the non-walkable shoulder. Use the same natural stone source around bends.
rise=54
wallInner=32.0
wallOuter=6.5
aa=lambda a:np.clip(a,0,1)
walkPixel=np.repeat(np.repeat(clear,10,axis=0),10,axis=1)
wallClear=cv2.distanceTransform(1-walkPixel,cv2.DIST_L2,5)
baseMask=(np.minimum(aa((inside-wallOuter+1.2)/2.4),aa((wallInner-inside+1.2)/2.4))*aa((wallClear-.75)/7.5)*255).astype('uint8')
assert not np.any(baseMask[walkPixel==1]);del wallClear,walkPixel
assert not np.any((baseMask[5::10,5::10]>127)&(clear==1)), 'wall footprint covers walkable grid'
capLayer=shift(baseMask,-rise)
wallFace=np.zeros_like(F)
wallZ=np.zeros_like(F)
for k in range(1,rise+1):
 a=shift(capLayer,k)
 better=a>wallFace
 np.maximum(a,wallFace,out=wallFace)
 wallZ[better]=k
shadow=(cv2.GaussianBlur(baseMask,(0,0),9).astype('float32')/255)
from scipy.spatial import cKDTree
def uv_index(loops):
 samples=[]; metadata=[]
 for k,loop in enumerate(loops):
  nxt=np.roll(loop,-1,axis=0); delta=nxt-loop; lens=np.linalg.norm(delta,axis=1)
  integral=np.r_[0,np.cumsum(lens)]; length=integral[-1]
  s=np.linspace(0,length,max(1,round(length/2.0)),endpoint=False)
  i=np.searchsorted(integral,s,side='right')-1
  vec=delta[i]/lens[i,None]
  x=loop[i]+vec*(s-integral[i])[:,None]
  # Make the material periodic at closure with fractional spacing adjustment.
  samples.append(x);metadata.append(np.column_stack([s*(round(length/232)*232/length)+k*73,vec]))
 return cKDTree(np.vstack(samples)),np.vstack(metadata)
tree,uv=uv_index(paths)
wallTex='maps/woma-temple/wall-a'
src=np.array(art(wallTex).convert('RGB'))
xx=np.broadcast_to((np.arange(184,dtype='float32')+59)[None,:],(72,184)).copy()
yy=np.arange(72,dtype='float32')[:,None]+73+(xx-44)*.482
masonry=cv2.remap(src,xx,yy,cv2.INTER_LINEAR).astype('float32')
masonry=masonry*np.array([.55,.58,.62],dtype='float32')+np.array([24,23,23],dtype='float32')
stone_top=np.array(art('maps/zuma-individual-hd-tiles-20261113/paving').convert('RGB').resize((220,140),Image.Resampling.LANCZOS),dtype='float32')
def wall_over(field,x,y,u,v):
 # Evaluate texture coordinates only where mesh projects; all coordinates are
 # absolute, so tile boundaries never introduce a draw joint or color break.
 for iscap,mask in [(False,wallFace),(True,capLayer)]:
  vy,vx=np.where(mask[y:v,x:u])
  if not len(vx):continue
  xx=vx+x;yy=vy+y
  z=np.zeros_like(xx) if iscap else wallZ[yy,xx]
  yybase=np.minimum(H-1,yy+rise-z)
  _,near=tree.query(np.column_stack((xx,yybase)))
  along=uv[near,0]; ny=np.abs(uv[near,2])
  a=mask[yy,xx].astype('float32')[:,None]/255
  phase=.5+.5*np.sin(along/216+xx/338+yy/516)
  if iscap:
   d=np.clip(inside[yybase,xx],wallOuter,wallInner)
   t=np.clip((d-wallOuter)/(wallInner-wallOuter),0,1)
   texture=stone_top[(yybase//2)%140,(xx//2)%220].mean(axis=1)-98
   # A light coping lip softens into shade, instead of individual square teeth.
   profile=103+15*np.sin(t*np.pi)+7*np.exp(-((t-.78)/.15)**2)-15*np.exp(-((t-.06)/.14)**2)
   rgb=profile[:,None]*np.array([1.05,.99,.94])+texture[:,None]*.095
  else:
   atex=np.minimum(along%232,232-along%232)/116
   tx=np.floor(atex*182).astype('int32')
   zeta=np.clip(z.astype('float32')/rise,0,1)
   sx=np.clip((zeta*69).astype('int32'),0,71)
   material=masonry[sx,tx]
   soft=np.array([94.,84.,76.])*(.96-.19*zeta[:,None])
   rgb=soft+(material-soft)*(.38+.27*phase[:,None])
   # Two faint stone courses and a broad lighting rolloff at the foot.
   line=(4.8*np.exp(-((zeta-.47)/.055)**2)+7*np.exp(-((zeta-.93)/.09)**2))[:,None]
   rgb=rgb-line
  rgb=rgb*(.93+.09*phase[:,None]+.05*ny[:,None])
  field[vy,vx]+=a*(rgb-field[vy,vx])
 return field

assets={}; props=[]; rng=random.Random(64518)
bg=(38,40,49)
floorPath=z['floorChunks'][0]['texture']
floorRef=art(floorPath).convert('RGB')
floorRef=ImageEnhance.Color(floorRef).enhance(.65)
floorRef=floorRef.resize((250,250),Image.Resampling.LANCZOS)
base=np.array(floorRef,dtype='float32')
pav=art('maps/zuma-individual-hd-tiles-20261113/paving')
pav=pav.crop(pav.getbbox()).resize((146,94),Image.Resampling.LANCZOS)
pav=ImageEnhance.Color(pav).enhance(.45)
# The existing game's low contrast floor is the base; stone patches add structure but do not carpet the whole map.
def rgb_tile(stone,index):
 a=np.array(stone,dtype='float32')
 lum=np.mean(a[:,:,:3],axis=2,keepdims=True)
 a[:,:,:3]=np.clip(np.array([96,91,88])+np.array([.3,.29,.24])*(lum-110)+(index-2)*2,0,255)
 return Image.fromarray(a.astype('uint8'))
pavs=[rgb_tile(pav if i%2==0 else pav.transpose(Image.Transpose.FLIP_LEFT_RIGHT),i) for i in range(5)]
dest=O/'texture';dest.mkdir(exist_ok=True)
meta_template=json.loads((R/'maps/boss-home-wide-20261130/floor-0-0.png.meta').read_text(encoding='utf-8-sig'))
def write_img(name,im):
 p=dest/(name+'.png');im.save(p,compress_level=5)
 logical=f'maps/{N}/{name}'; uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'xiaodao:assets/resources/'+logical+'.png'))
 t=json.loads(json.dumps(meta_template).replace(meta_template['uuid'],uid));w,h=im.size
 for m in t['subMetas'].values():m['displayName']=name
 u=t['subMetas']['f9941']['userData'];u.update(width=w,height=h,rawWidth=w,rawHeight=h)
 u['vertices'].update(rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],uv=[0,h,w,h,0,0,w,0],minPos=[-w/2,-h/2,0],maxPos=[w/2,h/2,0])
 p.with_name(p.name+'.meta').write_text(json.dumps(t,indent=2)+'\n',encoding='utf8')
 return dict(texture=logical,width=w,height=h,sha256=sha(p))
def compose(box):
 x,y,u,v=box
 py,px=np.ogrid[y:v,x:u]
 def mirror(a,period):
  a=a%(period*2);return np.minimum(a,2*period-1-a)
 def blend(arr,c,a):
  a=np.asarray(a,dtype=np.float32)[:,:,None];return arr+(c-arr)*a
 # World-coordinate fields and imagery are identical on both sides of every chunk boundary.
 arr=base[mirror(py,250),mirror(px,250)].copy()
 alt=.5+.5*np.sin(px/189+py/251)*np.cos(px/277-py/158)
 bgfield=(.9+.08*alt)[:,:,None]
 arr=arr*.92+np.array([8,7,8])+bgfield*np.array([4,4,5])
 overlay=Image.new('RGBA',(u-x,v-y))
 for j in range((y-94)//41,(v+41)//41):
  dy=j*41;start=j%2*69
  for i in range((x-start-146)//138,(u-start+138)//138):
   dx=i*138+start
   if dx>=u or dy>=v or dx+146<=x or dy+94<=y:continue
   k=((i*73856093)^(j*19349663))
   # A few intentional exposed masonry pockets and warmer guard platforms.
   c=.52+.52*math.sin(dx/550+dy/630)*math.cos(dx/440-dy/680)+.12*math.cos(dy/132)
   mix=np.clip((c-.20)*.90,.12,.62)
   tile=pavs[k%5].copy()
   tile.putalpha(tile.getchannel('A').point(lambda a:round(a*mix)))
   overlay.alpha_composite(tile,(dx-x,dy-y))
 o=np.array(overlay,dtype=np.float32)
 a=o[:,:,3]/255
 # The broad paving dissolves into natural ground at the lip; texture stays inside the land.
 dwell=np.clip((inside[y:v,x:u]-24)/88,0,1)
 arr=blend(arr,o[:,:,:3],a*(.25+.75*dwell))
 decor=Image.new('RGBA',(u-x,v-y))
 for l,t,im in baked:
  if l<u and l+im.width>x and t<v and t+im.height>y:
   decor.alpha_composite(im,(l-x,t-y))
 ds=np.array(decor,dtype='float32')
 edgeIn=inside[y:v,x:u]
 edgeOut=outsideSoft[y:v,x:u]
 g0=.5+.5*np.sin(px/169-py/91+.35*np.sin(py/58))*np.cos(py/141+px/65)
 rough=(g0-.5)*12
 def ramp(f,lo,hi):
  t=np.clip((f-lo)/(hi-lo),0,1)
  return t*t*(3-2*t)
 # Earth-dark shoulder with a broad transition, never a high-contrast stroke.
 shoulder=(1-ramp(edgeIn+rough,25,102))*.59
 arr=blend(arr,arr*.63+np.array([18,22,28]),shoulder)
 # Side of the worn stone shelf. Native paving art also provides the material grain.
 lowerDepth=outsideTone[y:v,x:u].astype('float32')/255
 fade=(1-ramp(edgeOut+rough,8,91))
 contact=np.maximum(.19*lowerDepth,.25*fade)*np.where(edgeIn<4,1,0)
 baseOutside=np.broadcast_to(np.array(bg,dtype='float32'),arr.shape)
 outsideColor=blend(baseOutside,arr*.57+np.array([14,18,24]),contact)
 # One low rounded stone ledge. Ambient shading has no extruded wall segments or joints.
 sidea=bottom[y:v,x:u].astype('float32')/255*(1-ramp(edgeOut,33,55))
 face=arr*np.array([.69,.71,.74])+np.array([2,4,6])
 field=blend(outsideColor,face,sidea)
 top=(1-ramp(edgeIn+rough*.45,13,36))*(.21+.17*g0)
 arr=blend(arr,arr*.66+np.array([39,39,39]),top)
 # Details/corners are enclosed inside the ledge, without a matte on the exterior.
 arr=blend(arr,ds[:,:,:3],ds[:,:,3]/255*ramp(edgeIn,29,53))
 arr*=1-shadow[y:v,x:u,None]*.29
 fa=F[y:v,x:u].astype('float32')/255
 field=blend(field,arr,fa)
 field=wall_over(field,x,y,u,v)
 return Image.fromarray(np.uint8(np.clip(field,0,255)))
def bake(box):
 x,y,u,v=box
 if not(F[y:v,x:u].any() or outside[y:v,x:u].min()<103 or bottom[y:v,x:u].any() or wallFace[y:v,x:u].any() or capLayer[y:v,x:u].any()):return
 return dict(x=x,y=y,**write_img(f'ground-{x//STEP:02d}-{y//STEP:02d}',compose(box)))
# BOSS roll-call points stay clear. Only sparse silhouette accents and floor details remain live.
sourceAssets=dict(json.loads((O/'native-map.json').read_text(encoding='utf-8-sig'))['scene']['assets'],**existing['scene']['assets'])
ref={
 'torch':(sourceAssets['torch']['texture'],.59,(.5,.87),'objects'),
 'urns':(sourceAssets['urns']['texture'],.48,(.5,.85),'objects'),
 'broken':(sourceAssets['broken']['texture'],.26,(.5,.85),'objects'),
 'rock':(sourceAssets['rock']['texture'],.29,(.5,.87),'rear'),
 'candles':(sourceAssets['candles']['texture'],.29,(.5,.87),'objects'),
 'slab':(sourceAssets['slab']['texture'],.43,(.5,.86),'rear'),
 'moss':('maps/zuma-open-sanctuary-installed-20261113/moss',.36,(.5,.70),'rear'),
 'stone':('maps/square-forest/square-3823615902232822313',.47,(.5,.94),'rear'),
 'cobble':('maps/square-forest/square-4276478989592065748',.37,(.5,.94),'rear'),
 'cluster1':('maps/zuma-open-sanctuary-installed-20261113/rock-1',.44,(.5,.90),'rear'),
 'cluster2':('maps/zuma-open-sanctuary-installed-20261113/rock-3',.43,(.5,.90),'rear'),
 'gravel':('maps/zuma-open-sanctuary-installed-20261113/rock-4',.35,(.5,.88),'rear')}
def add(id,x,y,f=1,flip=False):
 path,s,piv,layer=ref[id]
 if id not in assets:
  im=art(path)
  assets[id]=dict(texture=path,width=im.width,height=im.height,sha256=sha(R/(path+'.png')))
 a=assets[id]; props.append(dict(assetId=id,x=round(float(x),3),y=round(float(y),3),scale=1,pivot=list(piv),rotation=0,layer=layer,depth=round(float(y),3),width=round(a['width']*s*f,3),height=round(a['height']*s*f,3),flipX=flip))
placed=[]
for j,path in enumerate(rawpaths):
 dist=0
 for a,b in zip(path,np.roll(path,-1,axis=0)):
  vx,vy=b-a;L=math.hypot(vx,vy)
  if L<225:continue
  count=max(1,round(L/(360 if j==0 else 349)))
  for k in range(count):
   f=(k+.5)/count; x,y=a+(b-a)*f
   options=[(x+vy/L*i,y-vx/L*i) for i in [42,-42,48,-48,54,-54,59,-59]]
   option=next(((u,v) for u,v in options if 6<u<W-6 and 6<v<H-6 and inside[int(v),int(u)]>21 and 2.1<=D[int(v)//10,int(u)//10]<=5.7),None)
   if not option:continue
   x,y=option
   if any(math.hypot(x-u,y-v)<180 for u,v in placed):continue
   placed.append((x,y)); key=['torch','cluster1','urns','stone','torch','broken','cluster2','slab'][(len(placed)+2*j)%8]
   add(key,x,y,rng.uniform(.86,1.24))
   for ii in range(2):
    u,v=x+vx/L*(38+42*ii),y+vy/L*(38+42*ii)
    if 4<u<W-4 and 4<v<H-4 and inside[int(v),int(u)]>27 and not clear[int(v)//10,int(u)//10]:
     add(['moss','cobble','rock','gravel'][(len(placed)+ii)%4],u,v,rng.uniform(.66,.95),bool(ii))
props.sort(key=lambda q:q['depth'])
baked=[]
for p in props:
 if p['layer']!='rear':continue
 im=art(assets[p['assetId']]['texture']).resize((round(p['width']),round(p['height'])),Image.Resampling.LANCZOS)
 if p['flipX']:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 alpha=im.getchannel('A').point(lambda a:round(a*.76))
 im=ImageEnhance.Color(im).enhance(.72);im=ImageEnhance.Brightness(im).enhance(.84);im.putalpha(alpha)
 baked.append((round(p['x']-im.width*p['pivot'][0]),round(p['y']-im.height*p['pivot'][1]),im))
props=[p for p in props if p['layer']!='rear']
active={p['assetId'] for p in props}
art_refs=list(assets.values())
assets={k:v for k,v in assets.items() if k in active}
with ThreadPoolExecutor(max_workers=5) as pool:
 chunks=[c for c in pool.map(bake,[(x,y,min(W,x+STEP),min(H,y+STEP)) for y in range(0,H,STEP) for x in range(0,W,STEP)]) if c]
scene=dict(sourceWidth=W,sourceHeight=H,displayScale=S,background=list(bg),floorChunks=chunks,props=props,assets=assets,sourceMapId=N,registrySha256=hashlib.sha256(json.dumps([q.tolist() for q in paths]).encode()).hexdigest())
out=dict(existing,scene=scene,revision=N)
(O/'boss-home.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
extra=sorted({item['texture'] for item in art_refs})
receipt=dict(art_source='existing',referenceMaps=['squareForest (Trial Ground) rounded ponds, rock and forest transitions','current in-game womaTemple floor'],artSources=[floorPath,'maps/zuma-individual-hd-tiles-20261113/paving',wallTex]+extra,layoutUnchanged=True,wallLoops=len(paths),wallHeightWorld=rise/PX,dimensions=[W,H],cell=[STEP,STEP],world=[168,112],props=len(props),bakedDetails=len(baked),textures=len(chunks)+len(assets),floorChunks=len(chunks),newPNGsBytes=sum(x.stat().st_size for x in dest.glob('*.png')))
(O/'receipt.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf8')
preview=Image.new('RGB',(1512,1008),bg); q=9/PX
for c in chunks:
 t=Image.open(dest/(c['texture'].split('/')[-1]+'.png'))
 x,y=round(c['x']*q),round(c['y']*q)
 w,h=round((c['x']+c['width'])*q)-x,round((c['y']+c['height'])*q)-y
 preview.paste(t.resize((w,h),Image.Resampling.LANCZOS),(x,y))
for p in props:
 a=assets[p['assetId']]
 t=art(a['texture']).resize((max(1,round(p['width']*q)),max(1,round(p['height']*q))),Image.Resampling.LANCZOS)
 if p['flipX']:t=t.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 preview.paste(t,(round(p['x']*q-t.width*p['pivot'][0]),round(p['y']*q-t.height*p['pivot'][1])),t)
preview.save(O/'walls-overview.jpg',quality=93)
# Compare a joined crop with a full-window material evaluation. No independent chunk borders.
for x,y in [(2400,2400),(4800,1600),(800,3200),(3200,800),(5600,2400)]:
 reconstructed=Image.new('RGB',(26,26),bg)
 for c in chunks:
  l,t=max(c['x'],x-13),max(c['y'],y-13)
  r,b=min(c['x']+c['width'],x+13),min(c['y']+c['height'],y+13)
  if l>=r or t>=b:continue
  tile=Image.open(dest/(c['texture'].split('/')[-1]+'.png'))
  reconstructed.paste(tile.crop((l-c['x'],t-c['y'],r-c['x'],b-c['y'])),(l-(x-13),t-(y-13)))
 assert np.array_equal(np.array(compose((x-13,y-13,x+13,y+13))),np.array(reconstructed)),(x,y)
print(json.dumps(receipt))

