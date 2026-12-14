from pathlib import Path
import json,shutil,hashlib
R=Path(__file__).resolve().parents[1];V='fire-dragon-god-installed-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
read=lambda p:json.loads(p.read_text(encoding='utf8'))
def copy(a,b):b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
for n in ['import','compiled','logic','browser','preview']:assert read(P/(n+'-validation.json'))['passed'],n
scope=read(P/'scope-validation.json');assert len(scope['Project']['ownChanged'])==7 and len(scope['Project']['ownAdded'])==7;assert not scope['Project']['removed'];assert not scope['Demo']['removed']
for rel in scope['Project']['ownChanged']+scope['Project']['ownAdded']:copy(R/rel,A/'runtime-final'/rel)
for p in (R/'tools').glob('fire-dragon-god*'):
 if p.is_file():copy(p,A/'code/tools'/p.name)
for n in ['monster-actions-preview.cjs','scorching-canyon.py','verify-resources.py']:copy(R/'tools'/n,A/'code/tools'/n)
for n in ['build.log','build-stderr.log']:copy(R/n,P/n)
notes='''Project 火龙神接入完成
版本：fire-dragon-god-installed-20261105
入口：http://127.0.0.1:9400/?map=scorchingCanyon&monster=mixed&rev=fire-dragon-god-installed-20261105
五动作：http://127.0.0.1:9400/fire-dragon-god-preview.html

火龙峡谷增加一只火龙神，位置(-118.25,6.25)。人物出生(-127.75,6.25)保持，向右即可到达。
地图改field、safeZone false；237地表/4209物件/346PNG、碰撞、无路设计及人物出生全部保持。
魔龙教主仍在魔龙荒原。其他地图的同期怪物阵容和经济更新保留，具体变更见scope-validation.json。

采用本聊天已批准outputs/fire-dragon-god-20261105：6张主体部件、4张火焰帧原RGBA打包，没有重新生成或重绘。
主体995×1119，练功师320，目标约3.5倍高度；游戏沿公共actorPixelDensity。
原Canvas运动函数40fps采样319含端点姿态，转Spine3.8非加权mesh/deform；9绘制槽、root+8层级关节标记。
这些是重建的关节与网格，不是M1007的原生骨骼。前盘身遮挡使用原贴图凹多边形裁片，头颈/下颌拼接沿批准稿。
idle2.4/walk1.2/attack1.6/hurt0.65/die2秒全部保存。游戏攻击2倍速，将原0.8秒喷火命中姿态对齐400ms。
死亡完整播放2秒，停留至2.3秒，淡出至3秒。左右整体镜像、火焰透明度和四帧切换完整保留。
ID610800，沿用通用接入HP150/攻击8/速度1.55/400ms命中等；未新增Boss配表或范围喷火伤害规则。
奖励与重生使用当前火龙地图普通怪经济规则，当前20秒重生；没有新增Boss绑定，经济文件未由本任务修改。

验证：类型检查、完整npm test、资源核对、Creator成功构建与finish-build、编译资源及三TS完整源码映射通过。
638正反向原生Spine样本/215644顶点，最大误差0.00128026px，火焰alpha误差<0.002。
实际碰撞行走54tick可到达，400ms攻击，两次真实击杀奖励/持久冷却/20秒重生通过。
Chrome/Edge各1280×900、390×844、320×568六组：原生键盘移动/怪物选择、五动作和镜像、喷火、受击恢复、死亡保持淡出、两次掉落事件/重生/重载/盟重安全图通过，error/warn0。
完整浏览器矩阵使用本目录validated-build固定构建，避免共享构建临时删除文件。随后当前正式构建另作compiled全源码检查；其他任务后续改动不冒称经过本矩阵回归。
IAB正式9400入口已加载观察，默认视口未改，井中月/战神盔甲保持可见URL选择，error/warn0；保留入口供用户查看。
IAB仅观察出生区域，火龙近景和五动作来自隔离Chrome/Edge；未测试实体手机或原生触摸，不声称完整用户存档逐键核对。

过程记录：安装脚本第一次因祖玛雕像最新受击分支锚点不匹配停止，已基于当前文件续接且未回滚同期修改。
首轮测试修正第二次击杀的QA伤害重置、float32容差和手动模拟骨骼更新时间；未更改战斗代码规避验证。
共享构建期间有加载超时和暂缺编译文件；固定构建第一次Python服务器出现连接拒绝，改用本地Node服务后完整六组通过。
旧祖玛雕像历史verify因另一任务的瘟疫阵容变化不再匹配旧快照，未回滚该阵容，也不将该旧检查计为通过。
验证工具：tools/fire-dragon-god.py verify/compiled/scope；构建和导出脚本及QA脚本均在tools/fire-dragon-god*。
权威记录：art-source/monsters/fire-dragon-god-active.json；地图active保留地形source，追加rosterRevision/source。
接入阶段0生图、0付费API，Demo运行文件无本任务写入。
'''
for p in [A/'说明.txt',P/'说明.txt',R/'docs'/V/'说明.txt']:p.parent.mkdir(parents=True,exist_ok=True);p.write_text(notes,encoding='utf8')
for p in P.glob('*validation.json'):copy(p,R/'docs'/V/p.name)
copy(P/'chrome-390-scene.png',A/'scene-preview.png');copy(P/'installed-actions.png',A/'installed-actions.png')
(P/'iab-validation.json').write_text(json.dumps({'passed':True,'formalEntryObserved':True,'errorWarn':0,'viewportUnchanged':True,'equipmentUrl':['jingzhongyue-308-stateitem-ratio-v5-20261028','war-god-male-r2-20261028'],'nearbyMonsterObservedInIAB':False,'screenshot':'iab-final-entry.png'},indent=2),encoding='utf8')
print('Archived source, runtime, tools, validation and concise handoff notes')
