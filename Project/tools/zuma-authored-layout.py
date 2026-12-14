"""Authored forest ridges, linked clearings and temple courts using unchanged sprites."""
from pathlib import Path
import json,math,hashlib,copy,shutil,importlib.util,argparse,os
from functools import lru_cache
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage
import cv2
R=Path(__file__).resolve().parents[1];REV='zuma-topheroes-authored-layout-20261115';PARENT='zuma-native-tile-scale-20261114'
A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV;RUN=R/'assets/resources/maps'/REV
MAP=R/'assets/resources/data/maps/woma-temple.json';CAT=R/'assets/resources/data/map-catalog.json'
REF=1000;SIZE=16384;PPU=64;WORLD=256;GRID=1024;CELL=.25;RAD=.54
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
sp=importlib.util.spec_from_file_location('native_parent',R/'tools/zuma-native-tile-scale.py');parent=importlib.util.module_from_spec(sp);sp.loader.exec_module(parent)
legacy=parent.old;legacy.REV=REV;legacy.ART=A;legacy.REPORT=Q;legacy.OUTPUT=O;legacy.RUN=RUN
meta=legacy.meta
def pending():
 assert not (A/'registration.json').exists(),'Installed revision frozen; create a successor.'
def world(x,y):return {'x':x/REF*256-128,'y':128-y/REF*256}
def ref(x,y):return [(x+128)/256*REF,(128-y)/256*REF]
def curve(points,closed=True,steps=12):
 ps=np.array(points,float);out=[];n=len(ps)
 for i in range(n if closed else n-1):
  p0=ps[(i-1)%n] if closed or i else ps[0];p1=ps[i];p2=ps[(i+1)%n];p3=ps[(i+2)%n] if closed or i+2<n else ps[-1]
  for t in np.linspace(0,1,steps,endpoint=False):out.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t))
 if not closed:out.append(ps[-1])
 return np.array(out)

# The user's latest direction is the open arena / broad connector rhythm of
# Top Heroes' lava map, using this woodland kit, not dense forest filling.
ROOMS=[
 [(83,794),(179,733),(310,779),(337,861),(267,924),(144,916),(83,871)],
 [(72,221),(205,142),(333,176),(397,245),(395,350),(333,421),(178,455),(79,393)],
 [(332,506),(472,425),(612,469),(661,562),(623,674),(492,727),(359,674),(318,591)],
 [(623,232),(744,159),(905,225),(933,327),(858,406),(726,413),(630,352)],
 [(420,348),(500,285),(597,302),(676,350),(703,412),(658,488),(550,515),(470,465),(411,414)],
 [(695,521),(810,459),(929,501),(970,598),(933,694),(830,745),(725,712),(677,630)],
 [(688,794),(801,741),(925,792),(958,870),(895,940),(760,937),(681,870)],
 [(155,515),(235,469),(314,512),(325,585),(278,656),(196,658),(143,598)],
 [(96,640),(174,600),(273,625),(315,706),(280,769),(165,788),(94,730)]
]
def chamfer(ps,t=.13):
 ps=np.array(ps,float);out=[]
 for i,p in enumerate(ps):out.extend([p*(1-t)+ps[i-1]*t,p*(1-t)+ps[(i+1)%len(ps)]*t])
 return np.array(out)
