# 游戏场景弹窗模板

按用户最后修正，弹窗采用一整面金黄色底色，没有棕色内底、内层边线或嵌套大底板。保留外圈圆角与柔和立体高光，底部为独立红色圆形关闭钮。素材由内置 imagegen 生成，共三次：初始面板、关闭钮、用户要求的整面黄色修订；未使用备用 CLI 或项目 AI API。

## 使用方式

- `game.openNavigationPage(page)`：底栏原样式。该次打开后产生的详情、替换、强化、回收、会员与物品详情都继承底栏来源。
- `game.openPopup(page)`：普通场景的黄色弹窗。
- `ui.openTownFunction(id, {origin:'npc'})`：NPC黄色弹窗，复用现有业务与经济模型。
- 新功能可加载 `ModalTemplateAssets`，创建 `new ModalTemplate(panel, assets, title, onClose)`，调用 `resize(width,height)`、`layout(hudWidth,hudHeight)`，将控件挂到 `content`。标题为运行时文字，关闭与返回由调用方提供。

布局由内容决定。模板按实际画布的横纵 CSS 比例完整收纳外框和关闭钮，关闭点击区至少44 CSS像素；长列表沿用原滚动组件。面板本体拦截输入。加载失败与重试也使用同一模板，异步载入期间关闭不会重新打开过期页面。

## 已接入

七个城镇服务NPC及其现有建筑别名入口、普通场景页面及其详情/替换/升级子层、地图选择菜单。共享面板通过可逆适配器切换外观；退出NPC后，从底栏重新打开会恢复原背景、位置、尺寸、文字颜色和描边。

本任务保留底栏五页与整条后续流程，也保留同期最新的独立世界地图。地图、怪物、排行榜告示牌、城镇主体与NPC图标/动画的同期改动单列记录，未用旧快照恢复。共享DemoGame中本任务仅修改两个NPC入口参数，其余尸王等同期代码差异见源目录 `preserved-concurrent/`。

## 资源与核验

- 运行素材：`assets/resources/art/scene-modal-template-topheroes-20261113/`。
- 共用组件：`assets/scripts/ModalTemplate.ts`；入口来源类型位于 `PopupPresentation.ts`。
- 权威登记：`art-source/ui/modal-template-active.json`；素材原稿、提示词、生成收据、代码快照与不可覆盖的before目录位于同名源目录。
- `python -X utf8 tools/scene-modal-template.py verify`：当前源码/资源身份、黄色底色采样及同期范围。
- `compiled` / `compiled primary` / `http_verify`：冻结构建与主构建完整15份TS源码映射、两PNG原字节及实际HTTP身份。
- `node tools/scene-modal-browser.cjs after`：四种尺寸的底栏原布局对照、七NPC模板、世界地图保留、关闭与全存储重载。
- `node tools/scene-modal-interactions.cjs`：独立Chrome中的真实NPC图标点击、五种实际经济操作、逐层返回、尺寸变化、异步取消和重试。

浏览器验证始终使用独立上下文和测试存档；未读取、操作用户正式浏览器或真实存档，未测试实体手机。最终验证结论及截图见同名reports目录。
