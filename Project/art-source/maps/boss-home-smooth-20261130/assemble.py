from pathlib import Path
from PIL import Image, ImageEnhance,ImageFilter,ImageDraw
import numpy as np,cv2,hashlib,json,uuid,random,math
from concurrent.futures import ThreadPoolExecutor
P=Path.cwd(); R=P/'assets/resources'; O=Path(__file__).parent
N='boss-home-smooth-20261130'; PX=40; W,H=168*PX,112*PX; STEP=800
S=64*.7692307692307693/PX
existing=json.loads((O/'previous-map.json').read_text(encoding='utf-8-sig'))
z=json.loads((R/'data/maps/woma-temple.json').read_text(encoding='utf-8-sig'))['scene']
g=existing['collisionGrid']; clear=np.array([[i=='1' for i in row] for row in g['passable']],dtype=np.uint8)
D=cv2.distanceTransform(1-clear,cv2.DIST_L2,5); edge=(D<=6.4).astype(np.uint8)
cont=cv2.findContours(edge,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)[0]
rawpaths=[cv2.approxPolyDP(c,3,True).reshape(-1,2).astype(float)*10+5 for c in cont if cv2.contourArea(c)>350]
rawpaths.sort(key=lambda q:-abs(cv2.contourArea(q.astype('float32'))));assert len(rawpaths)==5
def rounded(poly):
 out=[]
 for a,b,c in zip(np.roll(poly,1,axis=0),poly,np.roll(poly,-1,axis=0)):
  ba=a-b;bc=c-b
  a=b+ba*min(.22,18/np.linalg.norm(ba));c=b+bc*min(.22,18/np.linalg.norm(bc))
  out.extend((1-t)**2*a+2*(1-t)*t*b+t*t*c for t in np.linspace(0,1,9))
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
wall=31; topWidth=16; 
# Build an actual single rectangular textured ledge/projection. Closed loops have no sprite-to-sprite joints.
ring=np.multiply(np.clip((topWidth+.8-inside)*.75,0,1),F).astype(np.uint8)
roof=shift(ring,-wall)
# Face is sampled just below each roof pixel. Use the uppermost course for descending interior faces, never cap it per module.
faces=np.zeros_like(F); face_z=np.zeros_like(F)
for level in range(1,wall+1):
 overlap=shift(roof,level)
 use=overlap>faces
 faces=np.maximum(faces,overlap)
 face_z[use]=level
