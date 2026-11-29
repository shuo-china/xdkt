from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,cv2,json,math,hashlib,shutil
from scipy import ndimage
P=Path('E:/game/Project');O=Path('E:/game/outputs/scorpion-four-actions-20261113');O.mkdir(exist_ok=True);D=O/'staged';D.mkdir(exist_ok=True)
V=Path(r'C:\Users\Administrator\scorpion-loops-20261113');A=Path(r'C:\Users\Administrator\scorpion-attack-20261113')
MID='scorpion';BASE='ScorpionFrames';TEX=BASE+'-h4-p000.png';geom=2;target=128
skold=json.loads((P/'assets/resources/spine/scorpion-frames/ScorpionFramesPixels.json').read_text())
tiles={};attach={};anims={};records=[];rawframes={}
def matte(f):
 rgb=cv2.cvtColor(f,cv2.COLOR_BGR2RGB);r,g,b=[rgb[:,:,i].astype(float) for i in range(3)]
 alpha=np.clip((18-(g-np.maximum(r,b)))/18,0,1);alpha[(g>r+12)&(g>b+12)]=0
 lab,n=ndimage.label(alpha>.1);area=np.bincount(lab.ravel());keep=area>30;keep[0]=False;alpha*=keep[lab]
 edge=(alpha>0)&(alpha<1);rgb[:,:,1][edge]=np.minimum(rgb[:,:,1][edge],np.maximum(rgb[:,:,0],rgb[:,:,2])[edge])
 out=np.dstack([rgb,(alpha*255).astype('uint8')]);out[alpha==0]=0;return Image.fromarray(out)
def add(action,j,im,factor,root):
 im=im.convert('RGBa').resize((round(im.width*factor),round(im.height*factor)),Image.Resampling.LANCZOS).convert('RGBA')
 im.putalpha(im.getchannel('A').point(lambda v: v if v>20 else 0));box=im.getbbox();cut=im.crop(box)
 # Existing scorpion is authored left and runtime mirrors for right.
 cut=cut.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
 pad=Image.new('RGBA',(cut.width+4,cut.height+4));pad.alpha_composite(cut,(2,2));name=f'{action}_{j:02}';tiles[name]=pad
 x=-((box[0]+box[2])/2-root[0]*factor)*geom;y=(root[1]*factor-(box[1]+box[3])/2)*geom
 attach[name]={'type':'region','path':name,'x':round(x,4),'y':round(y,4),'width':pad.width*geom,'height':pad.height*geom}
 records.append({'name':name,'pixelSize':pad.size,'fixedScale':factor,'sourceRoot':root})
spec={'idle':(V/'idle/scorpion-idle.mp4',[0,9,18,27,36,45,54,63,72,81,94,106]),'move':(V/'move/scorpion-move.mp4',list(range(32,56,2))),'attack':(A/'scorpion-attack.mp4',[0,20,28,36,44,50,56,58,60,92,100,106])}
idleWidth=None
for action,(path,indices) in spec.items():
 c=cv2.VideoCapture(str(path));c.set(1,0);ok,f=c.read();first=matte(f);box=first.getbbox()
 if idleWidth is None:idleWidth=box[2]-box[0]
 factor=(128/296)*idleWidth/(box[2]-box[0]);root=((box[0]+box[2])/2,box[3])
 for j,idx in enumerate(indices):
  c.set(1,idx);ok,f=c.read();assert ok;im=matte(f);add(action,j,im,factor,root)
 duration=skold['animations'][action]['slots']['frame']['attachment'][-1]['time']
 times=[j*.4/6 if j<=6 else .4+(duration-.4)*(j-6)/6 for j in range(len(indices))] if action=='attack' else [j*duration/len(indices) for j in range(len(indices))]
 # single clamp at frame6 and existing impact ~.3 sec, no second source clamp
 keys=[{'time':round(t,6),'name':f'{action}_{j:02}'} for j,t in enumerate(times)]
 keys.append({'time':duration,'name':keys[0 if action in ['idle','move'] else -1]['name']});anims[action]={'slots':{'frame':{'attachment':keys}}}
