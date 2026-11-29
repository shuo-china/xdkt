Project 魔龙教主 · 火龙峡谷接入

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
