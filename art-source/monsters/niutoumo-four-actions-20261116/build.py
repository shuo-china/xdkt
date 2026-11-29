from pathlib import Path
from PIL import Image,ImageDraw
import cv2,numpy as np,json,math,hashlib
O=Path(__file__).parent;D=O/'staged';D.mkdir(exist_ok=True);I=Path('E:/game/Project/inputs/niutoumo');BASE='NiutoumoFrames';TARGET=168;GEOM=2
read=lambda p:json.loads(p.read_text('utf-8-sig'))
def save(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2),encoding='utf8')
def key(rgb):
 rgb=np.array(rgb).astype('float32');g=rgb[:,:,1];rb=np.maximum(rgb[:,:,0],rgb[:,:,2]);a=np.clip((50-(g-rb))/35,0,1);a[(g>70)&(g>rb*1.35)]=0
 n,l,stats,c=cv2.connectedComponentsWithStats((a>.1).astype('uint8'))
 keep=np.zeros(a.shape,bool)
 for k in range(1,n):
  if stats[k,4]>=24:keep|=l==k
 a[~keep]=0;edge=(a>0);rgb[:,:,1][edge]=np.minimum(g[edge],rb[edge]);rgb[a==0]=0
 return Image.fromarray(np.dstack([rgb.astype('uint8'),(a*255).astype('uint8')]))
def foot(im):
 a=np.array(im)[:,:,3];sub=(a[585:622,540:800]>128).astype('uint8');n,l,s,c=cv2.connectedComponentsWithStats(sub);ss=[v for v in s[1:] if v[4]>500]
 assert len(ss)==2,ss
 return [np.mean([540+v[0]+v[2]/2 for v in ss]),np.mean([585+v[1]+v[3] for v in ss])]
tiles={};att={};animations={};recs=[];rawanchors=[];SCALE=TARGET/486
specs={'idle':('idle',list(range(12)),1/24),'move':('move-small-arm',[24,27,30,33,36,39,42,45,48,51,54,57],.09),'attack':('mace-attack',[14,18,21,24,27,30,33,36,42,48,54,60],.1)}
def add(n,im,ox,gy):
 a=np.array(im);a[:,:,1]=np.minimum(a[:,:,1],np.maximum(a[:,:,0],a[:,:,2]));im=Image.fromarray(a)
 im.putalpha(im.getchannel('A').point(lambda x:0 if x<32 else x));bb=im.getbbox();assert bb
 crop=im.crop(bb);pad=Image.new('RGBA',(crop.width+8,crop.height+8));pad.alpha_composite(crop,(4,4));tiles[n]=pad
 att[n]={'type':'region','path':n,'x':(bb[0]+crop.width/2-ox)*GEOM,'y':(gy-bb[1]-crop.height/2)*GEOM,'width':pad.width*GEOM,'height':pad.height*GEOM};recs.append({'name':n,'bounds':bb,'size':pad.size,'offset':[att[n]['x'],att[n]['y']]})
for action,(stem,indices,dt) in specs.items():
 cap=cv2.VideoCapture(str(I/('niutoumo-'+stem+'.mp4')));tl=[]
 for j,idx in enumerate(indices):
  cap.set(1,idx);ok,f=cap.read();assert ok;im=key(cv2.cvtColor(f,cv2.COLOR_BGR2RGB));ox=676;gy=616
  if action=='idle':
   anchor=foot(im);rawanchors.append(anchor);ox,gy=anchor
  im=im.resize((round(1344*SCALE),round(768*SCALE)),Image.Resampling.LANCZOS);n=f'{action}_{j:02}';add(n,im,ox*SCALE,gy*SCALE);tl.append({'time':round(j*dt,6),'name':n})
 if action=='idle':
  # Contiguous source frames, reversed return. No discontinuous loop endpoint.
  order=list(range(12))+list(range(10,0,-1));tl=[{'time':round(j*dt,6),'name':f'idle_{ix:02}'} for j,ix in enumerate(order)]
 tl.append({'time':round(len(tl)*dt,6),'name':tl[0 if action in ('idle','move') else -1]['name']});animations[action]={'slots':{'frame':{'attachment':tl}}}
sheet=Image.open(next(I.glob('*.png'))).convert('RGB');cells=[key(sheet.crop((i%3*512,i//3*512,i%3*512+512,i//3*512+512))) for i in range(6)];b=cells[0].getbbox();fac=TARGET/(b[3]-b[1]);tl=[]
for i,im in enumerate(cells):
 # Scale is calibrated once from standing pose, never from later corpse heights.
 box=im.getbbox();im=im.resize((round(512*fac),round(512*fac)),Image.Resampling.LANCZOS);n=f'die_{i:02}';add(n,im,256*fac,box[3]*fac);tl.append({'time':round(i*.14,6),'name':n})
tl.append({'time':1.15,'name':'die_05'});animations['die']={'slots':{'frame':{'attachment':tl}}}
W=1024;x=y=h=0;pos={}
for n,im in sorted(tiles.items(),key=lambda kv:-kv[1].height):
 if x+im.width>W:y+=h;x=0;h=0
 pos[n]=(x,y);x+=im.width;h=max(h,im.height)
H=2**(y+h-1).bit_length();atlas=Image.new('RGBA',(W,H));lines=[BASE+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
 (D/'frames').mkdir(exist_ok=True);im.save(D/'frames'/(n+'.png'))
atlas.save(D/(BASE+'.png'));(D/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n')
bounds=[min(a['x']-a['width']/2 for a in att.values()),min(a['y']-a['height']/2 for a in att.values()),max(a['x']+a['width']/2 for a in att.values()),max(a['y']+a['height']/2 for a in att.values())]
sk={'skeleton':{'spine':'3.8.99','width':336,'height':336,'images':'./'},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':att}}],'animations':animations};save(D/(BASE+'Pixels.json'),sk)
metrics={'height':336,'width':250,'shadowWidth':150,'shadowX':0,'previewBounds':bounds};report={'metrics':metrics,'calibration':read(O/'integration-plan.json')['reference'],'actions':{k:len(set(t['name'] for t in v['slots']['frame']['attachment'])) for k,v in animations.items()},'idleFootSourceAnchors':rawanchors,'idleStabilization':'Source foot midpoint aligned with fractional fixed-scale offsets. 12 contiguous video frames and mirrored return, no duplicate endpoint.','videoScale':SCALE,'deathScale':fac,'records':recs,'sourceFrames':{k:v[1] for k,v in specs.items()},'attackTimeScale':1,'scope':'monster test only; no map placement or rebalance'};save(D/'integration.json',report)
for action in animations:
 names=[n for n in tiles if n.startswith(action+'_')];out=Image.new('RGB',(6*260,math.ceil(len(names)/6)*250),'#686868');dr=ImageDraw.Draw(out)
 for i,n in enumerate(names):
  im=tiles[n];a=att[n];x=i%6*260;y=i//6*250;out.paste(im,(round(x+130+a['x']/2-im.width/2),round(y+225-a['y']/2-im.height/2)),im);dr.text((x+5,y+5),n,fill='white');dr.line((x,y+225,x+260,y+225),fill='white')
 out.save(O/(action+'-staged.jpg'))
print(json.dumps({'metrics':metrics,'counts':report['actions'],'idleAnchorRange':np.ptp(rawanchors,axis=0).tolist()}))

