from pathlib import Path
from PIL import Image
import json, base64, hashlib, math

R=Path(__file__).resolve().parent
def dump(name,obj): (R/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')
def datauri(p): return 'data:image/png;base64,'+base64.b64encode(p.read_bytes()).decode()
specs=[
 ('wing-free','parts-core-generated.png',[123,18,617,543],'角色右侧/画面左侧翼', 'back', [447,302],[555,420],.92),
 ('wing-weapon','parts-core-generated.png',[819,23,1308,542],'角色左侧/画面右侧翼','back',[31,297],[780,430],.92),
 ('body-core','core-continuous-generated.png',[218,52,893,1354],'连续龙首、头颈、胸腹与腰部，颈骨柔性变形','root',[397,833],[710,669],.48),
 ('loincloth','core-continuous-generated.png',[516,858,785,1354],'腰间垂布前层，原核心裁片','root',[99,27],[710,669],.48),
 ('arm-free','parts-limbs-generated.png',[99,20,472,706],'角色右臂/画面左侧近臂/空手','chest',[224,197],[506,490],.70),
 ('arm-weapon','parts-limbs-generated.png',[605,91,1036,548],'角色左臂/画面右侧远臂/持戟','chest',[113,124],[855,491],.72),
 ('leg-near','parts-limbs-generated.png',[1169,84,1494,684],'角色右腿/画面左侧近腿','pelvis',[168,80],[603,696],.55),
 ('leg-far','parts-limbs-generated.png',[1714,100,2089,659],'角色左腿/画面右侧远腿','pelvis',[150,90],[817,710],.55),
 ('halberd','weapon-a1.png',[342,39,684,1506],'独立长戟，绑定左手握点','arm-weapon',[168,881],[0,0],.65),
]
parts=[]
for name,source,box,anatomy,parent,anchor,pos,scale in specs:
    im=Image.open(R/'source'/source).convert('RGBA');cut=im.crop(box);p=R/'parts'/f'{name}.png';cut.save(p)
    parts.append({'id':name,'file':f'parts/{name}.png','source':f'source/{source}','sourceBox':box,'anatomy':anatomy,'parent':parent,'anchor':anchor,'position':pos,'scale':scale,'size':cut.size,'rotation':0,'alphaPreserved':True,'sourceRGBAsha256':hashlib.sha256(cut.tobytes()).hexdigest(),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
by={p['id']:p for p in parts}
by['body-core'].update({'mesh':'continuous head-neck-chest mesh; smooth neck weights','neck':[397,403],'neckBlend':70})
for name,elbow,tip,blend in [('arm-free',[136,345],[118,518],38),('arm-weapon',[150,314],[325,338],42),('leg-near',[177,268],[166,596],45),('leg-far',[210,235],[250,554],46)]:
    by[name].update({'mesh':'continuous 14x28 triangular mesh; two-bone skinning','joint':elbow,'tip':tip,'blendRadius':blend})
by['arm-weapon']['grip']=[325,338]
by['halberd'].update({'rotation':.80,'grip':[168,881],'shaftAxis':[0,-1]})
by['wing-free'].update({'mesh':'continuous wing fan mesh','joint':[360,50],'tip':[15,500],'blendRadius':110})
by['wing-weapon'].update({'mesh':'continuous wing fan mesh','joint':[135,50],'tip':[470,500],'blendRadius':110})
actions=[
 {'id':'idle','label':'待机','duration':1.6,'basis':'M1084 Idle 4帧姿态参考；新建连续骨骼动画','loop':True},
 {'id':'move','label':'移动','duration':.8,'basis':'M1084 Move 4帧振翼/身体起伏参考','loop':True},
 {'id':'attack','label':'攻击','duration':.8,'basis':'M1084 Attack 8帧：蓄势、举戟、下劈、收势','loop':False},
 {'id':'special','label':'特殊攻击','duration':1.6,'basis':'图鉴 Critical 身份参考；新增近战连劈横扫适配','loop':False},
 {'id':'hit','label':'受击','duration':.35,'basis':'M1084 Hit 单帧姿态参考；补充缓冲和恢复','loop':False},
 {'id':'die','label':'死亡','duration':1.4,'basis':'图鉴 Die 参考；新增收翼失衡倒地适配','loop':False},
]
# Explicit key poses: phase, weapon upper-arm rotation, elbow bend, torso lean, translation X/Y.
motion={
 'attack':[[0,0,0,0,0,0],[.18,-.40,.20,-.025,-8,-4],[.36,-1.45,.60,-.05,-14,-8],[.43,-1.40,.62,-.035,-7,-6],[.59,-.55,1.60,.075,18,12],[.72,-.45,1.35,.055,12,10],[.88,-.16,.40,.018,3,3],[1,0,0,0,0,0]],
 'special':[[0,0,0,0,0,0],[.17,-1.45,.58,-.055,-14,-8],[.28,-1.38,.68,-.02,-2,-5],[.40,-.58,1.85,.065,18,12],[.53,-1.18,.45,-.035,-5,-5],[.65,-1.04,.65,-.02,-1,-3],[.77,-.60,1.92,.085,25,14],[.90,-.18,.48,.025,5,4],[1,0,0,0,0,0]],
}
rig={'version':'magic-dragon-lord-lgl-20261105','units':'source design pixels; globalScale converts to trainer-320 pixels','source':'New editable skeleton reconstructed from M1084 sprite poses. M has no native skeleton asset.','targetBody':[933,757],'globalScale':757/845,'referenceBodyBox':[143,139,1191,984],'origin':[710,984],'pivot':[710,760],'frameSize':[2000,1500],'frameOrigin':[1000,1140],'parts':parts,'actions':actions,'motionKeys':motion,'drawOrder':['wing-weapon','wing-free','body-core','leg-far','leg-near','loincloth','arm-free','halberd','arm-weapon']}
bones=[{'id':'root','parent':None,'setupWorld':[710,984]}, {'id':'pelvis','parent':'root','setupWorld':[710,760]}, {'id':'spine','parent':'pelvis','setupWorld':[710,590]}, {'id':'chest','parent':'spine','setupWorld':[710,491]}, {'id':'neck','parent':'chest','setupWorld':[710,462.6]}, {'id':'head','parent':'neck','setupWorld':[710,360]}]
for p in parts:
    if p['id'].startswith(('arm','leg','wing')):
        parent='pelvis' if p['id'].startswith('leg') else 'chest'
        root=p['position'];joint=[root[i]+(p['joint'][i]-p['anchor'][i])*p['scale'] for i in range(2)];tip=[root[i]+(p['tip'][i]-p['anchor'][i])*p['scale'] for i in range(2)]
        for suffix,par,point in [('root',parent,root),('joint',p['id']+'-root',joint),('tip',p['id']+'-joint',tip)]:bones.append({'id':p['id']+'-'+suffix,'parent':par,'setupWorld':point})
bones.append({'id':'weapon-grip','parent':'arm-weapon-tip','setupWorld':next(b['setupWorld'] for b in bones if b['id']=='arm-weapon-tip')})
bm={b['id']:b for b in bones}
for b in bones:b['setupLocal']=[b['setupWorld'][i]-(bm[b['parent']]['setupWorld'][i] if b['parent'] else 0) for i in range(2)]
rig['bones']=bones
dump('part-map.json',parts);dump('rig.json',rig);dump('actions.json',actions)
im=Image.open(R/'source/master-generated.png').convert('RGBA');box=[143,139,1364,984];im=im.crop(box)
im=im.resize((round(im.width*rig['globalScale']),757),Image.Resampling.LANCZOS);im.save(R/'master.png')
m=json.loads((R/'measurement.json').read_text('utf-8'));m.update({'masterSource':'source/master-generated.png','masterCrop':box,'masterBodyBox':rig['referenceBodyBox'],'masterUniformScale':rig['globalScale'],'masterBodySize':[round(1048*rig['globalScale']),757],'masterCanvas':im.size,'manualBodyBoxNote':'Right bat-wing contour ends at x1191; halberd projection outside this envelope excluded. Native source preserved.'});dump('measurement.json',m)
refs=[]
for p in sorted((R/'reference').glob('1084_*.png')):
    fields=p.name.split('_');refs.append({'action':fields[1],'frame':int(fields[2]),'name':p.name,'data':datauri(p)})
payload={'rig':rig,'parts':[{**p,'data':datauri(R/p['file'])} for p in parts],'master':datauri(R/'master.png'),'refs':refs}
(R/'data.js').write_text('const DATA='+json.dumps(payload,ensure_ascii=False,separators=(',',':'))+';',encoding='utf-8')
print(json.dumps({'parts':len(parts),'masterBodySize':m['masterBodySize'],'masterCanvas':im.size},ensure_ascii=False))
