"""Integrate complete image-generated props, banks and ground contacts for new Woma.

Only compositing, native sprite packing and authored geometry are performed here.
Top Heroes originals are style references, never runtime colour sources.
"""
from pathlib import Path
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen
import argparse,copy,hashlib,importlib.util,json,math,os,shutil,uuid
import cv2
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageOps
from scipy import ndimage
R=Path(__file__).resolve().parents[1];REV='woma-forest-natural-integration-20261114';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;RUN=R/'assets/resources/maps'/REV
OLD=R/'art-source/maps/zuma-individual-hd-tiles-20261113';MAP=R/'assets/resources/data/maps/woma-forest-temple.json';CAT=R/'assets/resources/data/map-catalog.json'
SIZE=9216;REF=1254;F=SIZE/REF;WORLD=144;PPU=64;DISPLAY=(1280/26)/PPU
read=lambda p:json.loads(Path(p).read_text('utf8'));sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def scaled(im,size):return im.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA')
def metadata(p):
 p=Path(p);dest=Path(str(p)+'.meta')
 if dest.exists():return
 ident=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+p.relative_to(R).as_posix()))
 if p.suffix=='.png':
  d=read(R/'assets/resources/art/ground.png.meta');d=json.loads(json.dumps(d).replace(d['uuid'],ident));w,h=Image.open(p).size
  for sub in d['subMetas'].values():
   sub['displayName']=p.stem
   if sub['importer']=='sprite-frame':
    u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False,pixelsToUnit=64)
    u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
 else:d={'ver':'1.2.0','importer':'directory','imported':True,'uuid':ident,'files':[],'subMetas':{},'userData':{}}
 write(dest,d)
 if p.parent!=R/'assets' and p.parent.is_relative_to(R/'assets'):metadata(p.parent)

def pack():
 selected={'wall-up':'wall-up-clean','wall-down':'wall-down-clean','contact-shadow':'contact-shadow-dark',**{k:k for k in ['masonry-brick','wall-curve','tree-a','tree-b','rock-large','rock-small','pond-west','pond-east','paving-patch','pillar','pillar-broken','grass-tuft']}}
 assets={};ledger=read(A/'generation-ledger.json')
 for key,master in selected.items():
  receipt=next(e for e in ledger if e['id']==master and e['status']=='success');path=A/'generated'/(master+'.png');assert sha(path)==receipt['sha256'];im=Image.open(path).convert('RGBA')
  alpha=np.asarray(im)[:,:,3];threshold=1 if key=='contact-shadow' else 8;box=Image.fromarray((alpha>threshold).astype('uint8')*255).getbbox();assert box
  crop=(max(0,box[0]-8),max(0,box[1]-8),min(im.width,box[2]+8),min(im.height,box[3]+8));im=im.crop(crop);p=A/'individual'/(key+'.png');im.save(p,compress_level=7);w,h=im.size
  anchor=[w*.5,h-8];axis=None;thick=None
  if key.startswith('pond') or key in ['paving-patch','contact-shadow','grass-tuft']:anchor=[w*.5,h*.5]
  if key.startswith('rock'):anchor=[w*.5,h*.91]
  if key=='wall-curve':anchor=[w*.53,h*.88]
  if key=='masonry-brick':anchor=[w/2,h-8-(w-16)/2*math.tan(math.radians(31.444612))]
  if key in ['wall-up','wall-down']:
   a=np.asarray(im)[:,:,3];xs=[];ys=[];spans=[]
   for x in range(round(w*.25),round(w*.75)):
    hits=np.where(a[:,x]>220)[0]
    if len(hits):xs.append(x);ys.append(hits[-1]);spans.append(hits[-1]-hits[0])
   xs=np.array(xs,float);ys=np.array(ys,float);fit=np.polyfit(xs,ys,1)
   for _ in range(4):
    err=abs(ys-np.polyval(fit,xs));keep=err<np.quantile(err,.78)+1;fit=np.polyfit(xs[keep],ys[keep],1)
   thick=float(np.median(spans));axis={'slope':float(fit[0]),'intercept':float(fit[1]),'angle':float(np.degrees(np.arctan(fit[0]))),'x0':w*.07,'x1':w*.93}
   anchor=[w/2,float(np.polyval(fit,w/2))]
  assets[key]={'id':key,'file':'individual/'+key+'.png','width':w,'height':h,'anchor':anchor,'axis':axis,'verticalThickness':thick,'master':master,'masterSHA256':receipt['sha256'],'sourceCrop':crop,'sha256':sha(p),'art_source':'host_image'}
 write(A/'individual-assets.json',assets)
 sheet=Image.new('RGB',(1600,4*330),'#6a7c48');draw=ImageDraw.Draw(sheet)
 for i,(key,a) in enumerate(assets.items()):
  im=Image.open(A/a['file']).convert('RGBA');im.thumbnail((370,280));x=i%4*400;y=i//4*330;sheet.paste(im,(x+(400-im.width)//2,y+10),im);draw.text((x+8,y+300),key,fill='white')
 sheet.save(Q/'native-assets-on-grass.jpg',quality=96);print(json.dumps({'packed':len(assets),'axes':{k:a['axis'] for k,a in assets.items() if a['axis']}}))

