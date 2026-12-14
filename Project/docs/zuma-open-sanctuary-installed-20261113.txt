祖玛开放祭祀区 — 实现与核验记录 (zuma-open-sanctuary-installed-20261113)

已接入：主预览 9400 → 地图选择 → 祖玛寺庙。
地址：http://127.0.0.1:9400/?map=womaTemple&rev=zuma-open-sanctuary-installed-20261113
保持 legacy ID womaTemple / data/maps/woma-temple，显示名祖玛寺庙。
世界范围 144×144 → 256×256，与当前正式迷失沙漠相同。源坐标为4096×4096，16坐标单位/世界单位；人物倍率、世界换算与镜头代码保持。

地图制作
以本聊天最终 zuma-open-passages-v5.png 为布局依据，原PNG SHA256 6bd72c813c3d4653085c83269e13df868545dfe0890a33a695fb62c5c6724a83 保留。没有把整张概念图放大作为运行底图，也没有把旧低分辨率遮挡碎片冒充新素材。
复用匹配的既有独立冷杉、枯木、岩石、断墙、立柱、低草与纹理；5项缺失地标分别调用API生成：落地大石像、双守护石像共用母版、蓝焰圆祭坛、紫色镶嵌石柱、小型圆祭台。原PNG/提示词/裁片参考/调用收据与抠图/保护边处理均在同名art-source目录。
运行91张PNG：64块独立纹理合成地面、27种独立物件纹理；1534次摆放（含地面装饰/接地阴影），711个实体底脚。新素材用API gpt-image-2，共5成功/0失败；工具回执输出部分估计共0.265美元，不含输入token/税，实际账单未返回。
较安静的地面采用既有生成纹理作拼接与路径/水域蒙版合成；新物件以独立透明图按地面脚点排序，碰撞不按树冠或石像整幅画布。

本聊天要求
三片湖位置与主要林石分区沿用；最大石像直接落地，无楼梯高台；指定柱在后排；祭坛与两守护石像留出空地；左下树石大组和上方两棵阻挡树不再摆放，对应碰撞开口已实际打通。
原heroSpawn和全部怪物出生数组/坐标、经济冷却身份保持；原生4项配置、当前批准显示1只的规则保持。未新增怪物阵容、经济、收费、传送连接或入口规则。其他地图/城镇/UI与存档不在本任务修改范围。

通过的检查
- typecheck、完整npm test、Creator 3.8.8 + finish-build。
- 原生Battle .54身体逐格722425个合法站位全连通、0孤立，19路线13367个物理tick/约1403.535世界距离通过。
- 标准bundle校验errors0/warnings0；最终nav19目标全部可达、thinGaps0、pockets0；安装Chrome补跑便携预览19实际walker全部通过。
- 独立Chrome 1280×900、390×844、320×568：1534摆放几何/19区域/两处开口及石像间行走/树前后遮挡/键盘与CDP触控模拟/暂停/回城再入/重载全存储通过，error0/warn0。
- 冻结与主构建完整地图/目录JSON、91 PNG、5份完整TS源码映射核对；两地址实际HTTP SHA通过。
- 主9400另用正常模式新独立上下文确认当前256²版本、重载全存储保持。
- 仅本任务2既有运行JSON修改，183运行新增文件（91PNG+91meta+目录meta），0本任务运行TS改/0删；3238既有PNG字节保持。
- 4个旧入口verify跟随当前；旧install实际拒绝且地图字节保持。

保留的初轮记录与限制
1. 初次bundle校验 TypeError: 'float' object is not subscriptable；tile_size导出4.0已改为整数4。仅工具数据导出问题，修正后bundle errors0/warnings0。
2. 初轮标准导航告警（原文）：id=unreachable_walkable_area; value={"pockets": 1, "cells": 1}; threshold="reported"。
   原文件：reports/zuma-open-sanctuary-installed-20261113/nav-check/nav-report.json。湖岸石缝单格已与运行碰撞同步封闭；仅收回2个相邻可站采样，不涉及入口/出生/地标；最终nav与原生walker重过。nav-final为最终结果。
3. 标准preview --verify因缺少下载版Chromium而SKIPPED，原文在scene-preview/preview-qa.json；已用本机安装Chrome补跑19条同一预览walker并留scene-snapshot-chrome.json，不把SKIPPED说成原工具已验证。
4. 首次仅审阅用GPU全图截图CSS比例不符，已留qa-history/gpu-overview-css-stretched.png；原生游戏三种窗口不受影响。最终截图保持原生9:16画布，在中央裁取正方形区域，无非等比拉伸；实际GPU全图1536²。
5. 本次Creator日志有debug级原文“Error: Exit process with code:null, signal:SIGTERM in task build-script”；整体构建随后正常Finished并返回预期码36，finish-build成功，编译与HTTP及实际运行核对通过。原日志保留。
6. 未测实体手机/原生触摸；未操作用户正式浏览器或真实存档；水面与蓝焰仍为静态美术。同期其他页面/世界云层差异只留证保留，不认证其全部行为。

文件
源：Project/art-source/maps/zuma-open-sanctuary-installed-20261113/
报告：Project/reports/zuma-open-sanctuary-installed-20261113/（含不可变validated-build）
交付：E:/game/outputs/zuma-open-sanctuary-installed-20261113/game-overview.png、preview-390.png
实际游戏全图：reports/zuma-open-sanctuary-installed-20261113/gpu-full-map.png。
权威：art-source/maps/zuma-temple-active.json 与 woma-temple-active.json；继承旧祖玛来源链，before不可覆盖。
复核：python tools/zuma-open-sanctuary.py verify / compiled / http_verify / scope；node tools/zuma-open-sanctuary-test.cjs。
后续勿回退144²旧图、概念整图遮挡碎片方案、最大像的楼梯台基、柱子旧位置或堵住两处已清理入口；保留当前原生遮挡、碰撞和旧经济身份。