FORESTS=[
 [(20,20),(210,22),(368,33),(400,78),(347,111),(264,95),(204,124),(126,108),(66,148),(22,164)],
 [(429,20),(979,20),(980,179),(936,210),(901,173),(852,187),(829,152),(751,167),(708,140),(653,171),(599,126),(539,140),(490,110),(425,117)],
 [(451,157),(525,141),(608,174),(635,239),(605,283),(623,327),(580,380),(530,407),(482,386),(461,332),(444,282)],
 [(20,133),(62,158),(67,230),(50,285),(61,353),(43,414),(69,470),(92,512),(73,566),(58,611),(52,700),(62,772),(44,843),(67,913),(35,980),(20,980)],
 [(277,519),(329,492),(367,505),(401,535),(400,579),(442,607),(451,641),(425,679),(391,651),(360,609),(319,589),(290,557)],
 [(294,641),(337,620),(365,638),(380,692),(366,754),(392,795),(360,836),(314,826),(289,773),(309,725)],
 [(61,785),(125,795),(162,773),(229,791),(273,840),(284,901),(359,930),(360,980),(66,980)],
 [(434,458),(492,426),(542,444),(557,487),(545,511),(506,519),(478,548),(444,532)],
 [(623,404),(686,386),(747,402),(754,446),(722,483),(752,521),(744,568),(763,610),(735,665),(681,658),(653,621),(663,573),(639,547),(652,510),(616,472)],
 [(469,679),(534,651),(579,679),(616,668),(657,706),(657,753),(713,778),(721,830),(675,863),(626,844),(600,888),(540,906),(506,877),(489,822),(452,801),(465,752)],
 [(915,238),(980,220),(983,429),(953,464),(914,418),(893,363),(901,317)],
 [(960,689),(982,676),(982,979),(944,971),(918,928),(926,877),(911,820),(928,770)],
 [(494,952),(547,933),(616,954),(683,930),(734,943),(791,932),(855,963),(896,947),(952,967),(980,980),(494,980)]
]
LAKES=[[(150,133),(273,146),(332,201),(350,281),(325,355),(345,424),(306,489),(267,556),(172,545),(115,469),(65,422),(74,321),(110,247),(82,194)],
 [(876,415),(940,446),(939,526),(960,573),(918,627),(923,694),(858,730),(807,698),(786,644),(809,585),(780,526),(819,476)],
 [(752,805),(805,780),(860,791),(889,837),(873,886),(813,905),(753,879),(726,841)]]
ISLANDS=[(204,321,20,12),(865,534,13,8)]
ROUTES=[[(426,963),(416,865),(407,809),(418,755),(404,691),(418,636),(493,579),(577,534),(587,452),(658,392),(708,343),(740,303)],
 [(418,755),(314,785),(269,786),(240,805),(203,822)],
 [(418,636),(356,602),(346,568),(375,512),(404,451),(411,366),(388,290),(389,247),(432,204),(464,187)],
 [(464,187),(529,120),(648,190),(679,230),(685,288),(708,343)],
 [(577,534),(593,625),(611,641),(679,698),(747,736),(785,771),(800,799)],
 [(708,343),(822,370),(860,391),(849,435),(797,463),(772,504),(776,570),(774,632),(747,736)],
 [(418,755),(435,879),(496,921),(649,915),(737,925),(823,943),(897,921)],
 [(388,290),(355,195),(319,124),(201,109),(116,143),(66,176),(53,243),(45,386),(91,484),(159,565),(235,590),(304,603),(356,602)]]
ANCHORS=[('southwest-cleared-entry',169.3,690.1),('southwest-shrine-entry',203,802),('southwest-shrine-east',264,847),('northwest-forest-gap',386.1,259.1),('northwest-lake-south',250,592),('northwest-lake-west',44,383),('northern-forest-east',650,190),('northeast-west-approach',658,315),('northeast-east-approach',843,315),('northeast-altar-front',738.4,289.8),('between-guardians',739,263),('great-statue-front',749.4,253.5),('east-pool-west-bank',768,610),('east-pool-south-bank',865,757),('southeast-pool-west-bank',709,845),('southeast-pool-south-bank',814,928),('central-crossing',578,533),('south-loop',498,925),('west-loop',346,569)]

# Lava-map inspired room sequence. Existing sprites and native dimensions only.
FORESTS=[]
LAKES=[[(107,262),(150,240),(193,256),(207,298),(184,326),(201,366),(172,394),(128,380),(113,342),(94,309)],
 [(866,548),(913,530),(938,559),(924,590),(939,622),(901,654),(858,636),(847,598)],
 [(835,816),(883,803),(912,834),(900,866),(863,889),(825,870),(811,839)]]
