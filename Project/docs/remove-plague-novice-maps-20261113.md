# 移除瘟疫之地与新手森林

游戏地图目录 `assets/resources/data/map-catalog.json` 已移除 `plagueLand`（瘟疫之地）与 `noviceCamp`（新手森林）。默认入口改为现有安全城 `mengzhong`（盟重土城）。地图选择和调试入口都读取同一目录，因此同步移除这两个入口。

现有 `resolveMap` 会把这两个旧地图 ID 和未知 ID 解析为默认地图；`DemoGame` 随后把地址中的地图参数更新为 `mengzhong`。无需修改加载代码或迁移角色存档。携带旧怪物参数的链接仍进入安全城，不生成怪物。

其他八个地图条目、排列、说明与模式保持；装备、经济、技能、地图内容与 meta UUID 保持。旧地图 JSON、原素材、旧来源记录保留供追溯。六怪动作查看的合成场景仍共用 `novice-camp.json` 作为加载源，这不恢复新手森林入口。经济配置中的历史奖励行也保留，游戏地图入口不再能到达这两个地图。

目录权威登记为 `art-source/maps/map-catalog-active.json`，本次原目录与资源清单保存在 `art-source/maps/remove-plague-novice-maps-20261113/before`。以后维护其他地图时，不要重新添加这两个地图条目或把默认地图恢复为新手森林。

复核命令：`node tools/removed-maps-test.cjs`。该脚本启动独立无界面 Chrome，验证目录与构建产物、旧 ID 回退、桌面和两种小屏的菜单、全部存储保持、正常地图切换与回城，以及桌面下所有保留地图的加载。结果与截图在 `reports/remove-plague-novice-maps-20261113`。不连接或刷新用户浏览器。
