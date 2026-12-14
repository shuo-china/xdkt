from pathlib import Path
import json,hashlib,shutil
R=Path(__file__).resolve().parents[1];V='magic-dragon-fire-map-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def copy(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
required=['import-validation','compiled-validation','logic-validation','browser-validation','preview-validation','iab-validation']
for n in required:assert read(P/(n+'.json'))['passed'],n
for rel,h in read(A/'source-sha256.json').items():assert sha(Path(read(A/'registration.json')['approvedSource'])/rel)==h
scope=read(P/'scope-validation.json');assert len(scope['Project']['ownChanged'])==7 and len(scope['Project']['ownAdded'])==7
assert not scope['Project']['removed'] and not scope['Demo']['removed']
own=scope['Project']['ownChanged']+scope['Project']['ownAdded']
for rel in own:copy(R/rel,A/'runtime'/rel)
for rel in ['tools/magic-dragon-export.cjs','tools/magic-dragon-install.py','tools/magic-dragon-verify.py','tools/magic-dragon-test.cjs','tools/magic-dragon-browser-test.cjs','tools/magic-dragon-preview-test.cjs','tools/magic-dragon-finalize.py','tools/monster-actions-preview.cjs','tools/scorching-canyon.py','tools/verify-resources.py']:
 copy(R/rel,A/'code'/rel)
