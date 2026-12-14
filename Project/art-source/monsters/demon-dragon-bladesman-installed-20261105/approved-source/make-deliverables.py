from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,hashlib,csv,numpy as np
R=Path(__file__).resolve().parent
fontpath=r'C:\Windows\Fonts\msyh.ttc'
font=lambda s:ImageFont.truetype(fontpath,s)
BG=(235,230,218);INK=(54,46,37);MUTED=(119,99,78)
labels={'idle':'待机','walk':'行走','run':'奔跑','attack':'攻击','skill0':'特殊动作','stun':'眩晕','die':'死亡'}
manifest=json.loads((R/'animations/frames.json').read_text());parts=json.loads((R/'parts-crops.json').read_text());mapping=json.loads((R/'part-map.json').read_text())
def read(p):return Image.open(p).convert('RGBA')
def alpha_box(im,threshold=32):return im.getchannel('A').point(lambda x:255 if x>threshold else 0).getbbox()
def composited(im,bg=BG):
 out=Image.new('RGBA',im.size,bg+(255,));out.alpha_composite(im);return out.convert('RGB')
body=read(R/'qa/body-measure.png');b=alpha_box(body);actual=[b[2]-b[0],b[3]-b[1]]
full=read(R/'assembled-idle.png');bb=alpha_box(full,8);full.crop(bb).save(R/'full-body.png')
measurement={'reference':{'trainer':'appr-72 / mon8','target':'appr-213 / mon22','trainerBodyHeightPx':71,'targetBodyWidthPx':106,'targetBodyHeightPx':97,'baselineTrainerHeightPx':320},'ratios':{'h':97/71,'w':106/71},'targetBodyPx':{'width':478,'height':437},'finalRigIdleBodyPx':{'width':actual[0],'height':actual[1]},'relativeError':{'width':actual[0]/478-1,'height':actual[1]/437-1},'bodyBoundingBox':list(b),'method':'Render final idle t=0 at 1 world unit per output pixel; disable weapon slot archer24; threshold alpha >32; include shoulder horns, armour, mane and claws. No shadow in final PNG. Do not use full canvas dimensions as body measurements.','nativeRootUniformScale':mapping['density'],'fullBodyPngWithBladePx':list(read(R/'full-body.png').size),'originalMaster':'master.png preserved unchanged at imagegen resolution; final full-body.png rendered from bound parts.','allowedRelativeError':.03,'passed':abs(actual[0]/478-1)<=.03 and abs(actual[1]/437-1)<=.03}
assert measurement['passed'];(R/'measurement.json').write_text(json.dumps(measurement,ensure_ascii=False,indent=2),encoding='utf-8')
# Final part contact sheet, including the revised torso.
names=['head','torso','near_arm','far_arm','near_leg','far_leg','near_shoulder','far_shoulder','weapon'];cn=['头部与鬃发','胸腹 / 腰裙甲','近侧持刀臂','远侧护腕臂','近侧腿爪','远侧腿爪','近侧角刺肩甲','远侧角刺肩甲','长刀与刀柄']
board=Image.new('RGB',(1080,1080),BG);d=ImageDraw.Draw(board)
for i,n in enumerate(names):
 x=(i%3)*360;y=(i//3)*360;im=read(R/parts[n]['file']);im.thumbnail((318,290),Image.Resampling.LANCZOS);board.paste(composited(im),(x+(360-im.width)//2,y+20+(290-im.height)//2));d.text((x+22,y+318),cn[i],font=font(21),fill=INK)
board.save(R/'parts-overview.png')
# Crop/atlas integrity: original RGBA is retained within every cropped rectangle.
atlas=read(R/'DemonDragonBladesman.png');integrity=[]
for n,p in parts.items():
 im=read(R/p['file']);src=read(R/p['source']).crop(p['sourceCrop']);x,y,w,h=p['atlas'];packed=atlas.crop((x,y,x+w,y+h));assert im.tobytes()==src.tobytes()==packed.tobytes();integrity.append({'part':n,'rgbaCropAndAtlasIdentical':True,'sha256':hashlib.sha256((R/p['file']).read_bytes()).hexdigest()})
(R/'qa/parts-integrity.json').write_text(json.dumps(integrity,indent=2),encoding='utf-8')
with (R/'关节与部件.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['部件','标识','PNG','原稿裁切','图集位置','挂接骨骼与权重纵向节点','绘制插槽','主图比例系数'])
 for n,cname in zip(names,cn):
  p=mapping['parts'][n];c=p['registration'];w.writerow([cname,n,p['file'],str(p['sourceCrop']),str(p['atlas']),str(c.get('profile',c.get('bone'))),str(c.get('slots',c.get('slot'))),c['scale']])
# Palette derived from all native-rendered poses to avoid per-frame colour changes.
thumbs={};paletteboard=Image.new('RGB',(1200,1200),BG);z=0
for n,clip in manifest['clips'].items():
 thumbs[n]=[]
 for i in range(clip['frameCount']):
  im=read(R/'animations'/n/f'{i:03}.png');small=composited(im);small.thumbnail((72,72));paletteboard.paste(small,((z%16)*74,(z//16)*74));z+=1
  im.thumbnail((270,270),Image.Resampling.LANCZOS);thumbs[n].append(im)
palette=paletteboard.quantize(colors=256,method=Image.Quantize.MEDIANCUT)
frameqa=[];gifs={}
for n,clip in manifest['clips'].items():
 frames=[];duration=clip['duration'];count=clip['frameCount'];delays=[(round((i+1)*duration*100/count)-round(i*duration*100/count))*10 for i in range(count)]
 for i in range(count):
  im=read(R/'animations'/n/f'{i:03}.png');box=alpha_box(im,8);margin=min(box[0],box[1],im.width-box[2],im.height-box[3]) if box else None
  if margin is not None:assert margin>0,(n,i,box)
  frameqa.append({'action':n,'frame':i,'time':clip['times'][i],'alphaBounds':list(box) if box else None,'edgeMarginPixels':margin})
  frames.append(composited(im).quantize(palette=palette,dither=Image.Dither.NONE))
 frames[0].save(R/'animations'/f'{n}.gif',save_all=True,append_images=frames[1:],duration=delays,loop=0,disposal=2,optimize=False)
 gifs[n]={'frameCount':count,'durationMs':sum(delays),'background':'warm neutral preview background; transparent PNG frames also included'}
 del frames
(R/'qa/frame-boundaries.json').write_text(json.dumps({'sampleFrames':len(frameqa),'allInsideCanvas':True,'minimumMarginPixels':min(x['edgeMarginPixels'] for x in frameqa if x['edgeMarginPixels'] is not None),'frames':frameqa},indent=2),encoding='utf-8')
# Seven animations played together with a fixed camera within each clip.
over=[]
for k in range(120):
 canvas=Image.new('RGB',(1120,760),BG);d=ImageDraw.Draw(canvas);d.text((28,17),'魔龙刀兵 · 七组动作',font=font(31),fill=INK);d.text((30,62),'SRBB 60175  /  32 根骨骼  /  15 个插槽',font=font(17),fill=MUTED)
 for i,(n,clip) in enumerate(manifest['clips'].items()):
  x=(i%4)*280;y=110+(i//4)*320;f=int((k/30%clip['duration'])/clip['duration']*clip['frameCount'])%clip['frameCount'];im=thumbs[n][f];canvas.paste(composited(im),(x+5,y+8));d.text((x+20,y+278),labels[n],font=font(21),fill=INK);d.text((x+180,y+282),f"{clip['duration']:.2f}s",font=font(16),fill=MUTED)
 d.text((860,502),f"主体 {actual[0]} × {actual[1]} px",font=font(20),fill=INK);d.text((860,542),'透明部件 · Spine 3.8',font=font(18),fill=MUTED);d.text((860,580),'独立交付 / 未接入游戏',font=font(17),fill=MUTED)
 if k==0:canvas.save(R/'all-actions-overview.jpg',quality=94)
 over.append(canvas.quantize(palette=palette,dither=Image.Dither.NONE))
delays=[30,40,30]*40;over[0].save(R/'all-actions.gif',save_all=True,append_images=over[1:],duration=delays,loop=0,disposal=2,optimize=False)
# Six inspected phases per animation.
phases=Image.new('RGB',(1500,1890),BG);d=ImageDraw.Draw(phases)
for row,n in enumerate(labels):
 for col in range(6):
  im=read(R/'qa'/f'{n}-phase-{col}.png');im.thumbnail((250,250),Image.Resampling.LANCZOS);phases.paste(composited(im),(col*250,row*270+20));d.text((col*250+8,row*270+2),labels[n]+f'  {col}/5',font=font(15),fill=INK)
phases.save(R/'qa/all-phases.jpg',quality=95)
(R/'animations/gif-info.json').write_text(json.dumps(gifs,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'body':actual,'fullBody':measurement['fullBodyPngWithBladePx'],'frameCount':len(frameqa),'gifs':gifs},ensure_ascii=False))
