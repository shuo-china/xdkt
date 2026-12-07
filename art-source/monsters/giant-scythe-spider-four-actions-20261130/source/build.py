
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np, json, math, hashlib
from key import key,props
D=Path(__file__).parent; S=D/'staged';S.mkdir(exist_ok=True)
base='GiantScytheSpiderFrames'; target=210; scale=target/410; geom=2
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
samples={'idle':[0,20,24,28,32,39,45,50,56,65,72,81],'move':[32,35,37,40,43,45,48,51,53,56,59,61],'attack':[0,20,27,33,44,50,56,60,64,72,81,91]}
for k,ids in samples.items():
 src=sorted((D/k).glob('*.png')); origins[k]=[]
 for i,j in enumerate(ids):
  im=key(Image.open(src[j])); b=props(im); assert (0<b[0]<b[2]<im.width and 0<b[1]<b[3]<im.height)
  x,y=(603,b[3]) if k=='idle' else ((b[0]+300,b[3]) if k=='move' else (607,644))
  origins[k].append([float(x),int(y)]);frame(f'{k}_{i:02d}',im,scale,x,y)
 if k=='idle':track(k,len(ids),3.6,[i/24 for i in ids])
 elif k=='move':track(k,len(ids),1.20)
 else:track(k,len(ids),1.24,[0,.09,.17,.28,.37,.44,.51,.58,.66,.77,.92,1.10])
details=json.loads((D/'death/frame-calibration.json').read_text('utf8'))['frames']
for i,p in enumerate(sorted((D/'death/frames').glob('*.png'))):
 b=details[i]['bbox'];frame(f'die_{i:02d}',Image.open(p).convert('RGBA'),target/351,b[0]+235,b[3])
track('die',6,1.10,[0,.13,.27,.43,.61,.79])
W=2048;x=y=row=0;pos={}
for n,im in sorted(tiles.items(),key=lambda p:-p[1].height):
 if x+im.width>W:y+=row;x=row=0
 pos[n]=(x,y);x+=im.width;row=max(row,im.height)
H=2**(y+row-1).bit_length(); assert H<=2048
atlas=Image.new('RGBA',(W,H)); lines=[base+'.png',f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];atlas.alpha_composite(im,(x,y));lines.extend([n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1'])
 assert atlas.crop((x,y,x+im.width,y+im.height)).tobytes()==im.tobytes()
atlas.save(S/(base+'.png'));(S/(base+'Pixels.atlas')).write_text('\n'.join(lines)+'\n',encoding='utf8')
B=[min(a['x']-a['width']/2 for a in atts.values()),min(a['y']-a['height']/2 for a in atts.values()),max(a['x']+a['width']/2 for a in atts.values()),max(a['y']+a['height']/2 for a in atts.values())]
m={'height':420,'width':610,'shadowWidth':275,'shadowX':0,'previewBounds':B}
sk={'skeleton':{'spine':'3.8.99','width':610,'height':420,'images':'./'},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':atts}}],'animations':anims}
assert len({hashlib.sha256(i.tobytes()).hexdigest() for i in tiles.values()})==len(tiles)
save(S/(base+'Pixels.json'),sk);save(S/'integration.json',{'metrics':m,'actions':cap,'sourceFrames':samples,'videoAnchors':origins,'scale':scale,'d2BodyHeightWithoutShadow':105,'targetTextureHeight':210,'d2BodyReference':'mon24 slot 20; y=7 helmet crest through y=111 front foot; blade excluded','spineGeometryPerPixel':2,'deathArtSource':'OpenAI ImageGen','videoArtSource':'MiniMax H3-Lite','scope':'previewOnly','idleFinalAnchors':[0,0],'moveWorldTravel':'Removed from sprite frames so the engine alone supplies map movement; accepted original video travels right 543 px.'})
board=Image.new('RGB',(1430,822),'#273732');draw=ImageDraw.Draw(board)
for row,(k,n) in enumerate(cap.items()):
 for i in range(n):
  name=f'{k}_{i:02d}';im=tiles[name];a=atts[name];cx=62+i*118;cy=174+row*203
  dr=im.resize((round(im.width*.44),round(im.height*.44)),Image.Resampling.LANCZOS)
  board.paste(dr,(round(cx+a['x']*.22-dr.width/2),round(cy-a['y']*.22-dr.height/2)),dr);draw.text((i*118+5,row*203+6),name,fill='white')
  draw.line((cx-5,cy,cx+5,cy),fill='#9eaa93')
board.save(D/'staged-review.png');print(m,cap,atlas.size)


