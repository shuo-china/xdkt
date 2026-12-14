# 迷失沙漠接入 Project

用户要求将本聊天当前 Demo 迷失沙漠接入 Project，随后明确“不要怪物”。

直接复用 Demo `lost-desert-native-square-20261104` 的 330 PNG 原字节、256×256 世界范围、64px/world、256 地表块、1872 独立深度物件、全部脚点、尺度、层级、碰撞及人物出生位置。所有怪物出生数组置空，注册为现有 `safe` 地图模式；禁止旧阵容保存或显式 URL 怪物参数在此生成怪物。现有 Project 安全地图逻辑即可完成，无运行 TS 修改。

左侧“地图”与调试地图链接自动显示“迷失沙漠”。森林仍默认；森林、蜈蚣洞及其原阵容保持。安全地图内怪物阵容、数量和应用按钮禁用，人物仍可探索、使用既有界面、穿戴装备；没有新增怪物、数值、掉落或跨图传送规则。

本次仅修改 map-catalog.json，新增663运行文件（330PNG/meta、地图JSON/meta及目录meta），没有删除。不写 Demo。确定性 UUID 与现有资源无冲突。接入0生图、0单独计费AI API。

限制：继承 Demo 的静态水、沙尘和火焰；非原客户端任务系统或全局坐标逐像素复现。触屏为 CDP 模拟，未测物理手机。

- 权威：`art-source/maps/lost-desert-active.json`
- 来源、冻结地图、原登记、PNG哈希：`art-source/maps/lost-desert-empty-installed-20261104/`
- 工具：`python tools/lost-desert.py prepare / install / verify / compiled / scope / reinstall`（prepare仅首次）
- 逻辑：`node tools/lost-desert-test.cjs`
- 浏览器：`node tools/lost-desert-browser-test.cjs`，PROJECT_TEST_URL 可指向固定编译快照
- 主9400烟测：`node tools/lost-desert-final.cjs`
- 报告：`reports/lost-desert-empty-installed-20261104/summary.json`
- 游戏：`http://127.0.0.1:9400/?map=lostDesert&rev=lost-desert-empty-installed-20261104`
