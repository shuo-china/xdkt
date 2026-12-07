from pathlib import Path
from PIL import Image, ImageEnhance,ImageFilter,ImageDraw
import cv2,numpy as np,math,json,uuid,random,hashlib,sys,copy
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor
P=Path.cwd(); R=P/'assets/resources'; O=Path(__file__).parent
N='boss-home-native-20261130'; W,H=10752,7168; S=.7692307692307693
mp=R/'data/maps/boss-home.json'; old=json.loads(mp.read_text(encoding='utf8-sig'.replace('utf8','utf-8')))
g=old['collisionGrid']
clear=np.array([[i=='1' for i in row] for row in g['passable']],dtype=np.uint8)
d=cv2.distanceTransform(1-clear,cv2.DIST_L2,5)
# The boundary is offset outward; original navigation never changes.
edge=(d<=4.65).astype(np.uint8)
cont=cv2.findContours(edge,cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)[0]
paths=[cv2.approxPolyDP(c,4.1,True).reshape(-1,2)*16+8 for c in cont if cv2.contourArea(c)>350]
assert len(paths)==5,[len(v) for v in paths]
full=Image.fromarray(edge*255).resize((W,H),Image.Resampling.BILINEAR).filter(ImageFilter.GaussianBlur(7))
bg=(30,27,31)
r=random.Random(261130)
floor_meta=R/'maps/boss-home-wide-20261130/floor-0-0.png.meta'
manifest={};props=[]; chunks=[]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def md(path,logical,size):
 t=json.loads(floor_meta.read_text(encoding='utf-8-sig'));o=t['uuid'];uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'xiaodao:assets/resources/'+logical+'.png'))
 t=json.loads(json.dumps(t).replace(o,uid));w,h=size
 for m in t['subMetas'].values():m['displayName']=path.stem
 u=t['subMetas']['f9941']['userData'];u.update(width=w,height=h,rawWidth=w,rawHeight=h)
 u['vertices'].update(rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],uv=[0,h,w,h,0,0,w,0],minPos=[-w/2,-h/2,0],maxPos=[w/2,h/2,0])
 path.with_name(path.name+'.meta').write_text(json.dumps(t,indent=2)+'\n',encoding='utf8')
dest=O/'texture';dest.mkdir(exist_ok=True)
def write_img(name,im):
 p=dest/(name+'.png'); im.save(p,compress_level=4);logical=f'maps/{N}/{name}'
 md(p,logical,im.size)
 return dict(texture=logical,width=im.width,height=im.height,sha256=sha(p))
z=json.loads((R/'data/maps/woma-temple.json').read_text(encoding='utf-8-sig'))['scene']
colors=[.935,.96,.98,1.0,1.012]
def art(path):
 return Image.open(R/(path+'.png')).convert('RGBA')
def color(im,sat,lum):
 out=ImageEnhance.Color(im).enhance(sat)
 out=ImageEnhance.Brightness(out).enhance(lum)
 out.putalpha(im.getchannel('A'))
 return out
