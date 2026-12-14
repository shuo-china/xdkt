魔龙刀兵接入 Project 魔龙荒原 — 2026-11-05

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
