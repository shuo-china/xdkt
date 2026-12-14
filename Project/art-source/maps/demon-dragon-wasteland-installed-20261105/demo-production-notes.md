# 魔龙荒原：Top Heroes 封边厚度

版本 `demon-dragon-edge-thickness-20261105`。用户要求地图边缘厚度参考 Top Heroes，沿用上一版已确认的扩大闭环与全封边布局。

## 对照与调整

实读 Top Heroes `field_map_7` 的原始 prefab：地格为 2×1.2，边缘层有 4644 个格，最常见的轴向连续岩石段长度为 3、4、5 格（分别 503、232、196 段）。主要岩石原尺寸约 2.0039×2.85 世界单位。来源、SHA 和统计保存于 `topheroes-edge-reference.json`；这是原 prefab 的静态结构依据，不称 Unity 运行截图。

原 Demo 封边使用一排放大的岩块。本版将独立岩块统一等比缩放到 2.85 世界单位高，按原 2×1.2 地格错位密排。外围和内侧断谷的岩带中心采样宽 4.1 世界单位，其中向边界外侧 3.4、向内侧 0.7；内部短隔墙采用两侧各 1.2 的岩带。转角、窄凹槽自然叠接。上述宽度是布点带宽，不等同每个方向最终可见像素宽度。

新封边包含 6579 个岩石实例，总布景 7665；其余 1086 个物件完全保持。所有 208 张 PNG、194 地表块和原 alpha 字节保持，0 新图、0 imagegen 调用、0 计费 API。仅调整地图数据中的岩壁实例位置与等比尺寸。

地图 336×224、闭环路径、碰撞格、人物出生、怪物空配置、地表、树木骨骸和地标全部保持。未修改运行 TS、运行 PNG、Project、装备或存档规则。

## 验证记录

源目录 `art-source/maps/demon-dragon-edge-thickness-20261105/`，报告目录 `reports/demon-dragon-edge-thickness-20261105/`。

- `verification.json`：新旧碰撞/出生/玩法字段、地表/全部 PNG、非岩壁物件逐项一致；岩壁格点、尺寸与带宽符合记录。
- `logic-tests.json`：原半径 0.65 的 109999 可达格仍为一个连通区；独立双路、整圈 794 世界单位、13802 移动 tick、758 原封边采样点及全部 6579 新岩石脚点阻挡通过。空场十分钟与重开保持。
- `compiled.json`：208 编译 PNG、地图 JsonAsset、DemoGame 完整编译源码一致。
- `browser-tests.json`：Chrome 桌面/390/320、Edge 桌面/390 检查，包含每组 16 区、全部物件位置与层次、封边阻挡、输入移动、重开、刷新、预览入口及存档保持。结果以最终 JSON 的 `passed` 为准。保留共享 LabelOutline 弃用 warning。
- `iab.json` 与 `iab-*.png`：用户当前应用内浏览器正式入口观察及原生键盘走至边缘记录。
- 本轮 typecheck 通过；未重跑完整 npm 战斗套件。未测试实体手机；独立浏览器触屏为 CDP 模拟。

自身运行只修改 `assets/resources/data/maps/demon-dragon-wasteland.json`，0 新增、0 删除。同期瘟疫地图数据及地表变化在 `scope.json` 单列，未回退或覆盖。

权威指针 `art-source/maps/demon-dragon-wasteland-active.json` 指向本版，`layoutRevision` 保留上一闭环版。旧两级地图工具及测试入口跟随 active，阻止单排封边旧方案覆盖。

工具：`python tools/demon_dragon_edge_thickness.py assemble|verify|compiled|scope`。

预览：<http://127.0.0.1:9317/demon-dragon-wasteland-preview.html>。

游戏：<http://127.0.0.1:9317/?map=demonDragonWasteland&scale=topHeroes&rev=demon-dragon-edge-thickness-20261105>。
