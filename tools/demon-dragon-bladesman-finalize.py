from pathlib import Path
import json,hashlib,shutil
R=Path(__file__).resolve().parents[1];V='demon-dragon-bladesman-installed-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def copy(p,q):q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
required=['import-validation','compiled-validation','logic-validation','native-validation','browser-validation','preview-validation','iab-validation','late-concurrent-validation']
for n in required:assert read(P/(n+'.json'))['passed'],n
scope=read(P/'scope-validation.json');assert len(scope['Project']['ownChanged'])==7 and len(scope['Project']['ownAdded'])==7
assert not scope['Project']['removed'] and not scope['Demo']['removed']
own=scope['Project']['ownChanged']+scope['Project']['ownAdded']
for rel in own:copy(R/rel,A/'runtime'/rel)
for rel in ['tools/demon-dragon-bladesman.py','tools/demon-dragon-bladesman-test.cjs','tools/demon-dragon-bladesman-native.cjs','tools/demon-dragon-bladesman-browser-test.cjs','tools/demon-dragon-bladesman-preview-test.cjs','tools/demon-dragon-bladesman-finalize.py','tools/monster-actions-preview.cjs','tools/demon-dragon-wasteland.py','tools/demon-dragon-wasteland-test.cjs','tools/demon-dragon-wasteland-browser-test.cjs','tools/verify-resources.py']:
 copy(R/rel,A/'code'/rel)
