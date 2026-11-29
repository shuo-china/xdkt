底栏装备图标左上绿色箭头已移除（navigation-no-equipment-arrow-20261115）。

直接改用同套现有 bottom-navigation.png 中完整无箭头头盔，使用 SpriteFrame [756,397,291,299]，等比显示并沿用原标定头盔高度和位置。其他四入口、装备字样、铜色底栏/顶部边缘、点击范围与原位关闭保持。
仅自身 BottomNavigation.ts、DemoGame.ts 两既有运行 TS 修改；无运行新增/删除、无 PNG 修改、无生图。4227 个既有 PNG 字节保持。before、旧箭头图集和来源链保留。bottom-navigation-active 指向本登记，旧要求“保留装备升级箭头”被本次用户要求覆盖。

验证：最终 typecheck、完整 npm test 通过；独立输出 Creator exit 36 + finish-build 通过。独立候选的两个完整自有 TS 与当前一致，77 个完整模块与当前一致，SkillListPanel 同期继续更新；全部 12804 资源 UUID 依赖存在。独立 Chrome 320×568、390×844、1280×900、1207×2147，20 次五入口真实鼠标/模拟触控开关、无绿色像素、图标等比、Escape、全 localStorage/刷新保持通过，error/warn 0。

主 9400 在共享构建恢复完整后，390×844 与 1280×900 另做正常载入、装备点击与关闭、全存储保持检查通过，error/warn 0。自有两个完整 TS、三 PNG 与主 7 HTTP 身份通过。最后源对照为 75 个模块一致，另外 3 个同期模块继续更新，不宣称全并发冻结。未发布旧快照覆盖同期内容，不认证其他 UI 完整流程；未操作用户正式浏览器/真实存档或实体手机。

早期共享构建缺文件、桌面冷启动失败、一次 EBUSY/Creator34、冻结后主包推进、旧导航测试的人物页面结构断言过时、校验脚本路径枚举修正及端口占用均见 qa-history-notices.json。不得将这些失败当通过。独立候选最终四尺寸通过，主预览恢复后两尺寸补核对通过。

查看 preview-390.png、verified-390x844.png、primary-390.png 与 primary-results.json。源/Project docs/reports/E:/game/outputs 同名，before 不覆盖。后续勿恢复绿色箭头。