for rel in ['build.log','build-stderr.log']:copy(R/rel,P/rel)
body='''Project 魔龙教主 · 火龙峡谷接入

版本：magic-dragon-fire-map-20261105
正式入口：http://127.0.0.1:9400/?map=scorchingCanyon&monster=mixed&rev=magic-dragon-fire-map-20261105
已接入的六动作预览：http://127.0.0.1:9400/magic-dragon-lord-preview.html

地图与阵容
火龙峡谷（scorchingCanyon）由空图safe改为field；新增一只魔龙教主，出生(-118.25,6.25)。
人物出生(-127.75,6.25)保持，向右行进即可到达。已验证两点间101个身体半径0.65的直线路径样本全部可通行。
地图原237地表、4209物件、346PNG、无黄色道路设计、碰撞及人物出生均保持。
其他地图配置和阵容不变；魔龙荒原、瘟疫之地、沃玛寺庙及盟重继续为空图。
地图active保留原地形revision/source，并追加rosterRevision/rosterSource。
旧scorching-canyon.py验证入口跟随新版，旧空图安装操作会拒绝覆盖已接入的怪物。

素材
直接采用outputs/magic-dragon-lord-lgl-20261105的最终9张部件及运动函数；接入阶段0生图、0图像API。
4096×2048图集逐RGBA像素保存部件，没有重画、缩放或重采样部件。
转换为Spine3.8非加权mesh+deform动画，按30fps采样含端点共203姿态。
25个已创作的关节节点保留父子关系和动画标记；绘制由采样网格驱动，不称M1084原生骨骼。
原始可编辑rig/part-map/preview.js、完整体、部件、提示词、生成和尺寸记录已冻结在approved-source。
主体948×754，练功师基准320；游戏使用Project公共actorPixelDensity，不单独缩小或拉伸。
原稿朝右，运行转向按整体镜像；阴影、血条、受击位置沿同一公共密度。

六动作与战斗
idle1.6秒、walk0.8秒、attack0.8秒、special1.6秒、hurt0.35秒、die1.4秒全部导入。
普通攻击按1.18倍速播放，将原稿0.472秒发力姿态对齐现有400毫秒伤害事件，之后回待机。
特殊攻击保留于资源与六动作预览，未自拟技能触发、范围或额外伤害规则。
死亡完整播放1.4秒，保持至2.1秒，再于2.8秒淡出；沿现有5秒重生和掉落系统。
怪物ID610218，接入数值沿现有通用HP150/攻击8/速度1.55/身体半径.52/受击半径.56。
这不是另行确认的教主平衡配表。角色既有成长、装备、技能及掉落规则不变。

验证
typecheck、完整npm test、Creator退出36及finish-build均成功。
4228运行资源检查通过；7编译资源与三TS完整源映射一致。
9部件原RGBA一致；406个实际Spine姿态/镜像样本最大顶点差0.00032594像素。
400ms攻击命中、真实死亡/5秒重生、地图阵容、出生点可达通过。
Chrome和Edge各1280×900、390×844、320×568共六组：默认出生、原生键盘移动、调试选择、六动作左右朝向、受击恢复、死亡重生、淡出、存储、重载及盟重空图通过。
六组页面错误0、警告0。实际游戏尺寸和放大预览目视未见明显接缝、穿头、脱手或关节反折。
独立的已安装Spine六动作预览及暂停/镜像/重播/进度通过。
IAB正式页面已加载并以原生方向键靠近观察；随后重载恢复出生和HP200，所有localStorage与测试前一致，井中月/战神盔甲保持。
默认640×360/DPR3视口未改，正式火龙地图入口保留。IAB错误/警告0。
未测试实体手机或原生触摸；移动视口是桌面浏览器模拟。

改动范围
自身7既有运行文件改动（3TS/4JSON），新增7运行文件（Spine PNG/atlas/JSON及meta/目录meta）；0删除。
Project基线4337项保持；Demo17910项保持。当前scope无其他同期差异。
独立输出、旧版素材和原始参考未修改。

记录
权威art-source/monsters/magic-dragon-lord-active.json。
registration.json记录源、精确资源哈希、出生与转换方法；source-sha256.json冻结批准源。
reports/magic-dragon-fire-map-20261105保存检查JSON、构建日志、六组实机动作图、IAB记录。
本次IAB第一次用只读DOM evaluate尝试读取localStorage时，因该接口不暴露存储而返回工具错误；改用本地开发CDP只读检查成功，没有修改存档。

维护
python -X utf8 tools/magic-dragon-verify.py verify / compiled / scope（每次选一个命令）。
node tools/magic-dragon-test.cjs；node tools/magic-dragon-browser-test.cjs；node tools/magic-dragon-preview-test.cjs。
prepare/install为首次命令，不重复执行。export/build可由冻结源重新导出；修改资源后需正常Creator构建。
'''
(A/'README.txt').write_text(body,encoding='utf-8');(P/'README.txt').write_text(body,encoding='utf-8');(R/'docs').mkdir(exist_ok=True);(R/'docs'/(V+'.txt')).write_text(body,encoding='utf-8')
write(P/'command-results.json',{'typecheck':{'exitCode':0},'npmTest':{'exitCode':0,'completeSuite':True},'creatorBuild':{'npmExitCode':0,'creatorRequiredExit':36,'finishBuild':True},'verifyResources':{'passed':True,'resourceCount':4228},'generationCallsThisIntegration':0})
write(P/'final-summary.json',{'passed':True,'revision':V,'map':'scorchingCanyon','monsters':1,'kind':'magicDragonLord','spawn':{'x':-118.25,'y':6.25},'validationFiles':required,'runtimeScope':scope,'limitations':['No physical phone or native touch test','Special animation retained without new gameplay trigger'],'formalEntry':'http://127.0.0.1:9400/?map=scorchingCanyon&monster=mixed&rev='+V})
write(A/'runtime-sha256.json',{rel:sha(R/rel) for rel in own})
note='''Project魔龙教主已接入火龙峡谷 `magic-dragon-fire-map-20261105`：用户要求将本聊天独立新版添加到Project火龙地图。直接采用outputs/magic-dragon-lord-lgl-20261105最终9原RGBA部件与运动函数，转换Spine3.8非加权mesh/deform，203含端点姿态、25关节层级标记，非M1084原生骨骼。主体948×754/练功师320，沿公共密度；六动作全保留，special仅素材预览不新配战斗触发。普通攻击1.18倍对齐400ms命中；死亡1.4秒到末姿、保持至2.1秒、2.8秒淡出，原5秒重生/掉落保持。ID610218，HP150/攻8/速1.55等沿通用接入值，不当正式Boss配表。
scorchingCanyon改field，新增一只(-118.25,6.25)；英雄(-127.75,6.25)、237地表/4209物件/346PNG/全部碰撞和无路设计保持，覆盖旧火龙空图约束，其余阵容/安全图保持。自身7运行改7增0删，Project4337与Demo17910基线保持，0生图/API；scope无同期差异。typecheck/完整npm/Creator36/finish-build/4228资源、7编译资源3TS映射/406实际Spine正反样本最大误差0.00032594px通过。ChromeEdge桌面390/320六组移动/选怪/六动作/受击/死亡重生淡出/存档重载及安全城通过error/warn0。IAB原生靠近观察后重载恢复HP200出生，全部存储/井中月战神盔甲/默认640×360 DPR3保持，正式9400火龙入口保留。未测实体手机/原生触摸。
权威art-source/monsters/magic-dragon-lord-active.json；火龙active追加rosterRevision/rosterSource并保留地形来源。源/docs/reports同名，工具tools/magic-dragon-verify.py verify/compiled/scope，旧scorching-canyon检查跟随且拒绝空图覆盖；已安装六动作页9400/magic-dragon-lord-preview.html。后续勿恢复火龙safe空图或用旧魔龙稿覆盖。

'''
agents=R.parent/'AGENTS.md';text=agents.read_text(encoding='utf-8-sig')
if not text.startswith('Project魔龙教主已接入火龙峡谷 `'+V+'`'):agents.write_text(note+text,encoding='utf-8')
print('Final records, runtime snapshots and current AGENTS summary saved.')
