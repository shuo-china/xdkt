# 破岩腾龙 · 本服等级排行榜

390 × 844 实拍与确认稿按同一画幅并排检查。弹窗位置、标题牌、五行基线、三枚方章和红色关闭钮均按确认稿标定。首轮实拍的动态文字偏粗，遮罩还压暗了顶栏与底栏。调整中西文字体和遮罩层级后，已用同一机位复拍。动态角色名与等级由客户端字体绘制，具体笔形随系统字体而异。[最终对照](../outputs/level-ranking-list-20261210/runtime/comparison-390.jpg)

Chrome 320、390、1280 宽实点雕像及气泡，两种入口均打开同服前五。六字中文名、十二个大写 W 在三种宽度均单行完整显示。390 宽复测失败重试、请求中关窗重开、传送到森林并回城后再次开榜。[浏览器记录](../outputs/level-ranking-list-20261210/runtime/browser.json)

联机接口在隔离 MySQL 验证空榜、少于五人、同级经验和创建顺序、不同区服、封禁与删除过滤以及失效会话。原第六名通过火蜥蜴击杀结算从 59 级升至 60 级，再次读取进入第五名。标准 H5 构建为 `c49f284f369947d7`。

final result: passed

# 强化武器攻击加值

+9 木剑在背包装备详情中显示 `2-14(+9)`。第一版的同排布局配第二版取样深绿 `#3B6722`，括号与 `+9` 同色。木剑的攻击基值为 `2-5`，强化后上限为 14。极品属性仍显示在各自的行中。 [合成稿](../outputs/equipment-detail-reinforcement-20261205/selected-design.png) · [游戏实拍](../outputs/equipment-detail-reinforcement-20261205/enhanced-390.png)

- 左侧合成稿由 852 × 1846 等比缩至 390 × 844，右侧为同尺寸、DPR 1 的游戏实拍，下方放大攻击行。实装沿用游戏现有字型、木剑图标和品阶框。攻击值与加值同基线，强化数字的正文颜色及右侧位置均已核对。 [整窗与攻击行对照](../outputs/equipment-detail-reinforcement-20261205/design-comparison-390.png)
- 首次实拍的全角括号留白偏宽。复拍改用窄括号，同一行保持约 3 CSS px 的字框间距，右侧仍留原边距。320 宽的长数值两段等比缩小，显示完整。 [首次实拍](../outputs/equipment-detail-reinforcement-20261205/first-render-390.png) · [长数值实拍](../outputs/equipment-detail-reinforcement-20261205/long-value-320.png)
- 9400 构建 `128f5da950f840bc`。Chrome 320 × 568、390 × 844、1280 × 900 均通过背包、穿戴后详情、未强化显示、长数值和刷新验证，无页面错误。类型检查、详情专项测试和标准 H5 构建通过。完整 `npm test` 停在既有天龙圣衣防御断言，实际 `[10,17]`、预期 `[9,15]`。 [验证记录](../outputs/equipment-detail-reinforcement-20261205/verification.json)

final result: passed

# 装备详情属性栏去描边

按反馈去掉两条属性底色的外圈描边，将原底色延伸到圆角边缘。贴图透明度和两组标题逐像素一致。390 × 844 同尺寸实拍左为修改前，右为修改后。 [前后对照](../outputs/equipment-detail-borderless-rows-20261205/attributes-before-after.png) · [贴图核对](../outputs/equipment-detail-borderless-rows-20261205/atlas-verification.json)

详细装备流程在 Chrome 320、390、1280 宽度实点通过。标准 H5 构建 `c39fa96f52d344a9` 在 9400 以 390 宽复验，线上贴图像素与运行 PNG 一致。 [三尺寸记录](../outputs/equipment-detail-borderless-rows-20261205/geometry.json) · [9400 记录](../outputs/equipment-detail-borderless-rows-20261205/geometry-main.json)

final result: passed

# 装备详情属性栏视觉校正

左为 1088 × 1445 确认稿裁片，中为上一版，右为本次 390 × 844 实拍，按两个属性条的 CSS 宽度统一到 254 像素。实拍为待穿戴的 60 级天龙圣剑。 [同宽对照](../outputs/equipment-detail-reference-rows-20261205/attributes-comparison.png) · [整窗实拍](../outputs/equipment-detail-reference-rows-20261205/detail-main-390.png)

- 上一版的拼接底条出现偏灰的细边。本版使用确认稿的全宽底条、原圆角和浅描边。两组标题及其竖色标使用原图切片，攻击和暴击率行保留确认稿的固定图文。其他属性沿用各自实际图标、名称与底条，数值继续实时渲染。右端按确认稿分别校准，攻击范围显示短横线，暴击率显示两位小数。
- 比较了标题字形、属性层级、左右落点、圆角、浅描边和条面颜色。两条中心抽样与确认稿的 RGB 距离分别为 1.00 和 1.41。H5 无损 WebP 与源图共 287232 个 RGBA 像素逐值一致。 [颜色抽查](../outputs/equipment-detail-reference-rows-20261205/color-samples.json) · [贴图核对](../outputs/equipment-detail-reference-rows-20261205/asset-verification.json)
- 9400 构建 `11291f719c4d4553`。Chrome 320 × 568、390 × 844、1280 × 900 核对素材身份、数值、实际穿戴、上锁、卸下和关闭，均无浏览器错误。类型检查、详情专用测试、标准 H5 构建通过。完整 npm test 仍卡在既有的天龙圣衣防御数值断言。 [三尺寸记录](../outputs/equipment-detail-reference-rows-20261205/geometry.json) · [9400 运行记录](../outputs/equipment-detail-reference-rows-20261205/geometry-main.json)

final result: passed

# 装备详情横版主体

确认稿为 1088 × 1445。游戏实拍为 390 × 844，CSS 与图像像素比 1∶1。正文对照以装备框顶部和属性条两端裁切，各列统一为 340 像素宽。整窗对照以同宽的金边外框归一化。两张对照图从左至右均为确认稿、待穿戴、已穿戴。 [确认稿](art-source/ui/equipment-detail-sage-20261205/approved-reference.png) · [整窗对照](../outputs/equipment-detail-sage-20261205/full-comparison.png) · [主体对照](../outputs/equipment-detail-sage-20261205/body-comparison.png)

