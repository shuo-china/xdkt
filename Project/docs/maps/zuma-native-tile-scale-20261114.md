# 祖玛寺庙原生贴片比例修正

已在游戏中安装 `zuma-native-tile-scale-20261114`。保留256×256世界范围；逐件采用现有地图的原生尺寸摆放，未缩放人物或镜头。历史资源ID `womaTemple` 对应祖玛寺庙；另一地图 `womaForestTemple`（沃玛寺庙）未修改。

## 实际改动

- 普通松树宽约2.43–2.77、高2.26–3.42世界单位；参照原生森林树宽2.625/2.765625、高3.96875。常见原生小石块宽1/1.453，组合石块不超过2.41。边界苔石不超过2×2.844。
- 最大石像高8.134（参照现有沙漠大型地标），两侧石像高4.849；祭坛宽4.5，立柱高2.5–2.641。所有贴片等比缩放。
- 东北石像/祭坛按人物尺度重新排布，最大石像直接落地，标记柱在后方，祭坛与两守卫留可行走空地。保留三个池塘、西南清空区和湖边树林开口。
- 2712个独立摆放、2537个基座碰撞；1024个512像素地面块各覆盖8×8世界单位，重复引用464张纹理。运行采用64源像素/世界单位（16384²坐标），并非把一张概念图放大铺满地图。
- 25类素材复用现有原PNG（含原生森林小石块），缺少的1种灰色苔石通过 OpenAI API / gpt-image-2 生成，原图、提示词、收据、抠底处理在 `E:\game\Project\art-source\maps\zuma-native-tile-scale-20261114/generated` 与 `prompts`。本轮API调用1次，estimateUsd=0.053；无额外内置生图或备用CLI。
- 仅1个既有运行地图JSON修改；新增465PNG+对应465meta+目录meta共931文件。无运行TS修改或删除；其余7761既有资源文件和3526既有PNG字节保持，目录、其他地图、怪物出生/经济来源、角色/相机代码、真实存档均未修改。

## 验证

- typecheck、完整npm、Cocos Creator 3.8.8（构建脚本要求退出36）与finish-build通过。
- 490实际运行PNG、地图/目录完整JSON、5完整TS在主构建与冻结构建一致；9400与9562分别492项HTTP SHA一致。
- 实际Battle半径0.54，842923个可站位全连通，19条路线实际走11895tick、1248.975世界距离；原始出生/怪物属性与经济标识保持。
- 标准map_bundle校验与最终导航无警告；独立Chrome实际1280×900、390×844、320×568检查全部2712摆放尺寸、19区域、树前后遮挡、三处入口、键盘/模拟触摸移动、暂停/重载全存储和城镇往返通过，error/warn均0。
- 9400独立普通模式复核通过；原始人物查询、镜头、出生点一致的修改前后截图为 `before-after-native-scale.png`。实际每世界单位显示比例前后同为49.23076923076923。
- 便携预览为1/4坐标导出，地面审阅副本4096²，不作为运行贴片；installed Chrome执行19/19路线通过。实际Cocos深度与人物验证以browser-validation.json为准。

## 历史QA与限制

以下为已发布QA的原始非通过项，原文件保留。导航细缝已在运行与预览同步封闭，最终nav-recheck-1为pass；未重命名覆盖旧记录。

```json
[
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-native-tile-scale-20261114\\nav-check\\nav-report.json"
    ],
    "id": "unreachable_walkable_area",
    "status": "warn",
    "value": {
      "pockets": 4,
      "cells": 4
    },
    "threshold": "reported"
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-native-tile-scale-20261114\\nav-check-final\\nav-report.json"
    ],
    "id": "unreachable_walkable_area",
    "status": "warn",
    "value": {
      "pockets": 1,
      "cells": 1
    },
    "threshold": "reported"
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-native-tile-scale-20261114\\scene-preview\\preview-qa.json"
    ],
    "id": "browser-verify",
    "status": "skipped",
    "value": "chromium did not launch: browserType.launch: Executable doesn't exist at C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1194\\chrome-win\\headless_shell.exe",
    "threshold": null,
    "resolution": "Installed Chrome explicitly ran the final preview and traverseAll(); 19/19 route checks passed. See scene-preview-final/scene-snapshot-chrome.json and browser-validation.json."
  },
  {
    "files": [
      "E:\\game\\Project\\reports\\zuma-native-tile-scale-20261114\\scene-preview-final\\preview-qa.json"
    ],
    "id": "browser-verify",
    "status": "skipped",
    "value": "chromium did not launch: browserType.launch: Executable doesn't exist at C:\\Users\\Administrator\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1194\\chrome-win\\headless_shell.exe",
    "threshold": null,
    "resolution": "Installed Chrome explicitly ran the final preview and traverseAll(); 19/19 route checks passed. See scene-preview-final/scene-snapshot-chrome.json and browser-validation.json."
  }
]
```

Creator保留既有配置提示（非本任务新增）：

```
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
```

未测试实体手机或原生触摸；只在独立headless Chrome模拟手机视口与CDP触摸。未操作用户正式浏览器/真实存档。before、原稿、提示词与旧版安装来源不可覆盖；旧安装器已转发当前只读检查并拒绝回退写入。

## 复核入口

`python -X utf8 tools/zuma-native-tile-scale.py verify`、`compiled`、`http_verify`、`scope`；`node tools/zuma-native-tile-scale-test.cjs`。冻结构建通过ZUMA_BUILD_ROOT选择，HTTP通过ZUMA_QA_URL选择。

源：E:\game\Project\art-source\maps\zuma-native-tile-scale-20261114

报告：E:\game\Project\reports\zuma-native-tile-scale-20261114

输出：E:\game\outputs\zuma-native-tile-scale-20261114
