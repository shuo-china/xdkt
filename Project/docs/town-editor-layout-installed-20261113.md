# 最终JSON城镇接入游戏

版本 `town-editor-layout-installed-20261113`，已替换游戏盟重土城mengzhong。游戏原地址 http://127.0.0.1:9400/ ，用户自行刷新；没有打开或刷新用户正式浏览器。

输入为用户2026-11-13T04:55:34.109Z导出的17主体JSON，SHA256 `5791f844fd212f2edd6631b177911125b2ae38675c7ff440c3066fa2386c197c`。17主体逻辑格坐标、x/y、朝向、隐藏与可见贴片尺寸逐项沿用，没有重新归格或代排。按用户补充，服装店和首饰店的独立草地石边台基不入游戏，两座围栏、屋身、NPC保留；屋身短石墙脚属于原图，未抹掉建筑结构。没有新生图，沿用本聊天确认的6座朝向修正屋身、组合工作NPC与登记装饰，原图和提示词留在编辑器来源链。

原20墙PNG、位置、尺寸、层级、UUID与外侧碰撞保持。原96×96世界、64源像素/世界单位、角色显示比例、镜头、安全城规则与传送石稳定资源ID沿用。城内恢复编辑器原土路十字、池塘、树花石和0灯；地面分36块全密度PNG，安装后独立重建比较城内整格外29954792源RGBA像素差0，此结论不是旧版半密度纹理与新版全密度纹理的GPU重采样逐像素比较。六屋和人物均为独立资源，篱笆按段保留前后深度。树石在游戏按实际落地而非整图中心排序。

四项服务strengthen/bloodstone/membership/recycle ID和原功能保留，人物及相应小屋入口共用同一服务和气泡；武器铺继续打开强化，卖武器的NPC单独打开现有商店页。服装、首饰和武器三位商人接已有商店入口，本轮没有新增商品、价格或购买经济。底栏仍按原独立弹窗规则选中，城镇入口不自动选择底栏。

碰撞按墙基、实际树干石头、蓝色水面和30条木栏生成，友方NPC不堵住用户设定的院门位置。6271个实际半径0.54世界单位的可站网格全部连通；七服务、传送石、两院门和池岸共11路线913个原生Battle移动tick通过。27个围闭薄缝可站孤点由已有连通导航面流程封闭，外侧冻结碰撞不动，未挪画面。出生点在传送石前空地。

验证包括类型检查、完整npm test、Creator返回36和finish-build、80张实际引用PNG及两份JSON编译内容、八个完整TS映射，80个独立测试HTTP PNG的SHA；Chrome1280/390/320真实角色键盘移动、七NPC点击、铁匠铺入口、拖动取消、暂停/恢复、底栏不误选、世界地图、树干前后遮挡、刷新与蜈蚣洞回城，error/warn为0。完整底栏导航回归在隔离构建的320/390/850/1207四尺寸通过。另以普通模式的隔离有效既有存档验证金币99991、元宝7777、VIP2、血石3、+12武器及未知存储键，在七入口和两次重载后逐字节保持。未读取或写入用户真实存档，未测实体手机。

运行仅本任务6项既有文件修改，新增资源及meta保留登记；同期UI、血僵尸和羊素材等改动单独留证，没有回退。DemoGame同期新增两个怪物预览选项的一行与本任务商店路由并存，foreign-shared-script保留具体差异。资源登记继承原城镇与编辑器链，before不可覆盖。旧地图/NPC安装器拒绝覆盖，旧verify/compiled与编辑器installed认可本次已授权正式接入。

Creator既有两条配置提示保留原文（本轮构建成功）：

```text
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
```

总览 E:/game/outputs/town-editor-layout-installed-20261113/town-overview.jpg；同目录town-final-6144.png与输入/输出map.json可查。Project/reports同名目录含实际游戏截图、两家去台基近景、before-after.jpg与各项JSON验证。稳定隔离构建在outputs同名build-final，9522只供本轮独立验证。

复核：python tools/town-editor-layout-install.py verify / compiled；node tools/town-editor-layout-nav.cjs。重复install拒绝覆盖。