sheet=Image.open(V/'death-generated.png').convert('RGBA');cuts=[]
for i in range(8):
 cell=sheet.crop((round(i%4*sheet.width/4),round(i//4*sheet.height/2),round((i%4+1)*sheet.width/4),round((i//4+1)*sheet.height/2)))
 cell.putalpha(cell.getchannel('A').point(lambda v:v if v>24 else 0));cuts.append(cell)
box=cuts[0].getbbox();factor=128/((box[2]-box[0])*296/idleWidth)
for i,im in enumerate(cuts):
 b=im.getbbox();add('die',i,im,factor,((box[0]+box[2])/2,b[3]))
keys=[{'time':round(i*.125,6),'name':f'die_{i:02}'} for i in range(8)]+[{'time':1.0,'name':'die_07'}];anims['die']={'slots':{'frame':{'attachment':keys}}}
W=1024;x=y=h=0;pos={}
for n,im in sorted(tiles.items(),key=lambda kv:-kv[1].height):
 if x+im.width>W:y+=h;x=0;h=0
 pos[n]=(x,y);x+=im.width;h=max(h,im.height)
H=2**(y+h-1).bit_length();atlas=Image.new('RGBA',(W,H));lines=[TEX,f'size: {W},{H}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for n,im in tiles.items():
 x,y=pos[n];atlas.alpha_composite(im,(x,y));lines +=[n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {im.width}, {im.height}',f'  orig: {im.width}, {im.height}','  offset: 0, 0','  index: -1']
atlas.save(D/TEX,optimize=True);(D/(BASE+'Pixels.atlas')).write_text('\n'.join(lines)+'\n')
sk={'skeleton':{'spine':'3.8.99','fps':30,'width':520,'height':400},'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],'skins':[{'name':'default','attachments':{'frame':attach}}],'animations':anims}
(D/(BASE+'Pixels.json')).write_text(json.dumps(sk,separators=(',',':')))
bounds=[min(a['x']-a['width']/2 for a in attach.values())-8,min(a['y']-a['height']/2 for a in attach.values())-8,max(a['x']+a['width']/2 for a in attach.values())+8,max(a['y']+a['height']/2 for a in attach.values())+8]
m={'height':attach['idle_00']['height'],'width':attach['idle_00']['width'],'shadowWidth':256,'shadowX':0,'previewBounds':bounds}
report={'id':MID,'counts':{a:len(v['slots']['frame']['attachment'])-1 for a,v in anims.items()},'metrics':m,'reference':{'library':'mon9','frame':'001100','direction':2,'bodyAxisX':[15,79],'bodyLengthPixels':64,'targetTextureBodyLength':128,'pixelToWorld':2,'excludes':'curved tail, pincers, legs, shadow'},'sourceFrames':{a:v[1] for a,v in spec.items()},'deathSource':'built-in image_gen; 8 poses; fixed scale, ground alignment only','records':records}
(O/'registration.json').write_text(json.dumps(report,indent=2))
for action in anims:
 names=[n for n in tiles if n.startswith(action+'_')];out=Image.new('RGB',(350*6,300*math.ceil(len(names)/6)),'#8f8f8f');dr=ImageDraw.Draw(out)
 for i,n in enumerate(names):
  im=tiles[n].transpose(Image.Transpose.FLIP_LEFT_RIGHT);a=attach[n];x=i%6*350;y=i//6*300;out.paste(im,(round(x+175-a['x']/2-im.width/2),round(y+260-a['y']/2-im.height/2)),im);dr.text((x+8,y+8),n,fill='white');dr.line((x,y+260,x+350,y+260),fill='white')
 out.save(O/(action+'-review.jpg'))
print(json.dumps({k:v for k,v in report.items() if k!='records'}))

