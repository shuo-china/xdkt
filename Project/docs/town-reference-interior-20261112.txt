城镇内部参考图改造：town-reference-interior-20261112

已安装到 Project 的 mengzhong 安全城。保留原20张城墙切片、20条摆放、旧meta UUID、外围墙体碰撞、96×96世界和人物/镜头尺度；城内按本轮参考图重排，覆盖此前8主体位置固定及隐藏铁匠的约定。

酒馆与两侧小屋、服装店、铁匠铺、宝石店、市集、双湾池塘、路灯、彩旗、花丛和25树分别组装。建筑、静态人物、家具和树木独立；低矮地面细节分块。12张内置imagegen原始输出及完整提示词留在 art-source/maps/同名目录/creation；未调用外部付费图像API。

仅3项既有运行修改（地图、NPC目录、MengzhongNpcDialogue.ts），145项新增（72 PNG、72 PNG meta及目录meta），0删除。四项既有服务和传送规则保留；铁匠人物与建筑共享强化入口及单一气泡。新增商铺与摊位为布景，不新增经济规则。同期底栏TS和4项蝎蛇资源修改另存收据并保留，不回退或认证其完整功能。

验证：类型检查、完整npm test、四尺寸五页底栏回归、Creator构建及finish-build通过。92张实际编译/HTTP PNG、地图与NPC JsonAsset及8完整TS源码映射一致。0.54原生角色按0.65保守体型检查，4889站位全连通，10条路线1122实际移动tick，80基座阻挡，10分钟逻辑运行无怪无伤。27处被水岸、植被或家具包围的导航小缝排除为装饰地面；墙体边界碰撞未改。

独立无界面Chrome的1280×900、390×844、320×568通过四项服务、铁匠/建筑双入口、拖动取消、传送、暂停/存储、刷新与野外回城，page error及console warn均0。出生点修正到传送石前左侧，三尺寸实际GPU可见人物像素1056/635/420；人物源码和尺度未改。

独立预览与原生引擎分开验证。预览工具用9点圆周采样和21px网格，Cocos使用精确圆到格碰撞；仅预览添加71个保守小格并将强化标记移至两种碰撞都有效的邻近站点，未改运行地图。预览静态后层与前城墙合成两张图以兼容工具的单物件层；原生146摆放仍独立。最终bundle验证、导航和预览10条路线均通过，最终预览警告0。首次预览targets_reachable=9/10（阈值unreachable=0）、unreachable_walkable_area=5 pockets/71 cells（reported）及早期构建适配问题保留在qa-history，已由最终检查覆盖。

最终Creator标准错误保留两条既有配置提示：
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
首构缓存创建失败节录也留在qa-history；不据此冒称没有历史提示。

未操作正式浏览器或用户存档。未测实体手机/原生触摸/完整手工经济流程；人物、炉火、水面本轮为静态美术。

复核：python -X utf8 tools/town-reference-interior.py verify / compiled；node tools/town-reference-nav.cjs；node tools/town-reference-browser.cjs；node tools/town-reference-visible-hero.cjs。
新版本已finalized，install/revise拒覆盖。before、前版来源链、原参考图及全部生成原稿不可覆盖。

游戏：http://127.0.0.1:9400/?map=mengzhong
总览：E:/game/outputs/town-reference-interior-20261112/town-overview.jpg
对照：E:/game/outputs/town-reference-interior-20261112/before-after.jpg
可行走预览：E:/game/outputs/town-reference-interior-20261112/preview/preview.html
报告：E:/game/Project/reports/town-reference-interior-20261112/summary.json
