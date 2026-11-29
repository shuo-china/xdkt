沃玛寺庙已作为独立新地图接入，入口为“地图 → 沃玛寺庙”，地址 http://127.0.0.1:9400/?map=womaForestTemple 。祖玛仍为 womaTemple 的 256×256 大雕像版，本任务没有替换它。

新图为 144×144 世界单位，三处遗迹、两处池塘、环路与原设计的树群位置保持。素材逐项通过内置 image_gen 生成：24 次请求全部产出，选用 15 张母图形成 16 类素材槽位；两棵成熟树槽位复用圆树母图。所有原稿和提示词保留，API/CLI 调用为 0。新图 810 件摆放、81 块地面、193 PNG（含墙体/边界裁片与制作留件），运行不使用低清设计图的 RGB。墙段统一砖块尺寸，按长度裁切/拼接。草地、水、树石和墙柱是新生成美术；这是布局复刻，重绘后的树冠与石材细节不承诺像素相同。

运行源标定为 9216×9216、64 像素/世界单位，地面原像素显示为 .76923 设计像素，物件最大 .55821，无需放大源贴片。woma-temple-hd-overview.png 是 9216² 视觉导出，仅用于审阅；游戏仍加载独立贴片并按脚点遮挡。怪物先留空，不复制祖玛首领、掉落或存档规则。世界地图传送未在本任务开放。

typecheck、完整 npm、Creator exit36+finish、主/独立构建的全部193 PNG/新地图与目录/4份完整地图相关TS、两来源195 HTTP SHA均核对。独立 Chrome 的1280/390/320画面、810摆放/736遮挡节点/81地面、17区域、深度排序、键盘及CDP触控模拟、回城往返、全存储重载通过，console/page error和warn为0。9400普通模式另核对沃玛/祖玛独立入口、三处实景及刷新全存储。

实际人物半径 .54，341273 个可站位置全连通，17区实际行走7149 tick；便携预览使用已安装Chrome补做17路线通过。标准4邻采样仍有提示：id=unreachable_walkable_area，value={"pockets":10,"cells":10}，threshold="reported"，file=reports/zuma-individual-hd-tiles-20261113/nav-masonry-final/nav-report.json。不同算法的差异保留，没有声称标准采样零提示。所有已发布历史WARN原文见 qa-notices.json。标准预览自带Chromium缺失而SKIPPED，已安装Chrome补查；设备医生的Python PATH与可选依赖提示、Creator既有计时/工作进程诊断留存。未操作用户正式浏览器/真实存档，未测实体手机或原生触摸，也未认证同期其他任务完整功能。

本任务仅1既有运行JSON（目录）改、新地图/193PNG及meta目录共389项增加，0删除、0自身运行TS或旧PNG修改。同期12项修改和196项新增只留证保留。权威 art-source/maps/woma-forest-temple-active.json；制作历史目录沿用 zuma-individual-hd-tiles-20261113，不表示覆盖祖玛。原 before 不覆盖。

复核：python -X utf8 tools/zuma-individual-hd.py verify / compiled / http_verify / scope；node tools/woma-forest-navigation.cjs；浏览器脚本 tools/woma-forest-browser.cjs、woma-forest-primary.cjs。已安装版不要重复执行 pack/layout/terrain/collision/install/refresh 等制作步骤；不要把旧 womaTemple 当新沃玛或覆盖新版祖玛、城镇、世界图、底栏和存档。
