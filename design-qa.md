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

