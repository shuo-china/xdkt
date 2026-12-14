from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json, hashlib, zipfile, shutil

R=Path(__file__).resolve().parent
def dump(name,obj): (R/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
def font(n):return ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',n)
BG='#253037'; DARK='#141a1e'; GOLD='#e7c981'
index=json.loads((R/'frames/index.json').read_text('utf-8'));rig=json.loads((R/'rig.json').read_text('utf-8'));partmap=json.loads((R/'part-map.json').read_text('utf-8'))
small={};duration_index={}
for a in index['actions']:
    ims=[];thumbs=[]
    for i in range(a['frameCount']):
        p=R/'frames'/f"{a['id']}-{i:03}.png"
        with Image.open(p) as im:
            rgba=im.convert('RGBA').resize((900,675),Image.Resampling.LANCZOS);canvas=Image.new('RGB',(900,675),BG);canvas.paste(rgba,(0,0),rgba);ims.append(canvas)
            thumbs.append(canvas.resize((480,360),Image.Resampling.LANCZOS))
    n=len(ims);ms=round(a['duration']*1000);dur=[round((i+1)*ms/n/10)*10-round(i*ms/n/10)*10 for i in range(n)]
    if a['id']=='die':dur[-1]+=700
    ims[0].save(R/'animations'/f"{a['id']}.gif",save_all=True,append_images=ims[1:],duration=dur,loop=0,optimize=False)
    small[a['id']]=thumbs;duration_index[a['id']]=sum(dur)
    print('GIF',a['id'],n,sum(dur))
    del ims
allims=[]
for j in range(96):
    im=Image.new('RGB',(1440,940),DARK);dr=ImageDraw.Draw(im)
    dr.text((28,16),'魔龙教主 · 六动作',font=font(32),fill=GOLD)
    dr.text((30,64),'M1084动作参考  /  新建骨骼  /  同尺度与同原点',font=font(18),fill='#b9b7b0')
    for i,a in enumerate(index['actions']):
        t=j*.05;span=a['duration']+(.7 if a['id']=='die' else 0);phase=min(1,(t%span)/a['duration']);frames=small[a['id']];k=min(len(frames)-1,int(phase*len(frames)))
        x=i%3*480;y=112+i//3*408;im.paste(frames[k],(x,y+36));dr.text((x+20,y+5),a['label'],font=font(22),fill=GOLD)
    allims.append(im)
allims[0].save(R/'all-actions.gif',save_all=True,append_images=allims[1:],duration=50,loop=0,optimize=False)
poster=Image.new('RGB',(1440,940),DARK);d=ImageDraw.Draw(poster);d.text((28,16),'魔龙教主 · 动作总览',font=font(32),fill=GOLD);d.text((30,64),'待机 · 移动 · 持戟下劈 · 连续横扫 · 受击 · 倒地',font=font(18),fill='#b9b7b0')
phases={'idle':0,'move':.25,'attack':.59,'special':.77,'hit':.5,'die':1}
for i,a in enumerate(index['actions']):
    arr=small[a['id']];k=min(len(arr)-1,round(phases[a['id']]*(len(arr)-1)));x=i%3*480;y=112+i//3*408;poster.paste(arr[k],(x,y+36));d.text((x+20,y+5),a['label'],font=font(22),fill=GOLD)
poster.save(R/'all-actions-poster.jpg',quality=95)
body=Image.open(R/'qa/assembled-body-measurement.png').convert('RGBA');bb=body.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox();body_size=[bb[2]-bb[0],bb[3]-bb[1]]
idle=Image.open(R/'frames/idle-000.png').convert('RGBA');ibox=idle.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox();idle.crop(ibox).save(R/'assembled-idle.png')
measure=json.loads((R/'measurement.json').read_text('utf-8'));measure.update({'assembledBodyBox':bb,'assembledBodySize':body_size,'assembledBodyWidthError':body_size[0]/933-1,'assembledBodyHeightError':body_size[1]/757-1,'assembledOverallBox':ibox,'bodyMeasurementExcludesOnly':'halberd; no shadows/effects are drawn','passed':abs(body_size[0]/933-1)<=.05 and abs(body_size[1]/757-1)<=.05});dump('measurement.json',measure)
assert measure['passed'],measure
compare=Image.new('RGB',(2900,910),BG);dr=ImageDraw.Draw(compare)
master=Image.open(R/'master.png').convert('RGBA');scale=rig['globalScale'];master_origin=[(710-143)*scale,757]
compare.paste(master,(round(700-master_origin[0]),round(850-master_origin[1])),master)
compare.paste(idle,(1450+700-rig['frameOrigin'][0],850-rig['frameOrigin'][1]),idle)
dr.text((40,18),'完整体设计',font=font(28),fill=GOLD);dr.text((1490,18),'连续核心与独立部件装配',font=font(28),fill=GOLD)
dr.text((40,60),'共用像素尺度、脚底原点和背景；分件重绘存在细节差异',font=font(19),fill='#d4cbb8');compare.save(R/'assembly-comparison.jpg',quality=95)
review=Image.new('RGB',(1500,1100),BG);dr=ImageDraw.Draw(review)
for i,p in enumerate(partmap):
    im=Image.open(R/p['file']).convert('RGBA');im.thumbnail((440,300));x=i%3*500;y=i//3*360;review.paste(im,(x+(500-im.width)//2,y+15),im);dr.text((x+20,y+321),p['id'],font=font(22),fill=GOLD)
review.save(R/'parts-review.jpg',quality=94)
pose=Image.new('RGB',(1800,2130),BG);dr=ImageDraw.Draw(pose)
for i,(name,phase) in enumerate([('idle',0),('move',.25),('attack',.36),('attack',.59),('special',.77),('die',1)]):
    src=R/'qa'/f'pose-{name}-{phase}-right.png';im=Image.open(src).convert('RGBA');im.thumbnail((900,675));x=i%2*900;y=i//2*710;pose.paste(im,(x,y+30),im);dr.text((x+18,y+5),f'{name} {phase}',font=font(22),fill=GOLD)
pose.save(R/'qa/final-action-contact.jpg',quality=95)
calls=[
 ('master-a1.png','prompt-master.txt','exec-3f5edc47-aa41-454c-a4d2-ec0cebcf6e51.png','initial complete character; wing envelope too narrow'),
 ('master-a2.png','prompt-master-wings.txt','exec-9d925c04-2da3-424f-a78e-21fbae22d734.png','wing correction overshot width'),
 ('master-a3.png','prompt-master-wings-v3.txt','exec-7e5dad4d-94f1-4a2e-8a5f-dd83dbb1102c.png','wings folded too tightly'),
 ('master-generated.png','prompt-master-wings-v4.txt','exec-8dffe2b9-78a7-403a-a6b7-b54d7e3827ab.png','selected complete character'),
 ('parts-core-generated.png','prompt-parts-core.txt','exec-5179781e-93af-41e9-bb64-3f3a99d91abf.png','selected wings; separate head/torso trial retired'),
 ('parts-limbs-generated.png','prompt-parts-limbs.txt','exec-98fbb8e6-4dfe-4bb4-842c-2d188998841f.png','four continuous limbs selected'),
 ('weapon-a1.png','prompt-parts-weapon.txt','exec-ef1e0d4d-f428-46b9-afd9-222a11cfa42a.png','selected halberd; background alpha confirmed zero'),
 ('torso-generated.png','prompt-parts-torso-repair.txt','exec-d087bf2b-4edd-41de-a8b6-6a1a07938c4d.png','retired separate-torso trial; neck junction not natural enough'),
 ('core-continuous-generated.png','prompt-core-continuous.txt','exec-3a5d8b6d-eb20-456c-b9de-ba4db8d1256d.png','selected continuous head-neck-chest core'),
]
gen=[]
for file,prompt,original,note in calls:
    p=R/'source'/file;gen.append({'file':f'source/{file}','prompt':prompt,'original':str(Path('D:/Codex/Home/generated_images/01a1a9ac-8530-7432-8f3e-e6cd6f9673cb')/original),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'note':note})
dump('generation-record.json',{'mode':'built-in image_gen','calls':gen,'builtInCalls':9,'separatelyBilledApiCalls':0,'unusedPrompt':'prompt-parts-weapon-clean.txt was prepared but not invoked after numeric alpha audit passed','newCharacterReferences':'Original Mir identity, LGL1084 motion and Top Heroes style only; no previous magic-dragon AI artwork used.'})
manifest=[]
for p in partmap:
    source=Image.open(R/p['source']).convert('RGBA').crop(p['sourceBox']);actual=Image.open(R/p['file']).convert('RGBA');assert source.tobytes()==actual.tobytes(),p['id']
    manifest.append({'id':p['id'],'file':p['file'],'size':actual.size,'sha256':hashlib.sha256((R/p['file']).read_bytes()).hexdigest(),'nativeCropExact':True})
dump('asset-validation.json',{'passed':True,'partCount':len(partmap),'boneCount':len(rig['bones']),'bodyMeasurement':measure,'parts':manifest,'gifDurationsMs':duration_index,'frameCount':sum(a['frameCount'] for a in index['actions'])})
retired=R/'source/retired-parts';retired.mkdir(exist_ok=True)
for name in ['head.png','torso.png']:
    p=R/'parts'/name
    if p.exists():
        assert p.resolve().parent==(R/'parts').resolve()
        shutil.move(str(p),str(retired/name))
print('FINAL BODY',body_size,'MASTER',measure['masterBodySize'],'PARTS',len(partmap),'BONES',len(rig['bones']))
