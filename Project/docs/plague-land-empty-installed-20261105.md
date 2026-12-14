Project 瘟疫之地接入（plague-land-empty-installed-20261105）

用户要求“接入到project”，并明确选择“先接空地图，怪物后续配置（按此前方式）”。来源是Demo权威plague-approved-full-rebuild-20261105。冻结源地图JSON/active、229PNG SHA、批准图/整体/近景/设计对照、18区登记、逐物件脚点、岩壁边界和测量轮廓。

192×144world/64px-world，123地表、6986独立物件（6688岩壁）、229引用PNG，全部原RGBA、原显示尺寸/脚点/深度/层次、碰撞和英雄出生(-66.25,-31.25)保持；没有再次重排地图，也没有替换或生成新美术。只清空wolfSpawns/redBoarSpawns/whiteBoarSpawns三组测试出生。Project地图目录追加plagueLand“瘟疫之地”、safe模式及源地图背景[42,43,45]，防止黑区变成默认绿色；默认森林和其他六地图条目不变。模式沿用Project既有逻辑，旧monster/spawn URL、保存怪物和所有怪物预览都不能刷怪，升级掉落/战士公式/装备库存存档逻辑不增改。右下回城沿用既有通用组件，不新增地图收费、NPC或剧情规则。

自身运行仅map-catalog.json一改、462新增（229PNG/meta+两目录meta+地图JSON/meta），0运行TS/基线删除/本轮生图/API/Demo写入。UUID依Project路径重新确定登记，PNG原字节保持。Project3724基线3723保持，其余同期151新增保留；Demo17910全保持。主9400共享构建曾被同期导出临时改写，最终重新核对229编译PNG、地图JsonAsset、catalog及五份完整TS源码映射一致；没有恢复旧构建覆盖同期工作。

验证：重复安装字节幂等；唯一资源UUID、verify、typecheck、完整npm、Creator exit36、finish-build、最终4214资源验证通过。Project .65身体主连通25532格，18区全部真实移动6906tick通过；两连接分别封闭仍能入口到中央；十分钟无怪物、无受击、无错误胜利和重开保持。用户没有批准怪物配置，不把Demo三狼红白猪转为Project正式阵容。

Chrome/Edge桌面1280×900与390×844、附加Chrome320×568共五组通过，90区域检查/6986独立物件深度与层次、6688岩壁脚点阻挡、键盘/CDP模拟触屏、两分钟空场、重开刷新、实际地图选择器和禁用怪物控件通过，最终error/warn0。Chrome390回归森林8、蜈蚣洞5、沙漠4、火龙空图、盟重安全城并返回本图，背景恢复和localStorage保持；其他组检查盟重往返。未把这称为所有旧图的完整战斗回归，也未测实体手机/原生触摸。首次QA复用登记里的heroSpawn字段不存在，改为实际map.heroSpawn后复测；第二次主9400导出期间初始页面404/90秒等待已留档，构建稳定HTTP200后完整五组重新通过，不将失败轮次算成功。

IAB新开9400正式入口，观察“地图 · 瘟疫之地”与当前场景，正常应用恢复用户井中月/战神盔甲。未更改用户视口、装备或存档；未在IAB点地图切换，正式选择器的实际鼠标/触屏模拟检查来自独立测试浏览器。Demo既有页保留。

权威：Project/art-source/maps/plague-land-active.json。
工具：tools/plague-land.py prepare（仅首次）/install/verify/compiled/scope/reinstall/restore_metadata；专用plague-land-test.cjs、plague-land-browser-test.cjs。源/代码快照/runtime-source/docs/reports同名。scene-preview.jpg是Project实际场景，demo-*为来源留档，map-overview.jpg复用完全相同场景的Demo无人物总览。

入口：http://127.0.0.1:9400/?map=plagueLand&rev=plague-land-empty-installed-20261105