shadow=np.clip(cv2.blur(shift(ring,11),(29,29)).astype('float32')/255*.32,0,.30)
# Rectified RGB stone interiors. This avoids red/white alpha fringes in the legacy wall sprites.
wallSrc=np.array(art('maps/woma-temple/wall-a').convert('RGB'))
ux=np.arange(192,dtype=np.float32)[None,:]+44
vy=np.arange(63,dtype=np.float32)[:,None]
front=cv2.remap(wallSrc,np.broadcast_to(ux,(63,192)).copy(),(67+(ux-44)*.482+vy),cv2.INTER_LINEAR)
rim=cv2.remap(wallSrc,np.broadcast_to(ux,(20,192)).copy(),(40+(ux-44)*.482+np.arange(20,dtype=np.float32)[:,None]),cv2.INTER_LINEAR)
# Use the same carved stone course around the whole map.
assets={}; props=[]; rng=random.Random(64518)
bg=(37,35,43)
floorPath=z['floorChunks'][0]['texture']
floorRef=art(floorPath).convert('RGB')
floorRef=ImageEnhance.Color(floorRef).enhance(.72)
floorRef=floorRef.resize((250,250),Image.Resampling.LANCZOS)
base=np.array(floorRef,dtype='float32')
pav=art('maps/zuma-individual-hd-tiles-20261113/paving')
pav=pav.crop(pav.getbbox()).resize((146,94),Image.Resampling.LANCZOS)
pav=ImageEnhance.Color(pav).enhance(.45)
# The existing game's low contrast floor is the base; stone patches add structure but do not carpet the whole map.
def rgb_tile(stone,index):
 a=np.array(stone,dtype='float32')
 lum=np.mean(a[:,:,:3],axis=2,keepdims=True)
 a[:,:,:3]=np.clip(np.array([79,75,74])+np.array([.3,.29,.24])*(lum-110)+(index-2)*2,0,255)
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
 arr=arr*.79+np.array([9,8,9])+bgfield*np.array([4,4,5])
 overlay=Image.new('RGBA',(u-x,v-y))
 for j in range((y-94)//41,(v+41)//41):
  dy=j*41;start=j%2*69
  for i in range((x-start-146)//138,(u-start+138)//138):
   dx=i*138+start
   if dx>=u or dy>=v or dx+146<=x or dy+94<=y:continue
   k=((i*73856093)^(j*19349663))
   # A few intentional exposed masonry pockets and warmer guard platforms.
   c=.52+.52*math.sin(dx/550+dy/630)*math.cos(dx/440-dy/680)+.12*math.cos(dy/132)
   mix=np.clip((c-.25)*.75,.12,.58)
   tile=pavs[k%5].copy()
   tile.putalpha(tile.getchannel('A').point(lambda a:round(a*mix)))
   overlay.alpha_composite(tile,(dx-x,dy-y))
 o=np.array(overlay,dtype=np.float32)
 arr=blend(arr,o[:,:,:3],o[:,:,3]/255)
 decor=Image.new('RGBA',(u-x,v-y))
 for l,t,im in baked:
  if l<u and l+im.width>x and t<v and t+im.height>y:
   decor.alpha_composite(im,(l-x,t-y))
 ds=np.array(decor,dtype='float32')
 arr=blend(arr,ds[:,:,:3],ds[:,:,3]/255*np.clip((inside[y:v,x:u]-17)/12,0,1))
 arr*=1-shadow[y:v,x:u,None]
 fa=F[y:v,x:u].astype('float32')/255
 # Dark soft exterior contact shadow fades away without bevel noise.
 outer=faces[y:v,x:u].astype('float32')/255
 ov=roof[y:v,x:u].astype('float32')/255
 ox=face_z[y:v,x:u]
 col=px%118
 texx=np.minimum(np.int32(col*(192/118)),191)
 texv=np.clip((ox.astype('float32')/wall*60).astype('int32'),0,62)
 src=front[texv,texx].astype('float32')
 src=src*.45+np.array([15,14,18])
 field=np.broadcast_to(np.array(bg,dtype='float32'),arr.shape)
 field=blend(field,arr,fa)
 field=blend(field,src,outer)
 ti=inside[np.maximum(0,np.minimum(H-1,py+wall)),px]
 cap=rim[np.clip((ti*19/topWidth).astype('int32'),0,19),texx].astype('float32')
 cap=cap*.46+np.array([24,20,19])
 cap*= (.85+.15*np.sin(np.clip(ti,0,topWidth)/topWidth*np.pi))[:,:,None]
 field=blend(field,cap,ov)
 return Image.fromarray(np.uint8(np.clip(field,0,255)))
def bake(box):
 x,y,u,v=box
 if not(F[y:v,x:u].any() or faces[y:v,x:u].any() or roof[y:v,x:u].any()):return
 return dict(x=x,y=y,**write_img(f'ground-{x//STEP:02d}-{y//STEP:02d}',compose(box)))
# BOSS roll-call points stay clear. Only sparse silhouette accents and floor details remain live.
sourceAssets=existing['scene']['assets']
ref={
 'torch':(sourceAssets['torch']['texture'],.59,(.5,.87),'objects'),
 'urns':(sourceAssets['urns']['texture'],.48,(.5,.85),'objects'),
 'broken':(sourceAssets['broken']['texture'],.26,(.5,.85),'objects'),
 'rock':(sourceAssets['rock']['texture'],.29,(.5,.87),'rear'),
 'candles':(sourceAssets['candles']['texture'],.29,(.5,.87),'objects'),
 'slab':(sourceAssets['slab']['texture'],.43,(.5,.86),'rear'),
 'moss':('maps/zuma-open-sanctuary-installed-20261113/moss',.36,(.5,.70),'rear'),
 'shrine':('maps/zuma-open-sanctuary-installed-20261113/small-shrine',.51,(.5,.86),'objects')}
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
  count=max(1,round(L/(370 if j==0 else 398)))
  for k in range(count):
   f=(k+.5)/count; x,y=a+(b-a)*f
   options=[(x+vy/L*i,y-vx/L*i) for i in [36,-36,41,-41,47,-47]]
   option=next(((u,v) for u,v in options if 6<u<W-6 and 6<v<H-6 and inside[int(v),int(u)]>21 and 1.1<=D[int(v)//10,int(u)//10]<=4.9),None)
   if not option:continue
   x,y=option
   if any(math.hypot(x-u,y-v)<180 for u,v in placed):continue
   placed.append((x,y)); key=['torch','broken','torch','slab','torch','urns'][(len(placed)+2*j)%6]
   add(key,x,y,rng.uniform(.9,1.09))
   for ii in range(2):
    u,v=x+vx/L*(38+42*ii),y+vy/L*(38+42*ii)
    if 4<u<W-4 and 4<v<H-4 and inside[int(v),int(u)]>27 and not clear[int(v)//10,int(u)//10]:
     add(['moss','candles','rock'][(len(placed)+ii)%3],u,v,rng.uniform(.66,.95),bool(ii))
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
receipt=dict(art_source='existing',referenceMaps=['current in-game womaTemple (Zuma)','local Top Heroes map 5/8 captures'],artSources=[floorPath,'maps/zuma-individual-hd-tiles-20261113/paving','maps/woma-temple/wall-a']+extra,layoutUnchanged=True,dimensions=[W,H],cell=[STEP,STEP],world=[168,112],props=len(props),bakedDetails=len(baked),textures=len(chunks)+len(assets),floorChunks=len(chunks),newPNGsBytes=sum(x.stat().st_size for x in dest.glob('*.png')))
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
preview.save(O/'smooth-overview.jpg',quality=93)
# Compare a joined crop with a full-window material evaluation. No independent chunk borders.
for x,y in [(2400,2400),(4800,1600),(800,3200)]:
 reconstructed=Image.new('RGB',(26,26),bg)
 for c in chunks:
  l,t=max(c['x'],x-13),max(c['y'],y-13)
  r,b=min(c['x']+c['width'],x+13),min(c['y']+c['height'],y+13)
  if l>=r or t>=b:continue
  tile=Image.open(dest/(c['texture'].split('/')[-1]+'.png'))
  reconstructed.paste(tile.crop((l-c['x'],t-c['y'],r-c['x'],b-c['y'])),(l-(x-13),t-(y-13)))
 assert np.array_equal(np.array(compose((x-13,y-13,x+13,y+13))),np.array(reconstructed)),(x,y)
print(json.dumps(receipt))

