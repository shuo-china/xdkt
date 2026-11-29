# 装备弹窗紧凑布局视觉 QA

final result: passed

日期：2026-11-13。范围：现有 Project 游戏装备页的两侧 2×2 穿戴布局。用户在选定第一张方案后指定了八格顺序；保留既有运行素材、人物倍率、统一背景、分类列表和独立底栏的行为。

## 视觉真值与实拍

- 原选定图：E:/game/Project/art-source/ui/equipment-compact-double-grid-20261113/selected-layout.png。
- 按用户指定顺序更新的视觉真值：E:/game/Project/art-source/ui/equipment-compact-double-grid-20261113/approved-slot-order.png，1966×800。
- 实际 GPU 组件：E:/game/Project/reports/equipment-compact-double-grid-20261113/showcase/1207x2147-preview.png，1207×372。
- 同一比较输入：E:/game/Project/reports/equipment-compact-double-grid-20261113/reference-comparison.png，视觉真值与实拍都按 800px 宽等比呈现，保留各自高度、未拉伸。参考为纯布局示意，游戏继续使用既有装备素材及实时 Spine，因此未把生图的框纹、空戒指示意或重绘人物视作必须替换的运行资产。
- 完整装备页前后对照：E:/game/Project/reports/equipment-compact-double-grid-20261113/before-after.png；同为 390×844 视口、deviceScaleFactor 1、默认测试档的装备页。原生同宽完整组件比较足以读清八格、装备图标与人物，无需额外微距裁切。
- 最终八格填满的完整弹窗：E:/game/Project/reports/equipment-compact-double-grid-20261113/equipment-filled-panel.png。该图来自隔离的测试档，不改变用户角色的装备。

## 最终结果

无待修复的 P0/P1/P2。左上依次为武器、衣服，左下依次为项链、魔血石；右上为左右手镯，右下为左右戒指。人物独立显示于中央，脚下恰有一个阴影。压紧外部留白、保留原格子和人物大小是本次游戏实现的有意选择；参考中的模拟装备没有覆盖实际装备外观。

五项必查表面：

- 字体：没有新增文字或替换字体。五分类和底栏标签保持原实现，四尺寸均清晰、未截断。
- 间距：四排改为两排，穿戴区 520→256，124 大小与 132 行距保持；中央边界留给最长武器和翅膀。分类上移 254，列表 152→406，列表底部保持原位；四尺寸八格无重叠、越界或与分类栏相交。
- 颜色：实际原生 GPU 三点采样均为 #E2C2AC。共享铜杆、独立底栏与全部 PNG 字节保持。
- 图像：沿用真实 PNG 与实时 Spine；没有整图界面、静态人物或绘制占位替代。倍率 0.58 保持，144 组武器/衣服×三个待机时点共 432 次验证了 GPU 武器绘制、骨架一致性、独立预览与中央边界。
- 内容：八类位置按用户顺序映射稳定 slot；分别点击验证对应详情或空位分类，魔血石入口沿用既有升级面板。

## 比较与修正历史

首轮发现 [P2] 长武器保守可见边界侵入内侧装备格范围。首轮内侧列为 ±250，中央可用边界 ±188；144 组采样中的 32 组超出该边界。原始状态保存于 reports/equipment-compact-double-grid-20261113/qa-history/initial-spacing。

修正：内侧列移到 ±268，外侧列移到 ±400，中央边界变为 ±206，格子大小和人物倍率不改。最终重新捕获四尺寸截图，并将待机采样扩展为每组 0.05/0.5/0.95 三个时点。432 个状态全部通过；武器最右保守边界约 200.245，背饰最左约 -199.422，均在中央范围内。最终 source→implementation 同图比较见 reference-comparison.png；完整前后页面见 before-after.png。

## 功能与构建证据

- npm run typecheck、完整 npm test、Creator 退出 36 和 finish-build 通过；构建保留两条已有配置提示。
- 独立无界面 Chrome：320×568、390×844、850×1280、1207×2147，deviceScaleFactor 1；五入口、八位置真实鼠标/模拟触摸点击、五分类、详情返回、魔血石入口、关闭重开、刷新和全部 localStorage 保持通过。
- 八格测试档：390×844、320×568、1207×2147 的八个位置详情均正确；页面 console error/warn 和请求错误均为 0。
- 源与编译核对：仅 PopupManager.ts 一项运行改，5420 项其他 assets 保持；70 份完整 TS 映射一致。
- 报告：reports/equipment-compact-double-grid-20261113/after/results.json、showcase/results.json、showcase/appearances.json、scope.json、compiled.json、layout-metrics.json、background-pixels.json。

## 实施检查与限制

布局、绑定、构建、四尺寸交互与视觉比较均已完成。旧 plain 核对工具转发当前修订，旧 before 和报告保留。没有剩余阻断项；未测试实体手机/原生触摸，未操作用户正式浏览器或存档。其他页跨时刻截图会有待机和字体采样差异，不宣称它们逐像素一致。
