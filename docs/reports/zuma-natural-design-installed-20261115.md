# 祖玛自然布局接入

已安装 `zuma-natural-design-installed-20261115`，legacy `womaTemple` / `data/maps/woma-temple` / 祖玛寺庙，批准稿 `zuma-square-natural-layout-concept-20261115`。保留正方形256²，三条长平行岩带改为不等长断续岩群，石岸/泥岸/芦苇交替，双守卫和祭坛错位，残墙不围几何院落，西南小遗迹北侧开阔。另一沃玛womaForestTemple及其他地图未由本任务修改。

1634独立摆放/52树，1024个512地面块共享105纹理；26类物件复用既有原PNG/稳定路径/metaUUID，个体尺寸按当前native-size-table，64源px/世界、16384²坐标、显示.769230769及每世界49.23076923076923像素保持。概念只供水形语义与区域摆放，0概念RGB安装，绘画与原生贴片细节有差别。本轮0生图/API/CLI，0运行TS改。

自身仅1既有运行地图JSON改、105PNG+105meta+目录meta共211增，0删/旧PNG自身改。基线4432旧PNG中有8城镇地面PNG被同期其他工作更新，另外4424保持；这8张和城镇JSON变化全部保留，本任务不回退或认证其完整流程。原hero/所有怪物出生坐标、经济身份、4配置1批准显示、战斗存档规则、目录保持。

## 验证与宽通路

- 4条主要行进线净宽>=6世界单位（约5.56个角色碰撞身体直径）。实际Battle.canOccupy(radius=3)沿线每<=.25采样2638点，再用真实.54角色move走6194tick/650.370距离，全部通过。通道线不画在运行地面，overlay仅诊断。
- 原生.54身体860883站位全连通，24路14745实际tick/1548.225距离；水/岛/外框/底脚生效。标准bundle/nav最终pass/0孤立0薄缝，安装Chrome便携24/24 actual walker通过。
- typecheck/完整npm/Creator3.8.8退出36+finish-build通过；131实际运行PNG/两完整地图与目录JSON/5相关完整TS主冻结一致，9400和9641各133HTTP SHA通过。
- 冻结E:\game\Project\reports\zuma-natural-design-installed-20261115\build-accepted-1，13872文件复制前/后/副本SHA一致。当次78完整当前TS、30完整当前JSON核对；较后同期TS差异=[]、JSON差异=['assets/resources/data/maps/mengzhong.json']。不把旧冻结包回写覆盖其他更新。
- 独立Chrome1280×900/390×844/320×568每尺寸1634摆放几何、24区、树前后排序、三处入口编译实走/键盘及CDP触控、暂停刷新全存储/回城重进通过，最终page/console error/warn0；截图等3帧。主9400独立普通390的加载、身份、刷新全存储另通过。
- 本任务不改人物显示。同期heroDisplayScale=base*1.1已在最初资源inventory及冻结/主编译DemoGame中，全部实景测试用的就是这一版本；单独before文件复制早于该修改，差异和SHA证据保留actor-concurrent-source-audit，未用旧人物代码回退，也未为地图补偿缩放。

## QA历史与限制

以下保留所有已发布非通过项原文id/value/threshold/files。神像测试点最初靠祭坛基座，中心可站而+.5探针碰基座；检查点移到实际通道中央，未动运行物件/碰撞来躲测试，随后完整原生/编译实走通过。标准采样细缝同步闭合，最终pass。默认Chromium缺失SKIPPED由安装Chrome24路补验。

```json
[
  {
    "id": "temple-referencepoint-clearance",
    "status": "fail",
    "value": "AssertionError [ERR_ASSERTION]: between-guardians entrance clearance",
    "threshold": "all 5 centre/+/-0.5 body probes valid",
    "files": [
      "tools/zuma-natural-design-test.cjs:41"
    ],
    "resolution": "Checkpoint was close to altar base. Moved to actual open-passage centre without moving any runtime prop or modifying collision. Final native/compiled walking checks will rerun."
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-natural-design-installed-20261115\\nav-initial\\nav-report.json"
    ],
    "id": "unreachable_walkable_area",
    "status": "warn",
    "value": {
      "pockets": 4,
      "cells": 5
    },
    "threshold": "reported",
    "resolution": "Diagnosed sub-body sampling slots closed in runtime and preview. Final standard nav pass, native positions all connected, broad travel bands verified."
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-natural-design-installed-20261115\\scene-preview-final\\preview-qa.json"
    ],
    "id": "browser-verify",
    "status": "skipped",
    "value": "chromium did not launch: browserType.launch: Executable doesn't exist at C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1194\\chrome-win\\headless_shell.exe",
    "threshold": null,
    "resolution": "Installed Chrome ran the final preview and actual route walker, 24/24 passed. See scene-preview-final/scene-snapshot-chrome.json."
  },
  {
    "id": "baseline-source-copy-order",
    "status": "fail",
    "value": "AssertionError: all five full runtime TS equal copied before files",
    "threshold": "all five copied files byte-identical",
    "files": [
      "E:\\game\\Project\\art-source\\maps\\zuma-natural-design-installed-20261115\\before\\assets\\scripts\\DemoGame.ts",
      "E:\\game\\Project\\reports\\zuma-natural-design-installed-20261115\\actor-concurrent-source-audit.json"
    ],
    "resolution": "Concurrent hero 1.1 display change landed between the individual before copy and full asset inventory. Current DemoGame equals the baseline inventory and is an exact complete match in the accepted build; all actual map browser tests already used it. Retain both copies and the source change; do not restore old actor code."
  }
]
```

Creator既有提示保留：

```
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
```

未操作正式浏览器/真实存档，未测实体手机或原生触摸；仅独立Chrome模拟手机视口/CDP触摸。水火静态。便携预览为1/4坐标审阅副本，人物标记非游戏角色；实际Cocos人物/遮挡以浏览器实景为准。

## 查看与复核

gpu-full-map.png是实际GPU全图；390-great-statue-front.png是神像实景；primary-390-normal.png是主地址独立普通模式；wide-passages-overlay.png是宽通道诊断。

`python -X utf8 tools/zuma-natural-design-install.py verify/compiled/http_verify/scope` 每次一个动作；`node tools/zuma-natural-design-test.cjs`，`node tools/zuma-natural-wide-passages.cjs`。冻结构建由ZUMA_BUILD_ROOT与ZUMA_QA_URL选择。

源：E:\game\Project\art-source\maps\zuma-natural-design-installed-20261115

报告：E:\game\Project\reports\zuma-natural-design-installed-20261115

输出：E:\game\outputs\zuma-natural-design-installed-20261115