- 左侧装备框、分隔线和两条属性底左沿实测重合。属性列宽分别为 208.57、254.19、329.79 CSS 像素，覆盖 320、390、1280 宽。短屏能完整显示一基础一极品；较长属性表沿用滚动区。
- 实拍使用游戏的详情粗体，装备用名、部位、等级和属性值由真实装备提供。对照状态为 60 级天龙圣剑，显示攻击 8-52 与暴击率 +2.50%。橙浅色基础条、灰绿极品条、菱形分隔线和分区竖标均取确认稿素材。徽章单独重新生成，按约 2∶1 裁切后接到详情装备框右下。 [徽章素材](art-source/ui/equipment-detail-sage-20261205/sage-detail-badge.png)
- 初版徽章距装备框下沿偏近，最终抬高 12 个设计单位，并清理了分隔线透明边缘的散点。详情标题沿用公共样式，外框、关闭按钮和动作按钮复用现有组件。衣服标记随真实穿戴状态显示，整窗图中的动作差异来自当前游戏状态。
- 标准 H5 构建 `581b958a2b854180` 在 Chrome 320 × 568、390 × 844、1280 × 900 实点上锁、解锁、穿戴、卸下、关闭和刷新。普通装备的空极品区及徽章均隐藏，三尺寸均无浏览器错误。9400 当前构建 `4b45e26b57d0433f` 的 390 × 844 同流程复验通过。类型检查、专用详情测试和 5 项来源收据通过。完整 npm test 仍停在既有天龙圣衣防御 [10,17] 与测试预期 [9,15] 不符。 [三尺寸记录](../outputs/equipment-detail-sage-20261205/geometry.json) · [9400 记录](../outputs/equipment-detail-sage-20261205/geometry-main.json) · [贴图核验](../outputs/equipment-detail-sage-20261205/asset-verification.json)

final result: passed

# 窄版装备详情

采用用户确认的 1037 × 1517 定稿。按同一面板宽度并排核对定稿、天龙圣剑待穿戴和天龙圣剑已穿戴三种画面。装备框、名称牌、部位与等级居中，两组属性标题和数值分别对齐，分隔线收至同一右边界。沿用游戏的真实装备贴图、公共面板和底部按钮。实拍的基础攻击为当前配置的 8-52，极品攻击样本为绿色 1-3，衣服图标随实际穿戴状态显示。 [定稿](art-source/ui/equipment-detail-narrow-20261205/approved-reference.png) · [并排对照](../outputs/equipment-detail-narrow-20261205/comparison-390.jpg)

首轮 320 × 568 短屏上，单条极品属性的数值在滚动区外。调整窄屏适配后，一条基本属性及一条极品属性直接可见，三条极品词条仍能滚动查看。390 宽实点上锁、解锁、穿戴和卸下。两个底角徽标的外侧留白均为 8.82 CSS 像素，底边齐平。390 宽按钮使用现有灰、金、蓝、红贴图，显示面高度为 38.26 CSS 像素。 [320 实拍](../outputs/equipment-detail-narrow-20261205/detail-320.jpg) · [390 实拍](../outputs/equipment-detail-narrow-20261205/detail-390.jpg) · [已穿戴实拍](../outputs/equipment-detail-narrow-20261205/worn-390.jpg) · [浏览器记录](../outputs/equipment-detail-narrow-20261205/browser-geometry.json)

9400 发布 `1517adc2e7e84b9e`。类型检查、完整 npm test、标准 H5 构建和内置浏览器 320、390、1280 宽度核对通过。两张新贴图的源文件、运行资源和发布文件已核对。全量资源审计仍在既有自动战斗边框缺少来源处中止。 [贴图核对](../outputs/equipment-detail-narrow-20261205/asset-verification.json)

final result: passed

# 装备强化铁砧版

用户贴图为唯一画面基准。附图 853 × 1844，Chrome 凝霜 +3 实拍 780 × 1688（390 × 844 CSS，DPR 2），均归一到 390 × 844 后并排核对，左边为原稿，右边为实装。分别查看了全屏及装备、铁砧、等级条和属性的近景。 [原稿](art-source/ui/equipment-enhancement-forge-20261201/selected-reference.png) · [390 实拍](../outputs/equipment-enhancement-forge-20261201/detail-390.png) · [完整对照](../outputs/equipment-enhancement-forge-20261201/comparison-390.png) · [近景](../outputs/equipment-enhancement-forge-20261201/forge-detail-comparison.png)

经核对，装备居中与原稿位置对齐，名称、等级和基础属性的字号层级清楚，附加属性单列对齐。角色场景和弹窗纸面沿用当前公共美术，强化后的数值与成功率为绿色，消耗显示游戏现有的 K/M 简写，正式底栏显示「回收」。原铁砧与金色等级条保留可见细节，按钮使用公共样式和现有点击范围。390 宽的强化按钮可见面为 163.8 × 35.1 CSS 像素，关闭按钮距面板 14 CSS 像素。两张新贴图的源稿、运行 PNG 和 9400 发布 WebP 解码合成像素已核对。 [资源核对](../outputs/equipment-enhancement-forge-20261201/asset-verification.json)

最初按属性表稿排版，收到附图后替换为铁砧版。铁砧首轮实拍中光晕上缘有裁切接缝，随后向上扩展取样区并渐隐过渡。最终近景确认接缝消失。 [铁砧首轮对照](../outputs/equipment-enhancement-forge-20261201/forge-detail-first.png)

发布 `9cc6876054b345df` 通过 typecheck、完整 npm test 和标准 H5 构建。Chrome 320 × 568、390 × 844、1280 × 900 实点装备、强化扣费、刷新读档和关闭，覆盖零附加属性、多基础属性、旧附加属性及 +1000 余额不足，浏览器错误和警告均为零。内置浏览器从铁匠入口再次进入详情。全量美术审计在既有 `auto-battle-active-rim.png` 来源处中止。 [320 实拍](../outputs/equipment-enhancement-forge-20261201/detail-320.png) · [1280 实拍](../outputs/equipment-enhancement-forge-20261201/detail-1280.png) · [实点日志](../outputs/equipment-enhancement-forge-20261201/browser.json)

