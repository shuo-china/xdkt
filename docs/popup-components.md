# 游戏弹窗样式维护索引

底栏五个页面用浅色纸纹底板，贴在导航上方，点原入口收起。NPC 面板使用居中金边卡片和独立关闭键。按钮、货币行和装备图标由各页共用。

| 想改什么 | 从哪里改（相对 Project/assets/scripts） |
| --- | --- |
| 全局卡面和关闭素材、标题/按钮/余额颜色、图标与文字间距 | `PopupTheme.ts` 的 `POPUP_THEME`；原生地图选择框用同文件的 `MAP_DIALOG_STYLE` |
| 底栏纸纹、正文留白与贴底位置 | `PopupSkin.attachNavigationPaper` 使用原图 `popup-parchment-panel`。尺寸和留白见 `ReferencePopup.ts`、`CharacterPanelFaithful.ts`，底栏预留区域见 `PopupPresentation.ts` |
| 居中面板的边角、标题、留白、关闭键与触控区域 | `ModalTemplate.ts`，屏幕适配见 `PopupPresentation.ts` |
| 主操作、次操作、危险操作及灰态 | `PopupSkin.ts → popupAction`。依次使用 `primary`、`secondary`、`danger`；点击区域和按钮图面可分别设大小。纯禁用用 `disabled`，仍需点击说明原因用 `explain` |
| 消耗、售价、预计获得 | `ResourceSummary.ts` 的 `resourceHeading / resourceEntry / setResourceValue / centerResourceAmounts`。纵向排列时将整行交给 `centerResourceRow`，按标题胶囊底边与按钮图面（或可见提示行）上沿平分留白，不按按钮热区计算。传 `cost` 显示「所需/拥有」，不足用警示色；`price` 和 `reward` 只显示金额。零是 0，未知传 null，不写成 0 |
| 装备与强化分类标签 | `PopupSkin.categoryTab / selectTab`。选项、排序、选择及滚动状态仍由各页面维护 |
| 装备品阶框、图标、选中框、强化徽标 | `EquipmentViews.ts` 的 `EquipmentCell / bindEquipmentArt` 和 `PopupSkin.ts` 的 `equipmentLevelBadge`。背包支持材料数量，装备部分复用同一绑定；装备详情保留自己的大图卡 |

新增弹窗时，先选择入口布局，再放入业务内容；为操作传回调，为资源传报价和余额。不要把扣费、概率、存档或返回路径搬入样式组件。魔血石从 NPC 进入时关闭一次回游戏，从装备详情进入时关闭则回详情。阵亡页没有关闭键，也不允许用遮罩或 Escape 跳过选择。

验证：在 Project 下运行 `npm run typecheck`、`npm test`。发布 H5 后运行 `node tools/popup-components-browser.cjs`；默认检查本机 9400，使用独立 Chrome 上下文，不动玩家存档。可用 `POPUP_TEST_ORIGIN`、`POPUP_TEST_OUTPUT` 指定地址和截图目录。