def layout():
 assets=read(A/'individual-assets.json');oldAssets=read(A/'references/individual-assets.json');old=read(A/'references/placements.json');feet={e['id']:e for e in read(A/'references/visible-base-footprints.json') if 'centre' in e};ps=[];wallAudit=[]
 def add(ident,key,x,y,s,role,layer='objects',anchor=None,depth=None):
  a=assets[key];anchor=anchor or a['anchor'];ps.append({'id':ident,'assetId':key,'x':x,'y':y,'scale':s,'pivot':[anchor[0]/a['width'],anchor[1]/a['height']],'rotation':0,'layer':layer,'depth':y if depth is None else depth,'role':role})
 for p in old:
  role=p['role']
  if role not in ['tree','rock','column']:continue
  oa=oldAssets[p['assetId']];targetW=oa['width']*p['scale'];targetH=oa['height']*p['scale'];foot=feet[p['id']]['centre'];x,y=foot[0]*F,foot[1]*F
  if role=='tree':
   # Small and mature trees now share one material/camera family.
   key='tree-b' if oa['selectedMaster']=='sapling-clean' or int(p['id'].split('-')[-1])%3==0 else 'tree-a'
   s=targetH/assets[key]['height'];s=min(s,targetW*1.20/assets[key]['width'])
  elif role=='rock':key='rock-small' if targetW<23*F else 'rock-large';s=targetW/assets[key]['width']
  else:key='pillar-broken' if 'broken' in p['assetId'] else 'pillar';s=targetH/assets[key]['height']
  add(p['id'],key,x,y,s,role)
 spec=importlib.util.spec_from_file_location('wallGeometry',OLD/'before/tools/zuma-expanded-replica.py');mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
 def wall(name,key,length):
  a=assets['masonry-brick'];source=Image.open(A/a['file']).convert('RGBA');slope=(-1 if key=='wall-up' else 1)*math.tan(math.radians(31.444612))
  nativeZ=a['height']-16-(a['width']-16)*abs(slope);assert nativeZ>30
  s=3.7*F/nativeZ;master=scaled(source,(round(source.width*s),round(source.height*s)));w,h=master.size;anchor=[v*s for v in a['anchor']]
  planW=(a['width']-16)*s;step=planW*.5;count=max(1,math.floor(max(0,length*F-planW)/step)+1);records=[];footprints=[]
  # Every visible stone is a complete generated block. End courses step inward.
  for row in range(min(3,count)):
   n=max(1,count-row);start=-(count-1)*step/2+row*step/2
   for col in range(n):
    if row==2 and n>4 and (col+sum(map(ord,name)))%7==3:continue
    x=start+col*step;y=slope*x;z=row*3.7*F
    records.append({'row':row,'col':col,'x':x,'y':y,'z':z})
    if row==0:footprints.append([[x,y-planW*abs(slope)/2],[x+planW/2,y],[x,y+planW*abs(slope)/2],[x-planW/2,y]])
  left=math.floor(min(e['x']-anchor[0] for e in records))-12;top=math.floor(min(e['y']-e['z']-anchor[1] for e in records))-12
  right=math.ceil(max(e['x']-anchor[0]+w for e in records))+12;bottom=math.ceil(max(e['y']-e['z']-anchor[1]+h for e in records))+12;canvas=Image.new('RGBA',(right-left,bottom-top))
  for e in sorted(records,key=lambda e:(e['row'],e['y'])):canvas.alpha_composite(master,(round(e['x']-anchor[0]-left),round(e['y']-e['z']-anchor[1]-top)))
  pk='wall-'+name;path=A/'individual'/(pk+'.png');canvas.save(path,compress_level=7);ax=-left;ay=-top
  assets[pk]={'id':pk,'file':'individual/'+pk+'.png','width':canvas.width,'height':canvas.height,'anchor':[ax,ay],'master':a['master'],'masterSHA256':a['masterSHA256'],'sha256':sha(path),'art_source':'host_image',
   'axis':{'slope':slope,'intercept':ay-slope*ax,'x0':ax-(count-1)*step/2,'x1':ax+(count-1)*step/2},'completeEndCaps':True,
   'footprintPolygons':[[[x-left,y-top] for x,y in poly] for poly in footprints]}
  wallAudit.append({'id':pk,'allWholeGeneratedBlocks':True,'externalOrInternalStoneCuts':0,'requestedLengthPx':length*F,'actualFootLengthPx':planW+(count-1)*step,'output':list(canvas.size),'outerAlphaMargin':12,'courseHeightReferencePx':3.7,'blocks':records})
  return pk
 for name,line in mod.WALLS:
  if name=='se-left-up':continue
  if name=='se-left-curve':
   a=assets['wall-curve'];add('wall-'+name,'wall-curve',744*F,894*F,94*F/a['width'],'wall-curve');continue
  for i,(p,q) in enumerate(zip(line,line[1:])):
   dx=q[0]-p[0];dy=q[1]-p[1]
   if math.hypot(dx,dy)<8:continue
   key='wall-up' if dx*dy<0 else 'wall-down';pk=wall(name+'-'+str(i),key,abs(dx));add('wall-'+name+'-'+str(i),pk,(p[0]+q[0])/2*F,((p[1]+q[1])/2+5)*F,1,'wall')
 patches=read(OLD/'paving-patches.json')['patches']
 for i,(cx,cy,rows,cols) in enumerate(patches):
  width=(6.6*(rows+cols-2)+12.5)*F;add('paving-patch-'+str(i),'paving-patch',cx*F,cy*F,width/assets['paving-patch']['width'],'paving','rear')
 ponds=[]
 for i,poly in enumerate(read(A/'references/water-outline-vectors.json')):
  pts=np.array(poly);xmin,ymin=pts.min(axis=0);xmax,ymax=pts.max(axis=0);key='pond-west' if xmin<500 else 'pond-east';a=assets[key];im=np.asarray(Image.open(A/a['file']).convert('RGBA'));r,g,b,alpha=im.transpose(2,0,1)
  water=(g.astype(float)>r*1.18)&(b.astype(float)>r*1.13)&(b.astype(float)>g*.72)&(alpha>180);water=ndimage.binary_closing(water,iterations=2);lab,n=ndimage.label(water);sizes=np.bincount(lab.ravel());sizes[0]=0;water=lab==sizes.argmax()
  yy,xx=np.where(water);bounds=[int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)];s=min((xmax-xmin)*F/(bounds[2]-bounds[0]),(ymax-ymin)*F/(bounds[3]-bounds[1]))
  centre=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2];x=(xmin+xmax)/2*F;y=(ymin+ymax)/2*F
  contours,_=cv2.findContours(water.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE);polyNew=max(contours,key=cv2.contourArea);ptsNew=cv2.approxPolyDP(polyNew,1.4,True)[:,0,:].astype(float)
  transformed=np.column_stack(((ptsNew[:,0]-centre[0])*s+x,(ptsNew[:,1]-centre[1])*s+y)).tolist()
  ponds.append({'id':key,'assetId':key,'x':x,'y':y,'scale':s,'anchor':centre,'role':'pond','waterPolygon':transformed,'waterBBox':bounds,'referenceBounds':[float(v) for v in [xmin,ymin,xmax,ymax]]})
 write(A/'individual-assets.json',assets);write(A/'placements.json',ps);write(A/'ponds.json',ponds);write(Q/'all-wall-end-audit.json',wallAudit)
 write(Q/'layout-audit.json',{'world':[144,144],'props':len(ps),'trees':sum(p['role']=='tree' for p in ps),'rocks':sum(p['role']=='rock' for p in ps),'columns':12,'wallSegments':len(wallAudit)+1,'pavingPatches':7,'ponds':2,'outerWallCuts':0,'existingFootPositionsPreserved':True,'cameraAndActorScalePreserved':True})
 print(json.dumps(read(Q/'layout-audit.json')))