final result: passed

# 自动回收盾牌尺寸

保护提示内的盾牌按原比例缩小约 12%。设置页三尺寸均完成开关、保存、返回及回收实点。[盾牌前后实拍](../outputs/recycle-shield-equipment-tab-edges-20261201/shield-before-after-390.png) · [回收记录](../outputs/recycle-shield-equipment-tab-edges-20261201/recycle-browser.log)

# 装备分类按钮边缘

分类按钮原贴图四周带粉色纸底。已从原按钮裁片提取透明边缘，普通态与选中态都可露出当前公共底色。320、390、1280 宽六个分类均实点通过。发布 `d8a9a1f60f03445b` 的两张 WebP 解码后与源 PNG 一致，类型检查、完整 npm 测试和 H5 构建通过。[分类实拍](../outputs/recycle-shield-equipment-tab-edges-20261201/equipment-tabs-390.png) · [资产校对](../outputs/recycle-shield-equipment-tab-edges-20261201/assets.json)

# 自动回收保护提示位置

盾牌保护提示位于品阶下方、「保存设置」上方。390 宽实测弹窗高约 308 CSS 像素，提示距按钮约 15 CSS 像素。9400 版本 `42d9841ea33b4c97` 在 320、390、1280 宽通过保存、返回和回收实点。类型检查、完整 npm 测试和 H5 构建通过。[前后实拍](../outputs/recycle-protection-above-save-20261201/settings-before-after-390.png) · [浏览器记录](../outputs/recycle-protection-above-save-20261201/browser.log)

# 回收品阶配色

手动回收与自动回收设置的品阶底色取自现有装备框色相。入门浅棕、成长浅绿、进阶浅蓝、名器浅紫、王者浅金、天龙浅砖红。两个页面的六处实拍采样逐通道最大差值为 1，含三种勾选状态的贴图与 9400 发布像素一致。[两页实拍](../outputs/recycle-settings-fit-20261201/recycle-and-settings-390.png) · [取色与贴图校验](../outputs/recycle-tier-colors-20261201/verification.json)

# 自动回收设置弹窗高度

设置弹窗按内容收紧。状态栏、盾牌提示、品阶标题和按钮间距从手动列表的控件坐标计算。390 宽的设置弹窗从约 557 降至 308 CSS 像素。320、390、1280 宽实点打开设置、取消恢复滚动、保存回到列表和回收到账，确认底栏对齐和按钮可点。类型检查、完整 npm 测试和 9400 H5 `309134ff7acd475b` 通过。[高度记录](../outputs/recycle-settings-fit-20261201/layout-heights.json) · [三尺寸实点](../outputs/recycle-settings-fit-20261201/browser.log)

final result: passed

# 手动回收 · 空品阶可勾选

背包为空或品阶内没有可批选装备时，仍可勾选、取消或清空该品阶，已选件数和收益按实际装备计算。在本次手动回收页中等到该品阶首批符合条件的装备进入背包时，此次品阶选择会带入实际勾选，仍可逐件取消。320、390、1280 宽实点空品阶、返回设置、清空、批选、强化装备保护和回收到账。类型检查、回收专项、完整 npm 测试和 H5 `78eec3ee122e4fd0` 通过。[空背包实拍](../outputs/recycle-empty-tier-20261201/empty-tier-picked-390.png) · [三尺寸实点](../outputs/recycle-empty-tier-20261201/browser.log)

final result: passed

# 自动回收设置 · 状态栏与提示尺寸

设置页的状态栏沿用列表页的底板和标题，顶部位置、宽度和高度逐项一致。390 宽时状态栏由约 50.1 降到 42.1 CSS 像素，开关在右侧显示两种状态。盾牌提示等比缩小 8%，320 宽实拍仍整句单行显示。[修改前后实拍](../outputs/recycle-compact-settings-20261201/before-after-390.png) · [两页状态栏](../outputs/recycle-compact-settings-20261201/matching-rows-390.png) · [320 宽关闭状态](../outputs/recycle-compact-settings-20261201/automatic-off-320.png)

首轮贴图检查发现原状态胶囊的上沿残留，扩大纸面复原区域后重新构建。最终 9400 发布 `6d50fa0734b843c7`，标准 H5、类型检查和完整 npm 测试通过。Chrome 320、390、1280 宽均实点开关、设置保存和回收，发布贴图解码像素与源图一致。[浏览器记录](../outputs/recycle-compact-settings-20261201/browser.log) · [纹理校对](../outputs/recycle-compact-settings-20261201/asset-verification.json)

final result: passed

# 底栏弹窗 · 浅奶油纸面

从用户图稿的空白区域提取纸面底色和细纹，应用到 1207 × 1096 公共底栏纸面。纸面中位 RGB 为 249、231、209。首尾各 20 行木边、透明度和贴图尺寸逐像素保留。人物、技能、装备、手动回收和自动回收设置均使用同一公共贴图。[底色前后](../outputs/bottom-popup-reference-paper-20261201/paper-before-after-390.png) · [五页实拍](../outputs/bottom-popup-reference-paper-20261201/bottom-popup-pages-390.jpg)

Chrome 和 Edge 在 320、390、1280 宽度实点底栏切换。Chrome 三尺寸另外完成回收、设置、收益和存档回归，并核对回收两页几何与前版一致。类型检查、完整 npm 测试及 H5 `1675dfc9893d4e03` 通过，9400 发布贴图解码 RGBA 与源图逐字节一致。[底栏回归](../outputs/bottom-popup-reference-paper-20261201/navigation.log) · [回收回归](../outputs/bottom-popup-reference-paper-20261201/recycle.log) · [贴图校对](../outputs/bottom-popup-reference-paper-20261201/raster-verification.json)

final result: passed

# 装备回收 · 列表高度

