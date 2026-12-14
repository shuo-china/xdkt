from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,math,zipfile
R=Path(__file__).resolve().parent;rig=json.loads((R/'rig.json').read_text('utf-8'));parts=json.loads((R/'parts-crops.json').read_text('utf-8'));font=lambda n:ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
frames={a['id']:[Image.open(p).convert('RGBA') for p in sorted((R/'frames').glob(a['id']+'-*.png'))] for a in rig['actions']}
(R/'animations').mkdir(exist_ok=True);(R/'spritesheets').mkdir(exist_ok=True)
for a in rig['actions']:
 arr=frames[a['id']];ims=[]
 for pic in arr:
  b=Image.new('RGB',pic.size,'#334737');b.paste(pic,(0,0),pic);ims.append(b)
 durations=[round((i+1)*a['duration']*100/(len(arr)-1))*10-round(i*a['duration']*100/(len(arr)-1))*10 for i in range(len(arr)-1)]+[700 if a['id']=='die' else 40]
 ims[0].save(R/'animations'/f"{a['id']}.gif",save_all=True,append_images=ims[1:],duration=durations,loop=0,optimize=False)
 sheet=Image.new('RGBA',(450*6,400*math.ceil(len(arr)/6)))
 for i,pic in enumerate(arr):sheet.paste(pic,(i%6*450,i//6*400))
 sheet.save(R/'spritesheets'/f"{a['id']}.png")
gallery=[]
for j in range(72):
 t=j*.05;im=Image.new('RGB',(1140,790),'#17201c');dr=ImageDraw.Draw(im);dr.text((24,14),'羊 · 六组动作',font=font(27),fill='#efdcac');dr.text((25,53),'待机 / 行走 / 奔跑 / 顶撞 / 受击 / 倒伏     ·     实际部件动画',font=font(16),fill='#aabbad')
 for i,a in enumerate(rig['actions']):
  span=a['duration']+(.7 if a['id']=='die' else 0);p=min(1,(t%span)/a['duration']);arr=frames[a['id']];pic=arr[round(p*(len(arr)-1))].resize((374,332),Image.Resampling.LANCZOS);x=i%3*380;y=88+i//3*344;dr.rectangle((x+3,y,x+377,y+336),fill='#334737');im.paste(pic,(x+3,y+7),pic);dr.text((x+17,y+8),a['label'],font=font(19),fill='#efd9aa')
 gallery.append(im)
gallery[0].save(R/'all-actions.gif',save_all=True,append_images=gallery[1:],duration=50,loop=0,optimize=False)
poses=Image.new('RGB',(900,1200),'#334737');dr=ImageDraw.Draw(poses)
for i,a in enumerate(rig['actions']):
 im=frames[a['id']][-1 if a['id']=='die' else len(frames[a['id']])//2];x=i%2*450;y=i//2*400;poses.paste(im,(x,y),im);dr.text((x+14,y+12),a['label'],font=font(24),fill='#efdcac')
poses.save(R/'action-poses.jpg',quality=94)
idle=frames['idle'][0];bb=idle.getchannel('A').point(lambda a:255 if a>32 else 0).getbbox();m=json.loads((R/'measurement.json').read_text('utf-8'));m['assembledIdleBounds']=bb;m['assembledIdleSize']=[bb[2]-bb[0],bb[3]-bb[1]];(R/'measurement.json').write_text(json.dumps(m,ensure_ascii=False,indent=2),encoding='utf-8')
compare=Image.new('RGB',(640,370),'#334737');dr=ImageDraw.Draw(compare)
for i,(im,label) in enumerate([(Image.open(R/'sheep.png').convert('RGBA'),'完整设计图 · 214 × 201'),(idle.crop(bb),'部件组装 · 同尺度')]):
 compare.paste(im,(i*320+(320-im.width)//2,334-im.height),im);dr.text((i*320+34,15),label,font=font(18),fill='#efd9aa')
compare.save(R/'assembly-comparison.png')
for p in parts:
 if p['id'] in [l['id'] for l in rig['legs']]:
  l=next(l for l in rig['legs'] if l['id']==p['id']);p.update(l);p['displaySize']=[v*l['scale'] for v in p['size']];p['parent']='trunk';p['depth']=rig['legs'].index(l);p['jointSource']='Measured generated limb; continuous two-bone knee/hock skinning.'
 else:p['placement']=rig['body'][p['id']];p['parent']='neck' if p['id'].startswith('head') else 'root';p['jointSource']='Measured from selected complete design and actual part pixels.'
(R/'part-map.json').write_text(json.dumps(parts,ensure_ascii=False,indent=2),encoding='utf-8')
(R/'spritesheets/frames.json').write_text(json.dumps({'frameSize':[450,400],'columns':6,'fps':24,'origin':[225,90],'actions':[{**a,'frameCount':len(frames[a['id']]),'image':a['id']+'.png'} for a in rig['actions']]},ensure_ascii=False,indent=2),encoding='utf-8')
print('Exported six animations, sheets, GIF gallery and part map')
