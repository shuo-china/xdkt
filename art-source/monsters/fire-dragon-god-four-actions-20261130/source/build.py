
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np, json, math, hashlib
from key import key,props
D=Path(__file__).parent; S=D/'staged';S.mkdir(exist_ok=True)
base='FireDragonGod'; target=264; shoulder=993.1125; scale=target/542; geom=shoulder/target
tiles={};atts={};anims={};cap={};origins={}
def save(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def frame(n,src,f,ox,oy):
 w,h=src.size; a=np.asarray(src.getchannel('A')); a=np.where(a>=32,a,0).astype('uint8')
 src.putalpha(Image.fromarray(a)); im=src.resize((round(w*f),round(h*f)),Image.Resampling.LANCZOS)
 alpha=im.getchannel('A').point(lambda x:0 if x<14 else x); im.putalpha(alpha)
 box=im.getbbox(); assert box
 cm=im.crop(box); tile=Image.new('RGBA',(cm.width+8,cm.height+8)); tile.alpha_composite(cm,(4,4)); tiles[n]=tile
 atts[n]={'type':'region','path':n,'x':round((box[0]+cm.width/2-ox*(im.width/w))*geom,4),'y':round((oy*(im.height/h)-box[1]-cm.height/2)*geom,4),'width':tile.width*geom,'height':tile.height*geom}
 frame_dir=S/'frames'; frame_dir.mkdir(exist_ok=True);tile.save(frame_dir/(n+'.png'))
def track(k,n,duration,times=None):
 ts=times or [duration*i/n for i in range(n)]
 assert len(ts)==n and ts[0]==0 and ts[-1]<duration
 names=[f'{k}_{i:02d}' for i in range(n)]
 anims[k]={'slots':{'frame':{'attachment':[{'time':round(t,6),'name':name} for name,t in zip(names,ts)]+[{'time':duration,'name':names[0 if k in ('idle','move') else -1]}]}}}
 cap[k]=n
samples={'idle':[0,8,15,23,32,42,51,64,76,87],'move':[0,12,17,21,25,30,35,40,45,52,60,70],'attack':[0,19,29,36,40,43,45,47,50,55,61,66]}
for k,ids in samples.items():
 src=sorted((D/k).glob('*.png'));origins[k]=[]
 for i,j in enumerate(ids):
  im=key(Image.open(src[j]));b=props(im);assert (0<b[0]<b[2]<im.width and 0<b[1]<b[3]<im.height)
  mat=np.array(im.getchannel('A'))>128
  # Anchor on the lower mass, ignoring horn and whisker sweep.
  bottom=np.where(mat[b[3]-95:b[3]])[1]; cx=float(np.median(bottom))
  x,y=(575,651) if k in ('idle','attack') else (cx,b[3])
  origins[k].append([round(float(x),2),int(y)]);frame(f'{k}_{i:02d}',im,scale,x,y)
 if k=='idle':track(k,len(ids),4.25,[i/24 for i in ids])
 elif k=='move':track(k,len(ids),2.35,[0,.23,.4,.57,.72,.89,1.09,1.27,1.46,1.64,1.86,2.14])
 else:track(k,len(ids),1.36,[0,.12,.24,.33,.42,.51,.57,.64,.73,.84,1.01,1.19])
details=json.loads((D/'death/frame-calibration.json').read_text('utf8'))['frames']
for i,p in enumerate(sorted((D/'death/frames').glob('*.png'))):
 b=details[i]['bbox'];frame(f'die_{i:02d}',Image.open(p).convert('RGBA'),target/492,b[0]+235,b[3])
track('die',6,1.55,[0,.15,.30,.49,.68,.90])
W=2048;x=y=row=0;pos={}
for n,im in sorted(tiles.items(),key=lambda p:-p[1].height):
 if x+im.width>W:y+=row;x=row=0
 pos[n]=(x,y);x+=im.width;row=max(row,im.height)
H=2**(y+row-1).bit_length(); assert H<=4096
atlas=Image.new('RGBA',(W,H)); lines=[base+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];atlas.alpha_composite(im,(x,y));lines.extend([n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1'])
 assert atlas.crop((x,y,x+im.width,y+im.height)).tobytes()==im.tobytes()
atlas.save(S/(base+'.png'));(S/(base+'Pixels.atlas')).write_text('\n'.join(lines)+'\n',encoding='utf8')
B=[min(a['x']-a['width']/2 for a in atts.values()),min(a['y']-a['height']/2 for a in atts.values()),max(a['x']+a['width']/2 for a in atts.values()),max(a['y']+a['height']/2 for a in atts.values())]
m={'height':shoulder,'width':883.0625,'shadowWidth':576.875,'shadowX':0,'previewBounds':B}
sk={'skeleton':{'spine':'3.8.99','width':m['width'],'height':m['height'],'images':'./'},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':atts}}],'animations':anims}
assert len({hashlib.sha256(i.tobytes()).hexdigest() for i in tiles.values()})==len(tiles)
save(S/(base+'Pixels.json'),sk)
save(S/'integration.json',{'metrics':m,'actions':cap,'sourceFrames':samples,'videoAnchors':origins,'scale':scale,'preservedBossGameHeight':shoulder,'targetTextureHeight':target,'spineGeometryPerPixel':geom,'deathArtSource':'OpenAI ImageGen','videoArtSource':'MiniMax H3-Lite','attackHitArtSeconds':.64,'attackPlaybackScale':1.6,'battleHitSeconds':.4,'scope':'existing boss art and monster test; map status and entries unchanged','moveWorldTravel':'Removed screen displacement; world movement is engine-driven.'})
board=Image.new('RGB',(1820,826),'#273732');draw=ImageDraw.Draw(board)
for row,(k,n) in enumerate(cap.items()):
 for i in range(n):
  name=f'{k}_{i:02d}';im=tiles[name];a=atts[name];cx=73+i*151;cy=174+row*203
  dr=im.resize((round(im.width*.34),round(im.height*.34)),Image.Resampling.LANCZOS)
  board.paste(dr,(round(cx+a['x']*.17/geom*2-dr.width/2),round(cy-a['y']*.17/geom*2-dr.height/2)),dr);draw.text((i*151+5,row*203+6),name,fill='white')
  draw.line((cx-5,cy,cx+5,cy),fill='#9eaa93')
board.save(D/'staged-review.png');print(m,cap,atlas.size)


