# 沃玛寺庙接入 Project

用户要求“地图接入到project”。来源为 Demo 当前无拱门版本 `woma-temple-no-arches-20261105`，接入版本 `woma-temple-no-arches-installed-20261105`。

## 接入结果

- 地图列表新增“沃玛寺庙”，当前为空地图（safe），保留双环路、全部大厅与折廊。默认新手森林及原七张地图条目保持。
- 192×128 world；67 地表块、610 独立物件、74 PNG。地图 JSON 和所有引用 PNG 与当前 Demo 逐字节一致，位置、比例、脚点、层次、碰撞、人物出生均保持。
- 全图 8 个拱门、两项拱门素材引用及 16 门柱碰撞维持已移除状态；历史批准概念图中的拱门不代表当前要求。
- 沿用 Project 既有地图选择、角色装备和右下回城。回城直接去盟重，遵循原初始化逻辑。
- 自身运行范围：仅 catalog 一处修改，151 新增文件，0 删除、0 TypeScript 修改、0 Demo 写入、0 生图/API。scope 基线 Project 4186 文件，4185 保持；Demo 17910 全保持。记录时无同期运行差异。

## 验证

- typecheck、完整 npm test、Creator 构建（退出 36）、finish-build、4214 资源验证通过。
- 74 编译 PNG、地图与 catalog JsonAsset 一致；五份既有运行 TS 完整源映射一致；重复安装幂等。
- 半径 0.65 的 20790 身体格全部连通；14 区域和上/下/中路径通过，分别 193/180/87 world，12366 移动 tick；8 原门口无残留碰撞。空图十分钟、重开以及所有已配置怪物切换均无怪。
- 独立 Chrome 1280×900、390×844，Edge 320×568：共 42 区域，610 节点坐标/深度及 67 地表核对，键盘/CDP 模拟触屏、刷新/重开、禁用怪物控件、地图菜单、原生鼠标点击回城通过，error/warn 0。
- Chrome 390 完成其余六张地图往返：森林 8 怪、蜈蚣洞 5 怪、沙漠 4 怪、火龙/魔龙/瘟疫 0 怪，未改变既有配置。未把此计为旧地图完整战斗回归。
- IAB 正式 9400 页面实际菜单进入、右下点击回城、盟重隐藏回城按钮、菜单返回沃玛通过；当前井中月/战神盔甲及全部 localStorage 不变，error/warn 0。视口保持默认 640×360 CSS / DPR 3，正式沃玛页面已保留。
- 已观察地图总览、入口和终殿实景；原稿为来源留档，实际实景以 reports 中 PNG 为准。

未测实体手机、原生触摸；触屏自动化使用 CDP 模拟。桌面外侧绿色为 Project 既有竖屏容器背景，本轮地图导入未改网页布局。

## 文件与继续工作

权威指针：`art-source/maps/woma-temple-active.json`。

来源、当前 Demo JSON、SHA、原始批准概念图、导航图、无门总览、脚本与运行代码快照：`art-source/maps/woma-temple-no-arches-installed-20261105/`。

验证与截图：`reports/woma-temple-no-arches-installed-20261105/`，其中 `chrome-390-final.png` 为手机尺寸入口实拍，`iab-final-default.png` 为用户正式环境实拍。

维护工具：`python tools/woma-temple.py verify` / `compiled` / `scope` / `reinstall`；`prepare` 仅首次。禁止按早期概念图恢复拱门或自动填充怪物；后续怪物另按用户配表接入。

预览：http://127.0.0.1:9400/?map=womaTemple&rev=woma-temple-no-arches-installed-20261105