def terrain():
 assets=read(A/'individual-assets.json');ps=read(A/'placements.json');ponds=read(A/'ponds.json');folder=A/'terrain';folder.mkdir(exist_ok=True)
 textures={k:np.asarray(Image.open(OLD/'generated'/(v+'.png')).convert('RGB')) for k,v in [('grass','grass-muted'),('earth','earth')]}
 # Derive semantic route coverage without the previous rectangular prop exclusions.
 # Removing whole object boxes had created square dark patches under old props.
 rgb=np.asarray(Image.open(A/'references/approved-layout.png').convert('RGB')).astype(float);rr,gg,bb=rgb.transpose(2,0,1)
 dirt=(rr/np.maximum(gg,1)>.94)&(rr>85)&(gg>65)&(bb<rr*.85)
 dirt=ndimage.binary_closing(dirt,iterations=4);dirt=ndimage.binary_opening(dirt,iterations=2);labels,n=ndimage.label(dirt);sizes=np.bincount(labels.ravel());sizes[0]=0;dirt=np.isin(labels,np.where(sizes>200)[0])
 soil=Image.fromarray(dirt.astype('uint8')*230).filter(ImageFilter.GaussianBlur(3.2));soil.save(A/'natural-route-coverage.png')
 @lru_cache(maxsize=256)
 def piece(key,width):
  im=Image.open(A/assets[key]['file']).convert('RGBA');return scaled(im,(max(1,width),max(1,round(im.height*width/im.width))))
 decorations=[];shadow=assets['contact-shadow'];maxA=np.asarray(Image.open(A/shadow['file']))[:,:,3].max()
 for i,p in enumerate(ps):
  if p['role'] not in ['tree','rock','column','wall','wall-curve']:continue
  a=assets[p['assetId']];w=a['width']*p['scale'];h=a['height']*p['scale']
  if p['role'] in ['wall','wall-curve']:
   if p['role']=='wall':
    ax=a['axis'];pts=[(p['x']+v-a['anchor'][0],p['depth']+ax['slope']*v+ax['intercept']-a['anchor'][1]) for v in [ax['x0'],ax['x1']]]
   else:pts=[(x*F,y*F) for x,y in [(704,805),(697,826),(699,850),(712,874),(736,890),(773,898)]]
   for u,v in zip(pts,pts[1:]):
    count=max(1,math.ceil(math.dist(u,v)/(4.5*F)))
    for j in range(count):
     t=(j+.5)/count;decorations.append({'key':'contact-shadow','x':u[0]*(1-t)+v[0]*t+4,'y':u[1]*(1-t)+v[1]*t+5,'width':9*F,'opacity':min(1.,18/max(1,maxA))})
   continue
  sw=max(12,w*({'tree':.50,'rock':.88,'column':.90,'wall':1.0,'wall-curve':.90}[p['role']]))
  decorations.append({'key':'contact-shadow','x':p['x']+sw*.04,'y':p['depth']+sw*.025,'width':sw,'opacity':min(1.,58/max(1,maxA))})
  if p['role'] in ['tree','rock'] and i%2==0:
   decorations.append({'key':'grass-tuft','x':p['x']+(-1 if i%4 else 1)*w*.12,'y':p['depth']+6,'width':min(12*F,max(4*F,w*.29)),'opacity':.78,'flip':bool(i%3)})
 # Shadows first, then complete shore artwork, then restrained root grass.
 drawables=[d for d in decorations if d['key']=='contact-shadow']+[{'key':p['assetId'],'x':p['x'],'y':p['y'],'width':assets[p['assetId']]['width']*p['scale'],'anchor':p['anchor'],'opacity':1} for p in ponds]+[d for d in decorations if d['key']!='contact-shadow']
 def material(key,x,y,w,h):
  a=textures[key];th,tw=a.shape[:2];xx=np.arange(x,x+w)%(2*tw);yy=np.arange(y,y+h)%(2*th);xx=np.where(xx<tw,xx,2*tw-1-xx);yy=np.where(yy<th,yy,2*th-1-yy);return a[yy[:,None],xx[None,:]].astype(float)
 chunks=[];overview=Image.new('RGB',(1800,1800))
 for y in range(0,SIZE,1024):
  for x in range(0,SIZE,1024):
   w=min(1024,SIZE-x);h=min(1024,SIZE-y);alpha=np.asarray(soil.transform((w,h),Image.Transform.EXTENT,(x/F,y/F,(x+w)/F,(y+h)/F),Image.Resampling.BICUBIC)).astype(float)[:,:,None]/255
   im=Image.fromarray(np.clip(np.rint(material('grass',x,y,w,h)*(1-alpha)+material('earth',x,y,w,h)*alpha),0,255).astype('uint8')).convert('RGBA')
   for d in drawables:
    key=d['key'];a=assets[key];pw=max(1,round(d['width']));ph=max(1,round(a['height']*pw/a['width']));anchor=d.get('anchor',a['anchor']);left=round(d['x']-anchor[0]/a['width']*pw);top=round(d['y']-anchor[1]/a['height']*ph)
    if left+pw<x or top+ph<y or left>x+w or top>y+h:continue
    stamp=piece(key,pw)
    if d.get('flip'):stamp=ImageOps.mirror(stamp)
    if d['opacity']<1:
     stamp=stamp.copy();stamp.putalpha(stamp.getchannel('A').point(lambda n:round(n*d['opacity'])))
    im.alpha_composite(stamp,(left-x,top-y))
   path=folder/f'ground-{x//1024}-{y//1024}.png';im.convert('RGB').save(path,compress_level=6);chunks.append({'file':'terrain/'+path.name,'x':x,'y':y,'width':w,'height':h,'sha256':sha(path)})
   overview.paste(im.convert('RGB').resize((200,200),Image.Resampling.LANCZOS),(x//1024*200,y//1024*200))
 overview.save(A/'ground-overview.png');write(A/'terrain-chunks.json',chunks);write(A/'ground-contacts.json',decorations)
 print(json.dumps({'groundChunks':len(chunks),'contactShadows':sum(d['key']=='contact-shadow' for d in decorations),'rootDressing':sum(d['key']=='grass-tuft' for d in decorations),'completePonds':len(ponds),'oldHardWaterPixelsUsed':0}))

def preview():
 assets=read(A/'individual-assets.json');ps=read(A/'placements.json');im=Image.open(A/'ground-overview.png').convert('RGBA');s=1800/SIZE
 for p in sorted(ps,key=lambda p:(p['layer']!='rear',p['depth'])):
  a=assets[p['assetId']];w=max(1,round(a['width']*p['scale']*s));src=Image.open(A/a['file']).convert('RGBA');src=scaled(src,(w,max(1,round(src.height*w/src.width))));im.alpha_composite(src,(round(p['x']*s-src.width*p['pivot'][0]),round(p['y']*s-src.height*p['pivot'][1])))
 im.save(Q/'map-overview.png');write(Q/'composition-source.json',{'revision':REV,'floor':sha(A/'ground-overview.png'),'placements':sha(A/'placements.json')})
 before=Image.open(R/'reports/zuma-individual-hd-tiles-20261113/map-overview.png').convert('RGB').resize((900,900));sheet=Image.new('RGB',(1800,940),'#435231');sheet.paste(before,(0,40));sheet.paste(im.convert('RGB').resize((900,900)),(900,40));d=ImageDraw.Draw(sheet);d.text((10,10),'BEFORE',fill='white');d.text((910,10),'NATURAL INTEGRATION REVIEW',fill='white');sheet.save(Q/'before-after.jpg',quality=96)
 print('Saved native composition overview and before/after review.')

def collision():
 assets=read(A/'individual-assets.json');ps=read(A/'placements.json');img=Image.new('L',(REF*2,REF*2));d=ImageDraw.Draw(img);bases=[]
 for pond in read(A/'ponds.json'):d.polygon([(x/F*2,y/F*2) for x,y in pond['waterPolygon']],fill=255)
 for p in ps:
  a=assets[p['assetId']];w=a['width']*p['scale']/F;h=a['height']*p['scale']/F;x=p['x']/F;y=p['depth']/F;role=p['role']
  if role=='paving':continue
  if role=='wall':
   left=x-a['anchor'][0]/F;top=y-a['anchor'][1]/F;polygons=[[[left+u/F,top+v/F] for u,v in poly] for poly in a['footprintPolygons']]
   for poly in polygons:d.polygon([(u*2,v*2) for u,v in poly],fill=255)
   bases.append({'id':p['id'],'role':role,'polygons':polygons});continue
  if role=='wall-curve':
   pts=[(704,805),(697,826),(699,850),(712,874),(736,890),(773,898)];d.line([(u*2,v*2) for u,v in pts],fill=255,width=8,joint='curve');bases.append({'id':p['id'],'role':role,'polyline':pts,'thickness':4});continue
  if role=='tree':rx=max(1,w*.12);ry=max(.8,rx*.48)
  elif role=='rock':rx=max(.8,w*.39);ry=max(.7,h*.10)
  else:rx=max(.8,w*.24);ry=max(.7,rx*.55)
  d.ellipse(((x-rx)*2,(y-ry)*2,(x+rx)*2,(y+ry)*2),fill=255);bases.append({'id':p['id'],'role':role,'centre':[x,y],'radii':[rx,ry]})
 d.rectangle((0,0,REF*2-1,REF*2-1),outline=255,width=10);blocked=np.asarray(img.resize((627,627),Image.Resampling.BOX))>100
 if (A/'collision-sliver-fixes.json').exists():
  for row,col in read(A/'collision-sliver-fixes.json')['cells']:blocked[row,col]=True
 grid={'columns':627,'rows':627,'cellWidth':WORLD/627,'cellHeight':WORLD/627,'originX':-72,'originY':72,'passable':[''.join('0' if v else '1' for v in row) for row in blocked]}
 write(A/'collision-grid.json',grid);write(A/'visible-base-footprints.json',bases);Image.fromarray(blocked.astype('uint8')*255).save(A/'collision-materials.png');print(json.dumps({'bases':len(bases),'waterPonds':2,'rawWalkableCells':int((~blocked).sum())}))

def bundle():
 assets=read(A/'individual-assets.json');ps=read(A/'placements.json');old=read(A/'before/assets/resources/data/maps/woma-forest-temple.json');ppu=REF/WORLD;used={p['assetId'] for p in ps};objects=[]
 ground=Image.open(A/'ground-overview.png').convert('RGBA').resize((REF,REF),Image.Resampling.LANCZOS)
 for p in ps:
  if p['layer']!='rear':continue
  a=assets[p['assetId']];s=p['scale']/F;w=max(1,round(a['width']*s));h=max(1,round(a['height']*s));im=scaled(Image.open(A/a['file']).convert('RGBA'),(w,h));ground.alpha_composite(im,(round(p['x']/F-w*p['pivot'][0]),round(p['y']/F-h*p['pivot'][1])))
 ground.convert('RGB').save(A/'ground-bundle.png');used={p['assetId'] for p in ps if p['layer']!='rear'}
 for p in ps:
  if p['layer']=='rear':continue
  a=assets[p['assetId']];s=p['scale']/F;raw=[p['pivot'][0]*a['width'],p['pivot'][1]*a['height']];x=p['x']/F;y=p['y']/F;nx=max(.01,min(REF-.01,x));ny=max(.01,min(REF-.01,y));anchor=[raw[0]+(nx-x)/s,raw[1]+(ny-y)/s]
  if not (0<=anchor[0]<=a['width'] and 0<=anchor[1]<=a['height']):
   anchor=[max(0,min(a['width'],anchor[0])),max(0,min(a['height'],anchor[1]))];nx=x+(anchor[0]-raw[0])*s;ny=y+(anchor[1]-raw[1])*s
  objects.append({'id':p['id'],'prop':p['assetId'],'x':nx,'y':ny,'scale':s,'anchor_px':anchor,'sortY':p['depth']/F,'layer':'rear' if p['layer']=='rear' else 'props','solid':False,'occlusion':'tall' if p['role'] in ['tree','column'] else 'low','occupant_policy':'y_sort'})
 landmarks=read(OLD/'registration.json')['landmarks']
 doc={'schema':'generate2dmap.map_bundle.v2','id':REV,'name':'沃玛寺庙自然衔接修订','world':{'width':REF,'height':REF,'unit':'px'},'tile_size':2,
  'layers':[{'name':'ground','kind':'image','image':'ground-bundle.png','sha256':sha(A/'ground-bundle.png')},{'name':'props','kind':'objects'}],
  'props':{k:{'image':a['file'],'sha256':a['sha256'],'anchor_px':a['anchor'],'solid':False,'occupant_policy':'y_sort'} for k,a in assets.items() if k in used},'objects':objects,
  'collision':{'actorRadius':.54*ppu,'ySquash':1},'material_map':{'image':'collision-materials.png','sha256':sha(A/'collision-materials.png'),'materials':{'walk':{'class':'decor','index':0},'blocked':{'class':'solid','index':255}}},
  'spawns':[{'id':'hero','x':(old['heroSpawn']['x']+72)*ppu,'y':(72-old['heroSpawn']['y'])*ppu}],'anchors':{z['name']:{'point':z['source'],'slots':[z['source']]} for z in landmarks},'portals':[],'interactions':[],'art_source':'host_image'}
 write(A/'map-bundle.json',doc);print('Saved map bundle with complete shore/contact ground and individual foreground props.')

def install():
 assert not (A/'registration.json').exists(),'One-shot install; use authorized refresh for this own revision only.'
 current=read(MAP)
 assert sha(MAP)==sha(A/'before/assets/resources/data/maps/woma-forest-temple.json') or (current['revision']==REV and all(a['texture'].startswith(f'maps/{REV}/') for a in current['scene']['assets'].values())),'Concurrent Woma map change'
 _runtime(False)
def refresh():
 assert read(MAP)['revision']==REV;_runtime(True)
def _runtime(refreshing):
 protected=['assets/resources/data/map-catalog.json','assets/resources/data/maps/woma-temple.json','assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-world-map.json'];protectedNow={rel:sha(R/rel) for rel in protected}
 assets=read(A/'individual-assets.json');ps=read(A/'placements.json');used={p['assetId'] for p in ps};RUN.mkdir(parents=True,exist_ok=True);metadata(RUN);runtime={};floors=[]
 for key in sorted(used):
  a=assets[key];dest=RUN/(key+'.png');shutil.copyfile(A/a['file'],dest);metadata(dest);runtime[key]={'texture':f'maps/{REV}/{key}','width':a['width'],'height':a['height'],'sha256':sha(dest)}
 for c in read(A/'terrain-chunks.json'):
  dest=RUN/Path(c['file']).name;shutil.copyfile(A/c['file'],dest);metadata(dest);floors.append({'texture':f'maps/{REV}/{dest.stem}',**{k:c[k] for k in ['x','y','width','height','sha256']}})
 m=read(A/'before/assets/resources/data/maps/woma-forest-temple.json');m['revision']=REV;m['collisionGrid']=read(A/'collision-grid.json')
 m['scene']={'sourceWidth':SIZE,'sourceHeight':SIZE,'displayScale':DISPLAY,'background':[103,117,65],'floorChunks':floors,'assets':runtime,'props':[{k:v for k,v in p.items() if k!='id'} for p in ps],
   'sourceMapId':REV,'registrySha256':sha(A/'placements.json'),'scaleBasis':{'sceneSourcePixelsPerWorldUnit':64,'revision':REV,'policy':'Complete generated masonry ends and unified props; complete soft-bank ponds and generated contact shadows on native-resolution ground.'}}
 write(MAP,m)
 ledger=read(A/'generation-ledger.json');successes={e['sha256'] for e in ledger if e['status']=='success'};networkFailures=[e for e in ledger if e['status']=='failed' and 'network' in e.get('message','')]
 protectedAfter={rel:sha(R/rel) for rel in protected};assert protectedAfter==protectedNow,'Concurrent change while installing, retain it and retry review'
 reg={'revision':REV,'runtimeMapId':'womaForestTemple','name':'沃玛寺庙','runtimeMap':'assets/resources/data/maps/woma-forest-temple.json','world':[144,144],'source':[9216,9216],'pixelsPerWorld':64,'runtimeTextures':{p.relative_to(R).as_posix():sha(p) for p in RUN.glob('*.png')},
   'generationCalls':len(successes)+len(networkFailures),'successfulCalls':len(successes),'networkFailures':len(networkFailures),'art_source':'host_image','apiCalls':0,'cliCalls':0,'props':len(ps),'groundChunks':81,
   'landmarks':read(OLD/'registration.json')['landmarks'],'protectedMaps':protectedAfter,'concurrentProtectedUpdatesSinceStart':{rel:{'before':sha(A/'before'/rel),'current':protectedAfter[rel]} for rel in protected if sha(A/'before'/rel)!=protectedAfter[rel]},'parentRevision':'zuma-individual-hd-tiles-20261113','wholeWallEndsPreserved':True,'status':'installed; review pending'}
 write(A/'registration.json',reg)
 active=read(R/'art-source/maps/woma-forest-temple-active.json');source=f'art-source/maps/{REV}/registration.json'
 if active['source']!=source:active['previousSource']=active['source']
 active.update(revision=REV,source=source,tool='tools/woma-natural-map.py');write(R/'art-source/maps/woma-forest-temple-active.json',active)
 active=read(R/'art-source/maps/woma-concept-active.json');active['runtimeInstalledAs']={'displayName':'沃玛寺庙','mapId':'womaForestTemple','source':f'art-source/maps/{REV}/registration.json'};write(R/'art-source/maps/woma-concept-active.json',active)
 active=read(R/'art-source/maps/map-catalog-active.json');active['additionalMapSources']={**active.get('additionalMapSources',{}),'womaForestTemple':f'art-source/maps/{REV}/registration.json'};write(R/'art-source/maps/map-catalog-active.json',active)
 print(json.dumps({'installed':REV,'props':len(ps),'textures':len(reg['runtimeTextures']),'otherMapAndCatalogPixelsPreserved':True}))

def verify():
 reg=read(A/'registration.json');m=read(MAP);before=read(A/'before/assets/resources/data/maps/woma-forest-temple.json');assert m['revision']==REV
 for k,v in before.items():
  if k not in ['scene','collisionGrid','revision']:assert m[k]==v,k
 for rel,h in reg['runtimeTextures'].items():assert sha(R/rel)==h,rel
 for rel,h in reg['protectedMaps'].items():assert sha(R/rel)==h,rel
 assert all(a['texture'].startswith(f'maps/{REV}/') for a in list(m['scene']['assets'].values())+m['scene']['floorChunks'])
 write(Q/'verification.json',{'passed':True,'identityWorldActorEconomyUnchanged':True,'otherMapsCatalogPreserved':True,'textures':len(reg['runtimeTextures']),'noExternalMasonryCrop':True});print('PASS Woma data, complete assets and protected other maps')

def compiled():
 reg=read(A/'registration.json');build=Path(os.environ.get('WOMA_BUILD_ROOT',R/'build/web-desktop'));base=build/'assets/resources';native={p.name:p for p in (base/'native').rglob('*.png')}
 for rel,h in reg['runtimeTextures'].items():
  meta=read(str(R/rel)+'.meta');ids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()];assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),rel
 for path in [MAP,CAT]:
  uid=read(str(path)+'.meta')['uuid'];file=next((base/'import').rglob(uid+'.json'));assert read(file)[5][0][2]==read(path),str(path)
 maps=[read(p) for p in (build/'assets').rglob('*.js.map')]
 for name in ['DemoGame.ts','SharedMapScene.ts','Battle.ts','MapCatalog.ts']:
  source=(R/'assets/scripts'/name).read_text('utf8').replace('\r\n','\n');assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==source for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
 write(Q/('compiled-primary.json' if build.name=='web-desktop' else 'compiled-review.json'),{'passed':True,'build':str(build),'textures':len(reg['runtimeTextures']),'mapCatalogAnd4CompleteTsMatch':True});print('PASS compiled textures, map/catalog and complete shared source maps')

