# 第一版纯色装备框接入

用户确认第一版双层圆角框、要求内底纯色并去掉左上角“普通”标签，随后授权接入游戏。

本任务只改 popup-skin.png 的 brown/green/blue/purple/gold/empty/selection 七个既有切片。PNG尺寸、metaUUID、切片矩形与JSON不改。装备PNG、名称/类别/数值、显示大小、穿戴规则、经济和存档不改；人物仍实时换装且只有一个脚下阴影，沿用弹窗自身 #E2C2AC 底色。同期 PopupManager.ts 的两侧2×2分组、人物/分类/列表上移及列间距调整由另一任务写入，本任务完整保留，快照及SHA在 preserved-concurrent-assets.json；没有覆盖或认领该代码变更。

内置image_gen生成七个无字空框；确认图、原始生成PNG和精确提示词保存在本源目录。包装按alpha<=3清杂、去孤点、闭合内底归一纯色、预乘等比缩放装回原切片。描边与高光取自原生成图。六色为棕#9C7258、绿#39AD40、蓝#367CC5、紫#973AE5、金#D99C25、空槽#8F8178，选中中心透明，四边至少2px透明保护。样稿示意武器/数字/箭头未替换真实装备内容。

本任务1运行PNG改；同期1外部TS改保留，其余5419个assets字节保持，运行0增删；切片外RGBA差0。typecheck/Creator36+finish-build/6份完整TS编译映射/实际HTTP PNG SHA、三尺寸六色GPU108点、63装备图标比例及详情穿戴、四尺寸五入口/详情返回/关闭/加载取消/停靠/存储/暂停通过，最终error warn0。旧测试排序、跨尺寸冷载入及同期构建短暂404的历史保留qa-history；最后在稳定构建副本9497完成全部复核。

权威equipment-frames-active与shared-popup-active指同名registration，并继承前版底色/铜杆来源及完整收据；bottom-navigation-active保持。resource-manifest仅本PNG一行由本任务更新。报告同名目录含 equipment-panel.png、actual-quality-frames.png、before-after.png、design-comparison.png、gpu-validation.json、size-validation.json、navigation/results.json。对照的旧框仅通过独立测试浏览器响应覆写，不改运行资产。

复核：python -X utf8 tools/equipment-frames-flat-first.py verify / compiled；node tools/equipment-frames-flat-first-gpu.cjs；node tools/equipment-frames-flat-first-browser.cjs；node tools/equipment-frames-flat-first-navigation.cjs。可通过PROJECT_TEST_URL指定独立快照服务。build已登记后拒覆盖。未操作正式浏览器或用户存档，未测实体手机，未重复未改TS的单元测试；Creator原有两配置提示保留日志。