手动回收改为同时完整显示三行装备，每行五件。390 宽的公共弹窗由 490.45 增至 557.03 CSS 像素，设置页和手动页外框尺寸与位置相同。320、390、1280 宽均实点第三行装备，滚动、回收到账、保存设置和刷新恢复通过。类型检查、完整 npm 测试及 H5 `6aafbf7c0e004c2d` 通过。[加高前后实拍](../outputs/recycle-taller-list-20261201/before-after-390.png) · [三尺寸测量](../outputs/recycle-taller-list-20261201/heights.json) · [实点记录](../outputs/recycle-taller-list-20261201/browser.log)

final result: passed

# 装备回收 · 公共底栏弹窗

右下金色勾沿用原图，直径约缩小一成。390 宽实拍中，勾选节点距装备格右边和下边各约 4.8 CSS 像素，原蓝色描边完整显示。[修改前后实拍](../outputs/recycle-check-inset-20261201/checkbox-before-after-390.png) · [三尺寸实点](../outputs/recycle-check-inset-20261201/browser.log)

手动回收和自动回收设置共用底栏纸面和木框。390 × 844 的 Chrome 中两页外框均为约 390 × 490.45 CSS 像素，切换前后四边坐标相同。两页顶部状态栏左右对齐，距框边约 23 CSS 像素。设置页和手动页共用六张品阶牌及勾选图，按三列两行排列。补回公共留白后，320 宽仍能完整显示单行保护提示。[两页同尺寸实拍](../outputs/recycle-common-popup-20261201/panels-390.png) · [320 宽设置页](../outputs/recycle-common-popup-20261201/automatic-320.png)

首轮对照在预计获得分隔线右端发现参考底色残留，调整透明裁片后复拍确认清除。现有装备框和强化角标经运行时和实拍核对，数量与收益来自实际选中项。最终发布 `5445dea712724524`，贴图经 9400 返回后解码 RGBA 与运行源图逐字节一致。[首轮实拍](../outputs/recycle-common-popup-20261201/first-manual-panel-390.png) · [贴图校对](../outputs/recycle-common-popup-20261201/assets.json)

Chrome 320、390、1280 三尺寸通过实点回收、滚动、切换设置、保存并返回、收益和存档核对。Chrome 和 Edge 三尺寸的底栏切换通过。类型检查、完整 npm 测试和标准 H5 构建通过。[回收实点记录](../outputs/recycle-common-popup-20261201/final-browser.log) · [底栏回归记录](../outputs/recycle-common-popup-20261201/final-navigation.log)

final result: passed

# 装备回收与自动回收设置 · 双图复刻

手动页原稿为 1100 × 1429，设置页原稿为 1182 × 1330。两页各自采用原稿的圆角金框和坐标，沿用游戏底栏入口。390 × 844 的 Chrome 实拍为 DPR 2，裁去场景和底栏后，手动面板为 780 × 1012，设置面板为 780 × 876。并排图统一到 390 CSS 像素宽，左为原稿，右为游戏。两边均为自动回收开启。手动页选中第 1、2、8 格中的三件游戏装备，设置页勾选入门、成长。[手动原稿](art-source/ui/recycle-reference-panels-20261201/manual-reference.png) · [设置原稿](art-source/ui/recycle-reference-panels-20261201/settings-reference.png) · [手动对照](../outputs/recycle-reference-panels-20261201/manual-comparison-390.png) · [设置对照](../outputs/recycle-reference-panels-20261201/automatic-comparison-390.png)

- 两页的纸纹、金边、标题字、分隔纹、盾牌、品阶牌和按钮直接取自各自原稿。手动页为三列两行品阶，设置页为两列三行，盾牌提示置于开关下方。320 宽仍完整显示一行保护文案。手动框内保留五列两行与滚动，设备尺寸核对游戏现有方形品阶框、装备贴图、强化数字及勾选。动态件数与钻石、金币收益读取游戏实际数据。原稿给出开启状态，关闭状态由原稿滑钮和轨道派生灰色贴片。[手动局部](../outputs/recycle-reference-panels-20261201/manual-detail-comparison-390.png) · [设置局部](../outputs/recycle-reference-panels-20261201/automatic-detail-comparison-390.png) · [关闭状态](../outputs/recycle-reference-panels-20261201/automatic-off-390.png)
- 首轮对照发现矩形裁片外缘露出细接缝。纸面与裁片增加 4 源像素重叠，实时件数字号按原稿字面略收紧，复拍确认接缝消失。字体、间距、颜色、纹理及文案均对照检查。实时数字与设备重采样仍有轻微字面差异，游戏装备和真实收益随存档变化。[首轮手动](../outputs/recycle-reference-panels-20261201/first-manual-comparison-390.png) · [首轮设置](../outputs/recycle-reference-panels-20261201/first-automatic-comparison-390.png) · [最终测量](../outputs/recycle-reference-panels-20261201/visual-comparison.json)
- 9400 发布 `fa996c2a953b414a`。Chrome 320、390、1280 实点逐件和品阶勾选、滚动、清空、回收到账、保存设置、取消返回、保护规则和刷新恢复。390 另实测自动回收野外掉落。Chrome 和 Edge 的三尺寸底栏回归均通过。内置浏览器打开超时，实拍来自 Chrome。类型检查、完整测试和标准 H5 构建通过，三个发布贴图解码 RGBA 与运行源图一致。[回收实点](../outputs/recycle-reference-panels-20261201/final-browser.log) · [底栏回归](../outputs/recycle-reference-panels-20261201/navigation.log) · [纹理校验](../outputs/recycle-reference-panels-20261201/asset-verification.json)

final result: passed

# 装备回收主体 · 设计稿与实拍

