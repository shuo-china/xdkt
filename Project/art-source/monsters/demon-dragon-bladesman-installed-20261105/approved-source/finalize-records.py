from pathlib import Path
import json,hashlib,base64,re,zipfile
from PIL import Image
R=Path(__file__).resolve().parent
load=lambda p:json.loads((R/p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
refs=load('reference/source.json');j=load('DemonDragonBladesman.json');native=load('qa/native-validation.json');measure=load('measurement.json');browsers=load('qa/browser-validation.json')
originals=[]
for path,h in refs['M']['hashes'].items():
 now=sha(path);assert h==now;originals.append({'path':path,'beforeSHA256':h,'finalSHA256':now,'unchanged':True})
for rel,src in [('reference/mir-target.png',r'E:\game\传奇图鉴\07_怪物\怪物形象\appr-213\预览.png'),('reference/mir-actions.png',r'E:\game\传奇图鉴\07_怪物\怪物形象\appr-213\动作总览.png'),('reference/trainer.png',r'E:\game\传奇图鉴\07_怪物\怪物形象\appr-72\预览.png')]:
 assert sha(R/rel)==sha(src);originals.append({'path':src,'copy':rel,'sha256':sha(src),'matchesReferenceCopy':True})
# The portable viewer bundle contains the delivered rig, atlas text and PNG bytes.
s=(R/'data.js').read_text(encoding='utf-8');embedded=json.loads(s[len('window.MONSTER_DATA='):].rstrip(';'));assert embedded['json']==j;assert embedded['atlas']==(R/'DemonDragonBladesman.atlas').read_bytes().decode('utf-8');assert base64.b64decode(embedded['image'].split(',')[1])==(R/'DemonDragonBladesman.png').read_bytes()
template=load('reference/srbb-template.json');assert [(b['name'],b.get('parent')) for b in j['bones']]==[(b['name'],b.get('parent')) for b in template['bones']];assert [(b['name'],b['bone']) for b in j['slots']]==[(b['name'],b['bone']) for b in template['slots']]
for key in template['animations']['run']['bones']['archer22']['translate']:key['x']=0;key['y']=0
assert template['animations']==j['animations']
# Exact tool prompts and generated PNG originals are kept, including rejected revisions.
base=Path(r'D:\Codex\Home\generated_images\01a1a9a0-b4a3-7171-8b51-c867a50aa351')
records=[('master-a1.png','prompt-master.txt','exec-6f3caefc-4d46-4e5e-81f0-3e528ab39957.png','initial whole body, proportions too tall'),('master-a2.png','prompt-master-a2.txt','exec-7e5b6db4-58af-4b24-a95f-3fa86845481d.png','proportion revision, too wide'),('master-a3.png','prompt-master-a3.txt','exec-bc00f712-9f36-4b91-864e-005c422916a6.png','selected whole-body design, also preserved as master.png'),('parts-generated.png','prompt-parts.txt','exec-41d96034-3b90-4b14-8b94-1fc53e0b4b88.png','nine-part transparent source sheet based on master.png'),('torso-generated.png','prompt-torso.txt','exec-ea48656d-f94d-42df-bee7-92751e60b824.png','torso revision, wider and shorter, used in final assembly')]
generation={'mode':'built-in image_gen.imagegen','successfulCalls':5,'separatelyBilledAIApiCalls':0,'selectedMaster':'master.png','partsBaseline':'master.png only for appearance and proportions; SRBB only for anatomy/rig/animation organization','records':[]}
for image,prompt,original,note in records:
 assert sha(R/image)==sha(base/original);im=Image.open(R/image);assert im.mode=='RGBA';generation['records'].append({'savedImage':image,'originalToolPath':str(base/original),'sha256':sha(R/image),'imageSize':list(im.size),'mode':im.mode,'promptFile':prompt,'actualPrompt':(R/prompt).read_text(encoding='utf-8-sig'),'note':note})
assert sha(R/'master.png')==sha(R/'master-a3.png');(R/'generation-record.json').write_text(json.dumps(generation,ensure_ascii=False,indent=2),encoding='utf-8')
combined='魔龙刀兵：内置 imagegen 实际提示词（按调用顺序）\n\n'+'\n\n'.join(f'{i+1}. {prompt}\n'+(R/prompt).read_text(encoding='utf-8-sig') for i,(_,prompt,_,_) in enumerate(records));(R/'提示词合集.txt').write_text(combined,encoding='utf-8')
revision='''修订记录
1. master-a1：完整体初稿，主体偏高，保留原 RGBA。
2. master-a2：比例修订，主体过宽，保留原 RGBA。
3. master-a3 / master.png：本次制作选定完整体，随后展示并拆件；并非另一次用户批准。
4. parts-generated：以选定完整体生成九类部件。肩根、髋部补足隐藏搭接，手臂与腿保持连续轮廓。
5. torso-generated：胸腹与腰裙改为较宽、较短的连续部件。最终胸甲细节与完整体原稿有少量重绘差别。
6. 裁切以 alpha >8 确定可见区域，加 2px 边距，裁片内部 RGBA 原样保留。修正了躯干初次因 alpha=1 残留导致的过大裁切框。
7. 按完整体重新测量挂点：头与领口贴合；胸甲上移；远侧肩臂内收；大腿根加入骨盆权重，使前扑时藏入腰裙。
8. SRBB 原奔跑中 archer22 有额外武器平移；新刀握点已设在拳内，将该平移三帧归零。保留该动作原旋转、时长和身体节奏。
9. 整个 root 等比缩放至 2.3515695067，最终主体 482×437px；无横向拉伸凑尺寸。
10. 最终 atlas、部件裁切、所有动画帧、GIF、展示页已重新生成。QA 目录中带 initial 或旧时间点名称的文件仅为历史拼装，不代表最终资源。
11. shoulder-anchor-v2：用户指出抬刀时肩甲翻到腋下。根因是角刺肩甲刚性绑定到旋转约150度的上臂；近、远肩甲改为绑定胸骨 archer12，仍使用原插槽遮挡。只改两个附件权重与局部坐标，骨骼、插槽、IK、约束、全部动画轨道和原PNG不变。847个姿态检查胸肩相对方向稳定，并重新观察所有动作。此前的连通性检查无法发现肩甲倒置，本次增加相对旋转检查。旧资源与用户截图保存在 revisions/shoulder-anchor-v2。
12. body-fit-v3：头部左移/下移各15主图像素；胸甲上提30、左移15，等比宽540→570；近肩甲向内30/下移25，远肩甲向内15/下移25。仍以胸骨固定两肩甲。整体root再等比定标为2.4010174636，最终主体475×437px。215个姿态分部件alpha叠合：头颈/胸甲、近肩甲/胸甲、远肩甲/胸甲、近肩甲/上臂均有实际重叠；保留原9张RGBA和所有动画轨道，无新增生图。旧资源、用户截图及逐部位近景在 revisions/body-fit-v3。
''';(R/'revision-log.txt').write_text(revision,encoding='utf-8')
notes='''魔龙刀兵 · 独立素材与全部动作

打开 index.html 即可离线播放，无须 npm、服务器或网络。Chrome / Edge 支持。
页面包含七动作总览、单动作选择、播放/暂停、时间轴、上一帧/下一帧（30帧/秒）、整体左右翻转、1×/1.5×/2×缩放；放大后舞台可滚动。
各动作视窗按完整运动范围固定取景，因此挥刀幅度大的动作在总览卡片中会显得较小；骨骼资源的物理比例没有随动作变化。

交付文件
full-body.png：最终绑定待机的透明整图，含长刀，649×473px。
master.png / master-a3.png：内置生图选定完整体的原始 RGBA，1310×1201px；保留原字节。
master-a1.png / master-a2.png：前两次比例修订原稿。
parts/：最终九个透明部件；parts-overview.png 为最终部件总览。
parts-generated.png / torso-generated.png：拆件与躯干修订的完整原 RGBA。
DemonDragonBladesman.json / .atlas / .png：Spine 3.8 最终资源，PNG 为 straight alpha。
animations/idle.gif、walk.gif、run.gif、attack.gif、skill0.gif、stun.gif、die.gif：七组独立 GIF。
animations/对应动作/：共270张透明 PNG 帧；GIF 用浅色底便于观察，不代替透明素材。
all-actions.gif：七动作同时播放；all-actions-overview.jpg：静态总览。
part-map.json / 关节与部件.csv：原始裁切、挂点、部件比例、骨骼权重及层级对应。
提示词合集.txt / generation-record.json：5次内置 imagegen 的实际提示词、原输出路径、SHA256。
reference/：图鉴、SRBB骨骼/动作研究与来源记录。qa/：数值验收与浏览器截图。

尺寸口径
图鉴练功师 appr-72 / mon8 主体71px，目标 appr-213 / mon22 主体约106×97px。
h=97/71，w=106/71；练功师320px基准，目标478×437px。
最终待机主体实测475×437px：宽差−0.63%，高差0%。以每世界单位1输出像素渲染，隐藏外伸长刀，alpha>32测量；包含角刺、护甲、鬃发与爪足。完整图像画布和含刀外接框不能作为主体尺寸。

绑定与适配
保留 SRBB（60175）的32根骨骼层级、15个插槽、双腿IK与2个transform约束；新图重新测量挂点。9个部件在10个mesh附件中绘制，近臂在原上下臂插槽中按不重叠三角形分层；其网格、UV和权重共享同一连续曲面，肘部不作平切拼接。
头与鬃发为完整部件，肩甲各一，胸腹腰裙连续；肩根与大腿根留隐藏搭接。上臂/前臂/手和大腿/小腿/爪足使用平滑混合权重。
原动作的骨骼、IK、transform、颜色、层级曲线与时长沿用；唯一骨骼动画调整是 run/archer22 平移归零，以固定新刀握点。原图专用 deform 与表情切换轨道未复制到新图，不将原顶点变形硬套新部件。死亡保留原淡出。
完整体和拆件为同一次角色设计的重绘，胸甲细节有少量差异，不声明逐像素复刻。

动作时长
idle 待机 1.333333s；walk 行走 1.000000s；run 奔跑 0.533333s；attack 攻击 0.800000s；skill0 特殊动作 1.500000s；stun 眩晕 2.000000s；die 死亡 1.833333s。
GIF 时长按10ms量化，最大差约3.34ms；Spine和展示页采用原浮点时长。stun 不是受击动作。

验证
Spine 3.8 WASM 与随包 JS 运行时共551姿态、1,841,442个顶点比较，最大坐标误差0.00269318px；刀柄握点最大偏差约2.85e-14px。
270透明帧均无轮廓裁切，最小画布边距13px；alpha>8连通检查无大于30px且大于主体0.1%的孤立块。该数值检查辅以42个关键姿态实际图像检查，并不单独证明关节美术质量。
上一版 shoulder-anchor-v2 的 Chrome、Edge 1280×900和390×844四组控件检查通过。当前 body-fit-v3 未改展示页控件代码；本轮重新导出270帧、原生运行时551姿态验证、215姿态分部件搭接检查，并在当前应用内浏览器刷新观察奔跑0.10秒的肩颈连接。未重复四浏览器控件全套或测试实体手机。
data.js 是最终 JSON / atlas / PNG 的离线封装，已核对数据对象、atlas文本和PNG字节一致；展示页播放该最终骨骼数据，没有另一套手写近似动作。

范围与复现
最新修订 body-fit-v3：头部下沉、胸甲上提并略放大、两侧肩甲向内向下收拢，增加领口与肩根搭接。保持上一版胸肩绑定，骨骼层级与动画轨道不变；仅整体root等比定标。本次未重新生图。旁边展示页已实际刷新，停在奔跑0.10秒检查肩颈；截图 qa/iab-body-fit-v3.png，近景对照 qa/body-fit-comparison.jpg。
本任务仅独立交付，未修改 Demo、Project 或原始参考资源。原始SRBB三文件和图鉴参考副本SHA已核对。
全部新图使用内置 imagegen，5次成功；未调用单独计费 AI API。
重建脚本为 prepare-parts.py → build-rig.cjs → scan-camera.cjs → build-rig.cjs → capture.cjs → export-frames.cjs → make-deliverables.py。原生验证 native-check.cjs，浏览器验证 browser-check.cjs。
展示不依赖这些构建工具；重新构建需本机 Python/Pillow/numpy、Node及脚本所引用的既有 Playwright / Cocos Spine WASM。
''';(R/'说明.txt').write_text(notes,encoding='utf-8')
checks={'status':'passed','revision':'body-fit-v3','bodyFit':load('qa/body-fit-validation.json'),'shoulderFix':load('qa/shoulder-fix-validation.json'),'inAppBrowser':{'reloaded':True,'selectedAction':'run','timeSeconds':0.100267,'observedShoulderOrientation':'neck seated within raised collar, shoulders overlapping upper torso; no hollow collar/shoulder opening in inspected view','screenshot':'qa/iab-body-fit-v3.png','viewportNotChanged':True},'measurement':measure,'nativeCompatibility':native,'browserCases':{'previousRevision':'shoulder-anchor-v2','currentRevisionControlSuiteRepeated':False,'results':browsers,'currentRevisionVerification':'Actual IAB reload and pose screenshot; unchanged viewer controls; new native and frame checks'},'sourceProtection':originals,'bundleMatchesFinalResources':True,'originalHierarchyAndSlotAssignmentsRetained':True,'animationDifferenceFromConvertedTemplate':'Only run/archer22 translate keys x/y reset to zero; original art deforms and attachment switches were excluded during initial conversion.','frameBoundaryCheck':{k:v for k,v in load('qa/frame-boundaries.json').items() if k!='frames'},'silhouetteConnectivity':load('qa/silhouette-connectivity.json'),'visualInspection':{'staticAssembly':'reviewed','sampledPoses':42,'actions':['idle: breathing and shoulder/neck continuity','walk: alternating feet and hip cover','run: lean, stride, grip after weapon-translation correction','attack: anticipation, raised blade, forward sweep, recovery','skill0: crouch, wind-up, overhead sweep and recovery','stun: sway; displayed as 眩晕','die: side fall, final position and native fade'],'note':'Armor and blade intentionally occlude part of the short legs in some poses. Images reviewed alongside numeric checks.'},'builtInImagegenSuccessfulCalls':5,'separatelyBilledAIApiCalls':0,'finalArtifactHashes':{p:sha(R/p) for p in ['DemonDragonBladesman.json','DemonDragonBladesman.atlas','DemonDragonBladesman.png','master.png','full-body.png','data.js','viewer.js','index.html']}}
(R/'qa/validation.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf-8')
# All local references used by the page must exist before creating the portable archive.
html=(R/'index.html').read_text();links=re.findall(r'(?:src|href)="([^"]+)"',html);assert all((R/p).is_file() for p in links),[p for p in links if not (R/p).is_file()]
print({'sourceFilesUnchanged':len(originals),'body':measure['finalRigIdleBodyPx'],'allPageFilesExist':len(links),'finalParts':len(list((R/'parts').glob('*.png')))})
