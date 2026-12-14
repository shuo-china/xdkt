Project 九种怪物地图接入（nine-monster-map-rosters-20261105）

用户指定的九种怪物每种放置一只，采用 Demo 当前 Spine 原资源：
迷失沙漠：狼 (48.75,-16.75)、多钩猫 (-55.25,-75.75)、半兽人 (-44.75,-62.75)。
新手森林：稻草人 (-63.75,10.75)。
沃玛寺庙：沃玛战士 (-54.25,-0.75)。
瘟疫之地：牛魔王 (56.25,10.75)、血僵尸 (7.75,33.75)。
魔龙荒原：魔龙力士 (-64.25,-42.75)、虹魔猪卫 (-57.75,-57.25)。

27 项 atlas/PNG/skel/json 与 Demo、冻结来源逐字节一致，沿公共密度，54 个原动画全部保留。没有重绘、生图或付费 API。仅补充目录、配置和出生；DemoGame 已有对应渲染分支，不需要修改。Battle 在原出生顺序末尾追加，保持原有单位 ID。地图地形、物件、碰撞、英雄出生未改；九怪出生均通过 0.7 身体半径连通与实际输入移动验证。

狼使用原 60020 配置：HP90/攻击1/速度2/500ms命中；其余八种沿 Demo 的 HP150/攻击8/速度1.55/400ms命中。攻击动画速率沿现有渲染器：狼1、多钩猫17/12、稻草人5/6，其余4/3。移动使用run；受击闪色、1.8秒死亡淡出均沿当前规则，不新增hurt、技能或Boss专属行为。54原动画可在 monster-actions-preview.html 预览；保留原死亡素材不表示战斗会完整播放所有素材时长。

奖励与重生直接接入当前 Project 经济规则：森林8秒、沙漠12秒、沃玛/瘟疫15秒、魔龙18秒。牛魔王未新增Boss经济绑定。持久冷却与重复奖励规则沿用当前实现，不恢复旧5秒重生。

自身运行范围：9项既有文件修改、63项新增、0删除；27项原资源及对应meta/目录meta。Demo基线17910项全保持。MonsterPixels已包含九怪原尺寸，运行文件原字节保持。DemoGame/EconomyStore保持基线原字节。工具与记录另计。

同期后续改动已保留：zuma-spiders-map-rosters-20261105 将祖玛教主加入瘟疫之地、钢牙蜘蛛/花吻蜘蛛加入沃玛寺庙，并移除迷失沙漠黑色恶蛆；B3按其现有配置启用。最终三图描述和出生不能按本任务早期快照恢复。经济配置、EquipmentEnhancementPanel的同期改动归其各自任务，不计本任务新增功能。scope-validation.json单列这些差异。地图active的后续roster指针优先，本任务active保留amendment指针。

验证结果：
- typecheck、完整npm test、资源检查4368项、Creator退出36、finish-build通过。终端运行的typecheck/npm结果已观察通过；本任务没有为这两条补造原始日志。
- 原资源27项、当前9项JSON和6项TS完整source map核对通过；不是仅匹配函数片段。
- 9条实际输入路径合计4160tick、攻击命中时序、每种两次真实奖励/持久冷却与重生、盟重安全图通过。
- 54动画的324个双向原生Spine姿态、516018顶点有限性通过，原素材字节一致。
- 固定构建9439：Chrome1280×900、Chrome390×844、Edge320×568，共3组5地图；九怪54动画双向、公共密度/alpha、受击恢复、死亡淡出与重生、键盘输入、390原生调试选择、重载和安全图通过，error/warn均0。实际画面保存在reports同名目录。
- 上述详细矩阵在后续祖玛/蜘蛛调整前的固定构建执行。主9400最新构建另核对全部五图当前阵容/九怪位置与名称、完整经济JSON，并严格核对当前编译源码；其五图390实拍为main-390-*.png。不能声称本任务完整回归了同期新增蜘蛛、祖玛Boss或强化界面。
- IAB正式迷失沙漠入口已打开观察保留，未主动更换用户装备、改写存档或改视口；没有声称全会话存储不变。未测实体手机/原生触摸。

初期QA抓取旧actor引用的断言失败已修正为读取重生后的actor；共享导出中的404/重载超时保留在browser-failure日志。稳定完整副本重跑三组全部通过，不掩盖历史失败。

权威记录：art-source/monsters/nine-map-rosters-active.json；来源/坐标/原资源SHA见同名revision目录registration.json。当前完整编译来源冻结于该目录validated-build-source，报告见reports/nine-monster-map-rosters-20261105。用于九怪及明确同期修订合并后的检查：python tools/nine-monster-finalize.py verify / compiled / scope。旧安装器已跟随后续阵容并拒绝覆盖安装；不要恢复过期地图。

正式入口：http://127.0.0.1:9400/?map=lostDesert&monster=mixed&rev=nine-monster-map-rosters-20261105
地图参数另可使用noviceCamp、womaTemple、plagueLand、demonDragonWasteland。
