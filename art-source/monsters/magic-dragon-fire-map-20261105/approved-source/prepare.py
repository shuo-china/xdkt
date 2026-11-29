from pathlib import Path
import json, shutil, hashlib
from PIL import Image
import numpy as np

R=Path(__file__).resolve().parent
G=Path('E:/game')
for d in ['reference','parts','animations','frames','spritesheets','qa','source']:
    (R/d).mkdir(parents=True,exist_ok=True)
refs=[
 ('mir-target.png',G/'传奇图鉴/07_怪物/怪物形象/appr-218/预览.png'),
 ('mir-actions.png',G/'传奇图鉴/07_怪物/怪物形象/appr-218/动作总览.png'),
 ('trainer.png',G/'传奇图鉴/07_怪物/怪物形象/appr-72/预览.png'),
 ('topheroes-style.png',G/'Top-Heroes-Original/resources/textures/Troll.prefab(9bf886348640d0636546144a3a4b5511)_4dd011059888/Troll_5963516692234366690.png'),
 ('M-objects.json',G/'Lets-Go-Legends-Original/resources/structures/__data_948e8c11c936/objects.json'),
]
refs += [(p.name,p) for p in sorted((G/'Lets-Go-Legends-Original/resources/textures/__data_948e8c11c936').glob('1084_*.png'))]
sources=[]
for name,p in refs:
    dest=R/'reference'/name
    shutil.copyfile(p,dest)
    sources.append({'source':str(p),'copy':str(dest.relative_to(R)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
(R/'reference/sources.json').write_text(json.dumps(sources,ensure_ascii=False,indent=2),encoding='utf-8')
unit=json.loads((G/'Lets-Go-Legends-Original/resources/configs/Data_Unit_Base_9604c892cbf4.json').read_text(encoding='utf-8'))
(R/'reference/M-unit.json').write_text(json.dumps(next(x for x in unit['records'] if x['Index']==1084),ensure_ascii=False,indent=2),encoding='utf-8')
frames=json.loads((G/'Lets-Go-Legends-Original/resources/configs/Data_Unit_Frame_4330773f00b3.json').read_text(encoding='utf-8'))
(R/'reference/M-frame-config.json').write_text(json.dumps(next(x for x in frames['records'] if x['FrameType']==3),indent=2),encoding='utf-8')
for mid in [72,218]:
    shutil.copyfile(G/f'传奇图鉴/AI索引/怪物详情/appr-{mid}.json',R/f'reference/appr-{mid}.json')
measures={}
for key in ['trainer','mir-target']:
    im=Image.open(R/f'reference/{key}.png').convert('RGBA'); a=np.asarray(im)
    m=(a[:,:,3]>8)&(a[:,:,:3].max(2)>=20);ys,xs=np.where(m)
    measures[key]={'canvas':im.size,'bodyBox':[int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)],'width':int(xs.max()-xs.min()+1),'height':int(ys.max()-ys.min()+1)}
measures.update({'trainerBase':320,'h':168/71,'w':207/71,'targetWidth':933,'targetHeight':757,'tolerance':.05,'method':'Original source alpha > 8 and maximum RGB >=20 exclude near-black baked shadow. Generated artwork alpha > 8; body includes wings, horns, claws and armor, excludes protruding weapon and effects.'})
(R/'measurement.json').write_text(json.dumps(measures,ensure_ascii=False,indent=2),encoding='utf-8')
shutil.copyfile(G/'prompts/怪物生成公共规则.txt',R/'source/common-rules.txt')
print(json.dumps({'output':str(R),'references':len(sources),'target':[933,757]},ensure_ascii=False))