ISLANDS=[(151,313,11,7)]
ROUTES=[[(423,924),(397,845),(340,804),(292,826)],[(340,804),(380,735),(406,667),(474,613),(538,541)],
 [(232,421),(258,489),(236,569),(230,641),(209,710),(204,759)],
 [(340,368),(397,423),(386,495),(430,549)],
 [(538,541),(586,479),(637,423),(683,361),(736,313)],
 [(365,273),(432,341),(487,387),(570,412)],
 [(628,586),(698,593),(769,603),(809,642)],
 [(805,700),(813,790),(813,849)],
 [(761,890),(684,925),(566,908),(477,834),(367,823),(295,848)],
 [(627,402),(721,448),(767,505)]]
ANCHORS=[('southwest-cleared-entry',204,706),('southwest-shrine-entry',203,802),('southwest-shrine-east',264,847),
 ('northwest-forest-gap',375,273),('northwest-lake-south',231,415),('northwest-lake-west',82,313),
 ('northern-forest-east',509,338),('northeast-west-approach',663,315),('northeast-east-approach',843,315),
 ('northeast-altar-front',738.4,289.8),('between-guardians',739,263),('great-statue-front',749.4,253.5),
 ('east-pool-west-bank',818,593),('east-pool-south-bank',896,689),('southeast-pool-west-bank',772,845),
 ('southeast-pool-south-bank',865,919),('central-crossing',538,541),('south-loop',566,908),('west-loop',236,569)]

def masks():
 pending();s=2048;f=s/REF
 playable=Image.new('L',(s,s));d=ImageDraw.Draw(playable)
 for ps in ROOMS:d.polygon([tuple(p*f) for p in chamfer(ps)],fill=255)
 for route in ROUTES:d.line([tuple(p*f) for p in curve(route,False)],width=round(54*f),fill=255,joint='curve')
 # The widened former red-box entrance is a real connected clearing.
 d.polygon([(64*f,626*f),(211*f,611*f),(280*f,653*f),(279*f,769*f),(164*f,786*f),(64*f,744*f)],fill=255)
 water=Image.new('L',(s,s));d=ImageDraw.Draw(water)
 for ps in LAKES:d.polygon([tuple(p*f) for p in chamfer(ps,.20)],fill=255)
 for x,y,rx,ry in ISLANDS:d.ellipse(((x-rx)*f,(y-ry)*f,(x+rx)*f,(y+ry)*f),fill=0)
 forest=Image.new('L',(s,s));forest.save(A/'forest-mask.png');water.save(A/'water-mask.png');playable.save(A/'playable-mask.png')
 corridor=Image.new('L',(s,s));d=ImageDraw.Draw(corridor)
 for route in ROUTES:d.line([tuple(p*f) for p in curve(route,False)],width=round(22*f),fill=255,joint='curve')
 corridor.save(A/'route-envelope-mask.png')
 court=Image.new('L',(s,s));d=ImageDraw.Draw(court)
 d.polygon([(681*f,239*f),(749*f,198*f),(819*f,239*f),(750*f,283*f)],fill=210)
 d.polygon([(137*f,837*f),(195*f,802*f),(255*f,837*f),(196*f,873*f)],fill=190)
 # Region surfaces establish scenes while leaving broad, clear standing space.
 for i in [2,4,7]:d.polygon([tuple(p*f) for p in chamfer(ROOMS[i],.21)],fill=[86,125,70][[2,4,7].index(i)])
 court=court.filter(ImageFilter.GaussianBlur(4*f));court.save(A/'court-floor-mask.png')
 road=Image.new('L',(s,s));d=ImageDraw.Draw(road)
 for route in ROUTES:d.line([tuple(p*f) for p in curve(route,False)],width=round(25*f),fill=78,joint='curve')
 road=road.filter(ImageFilter.GaussianBlur(6*f));road.save(A/'road-mask.png')
 write(A/'authored-layout.json',{'referenceExtent':[REF,REF],'roomOutlines':ROOMS,'forestLandforms':[],'lakeOutlines':LAKES,'groundIslands':ISLANDS,'mainAndReturnRoutes':ROUTES,'anchors':ANCHORS,'connectorWidthWorld':54/1000*256,'treePlacement':'sparse flanking clusters on the exterior of arena edges; no interior forest masses','designSource':'local Top Heroes lava map 5: linked open arenas, broad connectors, boundary-led dressing and a return loop; existing woodland/stone/lake kit'})
 print('Open lava-style arena layout; connectors',54/1000*256,'world units wide')

