from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,cv2,json,math
O=Path(__file__).parent;S=O/'staged';S.mkdir(exist_ok=True)
tiles={};atts={};anims={}
scale=164/680;geom=2;rootx=660;ground=632
def clean(im):
 a=np.asarray(im).copy();mask=(a[:,:,3]>32).astype('uint8')
 n,labels,stats,c=cv2.connectedComponentsWithStats(mask,8)
 keep=np.zeros(mask.shape,bool)
 for i in range(1,n):
  if stats[i,4]>=8:keep|=labels==i
 a[:,:,3][~keep]=0
 return Image.fromarray(a)
def add(name,im,ax,ay,factor):
 im=clean(im);im=im.resize((round(im.width*factor),round(im.height*factor)),Image.Resampling.LANCZOS)
 im=clean(im);b=im.getbbox();assert b
 cut=im.crop(b);pad=Image.new('RGBA',(cut.width+4,cut.height+4));pad.alpha_composite(cut,(2,2));tiles[name]=pad
 atts[name]={'type':'region','path':name,'x':round((b[0]+cut.width/2-ax*factor)*geom,3),'y':round((ay*factor-b[1]-cut.height/2)*geom,3),'width':pad.width*geom,'height':pad.height*geom}
for action in ['idle','move','attack']:
 ims=sorted((O/action).glob('*.png'));tl=[]
 for i,p in enumerate(ims):
  name=f'{action}_{i:02}';add(name,Image.open(p).convert('RGBA'),rootx,ground,scale)
  # attack's first pincer contact (source frame60) aligned to existing400ms hit.
  t=(i*.4/6 if i<=6 else .4+(i-6)*.055) if action=='attack' else i*(.10 if action=='move' else .16)
  tl.append({'time':round(t,6),'name':name})
 duration=.8 if action=='attack' else len(ims)*(.10 if action=='move' else .16)
 tl.append({'time':duration,'name':tl[-1]['name'] if action=='attack' else tl[0]['name']})
 anims[action]={'slots':{'frame':{'attachment':tl}}}
death=O/'death.png'
if not death.exists():raise SystemExit('Video frames staged; waiting for death.png')
sheet=Image.open(death).convert('RGBA');cells=[]
for i in range(8):
 c=sheet.crop((i%4*sheet.width//4,i//4*sheet.height//2,(i%4+1)*sheet.width//4,(i//4+1)*sheet.height//2));cells.append(clean(c))
# One uniform death scale from first-frame whole silhouette relative to original mother's full silhouette.
# Skeleton dimensions kept constant across all death frames, never normalize by collapsed height.
b0=cells[0].getbbox();deathscale=(962*scale)/(b0[2]-b0[0]);baseground=b0[3];basex=(b0[0]+b0[2])/2
tl=[]
for i,c in enumerate(cells):
 name=f'die_{i:02}';add(name,c,basex,baseground,deathscale);tl.append({'time':round(i*.14,6),'name':name})
tl.append({'time':1.12,'name':'die_07'});anims['die']={'slots':{'frame':{'attachment':tl}}}
W=1024;x=y=h=0;pos={}
for n,im in sorted(tiles.items(),key=lambda z:-z[1].height):
 if x+im.width>W:y+=h;x=0;h=0
 pos[n]=(x,y);x+=im.width;h=max(h,im.height)
H=2**(y+h-1).bit_length();page='EvilCentipedeFrames-h4-p000.png';atlas=Image.new('RGBA',(W,H));lines=[page,f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
atlas.save(S/page);(S/'EvilCentipedeFramesPixels.atlas').write_text('\n'.join(lines)+'\n')
bounds=[min(a['x']-a['width']/2 for a in atts.values()),min(a['y']-a['height']/2 for a in atts.values()),max(a['x']+a['width']/2 for a in atts.values()),max(a['y']+a['height']/2 for a in atts.values())]
sk={'skeleton':{'spine':'3.8.99','width':328,'height':242,'images':'./'},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':atts}}],'animations':anims}
(S/'EvilCentipedeFramesPixels.json').write_text(json.dumps(sk,separators=(',',':')))
metrics={'height':round(502*scale*2,3),'width':round(962*scale*2,3),'shadowX':0,'shadowWidth':240,'previewBounds':bounds}
report={'metrics':metrics,'reference':'appr121 mon13 D2 stand380','landmarks':{'reference_body_x':[16,98],'reference_body_length':82,'target_texture_body_length':164,'video_body_x':[320,1000],'video_scale':scale,'uniform_all_video_frames':True,'death_uniform_scale':deathscale},'actions':{k:len(v['slots']['frame']['attachment'])-1 for k,v in anims.items()},'times':{k:v['slots']['frame']['attachment'][-1]['time'] for k,v in anims.items()},'attackImpactTime':.4,'removed_second_windup':True,'sourceFrames':{a:json.loads((O/f'{a}-selection.json').read_text())['indices'] for a in ['idle','move','attack']},'pngBytes':(S/page).stat().st_size}
(O/'metrics.json').write_text(json.dumps(report,indent=2))
for action in anims:
 names=[n for n in tiles if n.startswith(action+'_')];board=Image.new('RGB',(4*340,math.ceil(len(names)/4)*220),'#888888');d=ImageDraw.Draw(board)
 for i,n in enumerate(names):
  im=tiles[n];a=atts[n];x=i%4*340;y=i//4*220;px=170+a['x']/2-im.width/2;py=190-a['y']/2-im.height/2
  board.paste(im,(round(x+px),round(y+py)),im);d.line((x,y+190,x+340,y+190),fill='white');d.text((x+4,y+4),n,fill='white')
 board.save(O/f'{action}-staged.jpg')
print(json.dumps(report))