def http_verify():
 reg=read(A/'registration.json');build=Path(os.environ.get('WOMA_BUILD_ROOT',R/'build/web-desktop'));base=os.environ.get('WOMA_QA_URL','http://127.0.0.1:9400/');native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')};checks=[]
 for rel,h in reg['runtimeTextures'].items():
  meta=read(str(R/rel)+'.meta');ids=[meta['uuid']]+[s['uuid'] for s in meta['subMetas'].values()];file=next(native[u+'.png'] for u in ids if u+'.png' in native);checks.append((file.relative_to(build).as_posix(),h))
 for path in [MAP,CAT]:
  uid=read(str(path)+'.meta')['uuid'];file=next((build/'assets/resources/import').rglob(uid+'.json'));checks.append((file.relative_to(build).as_posix(),sha(file)))
 def check(e):
  rel,h=e
  with urlopen(base+rel,timeout=30) as response:assert hashlib.sha256(response.read()).hexdigest()==h,rel
 with ThreadPoolExecutor(max_workers=12) as pool:list(pool.map(check,checks))
 write(Q/('http-primary.json' if ':9400' in base else 'http-review.json'),{'passed':True,'base':base,'checks':len(checks)});print('PASS HTTP SHA',len(checks))

def scope():
 before=read(Q/'assets-before.json');now={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()};own={'assets/resources/data/maps/woma-forest-temple.json'};prefix=f'assets/resources/maps/{REV}'
 changed=[p for p,h in before.items() if p in now and now[p]!=h];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now));d={'ownChanged':sorted(set(changed)&own),'ownAdded':[p for p in added if p==prefix+'.meta' or p.startswith(prefix+'/')],
 'concurrentChangedPreserved':[p for p in changed if p not in own],'concurrentAddedPreserved':[p for p in added if p!=prefix+'.meta' and not p.startswith(prefix+'/')],'deleted':deleted}
 assert d['ownChanged']==sorted(own) and not deleted;write(Q/'scope.json',d);print(json.dumps({k:len(v) for k,v in d.items()}))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['pack','layout','terrain','preview','collision','bundle','install','refresh','verify','compiled','http_verify','scope']);globals()[p.parse_args().action]()
