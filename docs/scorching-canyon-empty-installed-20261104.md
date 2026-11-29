# Project 火龙峡谷接入

已把 Demo 当前无棕色路带版本接入 Project 地图选择。用户选择先接空地图，怪物后续再配。

- 源版本：scorching-canyon-no-road-20261104；360×216、237 地表块、4209 独立物件、346 PNG 原字节保持。
- 地格 90° 闭环、中央黑区、熔岩尖岩、所有尺寸/位置/脚点/图层/碰撞和英雄出生保持；只清空三组测试怪物出生点，使用已有 safe 模式。
- 默认新手森林不变，蜈蚣洞和迷失沙漠保持。新增四选一地图入口；旧保存和 URL 怪物选项不能给此空地图刷怪。
- 运行范围：map-catalog.json 一改、699 新文件；零运行 TS 修改、零删除、零 Demo 写入、零生图或付费 API。Project 原 2383 文件中 2382 原字节保持。同期 Demo 23 文件变化单列保留，见 scope-validation.json。

验证通过：Creator 退出 36，finish-build、typecheck、完整 npm、2993 资源核对；346 PNG、地图 JsonAsset 和四图目录在主构建与固定快照一致；重复安装幂等。0.65 身体主连通 39540 格、35 区域和 18502 次移动 tick；上下闭环分别 342.5/368.5 world。空地图逻辑运行十分钟，0 怪物/0 伤害/0 击杀且不误触发胜利。

Chrome/Edge 桌面与 390 四组检查，共 140 区域、32 边缘视图；4209 物件坐标/深度、键盘/CDP 模拟触摸、空图调试隔离、暂停/刷新/重开、设置保存与其余三图切换通过，页面错误 0。主 9400 另验 Chrome/Edge 390 与 Chrome 320，最后一张地图卡可滚动触达。浏览器套件运行于主 9400；固定快照仅做编译一致性检查，不把它描述成另一个已启动的服务。

IAB 新页已实际打开地图，点开四图选择再返回并保存截图，保留游戏页。未改用户武器/衣服/视口。未测实体手机，未重跑旧图完整战斗掉落浏览器套件。水火保持现有静态效果，没有新增 Boss、任务或熔岩伤害。

权威：art-source/maps/scorching-canyon-active.json。
工具：python -X utf8 tools/scorching-canyon.py verify / compiled / scope / reinstall；prepare 仅首次。
测试：node tools/scorching-canyon-test.cjs；node tools/scorching-canyon-browser-test.cjs；node tools/scorching-canyon-final.cjs。
入口：http://127.0.0.1:9400/?map=scorchingCanyon&rev=scorching-canyon-empty-installed-20261104

后续基于当前无路带、熔岩尖岩和地格直角闭环继续。怪物需要用户另行配置，不从旧摘要恢复 Demo 测试狼/野猪，也不恢复棕黄色道路。