for rel in ['build.log','build-stderr.log']:copy(R/rel,P/rel)
copy(P/'chrome-390-scene.png',A/'scene-preview.png')
copy(R/'build/web-desktop/demon-dragon-bladesman-preview.html',A/'installed-seven-actions.html')
body='''魔龙刀兵接入 Project 魔龙荒原 — 2026-11-05

用户要求：接入到 Project 的魔龙地图。
采用本聊天已修好肩甲与头颈/躯干搭接的 body-fit-v3，来源 outputs/demon-dragon-bladesman-srbb-20261105。
直接复制最终 Spine3.8 JSON、atlas、PNG 原字节，只给 JSON/atlas 文件名补 Pixels 以适配现有加载器。
9张原始RGBA部件、32根SRBB原骨骼层级、15槽、双腿IK和2个变换约束保持。
主体475×437、练功师基准320，Project共用actorPixelDensity=768/3250；没有单独缩放模型或拉伸部件。
肩甲仍绑定胸骨 archer12，头/身/肩加深搭接；不回退到空肩或肩甲翻转旧稿。

地图：demonDragonWasteland / 魔龙荒原。先放1只，坐标(-86.75,-52.25)，在英雄出生(-94.75,-52.25)右侧8 world。
field及safeZone=false覆盖旧空图限制；336×224、194地表、7665物件、208PNG、碰撞与人物出生全部保持。
火龙峡谷魔龙教主、沃玛寺庙沃玛教主、洞内五种、沙漠四种、森林八只和其他安全图保持。
魔龙刀兵ID610213，沿现有通用接入HP150/攻击8/速度1.55/半径.52/受击半径.56/400ms命中/5秒重生和既有掉落。
普通战斗使用idle/walk/attack/die；攻击保持原1倍速，400ms在原挥刀阶段，随后回待机。
原稿没有hurt动作，沿用受击闪色；stun明确为眩晕，不冒充受击。run/skill0/stun保留在资源和预览，未新增技能规则。
死亡原动画与原透明度播放至1.833333秒，再让根节点与阴影淡出至2.5333334秒，不提前截断原死亡。

验证：本次接入构建的typecheck、完整npm test、4242项资源核对、Creator退出36与finish-build、七资源及三TS完整编译源映射通过。此结论属于同期经济系统后续修改前的已验证构建。
原生Spine3.8 WASM与原独立预览比对551姿态、1841442顶点，最大误差0.0026931763px。
1102双向姿态镜像误差0，握刀锚点误差小于0.001px；全七动作保留。
101个出生到怪物之间的.65身体采样均可通行；实际地图按输入行走20tick后能触发追击/攻击/死亡，2850ms击杀时英雄剩196HP。
现有400ms命中和两次死亡/5秒重生通过；独立浏览器运行事件管线亦验证两次掉落。
Chrome/Edge各1280×900、390×844、320×568共六组：加载、原生键盘、调试选怪、七动作/双向、蓄力挥击收势、闪色恢复、死亡淡出/掉落重生、重载及安全城通过。
另Chrome/Edge桌面和390共四组已安装七动作页：暂停、翻转、重播、进度、放大、逐帧通过。所有页面error/warn均0。
游戏实际尺寸及放大动作实拍已目视检查，未见明显肩部空洞、刀脱手或被画框截断。
IAB正式入口已加载，并原生向右行走650ms观察怪物后重载恢复初始状态；全部localStorage、井中月/战神盔甲和640×360 DPR3默认视口保持，error/warn0。
未测试实体手机和原生触摸，窄屏为桌面浏览器模拟。

首次构建在脚本打包阶段中断，退出码未获得，日志保留为build-interrupted；重跑完整构建成功，不把首次当成功。
Creator stderr已有配置版本/merge_dep提示留档，不等同游戏运行警告。
自身7运行修改（3TS/4JSON）、7新增（Spine三资源和meta/目录meta）、0删除；Demo未写。
末期共享工作区正在接入经济系统，包含economy-config、EconomyStore、Battle、DemoGame及多个面板，全部保留，具体范围见scope-validation.json。
该后续工作使Battle/DemoGame当前源码与已验证构建不同；validated-build-source冻结本次验证的三TS，runtime保存收尾时当前文件，不把后续经济改动称为已通过本次全套验证。
末期一次typecheck观察到PopupManager/面板接口尚未同步的4项错误；这是正在进行的同期改动，未修改或回滚这些接口。后续该任务完成后应统一构建。
本次0生图、0单独计费API。原始参考和outputs独立交付未修改。

入口：http://127.0.0.1:9400/?map=demonDragonWasteland&monster=mixed&rev=demon-dragon-bladesman-installed-20261105
七动作：http://127.0.0.1:9400/demon-dragon-bladesman-preview.html
权威：art-source/monsters/demon-dragon-bladesman-active.json。
地图active保留原地形revision/source，仅追加rosterRevision/rosterSource和field。
tools/demon-dragon-bladesman.py verify / compiled / scope；prepare/install只供首次，不重复执行。
旧地图CLI和测试入口跟随当前阵容，拒绝旧safe空图安装覆盖。
reports同名目录保存截图/验证JSON/原生检查/构建日志；approved-source冻结原定稿及提示词来源，code保存执行脚本。
'''
for p in [A/'README.txt',P/'README.txt',R/'docs'/(V+'.txt')]:p.parent.mkdir(parents=True,exist_ok=True);p.write_text(body,encoding='utf-8')
write(P/'command-results.json',{'typecheckForValidatedIntegrationBuild':{'exitCode':0},'npmTestForValidatedIntegrationBuild':{'exitCode':0,'completeSuite':True},'creatorBuild':{'exitCode':0,'requiredCreatorExit':36,'finishBuild':True,'firstAttempt':'Interrupted, no final exit code; preserved logs'},'verifyResourcesForValidatedBuild':{'passed':True,'count':4242},'lateConcurrentWorkspaceTypecheck':{'exitCode':1,'errors':['PopupManager.ts:106 expected3 arguments got4','PopupManager.ts:107 expected4 arguments got5','PopupManager.ts:140 expected2 arguments got3','PopupManager.ts:180 SkillListPanel.refresh missing'],'scope':'Ongoing concurrent economy work, preserved unchanged'},'newImageCalls':0,'paidApiCalls':0})
write(P/'final-summary.json',{'passed':True,'appliesTo':'Validated bladesman integration build before subsequent concurrent economy changes','revision':V,'map':'demonDragonWasteland','monster':'demonDragonBladesman','count':1,'spawn':{'x':-86.75,'y':-52.25},'validationFiles':required,'scope':scope,'limitations':['No physical phone or native touch test','No special-skill gameplay trigger added','Concurrent economy changes are not part of this build or its browser validation'],'formalEntry':'http://127.0.0.1:9400/?map=demonDragonWasteland&monster=mixed&rev='+V})
write(A/'runtime-sha256.json',{rel:sha(R/rel) for rel in own})
note='''Project魔龙刀兵已接入 `demon-dragon-bladesman-installed-20261105`：用户要求“接入到project的魔龙”，采用outputs/demon-dragon-bladesman-srbb-20261105最终body-fit-v3，保持肩甲胸骨绑定与头身肩隐藏搭接。Spine3.8三资源原字节接入，9RGBA部件、32原SRBB骨骼/15槽/双腿IK，主体475×437沿公共密度。七动作全保留；战斗idle/walk/attack/die、原1倍攻击400ms命中，受击闪色；stun为眩晕，skill0/run仅保留预览未新增技能规则。原死亡1.8333秒及原alpha完整播放，根/阴影随后淡出至2.5333，原5秒重生掉落；ID610213沿HP150/攻8/速1.55通用接入值。
魔龙荒原在(-86.75,-52.25)先放1只，英雄(-94.75,-52.25)不动；field与safeZone false覆盖旧空图要求，194地表/7665物件/208PNG/碰撞保持，其他地图阵容保持。自身7运行改7增0删，Demo17910保持，0生图/API；同期经济系统含Battle/DemoGame及面板的后续变化保留，详scope。
typecheck/完整npm/4242资源/Creator36/finish-build/七资源与三TS完整编译一致通过。551原生姿态1841442顶点最大误差.00269318px、1102双向姿态镜像0、握点稳定；实际地图20tick输入后追击攻击，2850ms击杀剩196HP。ChromeEdge桌面390/320六组七动作/镜像/闪色/死亡淡出/两次掉落5秒重生/重载安全城，另四组预览控制通过error/warn0。IAB正式入口原生靠近观察后重载，全部存储/井中月战神盔甲/默认640×360 DPR3保持，正式魔龙入口保留；未测实体手机/原生触摸。首次构建中断留档，最终完整重建通过。
上述完整验证适用于同期经济更新前本次构建；末期当前Battle/DemoGame已变，与验证构建不再全文一致，validated-build-source已冻结，late-concurrent记录差异及当时面板接口4项类型错误，未回滚或称后续经济工作已验证，待其完成统一构建。
权威Project/art-source/monsters/demon-dragon-bladesman-active.json；地图active保留地表来源追加rosterRevision。源/docs/reports同名，scene-preview.png/chrome-390-scene.png和已安装七动作页9400/demon-dragon-bladesman-preview.html；工具tools/demon-dragon-bladesman.py verify/compiled/scope，compiled仍严格检查当前完整源码，不忽略同期不一致；旧地图检查跟随并拒空图覆盖。后续勿恢复旧肩部空洞、翻肩或魔龙safe空图。

'''
agents=R.parent/'AGENTS.md';current=agents.read_text(encoding='utf-8-sig')
if V not in current[:250]:agents.write_text(note+current,encoding='utf-8')
print('Saved integration records, exact runtime snapshots, and current workspace summary.')
