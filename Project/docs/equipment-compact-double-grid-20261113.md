# 装备弹窗：两侧各 2×2

用户选定三版探索中的第一张，并指定：左侧上排为武器、衣服，左侧下排为项链、魔血石；右侧上排为左右手镯，右侧下排为左右戒指。此次直接修改现有 Project 游戏。

运行仅修改 `assets/scripts/PopupManager.ts`。八个穿戴格继续使用原有 124 设计单位大小、原图片、品质框和点击逻辑，行距仍为 132。列中心为 `[-400,-268,268,400]`，两行中心为 `[-78,-210]`。中间仍为独立实时 Spine 人物与一个脚下阴影，位置由 `[-14,-430]` 上移至 `[-14,-240]`，显示倍率仍为 0.58。背景继续使用共享弹窗浅陶棕 `#E2C2AC`，没有城门、庭院或新背景。

穿戴格区域从 520 高缩为 256，高度减少约 50.8%。分类栏由 -584 上移至 -330，列表顶部由 -632 上移至 -378，列表底端保持原位，视口高度由 152 增至 406（约 2.67 倍）。分类、列表单元格、滚动模型、详情、双手穿戴规则、魔血石升级、弹窗大小和独立底栏继续使用既有实现。

未新增或删除运行资源。以本次开始时的 5421 个 assets 文件为基线，只有上述脚本改变，其余 5420 个文件字节保持，包括全部 PNG、JSON 和 meta。所有 70 份已编译项目 TS 的完整源码映射均与当前源文件一致。

验证包括类型检查、完整 `npm test`、Creator 正常退出 36 和 `finish-build`；四尺寸 320×568、390×844、850×1280、1207×2147 的独立无界面 Chrome，覆盖五入口、八个格子的实际点击、五分类、详情返回、魔血石升级入口、关闭重开、重载及全部 localStorage 保持。另以独立测试档填满八格，在 390、320 和原生宽度检查各位置详情；8 衣服×18 武器×3 个待机时点共 432 个状态验证实时绑定、原倍率、GPU 武器绘制和中央区域边界，未挤占装备格。实际原生 GPU 背景采样为 `[226,194,172]`，只保留一个脚下阴影。页面 error/warn 均为 0。

首轮内侧间距不足以容纳最长武器的保守透明边界；已把内侧列从 ±250 调至 ±268，外侧列由 ±388 调至 ±400，保持格子和人物大小。首轮记录保存在 `reports/equipment-compact-double-grid-20261113/qa-history/initial-spacing`；最终四尺寸和全部 432 个状态重新通过。

本轮只生成一次调整后的视觉参考，并未把生图人物、图标或整张界面作为运行素材接入。原始选定图、修订顺序图、提示词、before、当前脚本 master 和 registration 留在 `art-source/ui/equipment-compact-double-grid-20261113`。`equipment-preview-active.json` 指向本次登记并保留上一版来源；旧 plain 核对入口转发当前检查，旧归档保持。

实际效果见 `reports/equipment-compact-double-grid-20261113/equipment-panel.png`（默认独立测试档）、`equipment-filled-panel.png`（八格测试档）、`before-after.png` 和 `reference-comparison.png`。视觉 QA 见项目根目录 `design-qa.md`。

复核命令：

```text
python -X utf8 tools/equipment-compact-layout.py verify
node tools/equipment-compact-layout-test.cjs
node tools/equipment-compact-preview-test.cjs
```

未操作用户正式浏览器或正式存档，未测试实体手机。Creator 原有两条构建配置提示保留在日志中；未宣称它们已修复。人物待机和文字渲染可能造成不同时间截图的局部像素差异，不把其他页的跨时刻截图声称为逐像素相同。