pav=art('maps/zuma-individual-hd-tiles-20261113/paving')
pav=pav.crop(pav.getbbox()).resize((172,110),Image.Resampling.LANCZOS)
tiles=[color((pav if k%2==0 else pav.transpose(Image.Transpose.FLIP_LEFT_RIGHT)),.69,t) for k,t in enumerate(colors)]
geo=[(q.tolist(),i) for i,q in enumerate(paths)]
ground_src=art(z['floorChunks'][0]['texture']).convert('RGB')
ground_src=ImageEnhance.Brightness(ground_src).enhance(1.05)
def bake(box):
 x,y,u,v=box; m=full.crop(box)
 if not m.getbbox(): return None
 # Overdraw the same deterministic enlarged window for continuous paving across chunk boundaries.
 canvas=Image.new('RGB',(u-x,v-y),(68,62,64))
 for sy in range((y//512)*512,v,512):
  for sx in range((x//512)*512,u,512): canvas.paste(ground_src,(sx-x,sy-y))
 for j in range((y-112)//48,(v+48)//48):
  dy=j*48; start=(j%2)*82
  for i in range((x-start-176)//164,(u-start+164)//164):
   dx=i*164+start
   if dx>=u or dy>=v or dx+172<=x or dy+110<=y: continue
   # Fixed authored art; subtly vary its tone at a hall scale and per stone.
   k=((i*73856093)^(j*19349663))%len(tiles)
   tile=tiles[k]
   canvas.paste(tile,(dx-x,dy-y),tile)
 # Native pavers meet a shallow shadow at the foot of the parapets, not a black painted outline.
 arr=np.asarray(canvas).astype(np.float32)
 # Sample edge shade from the existing collision distance at this native pixel extent.
 yy=np.clip(np.arange(y,v)//16,0,d.shape[0]-1)
 xx=np.clip(np.arange(x,u)//16,0,d.shape[1]-1)
 fac=(1-.16*np.clip((d[np.ix_(yy,xx)]-1)/3.65,0,1)) * (0.98+0.024*np.sin(xx[None,:]/30+yy[:,None]/34)+.023*np.cos(yy[:,None]/23-xx[None,:]/31))
 arr*=fac[:,:,None]
 canvas=Image.fromarray(np.uint8(arr))
 dst=Image.new('RGB',(u-x,v-y),bg);dst.paste(canvas,(0,0),m)
 return dict(x=x,y=y,**write_img(f'floor-{x//1024:02d}-{y//1024:02d}',dst))
positions=[]
xform_cache={}
walls=[('maps/woma-temple/wall-a',(31,135),(270,252)),('maps/woma-temple/wall-b',(30,257),(277,139))]
def wall_variant(direction,dx,dy):
 key=(direction,dx,dy)
 if key in xform_cache:return xform_cache[key]
 ref,b,e=walls[direction];src=color(art(ref),.48,.91)
 hard=dx/(e[0]-b[0]); yscale=.74
 shear=(dy-yscale*(e[1]-b[1]))/(e[0]-b[0])
 padx=25; pady=122
 t=(1/hard,0,b[0]-padx/hard,-shear/(hard*yscale),1/yscale,b[1]-pady/yscale+shear*padx/(hard*yscale))
 original=src.transform((dx+55,235+abs(dy)),Image.Transform.AFFINE,t,Image.Resampling.BICUBIC)
 tight=original.getbbox()
 assert tight
 sprite=original.crop(tight)
 name=f'rail-{direction}-{dx}-{dy}'.replace('--','-n')
 manifest[name]=write_img(name,sprite)
 anchor=((padx+dx/2-tight[0])/sprite.width,(pady+dy/2-tight[1])/sprite.height)
 assert all(0<=q<=1 for q in anchor)
 xform_cache[key]=(name,anchor)
 return xform_cache[key]
def add(id,x,y,wh,anchor,depth,layer='objects',flip=False):
 a=manifest[id]; w,h=wh or (a['width'],a['height'])
 props.append(dict(assetId=id,x=round(x,3),y=round(y,3),scale=1,pivot=list(anchor),rotation=0,layer=layer,depth=round(depth,3),width=round(w,3),height=round(h,3),flipX=flip))
for poly in paths:
 for a,b in zip(poly,np.roll(poly,-1,axis=0)):
  if a[0]>b[0]:a,b=b,a
  ax,ay=map(float,a);bx,by=map(float,b);dx=bx-ax;dy=by-ay
  length=math.hypot(dx,dy)
  if length<35:continue
  # Unusually short contour corners use a real masonry cap instead of stretching a straight wall.
  if dx<65 or abs(dy/dx)>.98 or (abs(dy/dx)<.3 and length<245):
   if dx<35 or abs(dy/max(dx,1))>1.25:
    count=max(1,round(length/85))
    for j in range(count):
     f=(j+.5)/count; positions.append((ax+dx*f,ay+dy*f,'cap'))
    continue
  count=max(1,round(dx/168))
  for i in range(count):
   mid=(i+.5)/count;x=ax+dx*mid;y=ay+dy*mid
   reqdx=dx/count; reqdy=dy/count
   dx0=max(64,round(reqdx/16)*16); dy0=round(reqdy/16)*16
   id,pivot=wall_variant(int(reqdy<0),dx0,dy0)
   w=manifest[id]['width']*(reqdx+8)/dx0
   add(id,x,y,(w,manifest[id]['height']),pivot,y+abs(reqdy)/2)
# Approved in-game detail art at scale on the shoulders, not in route centres.
ref={
 'cap':('maps/zuma-open-sanctuary-installed-20261113/pillar-short',.49),
 'torch':('maps/woma-temple/torch',.95),
 'urns':('maps/woma-temple/urns',.82),
 'broken':(z['assets']['broken-column']['texture'],.40),
 'rock':(z['assets']['rune-chips']['texture'],.40),
 'slab':(z['assets']['engraved-slab']['texture'],.46),
 'candles':(z['assets']['votive-candles']['texture'],.39)}
for name,(tex,scale) in ref.items():
 im=art(tex); a=json.loads((R/(tex+'.png.meta')).read_text(encoding='utf-8-sig'))
 manifest[name]=dict(texture=tex,width=im.width,height=im.height,sha256=sha(R/(tex+'.png')))
positions=positions[:]
def on_shoulder(x,y):
 ix=int(x/16);iy=int(y/16)
 return 0<=ix<clear.shape[1] and 0<=iy<clear.shape[0] and 1.2<=d[iy,ix]<=4.6
# Lantern clusters at real corners in each quarter, with smaller garnish nearby.
for poly in paths:
 for i in range(len(poly)):
  if i%3!=0: continue
  q=poly[i]; u=poly[(i+1)%len(poly)]
  leng=np.linalg.norm(u-q)
  if leng<175:continue
  for f in ([.35,.71] if leng>950 else [.5]):
   b=q+(u-q)*f
   vx,vy=(u-q)/leng
   candidates=[(b[0]+vy*k,b[1]-vx*k) for k in (28,-28,18,-18,11,-11,3,-3)]
   pt=next(((x,y) for x,y in candidates if on_shoulder(x,y)),None)
   if pt:
    positions.append((*pt,'torch' if (i//3)%3 else 'broken'))
    # Small silhouettes on the non-walkable shoulder, not a blocker in the road.
    x,y=pt
    if on_shoulder(x+vx*105,y+vy*105):positions.append((x+vx*105,y+vy*105,['rock','urns','candles'][i%3]))
for x,y,name in positions:
 a=manifest[name]; s=ref[name][1]
 add(name,x,y,(a['width']*s,a['height']*s),(.5,.87),y,layer='rear' if name=='rock' else 'objects',flip=bool(r.randrange(2)) if name in ['rock','candles'] else False)
props.sort(key=lambda t:t['depth'])
with ThreadPoolExecutor(max_workers=5) as pool:
 for c in pool.map(bake,[(x,y,min(W,x+1024),min(H,y+1024)) for y in range(0,H,1024) for x in range(0,W,1024)]):
  if c:chunks.append(c)
scene=dict(sourceWidth=W,sourceHeight=H,displayScale=S,background=list(bg),floorChunks=chunks,props=props,assets=manifest,sourceMapId=N,registrySha256=hashlib.sha256(json.dumps(geo).encode()).hexdigest())
old['scene']=scene;old['revision']=N
(O/'boss-home.json').write_text(json.dumps(old,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
(O/'receipt.json').write_text(json.dumps(dict(art_source='existing',width=W,height=H,world=[168,112],artSources={**{n:t[0] for n,t in ref.items()},'floor':'maps/zuma-individual-hd-tiles-20261113/paving','subfloor':z['floorChunks'][0]['texture'],'rails':[w[0] for w in walls]},guides=len(paths),chunks=len(chunks),props=len(props)),indent=2)+'\n',encoding='utf8')
# Composed plan image uses the exact same module placement for a pre-build check.
preview=Image.new('RGB',(1536,1024),bg)
for c in chunks:
 t=Image.open(dest/(c['texture'].split('/')[-1]+'.png'))
 x,y=round(c['x']/7),round(c['y']/7)
 w,h=round((c['x']+c['width'])/7)-x,round((c['y']+c['height'])/7)-y
 preview.paste(t.resize((w,h),Image.Resampling.LANCZOS),(x,y))
for p in props:
 a=manifest[p['assetId']]; name=a['texture'].split('/')[-1]
 path=(dest/(name+'.png')) if a['texture'].startswith('maps/'+N+'/') else R/(a['texture']+'.png')
 im=Image.open(path).convert('RGBA').resize((max(1,round(p['width']/7)),max(1,round(p['height']/7))),Image.Resampling.LANCZOS)
 if p.get('flipX'):im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 preview.paste(im,(round(p['x']/7-im.width*p['pivot'][0]),round(p['y']/7-im.height*p['pivot'][1])),im)
preview.save(O/'native-overview.jpg',quality=92)
print(json.dumps({'nativePixels':[W,H],'props':len(props),'textures':len(manifest),'chunks':len(chunks),'geometryUnchanged':True}))