手动和自动设置沿用同一个底栏外框。用图 1 的 852 像素和图 2 的 885 像素宽度分别标定主体。390 宽实拍中选中两件装备，自动页开启并勾选入门和成长。将画面换算回原稿坐标后，手动页七处、设置页六处控件中心与裁片标定坐标逐项对齐。十二个同状态静态采样区域比较到显示分辨率，RGB 平均绝对差分别为 1.52 至 4.24（0–255）。纸纹以参考图空白区域重建。装备、货币图标和报价从游戏取值，自动页的库存清理预告放在保存按钮下方。[手动对照](../outputs/recycle-reference-body-20261201/manual-side-by-side.jpg) · [自动对照](../outputs/recycle-reference-body-20261201/settings-side-by-side.jpg) · [测量数据](../outputs/recycle-reference-body-20261201/alignment.json)

首轮检查发现装备图标偏大、强化数字偏低。最终按实拍校准，恢复五列两行显示，逐件选择以金色圆勾标记，批选后部分取消保留品阶半选。320、390、1280 宽度的独立 Chrome 实点回收、保存时清理库存、保护和刷新恢复通过，390 实测野外掉落与城镇入口。Chrome 和 Edge 均通过三尺寸底栏回归。内置浏览器复核了空背包和关闭自动开关的画面。H5 发布 `f8c5319c1c0a49f8`，类型检查、完整 npm test 和本轮六项资源校验通过。

final result: passed

# 小地图收起按钮 · 第 2 稿

右下外接棕色「收起」按钮沿用第 2 稿的单行奶白描边字样。按钮和展开小地图共用同一个九宫格边框，保留一致的铜色、暗外沿、圆角和阴影。按钮的上缘藏在小地图底框下。390 宽实拍和选稿按相同视口归一，对照时采用森林内已选目的地的展开状态，怪物和角色随实时战斗变化。[选稿](art-source/ui/minimap-collapse-20261201/selected-2.png) · [局部对照](../outputs/minimap-collapse-20261201/design-vs-game-detail.png) · [边框修订前后](../outputs/minimap-collapse-20261201/border-before-after.png)

现行 H5 `32197ac63d034806` 将按钮和点击区从上一版的位置一起向右移 2 个布局单位，390 宽下右侧留 4 CSS 像素。320、390、1280 宽实点验证按钮与点击区对齐，点按钮右侧留白保持展开。类型检查、完整项目测试及 H5 构建通过。[右移前后](../outputs/minimap-collapse-20261201/inset-4/right-shift-before-after.png) · [浏览器记录](../outputs/minimap-collapse-20261201/inset-4/browser.log)

320、390、1280 宽度均通过地图点击展开、空地与按钮下方保持展开、地图内选点、收起保留路线和再次展开恢复路线。地图边框和按钮边框经过运行时同一 SpriteFrame 校验。拖动与键盘移动、自动挂机、四个底栏页面、随机传送与回城通过。两次触摸模拟各记录一次 CDP 合成拖动取消提示，点按流程没有同类提示。测试使用桌面 Chrome 的触屏模拟和鼠标。[浏览器记录](../outputs/minimap-collapse-20261201/browser.log) · [320 宽实拍](../outputs/minimap-collapse-20261201/expanded-route-320.png)

本地 H5 `a5a758fdfa494bc7`、类型检查和完整项目测试通过。按钮牌面源图与发布 WebP 的可见 RGBA 一致，9400 HTTP 返回与发布文件字节一致。全量资源审计在现有 `auto-battle-active-rim.png` 来源缺失处停止。[本次资源校验](../outputs/minimap-collapse-20261201/asset-verification.json)

final result: passed

# BOSS 血量百分比

沿用选稿的左上角棕金面板。玩家首次对 BOSS 造成伤害时出现，百分比和红色血条随实际血量更新。BOSS 死亡、脱战或重新开局时收起。390 宽实拍的面板宽 152.75 CSS px，选稿约 197 CSS px。[选稿](../outputs/boss-hit-hp-designs-20261130/boss-hp-percent.png) · [收起小地图实拍](../outputs/boss-hit-hp-installed-20261130/compact-390.png)

小地图展开后优先绘制和接收点击。Chrome 下小地图外框和面板的最小横向净距为 320 宽 9.21、390 宽 10.96、1280 宽 14.22 CSS px。模拟空间不足时，血量面板让到小地图下方。实际点过展开、地图内选路线和点外收起，并验证普通怪命中、BOSS 的 MISS、玩家受击及 BOSS 死亡流程。[展开实拍 390](../outputs/boss-hit-hp-installed-20261130/expanded-390.png) · [展开实拍 320](../outputs/boss-hit-hp-installed-20261130/expanded-320.png) · [浏览器记录](../outputs/boss-hit-hp-installed-20261130/browser-results.json)

本地 H5 `e868f44b218f49e4` 通过标准构建和类型检查。完整 `npm test` 在 `scorchingCanyon` 刷怪点变动数量断言停止，49 对 50。

final result: passed

# 存档管理 · 每个 TapTap 账号一份云档

同一账号的设备共用一个云档 UUID。启动时进入本机角色，恢复卡只显示云端等级、VIP、金币、钻石和备份时间。「恢复到本机」明确标出操作方向。[恢复页实拍](../outputs/single-cloud-save-20261129/approved-qa/手动云端恢复-390.png)

接入 TapTap 云存档时，设置第三行仅显示「存档管理」、图标和箭头。普通网页只显示静音与礼包码。390 像素宽的 Chrome 预览中，两行和三行设置卡分别高约 301 和 384 像素；320 和 1280 宽度也已验证。曾登录账号的浏览器在缺少云存档接口时仍可继续原本机角色。已接入客户端临时断网时保留入口。[两行设置](../outputs/settings-cloud-entry-20261129/web-qa/无云存档设置-390.png) · [三行设置](../outputs/settings-cloud-entry-20261129/web-qa/设置入口-390.png)

在 320、390、1280 宽度的隔离 Chrome 环境检验单档跨设备读写、离线重开、取消和确认恢复、账号切换、损坏存档导出，另以两份旧档实测一次性选择并删除旧槽。覆盖确认期间更换账号或写入新版本会中止原决策。首次测试发现 Creator 对 Set 展开生成了错误的旧档标记，已改用 Array.from 并在上传前校验标记。修正后的三种宽度均通过。[旧档整理实拍](../outputs/single-cloud-save-20261129/approved-qa/旧云档一次性整理-390.png) · [浏览器回归](../outputs/single-cloud-save-20261129/approved-qa/browser-results.json)

