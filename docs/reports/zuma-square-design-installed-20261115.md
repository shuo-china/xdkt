# 祖玛正方形设计接入

已安装 `zuma-square-design-installed-20261115`，legacy资源ID `womaTemple` / `data/maps/woma-temple` / 祖玛寺庙。采用用户本聊天批准的 `zuma-square-lava-rhythm-concept-20261115`，保留原正方形四边与256²范围，三湖/三段交错低岩带/稀疏树簇/东北落地石像双守卫与前方蓝焰祭坛/后排柱/西南小遗迹，主场地与宽通路保持开阔。另一个 `womaForestTemple`（沃玛）未改。

运行由独立原生PNG贴片组成，64源px/世界，16384²坐标，1024个512地面块共享105纹理；1941独立摆放、81树。25种独立物件直接复用现有原PNG与稳定路径/meta UUID；本轮0生图/API/CLI，0概念RGB接入运行。概念只提供水形语义和区域/岩带位置。石像/守卫/祭坛/柱与树石保留上一版原生尺寸，主地标群间距在批准区域内校准，守卫另做横向竖屏可读间距修整；新轮廓和局部空间不冒称与1254²绘画逐像素相同。原人物/镜头及显示倍率保持，每世界单位49.23076923076923。

自身仅1既有运行地图JSON改，105PNG+105meta+目录meta共211运行新增，0运行TS改/删除/旧PNG改，4324基线PNG保持。同期其他变化见scope.json，全部保留，不回退或认证其完整流程。目录、原hero与所有怪物出生坐标/经济标识、4配置1批准显示、战斗数值与存档规则保持。

## 验证

- typecheck、完整npm、Creator3.8.8构建（脚本要求退出36）+finish-build通过。
- 130实际运行PNG/完整地图与目录JSON/5相关完整TS主与冻结匹配；9400与最终9633各132HTTP SHA通过。
- 最终接受 `E:\game\Project\reports\zuma-square-design-installed-20261115\build-final-1`，13551文件复制前/后/副本SHA一致；当次审核75全文当前TS、31完整当前JSON。较后同期差异如有：TS=['assets/scripts/EquipmentEnhancementAssets.ts', 'assets/scripts/EquipmentEnhancementPanel.ts', 'assets/scripts/ModalTemplate.ts']；JSON=[]。不将冻结副本回写覆盖主构建。
- 实际Battle半径.54，849756合法站位全连通，24路16514实际tick/1733.970距离；水/岛/外框/底脚碰撞保持，24目标都可达。标准bundle/nav最终pass/0孤立0薄缝。
- 安装Chrome便携24/24实际walker通过。独立Chrome1280×900、390×844、320×568逐一核对1941摆放几何、24区域、树前后遮挡、入口/键盘/CDP触控、暂停/刷新全存储、回城重进，最终page/console error/warn0。主9400独立普通390另核对加载、存储刷新与当前身份通过。

## QA历史和限制

所有已发布非通过项原文（id/value/threshold/files）保存在qa-history-notices.json。初次共享副本在并发构建期间改变，已中止该浏览器运行，不计通过；最终采用完整稳定SHA副本。初轮通行采样的单格WARN已同步关闭，最终pass。默认Chromium缺失SKIPPED由已安装Chrome实际24路补验。岩带厚度及守卫间距修整前结果独立归档，最终均重新验证。

```json
[
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\nav-initial\\nav-report.json"
    ],
    "id": "unreachable_walkable_area",
    "status": "warn",
    "value": {
      "pockets": 4,
      "cells": 4
    },
    "threshold": "reported",
    "resolution": "Closed the diagnosed sampling slots identically in runtime and preview. Final standard navigation pass; native body positions all connected."
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\nav-after-bands\\nav-report.json"
    ],
    "id": "unreachable_walkable_area",
    "status": "warn",
    "value": {
      "pockets": 5,
      "cells": 5
    },
    "threshold": "reported",
    "resolution": "Closed the diagnosed sampling slots identically in runtime and preview. Final standard navigation pass; native body positions all connected."
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\scene-preview-final\\preview-qa.json"
    ],
    "id": "browser-verify",
    "status": "skipped",
    "value": "chromium did not launch: browserType.launch: Executable doesn't exist at C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1194\\chrome-win\\headless_shell.exe",
    "threshold": null,
    "resolution": "Installed Chrome explicitly ran final standalone preview; 24/24 route walker checks pass in scene-preview-final-guardians/scene-snapshot-chrome.json."
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\scene-preview-final-guardians\\preview-qa.json"
    ],
    "id": "browser-verify",
    "status": "skipped",
    "value": "chromium did not launch: browserType.launch: Executable doesn't exist at C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1194\\chrome-win\\headless_shell.exe",
    "threshold": null,
    "resolution": "Installed Chrome explicitly ran final standalone preview; 24/24 route walker checks pass in scene-preview-final-guardians/scene-snapshot-chrome.json."
  },
  {
    "id": "shared-build-copy-rejected",
    "value": "AssertionError: Concurrent build changed during copy; do not use snapshot",
    "threshold": "before == source after == copied all-file SHA",
    "files": [
      "E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\validated-build"
    ],
    "resolution": "Interrupted the corresponding browser run and did not count it as passing. Final accepted snapshot E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\build-final-1 passed complete before/after/copied SHA."
  },
  {
    "id": "guardian-portrait-spacing-refinement",
    "value": "First complete desktop/mobile pass retained in qa-before-guardian-spacing; guardians subsequently moved horizontally without scaling.",
    "threshold": "Both guardians readable in the portrait court while altar approaches remain open",
    "files": [
      "E:\\game\\Project\\reports\\zuma-square-design-installed-20261115\\qa-before-guardian-spacing",
      "E:\\game\\Project\\art-source\\maps\\zuma-square-design-installed-20261115\\registration.json"
    ],
    "resolution": "Rebuilt, independently froze and reran native/standard/portable/browser/primary verification for final placement."
  }
]
```

Creator既有提示：

```
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
```

未测试实体手机或原生设备触摸；只在独立Chrome中模拟手机视口/CDP触摸。未操作用户正式浏览器/真实存档。水火静态。便携预览是1/4坐标审阅副本与调试人物标记，实际Cocos人物/排序以浏览器报告为准。

## 查看与复核

`gpu-full-map.png` 为实际Cocos GPU全图；`390-between-guardians.png` 为竖屏实际石像/祭坛；`primary-390-normal.png` 为正式地址独立普通模式。工具 `python -X utf8 tools/zuma-square-design-install.py verify/compiled/http_verify/scope`（每次一个动作）；`node tools/zuma-square-design-test.cjs`。冻结构建由ZUMA_BUILD_ROOT与ZUMA_QA_URL选择。

源：E:\game\Project\art-source\maps\zuma-square-design-installed-20261115

报告：E:\game\Project\reports\zuma-square-design-installed-20261115

输出：E:\game\outputs\zuma-square-design-installed-20261115
