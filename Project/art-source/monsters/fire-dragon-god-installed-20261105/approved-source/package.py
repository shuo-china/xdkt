from pathlib import Path
import json,hashlib,zipfile,math,shutil
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parent
(R/'animations').mkdir(exist_ok=True)
fnt=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20);titlefont=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',32)
actions=[('Idle','待机',2.4),('Move','移动',1.2),('Attack','蓄力喷火',1.6),('Hit','受击',.65),('Die','死亡',2)]
frames={}
for action,label,duration in actions:
 fs=sorted((R/'animation-frames').glob(action+'-*.png'));ims=[Image.open(p).convert('RGB') for p in fs];frames[action]=ims
 gifs=[im.resize((625,500),Image.Resampling.LANCZOS).quantize(colors=192) for im in ims]
 durations=[50]*len(gifs)
 if action=='Die':durations[-1]=800
 gifs[0].save(R/f'animations/{action}.gif',save_all=True,append_images=gifs[1:],duration=durations,loop=0,optimize=False,disposal=2)
print('Five action GIFs saved',flush=True)
W,H=1296,820;cw,ch=432,352
master=Image.open(R/'master-generated.png').convert('RGBA');bb=master.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox();master=master.crop(bb);master.thumbnail((270,310),Image.Resampling.LANCZOS)
composites=[]
for k in range(96):
 sheet=Image.new('RGB',(W,H),'#1b2523');d=ImageDraw.Draw(sheet);d.text((22,12),'火龙神 · 全动作',font=titlefont,fill='#f4e4c5');d.text((22,56),'约 3.5 倍练功师高度  /  995 × 1119 px 主体  /  6 个主体部件',font=fnt,fill='#b5c5b8')
 for n,(action,label,duration) in enumerate(actions):
  x=n%3*cw;y=100+n//3*(ch+6);seq=frames[action];i=math.floor((k/20%duration)/duration*len(seq));im=seq[min(i,len(seq)-1)].resize((cw,ch-34),Image.Resampling.LANCZOS);sheet.paste(im,(x,y+34));d.text((x+15,y+3),label,font=fnt,fill='#f0d49d')
 x=2*cw;y=100+ch+6;d.text((x+15,y+3),'完整形象',font=fnt,fill='#f0d49d');sheet.paste(master,(x+(cw-master.width)//2,y+38),master)
 if k==12:sheet.save(R/'all-actions.jpg',quality=94)
 composites.append(sheet.quantize(colors=192))
composites[0].save(R/'all-actions.gif',save_all=True,append_images=composites[1:],duration=50,loop=0,optimize=False,disposal=2)
im=Image.open(R/'fire-dragon-god.png').convert('RGBA');b=im.getchannel('A').point(lambda a:255 if a>8 else 0).getbbox();im.crop(b).save(R/'fire-dragon-god-body.png')
measure=json.loads((R/'measurement.json').read_text('utf-8'));measure.update(actualIdleBodyBounds=b,actualIdleBodyPixels=[b[2]-b[0],b[3]-b[1]],widthErrorPercent=round(((b[2]-b[0])/1008-1)*100,3),heightErrorPercent=round(((b[3]-b[1])/1120-1)*100,3))
(R/'measurement.json').write_text(json.dumps(measure,ensure_ascii=False,indent=2),'utf-8')
rig=json.loads((R/'rig.json').read_text('utf-8'));parts=json.loads((R/'part-map.json').read_text('utf-8'))
for a in parts:
 a['displayScale']=rig['base'][{'arm-near':'near','arm-far':'far'}.get(a['id'],a['id'])]['s'] if a['id']!='jaw' else .9
 a['displayScale']*=rig['scale'];a['renderedSize']=[round(v*a['displayScale'],3) for v in a['size']]
 if a['id'] in ['arm-near','arm-far']:
  v=rig['base'][{'arm-near':'near','arm-far':'far'}[a['id']]];a['sourcePivot']=[v['px'],v['py']];a['attachment']=[v['x'],v['y']];a['anatomicalSide']='near' if a['id']=='arm-near' else 'far'
 elif a['id']=='jaw':a.update(sourcePivot=[40,35],parent='head',attachmentInHeadRenderSpace=[405,337],restRotationRadians=-.23)
 elif a['id']=='head':a.update(sourcePivot=[145,300],parent='neckTop',attachment=[497.5,450])
 elif a['id']=='neck':a.update(parent='coil/root',continuousMesh=[6,16],attachmentMethod='distributed bend weights, lower neck hidden behind the front coil contour')
(R/'part-map.json').write_text(json.dumps(parts,ensure_ascii=False,indent=2),'utf-8')
record={'target':'火龙神','revision':R.name,'builtinImagegenCalls':4,'separatelyBilledAIApiCalls':0,'stages':['full character','six-part atlas','atlas alpha cleanup','four-frame fire breath'],'prompts':['prompt-master.txt','prompt-parts.txt','prompt-parts-alpha.txt','prompt-flame.txt'],'originalFiles':['master-generated.png','parts-background-a1.png','parts-alpha-a2.png','flame-generated.png'],'referenceM':1007,'parts':6,'fireFrames':4,'animatedActions':5,'animationFrameCount':sum(len(v) for v in frames.values()),'runtimeWrites':{'Demo':0,'Project':0},'delivery':'standalone preview and source parts; custom canvas articulated rig, not Spine package','bodyPixels':measure['actualIdleBodyPixels']}
(R/'generation-record.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),'utf-8')
notes='''火龙神 · 2026-11-05

已完成完整形象、六个主体部件、四帧喷火特效，以及待机、移动、攻击、受击、死亡五组动画。打开 index.html 即可离线播放全部动作，支持暂停、逐帧、速度、左右镜像和关节显示。
本次仅交付独立素材与动画预览，没有接入 Demo / Project，没有修改怪物数值、出生点、装备或存档。

比例：练功师按 320px。用户已确认火龙神采用约 3.5 倍高，目标高1120px、宽约1008px。最终待机主体995×1119px，宽误差-1.29%，高误差-0.089%。完整生成稿与拆件拼装有局部差异，不是逐像素复刻。
练功师图鉴原帧主体高71px；火龙神在图鉴中缺失。本地 dragon.wzl 仅64字节、527个空槽。火龙神尺寸是用户确认的估算值，不是假称从同尺度原帧测出的官方尺寸。

身份参考：https://games.sina.com.cn/o/z/cq/2013-10-30/1908506274_5.shtml 中火龙图片；图像原网址 https://i1.sinaimg.cn/gm/cr/2013/1030/3153161132.jpg 。赤红长躯、金色腹甲、长角须鬃、盘身和喷火特征亦与 https://mir.17173.com/content/2022-05-26/20220526182316593.shtml 描述互证。
已实看 Let's Go Legends 的186个待机候选；进一步比较1007盘蛇、1022小飞龙、1113海马。选M=1007盘蛇，其地面盘身、抬颈蓄力最适合；1022的飞翼结构和1113的直立游动形态不适合。Top Heroes原Troll图集作为绘画风格参考，保留在reference/topheroes-style.png。
M本地素材为19序列帧：Idle4、Move6、Attack8、Hit1，没有可直接提取复用的骨骼，也没有死亡帧（DeathMotion=false）。本次为参考M姿态重建的自定义关节/连续颈部网格，增加龙爪、铰接下颌、喷火和盘身倒伏；不是原版骨骼，不是Spine导出。
颈部以6×16网格连续弯曲，头部与下颌共享挂点；双臂按近远侧固定，远臂位于身体后方；前侧盘身按同一原图的实际轮廓遮住颈根。左右朝向整体镜像，不交换手脚。

所有生成均用内置imagegen，4次调用，0次单独计费AI API。所有实际Prompt及原RGBA保留。拆件只裁切、打包，关节/绘制缩放在播放器完成，没有手工重绘原PNG。parts-background-a1.png空白区域残留RGB/极低alpha，追加alpha清理稿；最终Canvas合成检查不含棕色背景。
Chrome和Edge分别检查250个动作/朝向采样，共500组；无裁切、空帧、非有限姿态或页面错误。播放器桌面1440×1160与390×844无横向溢出，暂停/重开/镜像/关节/倍速/逐帧/背景按钮检查通过。未测实体手机或游戏引擎接入。

主要文件：fire-dragon-god-body.png（紧裁透明待机图），master-generated.png（生成完整稿），parts/（六主体与四火焰帧），rig.json、part-map.json（骨架与部件挂点），viewer.js（动画驱动），animations/（五独立GIF），all-actions.gif（总览），validation.json（完整检查结果）。
复现：python -X utf8 prepare.py；node export-check.cjs；python -X utf8 package.py。原始参考研究另见study.py和reference-study.py。
'''
(R/'说明.txt').write_text(notes,'utf-8')
shutil.copy2(R.parents[1]/'prompts/怪物生成公共规则.txt',R/'reference/monster-prompt-rules.txt')
files=[p for p in R.rglob('*') if p.is_file() and p.suffix!='.zip' and p.name!='artifact-sha256.json' and 'animation-frames' not in p.parts]
hashes={p.relative_to(R).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files};(R/'artifact-sha256.json').write_text(json.dumps(hashes,ensure_ascii=False,indent=2),'utf-8')
files.append(R/'artifact-sha256.json')
with zipfile.ZipFile(R/'fire-dragon-god-kit.zip','w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
 for p in files:z.write(p,p.relative_to(R))
with zipfile.ZipFile(R/'fire-dragon-god-kit.zip') as z:assert z.testzip() is None
print(json.dumps({'body':measure['actualIdleBodyPixels'],'zipBytes':(R/'fire-dragon-god-kit.zip').stat().st_size,'frames':record['animationFrameCount']},ensure_ascii=False))
