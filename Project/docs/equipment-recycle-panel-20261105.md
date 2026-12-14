# 装备回收界面

本版按用户选定的第 1 张设计图接入 Project。用户随后明确选择“先接界面，回收规则后续再配”。

- 入口：底部装备 → 展示区上方“装备回收”。
- 橙棕边框、米色内页、四列装备格、深棕双币收益区、蓝色回收按钮沿用批准稿。
- 使用项目真实装备 PNG 和现有六档品级：入门、成长、进阶、名器、王者、天龙。未增加普通/优秀/精良等另一套数据品级。
- 支持多品级批选、半选、逐件勾选/取消、清空、原生滚动与拖动取消点击。品级选择覆盖屏外装备。
- 当前佩戴装备和固定魔血石不进入候选列表。当前列表仍来自既有装备目录，并非新建的可消耗背包库存。
- 元宝、金币收益均显示“待配置”。未选装备时提示“请先勾选装备”，有选择时点击回收提示“回收功能暂未开放”。不写装备、货币、等级或存档。
- 右上关闭、Esc、遮罩逐层返回；回到装备页仍暂停，关闭根页后恢复原暂停状态。重新打开清空临时选择与滚动位置。

批准稿：`art-source/ui/equipment-recycle-panel-20261105/approved-design.png`。
权威来源：`art-source/ui/equipment-recycle-active.json`。
生成底图与控件图集、完整提示词、原生成记录：`art-source/ui/equipment-recycle-panel-20261105/generated/`。
本次内置 image_gen 2 次，单独付费 API 0 次；原始 RGBA 字节直接接入，控件通过 SpriteFrame rect 读取，没有重绘或改 alpha。

回收资源只在首次点入口时加载，失败可重新点击重试，不增加其他弹窗的全局资源加载依赖。

## 验证

- Creator 返回 36，finish-build 与 TypeScript 检查通过。
- `node tools/equipment-recycle-test.cjs` 通过：六档全选/半选/单选、穿戴排除、魔血石排除、去重、清空、移除不再有效的选择、空状态、不写存档/目录。
- `npm test` 完整现有逻辑套件通过。
- 两张运行 PNG 与原生成文件、编译 PNG 的 SHA256 一致；PopupManager 与三份新增 TypeScript 在主构建的 source map 中与当前源文件一致。
- IAB 主 9400 原生点击入口通过；390×844、320×568 重载、默认 651×622 通过。批选、单选取消、半选、清空、拖动取消点击、滚动末尾、屏外批选、空选择提示、未开放提示、关闭/Esc/遮罩、暂停、刷新重开通过。
- 回收操作前后全部 `project.*` 存档、当前穿戴、生命值与 HUD 双币保持一致。最终清空临时选择、恢复视口并保留回收页打开。
- 首次火龙地图载入出现资源 404；相同 URL 随后返回 200，稳定构建重载后完成上述检查。保留在 `iab-validation.json` 的历史日志中，未将首次失败计为通过。
- 最终重载验证的 console error/warn 为 0。
- 全局 `verify-resources.py` 仍在同期 `assets/resources/art/equipment-detail-faithful/information.png` 的来源登记处失败；没有覆盖该同期工作，也不宣称全局资源验证通过。
- 未运行独立 Chrome/Edge 全套，未测试实体手机或触摸注入。

设计对照、实机图与验证记录：`reports/equipment-recycle-panel-20261105/`。
复验工具：`python -X utf8 tools/equipment-recycle.py verify|compiled|scope`；`prepare` 仅首次使用。

后续配置回收时，需要明确真实库存实例/数量与各品级或装备的回收价格，再接入原子扣除和货币发放。禁止把批准稿的 120 元宝、12,500 金币或 7 件示例直接写成正式规则。

最终 scope 发现另 5 个同期 Project 文件变更（详情、魔血石、技能）和 1 张会员 PNG 新增，以及 Demo 两个盟重文件变更，均保留并单列在 concurrent-final。完整 npm 和全页浏览器验证发生在末期新增同期变更之前；最终再次核对本轮两 PNG 与四 TS 编译内容一致，不宣称同期文件最新内容已全量回归。
