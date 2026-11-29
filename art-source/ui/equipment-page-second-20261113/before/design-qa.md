# Project 可展开技能列表

final result: passed (scoped IAB verification)

以用户选定的 approved-reference.png 为视觉依据，已将相同 390×844 视口、刺杀剑术展开状态与最终实拍并排检查，证据为 comparison-final.jpg。保留金木框、米色纸面、五技能顺序、选中描边、满级徽章、彩色与灰色图标、资源和学习/升级状态。用户追加的展开介绍已加入每项技能。

与参考图的有意差异：沿用 Project 固有顶部 HUD 与五格底栏，所选页底栏仍是现有关闭行为；加入成长预览说明及暂未开放提示，符合用户确认的先接页面边界。等级、资源余额、消耗、倍率、30级条件均为示例，不是已确认成长规则。

初轮发现并修复：等级底牌颜色、绿色状态按钮压扁、折叠资源与图标相交、消耗基线和页脚间距、顶部原人物底图蓝边。短屏复查又发现锁定/资源不足展开态的条件文字接近卡片底部，已将这两类展开卡片改为470高，其余442；320锁定和390资源不足均重新实拍。

P0/P1/P2: 无遗留。P3: 系统雅黑字体与生成稿笔画阴影有轻微差异，重生成图标与装饰不是逐像素复制。

已验证：5技能逐一展开、介绍可读、收起、四种学习/升级按钮不改技能开关/资源/存档；320×568滚动到底部及展开锁定项、按钮拖动不误触；人物↔技能切页保持暂停、右上关闭与Esc返回游戏；刷新重开。IAB近期错误日志为空。390×844默认展开态已保存。默认视口最终状态另见 browser-validation.json。

构建与静态检查：Creator正常退出36及finish-build通过；typecheck通过；完整npm test通过（后续仅卡片留白调整，已重新typecheck/构建/实拍）；全局3022资源校验通过；两张PNG编译字节与四份当前TS源码映射一致；原图、战斗/存档/人物属性/地图保护校验通过。Project和Demo同期变更逐项单列在scope报告，未覆盖。

限制：未运行本轮独立Chrome/Edge全套，未测试实体手机和触摸注入。共享构建切换曾导致9400暂时404，稳定后重新加载完成本版复验；早期共享资源未落盘造成的失败不计为通过。

## 会员升级第1版接入（membership-upgrade-panel-20261105）

final result: passed (membership UI scoped visual and interaction verification)

采用用户“页面有点挤”后选定的最新第1张宽松版。原稿为art-source/ui/membership-upgrade-panel-20261105/approved-design.png。将390×844真实截图中的弹窗和原稿按同一显示尺寸并排检查，完整图及属性区、按钮区证据分别为reports/membership-upgrade-panel-20261105/comparison-full.png、comparison-attributes.png、comparison-action.png。

橙棕框、米色纸面、皇冠等级行、四行深棕属性区、元宝图标、蓝色升级按钮、区块留白与批准稿一致；没有右上角X。运行字体与图稿笔画存在轻微差异；未确认的等级、加成、概率、价格均显示待配置，这是有意的数据状态差异。P0/P1/P2无遗留。P3为原生字体与生成稿的字形阴影差异；320短屏细字随整体比例缩小，不宣称通过无障碍字号标准。

IAB主9400已检查正常651×622、390×844、320×568；四行无重叠，底部完整可达，320升级命中区152.88×45.30 CSS像素。实际点击升级仅出现暂未开放提示；升级前后余额、装备、生命、位置、战斗时间、动画时间、存档相同。Esc或遮罩先回商店，再关闭恢复游戏。刷新后通过真实商店入口重开，最终错误日志为空。测试视口已reset，保留会员弹窗打开，最终截图iab-final.png。

当前scope：最终typecheck、完整npm test、会员PNG和三份TS编译一致性通过；全局资源检查未通过，收尾时被同期backpack-navigation-20261105.png缺失阻塞（早期曾为equipment-detail-faithful/information.png登记问题）。不将其他并行任务曾通过的全局验证算作本轮通过。未测实体手机、触摸注入或独立Chrome/Edge全套。此段追加保留上方技能页记录，之前文件另存before-final-design-qa.md。
# 装备详情去说明入口

final result: passed (equipment detail scope, 2026-11-05)

右上角 X/i 图案、点击区域和说明功能已移除。主页面只读属性，绿色括号保留；穿戴/卸下位于装备页。已修复名称/强化等级重叠、数值基线及极品徽章颜色。P0/P1/P2 无遗留；P3 为系统字形与生成稿的细微差别。

63装备真实点击与装备页操作、双手首饰、魔血石升级入口、四尺寸和八属性滚动通过。主9400最终实拍为 `reports/equipment-detail-faithful-20261104/iab-final-detail.jpg`；同组件并排对照为 `reference-implementation-comparison.png`。隔离样例已清理，测试视口已解除，用户存档/HP/货币保持，主预览保留真实装备详情。