标准 H5 版本 `f00a58931d2d4d46` 与 TapTap 上传包的 4,434 个 `assets/` 文件逐字节一致。二者分别完成浏览器回归，存档专项及类型检查通过。完整测试仍停在已有的沃玛教主单挑胜率断言。[正式 H5 验证](../outputs/single-cloud-save-20261129/published-qa/browser-results.json) · [TapTap 包模拟验证](../outputs/single-cloud-save-20261129/platform-qa/browser-results.json)

# 存档管理 · 驿站回执

用户选定的第 1 稿用于设置入口、备份回执、手动恢复对照和游戏内恢复反馈。按照随后确认的交互，进入游戏直接继续本机角色。云端领先或进度分叉时保留两份，玩家在「设置 → 存档管理 → 从云端恢复」内查看和确认。[设计原图](../outputs/save-ui-redesign-20261129/01-驿站回执.png) · [选稿与游戏实拍](../outputs/save-ui-implemented-20261129/选稿与游戏实拍.jpg)

- 390 × 844 的设置页按三行排列静音、礼包码和存档管理。成功回执使用带勾的金色卷轴，数据来自当前账号。普通 H5 显示本机角色等级、VIP 和余额。320 × 568 的短屏管理页压缩插画并加大按钮行间距；云端来源后缀分行，长备份列表可横向滑动。
- 使用隔离的 Chrome 存储及 TapTap 回调模拟器，在 320、390、1280 宽度测试。两端分别持有 54,341 和 54,329 金币时，刷新、断线重开和取消恢复后继续前者，确认恢复后使用后者。另查旧角色迁移、账号切换、保留副本、损坏原档的导出与手动修复。测试设备为桌面 Chrome。[浏览器记录](../outputs/save-ui-implemented-20261129/current-qa/browser-results.json)
- 手动恢复与覆盖确认只显示当前决策卡。关闭后回到原来的管理页。设置所用纹理在首次打开时加载，390 宽候选包首屏从 403,009,872 降至 402,473,888 字节，低于 384 MiB 预算。
- 标准 H5 当前版本 `5dc5a59885c74a18` 的游戏主程序与 TapTap H5 上传包逐字节一致。类型检查和存档专项测试通过，城镇首屏纹理为 402,456,112 字节。TapTap ZIP 解压后用模拟平台接口在 Chrome 实点验证。完整 `npm test` 仍停在已有的沃玛教主单挑战斗平衡断言，实际战胜 199 次。[H5 发布检查](reports/h5-download-budget/5dc5a59885c74a18/review-passed.json) · [上传包验证](../outputs/save-ui-implemented-20261129/platform-qa/browser-results.json) · [完整测试日志](../outputs/save-ui-implemented-20261129/npm-test-current.log)

# 武器词条数量 · 第一版青玉珠

以用户选定的 1672 × 941 设计图为准，在同一把天龙圣剑上对比 0、1、2、3 条暴击率词条。四种状态分别摄于 390 × 844、DPR 1 的游戏窗口。并排图保留选稿全图和四个游戏弹窗，下方把背包格的可见边框统一到约 110 px 比较底边金托。[选定设计](art-source/ui/weapon-affix-jade-20261129/selected-design.png) · [游戏实拍](../outputs/weapon-affix-jade-20261129/game-states-390.png) · [设计与游戏对照](../outputs/weapon-affix-jade-20261129/design-vs-game.png)

- 玉珠与三款金托均取自选稿像素。390 宽时三珠金托为 39.64 × 10.07 CSS px，详情标题单珠为 14.02 CSS px。320 宽时分别为 32.48 × 8.27 和 11.48 CSS px。三颗珠子均可分辨，右上强化等级与底边金托各自完整。零词条武器显示「无附加属性」，三条相同属性逐行显示。[320 宽实拍](../outputs/weapon-affix-jade-20261129/320-affix-3.png)
- 本地 H5 `37b6d943b55d4f2a` 在 Chrome 320、390、1280 三种宽度通过装备穿脱、强化前后、回收勾选和商店预览。普通玩家入口另用独立存档，将一把 +10 木剑从旧格式载入。原有的 +0–2 极品攻击对应一颗珠，刷新后数值、穿戴和数量一致。该实拍为 390 × 844 CSS px、DPR 2，输出 780 × 1688。[旧武器实拍](../outputs/weapon-affix-jade-20261129/public-legacy-390.png) · [普通入口验证记录](../outputs/weapon-affix-jade-20261129/public-verification.json)
- 类型检查、完整测试和标准 H5 发布通过。首次跨版本检查在后台旧标签页等待渲染超时，改为激活实际访问的标签页后，升级、旧页延迟加载、回滚及缓存复用断言全部通过。界面检查使用桌面 Chrome 的触摸模拟，未测实体手机。

final result: passed

# 左下生命球 · 第 3 款

用户选定左下角红色玻璃生命球。对照使用同一森林路口与同一组血量 12 / 18。设计原图为 853 × 1844，实拍为 390 × 844 CSS px、DPR 2，输出 780 × 1688。并排图把两者按各自完整视口归一至 390 × 844，上方放大同一区域。[选中原稿](../outputs/player-hp-designs-20261129/03-life-orb.png) · [游戏实拍](../outputs/player-life-orb-20261129/preview-390.png) · [并排对照](../outputs/player-life-orb-20261129/design-vs-game.png)