def layout():
 pending();entries=read(R/'art-source/maps'/PARENT/'individual-assets.json');fits=read(R/'art-source/maps'/PARENT/'native-size-table.json');(A/'individual').mkdir(exist_ok=True)
 for key,a in entries.items():shutil.copy2(R/'art-source/maps'/PARENT/a['file'],A/a['file'])
 write(A/'individual-assets.json',entries);write(A/'native-size-table.json',fits)
 playable=np.asarray(Image.open(A/'playable-mask.png'))>127;water=np.asarray(Image.open(A/'water-mask.png'))>127;s=len(playable);f=s/REF
 original=read(A/'before/assets/resources/data/maps/woma-temple.json');reserved=[original['heroSpawn']]+[p for k,v in original.items() if k.endswith('Spawns') for p in v];props=[];feet=[];rng=np.random.default_rng(151128)
 def add(key,x,y,kind='decor',factor=1,protected=False):
  w=fits[key]['worldWidth']*factor;h=fits[key]['worldHeight']*factor;a=entries[key]
  rx,ry=(w*.36,w*.22) if kind=='rock' else (.32,.23) if kind=='tree' else (w*.36,w*.25) if kind=='column' else (w*.38,w*.17) if kind in ['statue','guardian'] else (w*.46,w*.23) if kind in ['altar','shrine'] else (w*.42,w*.16)
  wp=world(x,y)
  if kind!='decor' and any(((wp['x']-p['x'])/(rx+1.1))**2+((wp['y']-p['y'])/(ry+1.1))**2<1 for p in reserved):return
  if not protected and any(math.hypot(x-zx,y-zy)<7+rx/256*REF for _,zx,zy in ANCHORS):return
  ay=.94 if kind in ['tree','statue','guardian','column'] or key=='boundary-moss-rock' else .8 if kind=='rock' else .78 if kind in ['altar','shrine'] else .9
  sx=x/REF*SIZE;sy=y/REF*SIZE;p={'assetId':key,'x':sx,'y':sy,'scale':fits[key]['uniformScale']*factor,'pivot':[.5,ay],'rotation':0,'layer':'rear' if kind=='decor' else 'objects','depth':sy,'role':kind,'instanceId':f'authored-{len(props):05d}'};props.append(p)
  if kind!='decor':feet.append({'id':p['instanceId'],'assetId':key,'kind':kind,'shape':'ellipse','x':sx,'y':sy,'rx':rx*64,'ry':ry*64})
  return p
 # Two staggered rows of small native boulders form the room boundaries.
 contours,_=cv2.findContours(playable.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
 for contour in contours:
  if cv2.contourArea(contour)<500:continue
  pts=contour[:,0,:].astype(float)/f;acc=0
  for i in range(1,len(pts)):
   acc+=np.linalg.norm(pts[i]-pts[i-1])
   if acc<6.8:continue
   acc=0;x,y=pts[i];normal=pts[min(len(pts)-1,i+3)]-pts[max(0,i-3)];normal=np.array([-normal[1],normal[0]]);normal/=max(.01,np.linalg.norm(normal))
   # Determine exterior normal by actual region membership.
   tx,ty=np.clip((pts[i]+normal*4)*f,0,s-1).astype(int)
   if playable[ty,tx]:normal=-normal
   add('boundary-moss-rock' if i%4 else 'rock-1',float(x),float(y),'rock',factor=.96,protected=True)
   if i%3!=0:add('rock-'+str(i%4+1),float(x+normal[0]*4.4),float(y+normal[1]*4.4),'rock',factor=.90,protected=True)
 # Sparse trees: deliberately chosen exterior bays, at most a small grove per bay.
 groves=[(87,216,4),(199,132,5),(330,173,3),(397,344,3),(159,450,4),(139,516,3),(329,583,3),(81,657,3),(82,752,4),(102,904,4),(278,930,3),(340,868,3),(389,714,2),(354,500,2),(468,422,3),(653,552,2),(647,686,4),(487,737,3),(443,341,3),(594,297,3),(660,288,2),(724,157,4),(916,228,3),(944,333,4),(857,412,3),(811,454,3),(971,584,4),(946,699,3),(735,717,2),(932,790,4),(958,879,3),(898,946,4),(698,900,3),(613,927,4)]
 for gi,(cx,cy,n) in enumerate(groves):
  for j,(dx,dy) in enumerate([(-5,0),(4,4),(1,-6),(10,-3),(-10,-5)][:n]):
   add('dead-2' if gi%7==0 and j==0 else 'pine-'+str((gi+j)%2+1),cx+dx,cy+dy,'tree',factor=[.92,.96,1][j%3],protected=True)
  add('shrub-purple-1',cx-3,cy+5);add('fern',cx+6,cy+7)
 # Banks have different scale and height from the outer rocky boundaries.
 for lake in LAKES:
  pts=chamfer(lake,.2);pts=np.concatenate([np.linspace(a,b,max(2,round(np.linalg.norm(a-b)/5)),endpoint=False) for a,b in zip(pts,np.roll(pts,-1,axis=0))])
  for i,(x,y) in enumerate(pts):
   add(['rock-1','native-rock-medium','rock-3','rock-4'][i%4],float(x),float(y),'rock',factor=.88)
   if i%5==0:add('reeds-teal',float(x+1),float(y+1))
 for x,y,rx,ry in ISLANDS:
  add('native-pillar',x,y,'column',protected=True);add('rock-4',x-5,y+2,'rock',.8,True)
 for p in original['scene']['props']:
  if p['role'] in ['statue','guardian','altar','shrine'] or p['assetId']=='violet-pillar':add(p['assetId'],p['x']/SIZE*REF,p['y']/SIZE*REF,p['role'],protected=True)
 def wall(a,b,key,gap=None):
  n=max(1,round(math.dist(a,b)/8.3))
  for i in range(n):
   t=(i+.5)/n
   if gap and gap[0]<t<gap[1]:continue
   add(key,a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,'wall',protected=True)
 # Main temple framing is compact; the approach remains an open arena.
 for a,b,key,gap in [((681,239),(749,198),'wall-up',(.35,.53)),((749,198),(819,239),'wall-down',(.50,.70)),((681,239),(750,283),'wall-down',(.50,1)),((819,239),(750,283),'wall-up',(.55,1))]:wall(a,b,key,gap)
 for x,y in [(763,223),(798,224),(811,249),(694,235),(708,267),(779,276),(717,300),(762,300)]:add('native-pillar',x,y,'column',protected=True)
 # Short broken gateways punctuate entrances and forks, with a broad middle gap.
 for x,y in [(520,370),(539,382),(570,400),(589,412),(452,560),(471,572),(575,587),(594,599),(237,562),(258,575)]:add('native-pillar',x,y,'column',protected=True)
 for a,b,key,gap in [((472,372),(500,355),'wall-up',None),((599,425),(628,407),'wall-up',None),((137,837),(192,803),'wall-up',(.4,1)),((137,837),(193,871),'wall-down',(.55,.9)),((258,837),(203,871),'wall-up',(.45,1))]:wall(a,b,key,gap)
 for x,y in [(146,822),(255,822),(153,872),(246,872)]:add('native-pillar',x,y,'column',protected=True)
 for x,y in [(105,276),(199,406),(373,557),(608,511),(917,530),(920,889),(282,747),(517,713),(432,808)]:add('rock-2',x,y,'rock',.88);add('fungi-1',x+4,y+3)
 write(A/'placements.json',{'sourceSize':[SIZE,SIZE],'props':props,'footprints':feet,'interiorForestTrees':0,'authoredOpenRooms':len(ROOMS),'policy':'Latest lava-map direction: broad open arenas, 13.824-world connectors, sparse edge trees and stone margins; unchanged native dimensions.'})
 print('Open-room props',len(props),'trees',sum(p['role']=='tree' for p in props),'bases',len(feet))

def terrain(runtime=False):
 pending();preview=Image.new('RGB',(4096,4096));road=Image.open(A/'road-mask.png');water=Image.open(A/'water-mask.png');court=Image.open(A/'court-floor-mask.png');forest=Image.open(A/'forest-mask.png').filter(ImageFilter.GaussianBlur(5));playable=Image.open(A/'playable-mask.png').filter(ImageFilter.GaussianBlur(1))
 shore=water.filter(ImageFilter.MaxFilter(17));ring=np.maximum(0,np.array(shore,dtype='int16')-np.array(water,dtype='int16')).astype('uint8');shore=Image.fromarray(np.uint8(ring*.5)).filter(ImageFilter.GaussianBlur(2))
 tiles={k:legacy.seamless_tile(k) for k in ['earth','dust','slate','water']};chunks=[];unique={}
 if runtime:RUN.mkdir(parents=True,exist_ok=True);meta(RUN)
 for row in range(32):
  for col in range(32):
   box=(col*64,row*64,(col+1)*64,(row+1)*64)
   def mask(im):return im.crop(box).resize((512,512),Image.Resampling.BILINEAR)
   im=Image.composite(tiles['earth'],tiles['earth'].point(lambda v:round(v*.46)),mask(playable));im=Image.composite(tiles['dust'],im,mask(road));im=Image.composite(tiles['slate'],im,mask(forest).point(lambda v:round(v*.20)));im=Image.composite(tiles['slate'],im,mask(court).point(lambda v:round(v*.40)));im=Image.composite(tiles['slate'],im,mask(shore));im=Image.composite(tiles['water'],im,mask(water))
   digest=hashlib.sha256(im.tobytes()).hexdigest();name='floor-'+digest[:16]
   if runtime and digest not in unique:
    dst=RUN/(name+'.png');im.save(dst,compress_level=7);meta(dst);unique[digest]={'texture':f'maps/{REV}/{name}','sha256':sha(dst)}
   if runtime:chunks.append({**unique[digest],'x':col*512,'y':row*512,'width':512,'height':512})
   preview.paste(im.resize((128,128),Image.Resampling.LANCZOS),(col*128,row*128))
 preview.save(A/'terrain.png')
 if runtime:write(A/'terrain-chunks.json',chunks)
 print('Composed native material tiles',len(unique),'runtime' if runtime else 'design preview')

def compose():
 ps=read(A/'placements.json')['props'];assets=read(A/'individual-assets.json');im=Image.open(A/'terrain.png').convert('RGBA')
 @lru_cache(maxsize=2000)
 def sprite(key,w,h):return Image.open(A/assets[key]['file']).convert('RGBA').convert('RGBa').resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
 for p in sorted(ps,key=lambda p:(p['layer']!='rear',p['depth'])):
  a=assets[p['assetId']];w=max(1,round(a['width']*p['scale']/4));h=max(1,round(a['height']*p['scale']/4));im.alpha_composite(sprite(p['assetId'],w,h),(round(p['x']/4-p['pivot'][0]*w),round(p['y']/4-p['pivot'][1]*h)))
 im.save(A/'assembled-map.png');im.resize((2400,2400),Image.Resampling.LANCZOS).save(O/'map-overview.png')
 # Crops show the actual sprite scale; no rescaling of individual objects.
 for name,box in [('temple',(610,150,895,395)),('central-routes',(330,390,795,750)),('southwest-shrine',(85,735,315,945)),('lake-bank',(50,145,415,590))]:im.crop(tuple(round(v/REF*4096) for v in box)).save(O/(name+'.png'))
 print('Composed actual-asset full design and four details')

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['masks','layout','terrain','runtime_terrain','compose']);action=p.parse_args().action
 if action=='runtime_terrain':terrain(True)
 else:globals()[action]()
