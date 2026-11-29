# 城镇协调布局 town-editor-harmonious-layout-20261113

已更新原编辑器 http://127.0.0.1:18768/ ，刷新后可见。建筑、人物和家具继续独立逐格移动、翻面和保存；上方“上版布局”可访问上轮场景及其独立缓存。原启动脚本仍可用，后台保存服务使用 18771。未打开或刷新用户浏览器。

本轮按最新授权重排内部：酒馆庭院、左侧服装与宝石商街、右侧铁匠作坊与池畔、南侧祭台与市集。建筑由 2×2 调整为适合人物尺度的 3×3 或 4×4 占地，树木为 2×2 / 3×3；全部等比居中，整张 PNG 均收在各自菱形内。人物 PNG 与显示大小保持，重新安排位置与正交朝向。整理零散花草，加入内置 imagegen 新生成的市集遮棚、果蔬车、低花箱，复用同风格木桶与货箱。37 可动实体、37 固定内部装饰；不增小路。

20 城墙 PNG 和摆放字段、原土路与池塘底图保持。6144² 实际浏览器导出前后对比，城内可摆放范围外像素差 0。正式 mengzhong 地图 SHA 保持，未接入游戏运行资源、服务经济或存档。

## 验证

- 独立 Chrome 1280 / 390 / 320：整格拖动、小拖不落半格、建筑/NPC独立、23 非人物翻面中心不动、保存重载、JSON 往返、旧版缓存隔离通过，页面异常 0。
- 实际 Canvas 全 alpha 扫描 60 实例 + 23 翻面，越界 0；最小边距 0.0675304 格，最大中心采样误差 0.00188367 格。
- 角色半径 0.54 世界单位（34.56 源像素）：25423 个可通行采样全部连通，无孤立区域。放置菱形仅限制摆放，行走碰撞使用建筑地面基座和树干/家具基座。
- 行走预览另加 9 源像素安全余量，24415 采样可达，4 个保守边界单点被排除；并未修改实际半径。四服务及各分区共13路线，三尺寸每组6174次实际步进，逐步检查身体不穿障碍通过。
- 已安装页面 3 尺寸加载、跨端口只读校验（含 OPTIONS）和30引用PNG的HTTP SHA吻合。未向正式布局目录写测试存档。
- Python编译、JS语法和PowerShell启动脚本解析通过。旧 reference-axis / footprint-centered 的 installed 核对转发当前。

## 交付

- 总览：[town-overview.jpg](../../outputs/town-editor-harmonious-layout-20261113/town-overview.jpg)（实际位置 E:/game/outputs/town-editor-harmonious-layout-20261113/town-overview.jpg）
- 同镜头前后对照：[before-after.jpg](../reports/town-editor-harmonious-layout-20261113/before-after.jpg)
- 近景：reports/town-editor-harmonious-layout-20261113/inn-closeup.png、forge-closeup.png、market-closeup.png
- 可行走预览：http://127.0.0.1:18768/preview/ 。此预览针对本次初始布局，后续编辑不会自动更新该预览碰撞。
- 原稿、提示词、相机主轴校正收据与上轮完整备份：art-source/maps/town-editor-harmonious-layout-20261113/ 。before 不覆盖，来源继承上版登记。

本轮仅修改编辑工具、草稿场景及其来源记录，未执行 Creator 构建或游戏回归；正式地图未改。未测试实体手机。临时调试及修正记录见 qa-history.json，最终通过证据分列于 reports/town-editor-harmonious-layout-20261113/。