- **位置与美术。** 390 宽的球座为 44.35 × 42.52 CSS px，数字牌为 48.01 × 16.46 CSS px，左缘距画面 11.43 CSS px，底缘距导航 5.03 CSS px。金铜爪、玻璃高光、暗红空腔和棕色数字牌取自选中原稿。实拍中液面落在玻璃内部，发布纹理与透明源图逐像素一致。
- **数字。** 使用单行粗体 Arial 和奶白字色。390 宽实拍「12 / 18」的亮色字面约 33.5 × 8.0 CSS px，原稿约 29.7 × 7.3 CSS px，实装略大，方便小屏阅读。底牌按总血量位数预留空间，受伤时位置稳定。320 宽已完整显示「2147483646 / 2147483647」。[长数值实拍](../outputs/player-life-orb-20261129/long-320.png)
- **状态与操作。** 9400 普通入口在 320、390、1280 宽度通过。三种宽度均可从球上拖动人物，打开角色页、关闭及回城正常。390 宽实测羊击中人物后 19 / 19 → 18 / 19，升级后 23 / 24，回城回血 6 / 18 → 7 / 18，野外倒下 0 / 18、原地复活 18 / 18。游戏按原规则回读等级和上限。三次浏览器验收均无错误或警告。[受击实拍](../outputs/player-life-orb-20261129/combat-hit-390.png) · [测量与状态记录](../outputs/player-life-orb-20261129/verification.json)
- **取景与复核。** 12 / 18 对照样例在隔离会话中固定战斗时钟，界面与头顶血条正常绘制。早期取景暂停了整场游戏，场景操作按钮会隐藏，已改为只固定数值推演并重新取景。首次在发布前请求 9400 被重定向到旧版本，随后分别核对候选与正式入口。标准 H5 构建、类型检查与完整 npm 测试通过。发布版本为 `ff4bf33001d043c0`。

final result: passed

# 顶栏等级与 VIP 设计验收

- 视觉基准为用户选中的第二张图 `art-source/ui/top-hud-level-vip-20261119/selected-2.png`，源图 2170 × 725。独立 Chrome 390 × 844、DPR 1 的 Cocos 成品见 `../outputs/top-hud-level-vip-20261119/after-390.png`。两图裁取顶栏后按 390 CSS px 对齐，局部再放大两倍，并列图见 `../outputs/top-hud-level-vip-20261119/selected-vs-live-390.png`。9400 普通入口另拍 390 × 844、DPR 2，缩略图为同目录的 `preview-390.png`。
- 两边使用 Lv.18、VIP 3、369 金币和 0 钻石。运行画面显示实际地图，经验比率沿用项目的一位小数显示。同一实际存档在发布前后均显示 30.6%。
- 字体与文案核对通过。等级前缀较小并轻斜，数字用米白粗体和深棕描边，蓝牌使用可实时变化的浅色 VIP 文字。字号在 320 宽时仍能容纳实测的 Lv.6470 和 VIP 10。
- 位置和间距核对通过。首次并排对照发现蓝牌偏左约 2 CSS px，实拍留在 `../outputs/top-hud-level-vip-20261119/first-comparison-390.png`。蓝牌右移 4 个设计单位并重新发布，390 宽最终左缘为 64.46 CSS px、尺寸为 40.08 × 14.06 CSS px，和金币栏在同一中心线上。与旧 H5 对照，经验条、金币栏、钻石栏的几何逐项相同。重绘的蓝色牌面和金边有轻微色差，属于 P3。源 PNG 和编译 WebP 解码后的 RGBA 完全一致，9400 返回文件与编译 WebP 字节一致。
- 独立 Chrome 320、390、1280 检查等级、VIP、金币与钻石的绑定和界面按压。实点会员 VIP 3 → 4，经验试验 Lv.1 → 2，野外击杀结算 Lv.1 → 2，三条路径都验证了刷新恢复。未开通会员显示 VIP 0。浏览器错误和警告为 0。桌面应用内浏览器打开超时，视觉证据由安装的 Chrome 取得。
- 首次几何测试把子文字纳入徽标包围盒并误报偏移。改用 Sprite 节点自身尺寸和锚点后，三尺寸实测通过。未发现影响使用的布局或视觉问题。

final result: passed

## 先前的装备页验收

- Reference: `E:/game/outputs/equipment-page-concepts-20261115/design-character-position.png`.
- Runtime: Cocos web build, navigation equipment page, 390 × 844 viewport override in the in-app browser.
- Checked: 2 × 4 worn slots, five inventory columns, no inventory surround, character showcase, category switching, worn weapon detail and return. Existing equipment frames and icons remain live assets. Typecheck, project tests and Creator build completed.
- Visual comparison: the layout follows the approved concept, but the generated empty showcase and the actual animated game character are not pixel-identical to the static generated mockup. The equipment frames and icons intentionally use the existing game assets as requested.
- Long-weapon verification remains incomplete: the isolated browser's existing equipment state replaced the test URL's requested weapon with the starter weapon. The full set of weapon and outfit combinations has not been checked in this build.
- Final result: blocked. Pixel-identical fidelity and long-weapon coverage have not been established.
# 全局消息提示框 · 栗棕通栏

视觉基准为用户贴回的第一版设计。附件与归档选稿解码后的 RGB 逐像素相同。游戏版本为 `8d8924b3eb27409d`。[选稿和 390 宽实拍并排](../outputs/global-message-toast-chestnut-20261125/reference-and-game.png)

- 单行通栏高 30 CSS 像素。390 宽实拍中，强化和金币不足的上下细边与稿件的可见位置及高度差均在 0.65 CSS 像素内。320、390、1280 三种宽度下横条均铺满画布，文字换行后保留上下纹边。
- 奶白正文采用游戏内粗体和深棕描边，强化等级为金色。两条消息各段文字的左上起点与稿件相差不超过 0.2 CSS 像素。实时字体的笔画边缘和稿件仍有细微抗锯齿差异。
- 从选稿提取横条、锤子与警告图标，运行时分别叠放。普通消息继续使用信封。三张美术的发布资源经 9400 下载并解码后，RGBA 逐像素与各自运行源图一致。由两条选稿共用一张底纹，警告图与参考局部有轻微色差。
- 首轮有损编码削弱了低对比织纹，两行消息中央也出现一道暗线。最终采用无损编码并调整切片。强化图两端未被文字遮挡处的每通道平均色差降至 0.063（0–255）；长文中央相邻行最大跳变在 320、390、1280 宽分别为 0、0、1。
- 隔离 Chrome 实点强化成功与金币不足，核对强化失败、长文、穿透点击、到时隐藏、常驻提示恢复及刷新存档。三个尺寸的浏览器错误和警告均为 0。类型检查、项目测试和标准 H5 发布通过。全量资源校验在既有怪物数据 `monster-pixels.json` 的母本哈希处停止，本次纹理和元数据均已单独校对。

