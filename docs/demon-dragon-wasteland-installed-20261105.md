# 魔龙荒原接入 Project

版本：`demon-dragon-wasteland-installed-20261105`。

用户确认“接入到 project”。来源为 Demo 当前 `demon-dragon-edge-thickness-20261105`，沿用 `demon-dragon-closed-loop-20261105` 的扩大闭环和全封边布局，以及最新 Top Heroes 原地格多排岩带。

## 接入结果

Project 地图列表追加“魔龙荒原”，ID 为 `demonDragonWasteland`，使用既有 safe 探索模式。保留默认新手森林和五个既有地图项；已有地图怪物阵容及规则保持。

地图 JSON 与 Demo 冻结原文件逐字节相同；208 张 PNG 原字节复制、Project 新 UUID 登记，无重新生图、裁切、缩放或改 alpha。336×224 世界尺寸、194 个地表块、7665 个物件（其中 6579 个岩壁）、所有脚点/尺寸/层次、碰撞与人物出生保持。当前无怪物，URL、保存阵容及调试入口不能注入怪物。没有新增怪物、掉落、收费或传送规则。

Project 原场景渲染使用固定绿色清屏底色，会让透明断谷显示绿色。本轮给地图目录增加可选 `background` 配置，并在 `DemoGame.createMap()` 中应用；只有新地图配置 `[34,38,39]`，对齐 Demo 深灰断谷。五张已有地图未配置该项，继续使用原 `[78,104,43]`。

自身运行变化：地图目录 JSON、DemoGame.ts、MapCatalog.ts 共 3 个既有文件修改；新增 419 个运行文件（208 PNG、208 meta、地图 JSON/meta、目录 meta），0 删除。未写 Demo，未修改其他运行 PNG、角色、装备、技能、存档或 UI 布局。

## 验证

报告目录：`reports/demon-dragon-wasteland-installed-20261105/`。最终结果以对应 JSON 为准。

- `import-validation.json`：地图 JSON、208 PNG 原字节一致，全部布景/碰撞/出生保持，UUID 无冲突，原地图项和默认地图保留。
- `logic-tests.json`：使用 Project 实际 Battle 执行，半径 0.65 的 109999 格单连通，16 区域可达；中央与东侧独立双路、794 单位整圈和 13802 移动 tick；758 封边采样及 6579 新岩石脚点阻挡通过；全部怪物选项、十分钟空场和重开保持。
- typecheck、完整 npm test、全局资源检查通过；资源检查为 3601 项。
- `compiled-validation.json`：208 编译 PNG、地图与地图目录 JsonAsset、DemoGame/SharedMapScene/MapCatalog/MapSelection/ReturnToTown 五份完整源码映射核对。
- `browser-tests.json`：Chrome 桌面/390/320 与 Edge 桌面/390，16 区域、7665 物件位置/层次、岩带阻挡、键盘及 CDP 模拟触屏、刷新重开、六地图选择、列表暂停与安全模式隔离、存档保持；同时核对魔龙深灰底色及其他地图原绿色底色。Chrome 390 执行五张旧图往返，森林 8 怪、蜈蚣洞 5 怪、沙漠 4 怪、峡谷和盟重空场。
- `iab.json`、`iab-*.png`：用户当前正式 Project 页，实际回城点击、地图列表返回魔龙荒原、原生键盘移动和尺寸检查。保留用户井中月/战神盔甲等装备与原存档。
- `reinstall-validation.json`：重复安装不改运行字节；`scope-validation.json` 区分同期变化。

最初导入后的浏览器逻辑通过，但视觉对照发现原固定绿色底色，修正前记录保存为 `before-background-*`；最终以修正后编译与浏览器结果为准。

未验证实体手机；浏览器触屏使用 CDP 模拟，不称实体触摸通过。不把同期其他任务改动计入本轮全量回归。

## 来源与维护

权威指针：`art-source/maps/demon-dragon-wasteland-active.json`。

源目录：`art-source/maps/demon-dragon-wasteland-installed-20261105/`，包含冻结的 Demo JSON/active/registration、所有 PNG 来源 SHA、设计图/地图总览/通行图/原版岩带依据、三张原生成素材与完整提示词，均为既有素材留档。本轮 imagegen 0 次，单独计费 API 0 次。

工具：`python tools/demon-dragon-wasteland.py verify|compiled|scope|reinstall`。`prepare` 仅首次；`install` 不覆盖不一致的已有地图或资源。

入口：<http://127.0.0.1:9400/?map=demonDragonWasteland&rev=demon-dragon-wasteland-installed-20261105>，也可从“地图”列表进入。
