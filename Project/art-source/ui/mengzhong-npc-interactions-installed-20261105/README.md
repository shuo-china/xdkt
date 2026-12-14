# 土城 NPC 气泡与交互接入

用户要求将 Demo 土城 NPC 气泡和交互接入 Project，并明确选择强化、魔血石、会员 NPC 直接打开 Project 对应功能面板。

- 北店掌柜：装备强化；西店掌柜：当前佩戴魔血石升级；东店掌柜：会员升级。共用现有 PopupManager、EconomyStore 和面板，不重配价格或规则。打开入口本身不执行消费。
- 南店掌柜：沿用 Demo 的狂暴之力空窗口。中央传送石：沿用 Demo 最新世界地图，8 个地区名片、单行详情、无火焰选中框、分离返回按钮；费用待配置，传送未开放。
- 四个 NPC 人物和气泡都可点击，传送石本体和图标都可点击。气泡为 Demo 当前 76×89、图标48×48；原12张PNG与两个目录JSON逐字节保留，0生图/付费API。
- Project 用暂停所有者协调输入、骨骼和窗口，独立窗口隐藏底栏/顶栏和DOM调试入口；Esc、关闭按钮、遮罩返回恢复。移动超过阈值后再拖回也取消点击。常规面板保持既有逐层返回。
- 适配改动：旧 LabelOutline 改现行 Label 描边属性；世界地图尺寸改用 screen.windowSize 物理像素接口；宽屏背景覆盖整个可见画布；退出地图先恢复尺寸，再还原宿主内联样式。世界地图本身的布局、比例和素材保留。

## 范围

自身仅修改已有 DemoGame.ts、PopupManager.ts；新增4个TS及meta、12张PNG及meta、2个JSON及meta、5个目录meta，共41个运行新增，0删除。同期 economy-config.json 与 EconomyStore、EquipmentEnhancementAssets/Panel、SkillListPanel/Preview 共6项变化单列并保留；没有写入 Demo。本次接入没有修改地图、阵容、碰撞和出生，土城地图原字节保持且仍是安全图；其他同期地图/怪物变化见末期记录。

## 验证

类型检查、完整 npm 逻辑测试（含经济系统）、Creator 构建和 finish-build 通过。4277项资源校验通过；最终编译验证覆盖12个完整TS源（含同期变动依赖）、12张原生PNG、NPC/世界图/地图目录/土城/经济5个JSON资源。

IAB实际640×360桌面、390×844与320×568竖屏测试：四NPC入口、人物点击、强化加载失败重试保持目标、加载取消不重开、逐层返回、狂暴窗口、鼠标拖动取消、暂停和指针抑制、世界图8地区实际点击、拖动/滚轮缩放/未开放传送提示、原生返回与Esc、刷新与关闭恢复。最终宽屏/窄屏地图检查在最后完整构建之后。未测独立Chrome/Edge、实体手机、原生触摸或原生双指；IAB不支持 Input.dispatchTouchEvent，该尝试未执行。

QA使用 test=1 的独立 project.qa.economy.v1；单轮入口开关前后存储一致。工作期间正式 project.economy.v1 另有沙漠击杀/配置迁移变化，保留且不将其误算作本次NPC消费，也不声称全会话存储完全不变。未点击真实升级消费按钮，升级规则由已有经济系统测试覆盖。

初轮桌面内联样式严格比较失败，定位为引擎尺寸恢复覆盖旧内联值，已调整恢复顺序并复验通过；初轮世界图尺寸接口弃用警告已消除。早期截图保留，最终宽屏以 iab-world-desktop-final.png 为准。首次install在基线保存未完成时拒绝执行，没有写入运行文件；基线完成后正常接入。

来源：demo-source/；原Project基线：before/及Project-before-assets.json；冻结源SHA：source.json；改动范围：scope.json；编译证据：compiled-validation.json；浏览器证据：browser-validation.json及iab截图。工具：tools/town-interactions.py verify / compiled / scope。后续不要按旧“回城只接地图”的记录删除NPC交互，也不要擅自新增狂暴或传送消费规则。

末期另项祖玛卫士/雕像接入修改 Battle、怪物配置与地图目录，首次交接检查因此拒绝旧构建；随后该项完成共享构建，当前12项TS与5项JSON完整编译核验重新通过。本次6项NPC接入TS保持一致，正式页NPC验证来自此前相同交互源码；不声称新加入的怪物/阵容通过了本次浏览器回归。冻结目录为交接时完整编译源，范围与同期新增详scope。