final result: passed

### 全局提示的位置统一

版本 `51faa33ca49c4003` 按常规游戏视口计算提示上缘，并为首领倒计时留出至少 2 CSS 像素。390 × 844 实拍中，城镇强化和世界地图传送确认的横条均距屏顶 61.99 CSS 像素。地图标题在提示展示期间会被横条短暂覆盖。[城镇与世界地图实拍](../outputs/global-message-toast-position-20261125/town-and-map.png)

320 × 568 和 1280 × 900 的对应上缘分别为 51.15 和 79.87 CSS 像素。三种尺寸分别核对城镇、野外、地图加载与传送确认。逐帧检查同一条提示跨地图打开和关闭的过程，位置一致。类型检查、项目测试和标准 H5 发布通过。[位置测量](../outputs/global-message-toast-position-20261125/positions.json)

世界地图打开期间进行 390 → 1280 → 390 变窗，提示持续居中。按画布横纵两轴分别转换后，缩到 320 宽的城镇和世界地图内同一句存档提示均为单行，图标框与文字框的位置及尺寸一致。[变窗实测](../outputs/global-message-toast-position-20261125/resize/results.json)

## 随机卷轴

视觉基准为 1536 × 1024 的确认稿，实装以用户随后要求的三枚图标主体等高为准。确认稿中三块约 442 × 913 的画面与 780 × 1688 的 Chrome 实拍分别归一到 390 × 844 CSS 像素。三个状态为 3 张卷轴、零库存和选购 3 张。实拍使用独立存档及实际怪物、钱包和底栏。 [确认稿](../outputs/random-scroll-design-20261130/05-compact-scroll-20261201.png) · [全画面对照](../outputs/random-scroll-install-20261201/design-vs-game.jpg)

- **图标和文案。** 卷轴的可见纹理裁片、自动挂机圆章和回城传送门使用相同宽高。320、390、1280 宽时三者的高度分别为 27.946、34.112、44.258 CSS 像素。卷轴与回城共用中心线。库存角标贴右上角，现有奶白粗体和深棕描边分别显示「随机」「购买」。卷轴使用按确认稿重绘的青蓝束带透明图，发布 WebP 与源 PNG 解码后的 RGBA 一致。 [图标局部对照](../outputs/random-scroll-install-20261201/field-icons-comparison.png) · [发布纹理校对](../outputs/random-scroll-install-20261201/compiled-art.json)
- **弹窗和层级。** 390 宽卡片为 312 × 381.26 CSS 像素。标题、卷轴、数量步进、消耗栏、蓝色确定按钮和下方的红色关闭按钮依次排列。单价行已移除。三种宽度的步进和确认触控高度均达 44.5 CSS 像素，关闭按钮约 52 CSS 像素。首轮角标过于贴边，空库存卷轴全灰，按钮偏红和偏淡。依次内收角标、改暖色压暗、复用浅棕步进底和亮蓝画片，并加高卡片约 24 CSS 像素对齐确认稿的纵向节奏。最终项目公共金框角花、步进色和实时文字抗锯齿仍有细微差异。 [首轮弹窗](../outputs/random-scroll-install-20261201/first-pass/390-purchase.png) · [第二轮对照](../outputs/random-scroll-install-20261201/second-pass/purchase-comparison.png) · [最终弹窗对照](../outputs/random-scroll-install-20261201/purchase-comparison.png)
- **交互和存档。** 9400 H5 版本 `3962184137c74949` 的隔离 Chrome 320、390、1280 宽实点购买、加减数量、回城、退出弹窗、自动挂机切换及三次原地图传送。3 张扣 1,500 金币，存档刷新仍为 3 张，使用依次降至 0。余额 499 时得到提示和红色金额，金币及库存无变动。弹窗打开期间战斗暂停，三枚图标在遮罩后保留。所有浏览器测试均为零错误和零警告。7 张野外地图各连续抽验 100 次，均通过碰撞和存活怪物间距检查。 [浏览器记录](../outputs/random-scroll-install-20261201/browser-results.json) · [地图抽验](../outputs/random-scroll-install-20261201/field-audit.json)
- **项目检查。** 类型检查、卷轴专项测试和标准 H5 发布通过。全量 `npm test` 在蜈蚣洞经验收益断言停止，内存移除本轮卷轴代码后复现相同失败。手机宽度采用 Chrome 触摸模拟。 [项目测试日志](../outputs/random-scroll-install-20261201/npm-test.log)

final result: passed

### 随机卷轴右上角徽标

用户补充两张局部参考，原图分别为 83 × 83 和 80 × 87 像素。修改前的两个平面圆牌改为从参考图提取的透明贴图。库存牌保留深青渐变、旧金边和暗影，示例「3」的位置显示实时数字。零库存使用参考图的亮橙金色和粗白加号。边缘按各自轮廓去除草地底色。390 × 844 CSS 像素的实拍为 780 × 1688，局部和原图并列放大检查。不同的游戏场景和卷轴主体取自实时画面。 [角标前后对照](../outputs/random-scroll-badges-20261201/badge-comparison.png) · [素材记录](../outputs/random-scroll-badges-20261201/badge-art-receipt.json)

9400 版本 `af868842fec74d8f` 通过 320、390、1280 三种宽度的购买、使用和刷新回归。库存从 3 逐张减到 0 时切到亮金加号，12 张时底牌向左延长并显示完整数字。三枚操作图标主体仍共用同一宽高。发布纹理解码所得 RGBA 与运行 PNG 一致，浏览器错误和警告均为 0。类型检查和标准 H5 发布完成。全量测试仍在既有的蜈蚣洞经验收益断言停止。 [浏览器记录](../outputs/random-scroll-badges-20261201/browser-results.json) · [纹理校对](../outputs/random-scroll-badges-20261201/compiled-art.json)

final result: passed