Creator36/finish-build、typecheck、完整npm、模型检查、自有2 TS/3 PNG/live manifest及3039资源验证通过。共享其他页面更新单列保留；未测实体手机、触摸与独立Chrome/Edge全套。完整记录见本轮 reports/design-qa.md 与 docs/equipment-detail-faithful-20261104.md。



---

# 装备强化界面设计验收 · equipment-enhancement-panel-20261105

final result: passed

## 对照依据
- 批准稿：art-source/ui/equipment-enhancement-panel-20261105/approved-grid.png（1054×1492）与 approved-detail.png（1093×1439）。
- 实机：reports/equipment-enhancement-panel-20261105/iab-grid-390.jpg、iab-detail-390.jpg（均390×844）；iab-grid-320.jpg、iab-detail-320.jpg（320×568）。
- 浏览器：IAB，主预览 http://127.0.0.1:9400/，正式装备页原生鼠标入口。390×844、320×568均按尺寸重载；最终已 reset 临时视口，实际默认390×844/DPR3，强化列表保留打开。
- 对照状态：全部分类首屏30格；天龙项链详情。设计示例+3与实际+0、示例消费与待配置、示例余额与实际0是用户确认“先接界面，规则后续再配”后的数据差异。
- 归一方式：全页截图按CSS像素裁出面板。网格clip约(6.5,139.20,377,549.35)，详情clip约(6.5,165.70,377,496.34)，并排按相同展示宽度归一。原PNG和实拍不修改；派生对照仅供QA。
- 全景并排证据：comparison-grid.jpg、comparison-detail.jpg。已实际打开并比较。
- 局部并排证据：comparison-detail-focused.jpg，覆盖左右属性卡、资源卡和强化按钮。网格全景550px单侧展示已足够核对分类图标、五列六行与角标。

## 五项保真检查
- 字体：标题、返回、对比标题、资源固定文字与强化按钮保留在绘制皮肤中；动态中文使用项目既有Microsoft YaHei粗体，强化级别蓝色，现有属性深棕、待配置的强化后属性绿色。长名称与角标不重叠，消耗/拥有文字和值不重叠。
- 间距与布局：六个胶囊筛选、五列六行、独立滚动条、外置红X、上部装备身份、左右两卡、双资源卡及居中蓝按钮均对应批准结构。短屏无按钮遮挡。重开从全部/顶部开始，返回保留所在分类及滚动。
- 颜色：橙棕框、奶油纸面、浅绿强化后卡、紫色资源图标底、蓝色强化按钮保持。格底依Project原六档品级映射到棕/绿/蓝/紫/金，不建立第二套品级规则。
- 图像：3张生成RGBA原字节接入；实际装备PNG直接读取，保持比例；无占位图、CSS/SVG绘制替代。独立控件图集按实测边界SpriteFrame裁取。
- 内容：排除魔血石；分类顺序为全部、武器、衣服、手镯、戒指、项链。当前63件来自装备目录，当前属性与详情共用equipmentDetailRows。强化后/消耗待配置，拥有量读取TopHud。无示例数值写入运行规则。

## 检查历史
- 初次实机发现重开可继承旧滚动位置，已在show中先恢复网格尺寸并scrollToTop，再选全部；最终构建重开检查为offset=0/30可见格。
- 首次区域截图受到IAB裁切坐标密度映射影响，不能用于对照；已用正确的全屏390×844截图和CSS裁切重新生成并打开对照。
- IAB更改视口后旧Cocos投影尚未重算的临时画面不计适配通过；两种尺寸都重新加载后检查。
- 初次构建前资源404、一次QA脚本括号错误不计成功。最终重载后控制台error/warn均0。
- 最终对照无未解决P0/P1/P2问题。

## 交互和代码验证
- 原生点击正式入口、五类过滤（18/8/13/13/11）、逐类打开详情、30格首屏、滚动末尾、滚动位置返回、拖动取消点击。
- 强化提示、返回、Esc逐层返回、遮罩返回、详情红X退出强化、根页关闭恢复暂停、重新打开、刷新。
- 强化UI操作前后Project存档、穿戴、TopHud双币、hero对象逐项相同。
- Creator构建退出36/finish-build、typecheck、完整npm test、equipment-enhancement-test.cjs、3039资源校验通过。
- 3个编译PNG与原图字节、4份编译TS源映射与运行源码一致。
- 浏览器详细记录：browser-checks.json（18项）、browser-checks-first.json。
- 范围：自身1既有运行TS改、15运行新增，无删除；tools验证登记另改。同期Project与Demo变化在scope.json中单列，未覆盖。

## P3后续
- 生成皮肤边缘存在轻微绘制差异，网格皮肤1039×1514与原参考画布比例有约3%差异；布局与30格密度保持，未宣称逐像素相同。
- 实际装备图与示例图标、库存排序不同，属于使用Project内容的必要差异。
- 未验证实体手机、原生触摸或独立Chrome/Edge全套。

final result: passed

