# 已接入的新城镇

`town-natural-approved-20261112` 已替换 Project 的 `mengzhong`（盟重土城）。普通野外“回城”仍使用这个稳定地图 ID，加载的是新城镇；默认出生地图和其他地图没有由本次改动重配。

入口：<http://127.0.0.1:9400/?map=mengzhong&rev=town-natural-approved-20261112>

## 布局与素材

严格采用用户最新导出的 `D:/Downloads/城镇布局-2026-11-12T10-05-21-631Z.json`，SHA256 为 `29337536f7ca476c4b9508f3b67b9e91950b577286c493c7e99d6cf33901da27`。八个主体的坐标、比例、朝向和隐藏状态原样保留；建筑与人物各自独立。用户隐藏的铁匠人物保持隐藏，强化入口放在现有铁匠铺上。

保留闭合四边城墙、四角塔楼、原有斜俯视角度和单一十字土路，传送石周围没有另换地砖。源画布为 6144 × 6144，世界范围 96 × 96，沿用人物当前显示尺度。3072 × 3072 的无字图、中文标注图位于 `E:/game/outputs/town-natural-approved-20261112`。

装饰全部来自 `E:/game/Top-Heroes-Original` 的现有 PNG：树木以不对称疏密树丛和少量独立树分布，石头、小草、灌木集中在树根和水边。东侧草地有一段弯曲溪塘，以原版水面和岸边贴片像素重组。25 棵树全部在城墙内。道路和 NPC 前方留空，没有新添支路。所有原始路径、SHA、裁切和组合记录见同名 `art-source/maps` 目录；本次生图 0 次、外部 API 0 次。

游戏加载独立地面块、墙体、建筑和装饰，未使用整幅设计图充当可行走地图。地面 36 块，独立场景素材 47 张，单张运行纹理最长 1024；只有地面采用半密度纹理。树冠按落脚点排序，树干、建筑基座、水面和城墙有碰撞。

## 功能和数据范围

四个现有功能入口分别为铁匠铺→装备强化、法师→魔血石升级、骑士→会员升级、商人→装备回收。中央传送石沿用世界地图入口。NPC 功能打开后暂停战斗，关闭后恢复。回收使用项目已有界面与规则，不新增回收定价；世界地图也没有新增传送消耗或目的地规则。

自身运行范围仅修改五个既有文件：地图 JSON、NPC JSON、`DemoGame.ts`、`PopupManager.ts`、`TownInteractionUi.ts`。新增 84 张 PNG 及其 meta，另有一份目录 meta，共 169 个文件；没有删除运行资源，既有 meta UUID 保持。Project 当前地图登记和 `resource-manifest.json` 保留历史来源。

同期观察到 40 个外部改动，包含弹窗 meta、沃玛地图以及 `accessories-outline-final-installed-20261112` 的装备图片和目录；本次没有回退、改写或认证这些工作，精确 SHA 见 `concurrent-observed.json`。其余 5056 项既有 Project 资产与任务前一致，Demo 的 17910 项资产一致。

## 实测结果

- `npm run typecheck` 与完整 `npm test` 通过。
- Creator 构建和 finish-build 成功；84 张原生 PNG、2 份 JSON、6 份完整 TS 编译内容匹配当前源文件。主 9400 服务实际返回的 84 张 PNG SHA 匹配。
- 原生 Battle 碰撞检查：6425 个可站立格全部连通，9 条实际移动路线共 716 个移动 tick；36 个建筑、树干和岩石落地点不可穿过。安全城运行 600000ms 无怪物、无伤害。
- 独立无界面 Chrome 检查 1280 × 900、390 × 844、320 × 568：实际键盘行走、四个服务物理点击、传送地图、暂停/恢复、树前树后排序、关闭重载、存储保持均通过，错误与警告均为 0。320 宽时铁匠铺上方气泡在地图 HUD 后，实测点击可见铁匠铺主体进入强化；其余服务使用气泡。未改动用户正式浏览器。
- 从野外点击回城后，地址和实际数据均为新版 `mengzhong`。
- map_bundle 最终验证通过；最终导航 5 个目标全部可达，无 thin gap 或孤立格。独立 HTML 预览的实际行走检查 `routes.ok: true`，每条路线 `ok: true`，Y 排序像素检查通过。预览采用技能原校验脚本，仅将缺失的内置 Chromium 替换为本机 Chrome 通道。

检查记录位于 `E:/game/Project/reports/town-natural-approved-20261112`。最终导航图、单文件可行走预览位于输出目录的 `qa/bundle-navigation-release`、`qa/playable-release`。预览适配器保守封闭了一处 21px 单格：该点在原生完整圆形碰撞中本来不可站立，但预览的九点圆周采样产生假阳性；游戏地图没有因此修改。

## 保留的提示与早期检查

Creator 保留两条既有配置提示，完整日志为 `final-build-stderr.log`：

```text
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
```

以下早期 QA 状态按原值保留，修正后的发布结果见上文；完整原记录为报告中的 `qa-history-statuses.json`。

| 文件（相对输出目录 qa） | id | status | value | threshold |
| --- | --- | --- | --- | --- |
| bundle-navigation/nav-report.json | unreachable_walkable_area | warn | `{"pockets":1,"cells":1}` | `"reported"` |
| bundle-navigation-final/nav-report.json | unreachable_walkable_area | warn | `{"pockets":1,"cells":1}` | `"reported"` |
| bundle-release-report.json | schema | fail | `{"errors":1,"warnings":0}` | `{"errors":0}` |
| bundle-report.json | schema | fail | `{"errors":4,"warnings":0}` | `{"errors":0}` |
| history/bundle-first-schema-report.json | schema | fail | `{"errors":4,"warnings":0}` | `{"errors":0}` |

其余早期 QA 记录保留在 qa-history：首次水岸台阶稿、树干栅格保守修正、浏览器测试等待镜头稳定、面板 snapshot 字段修正以及回城跳转期间测试等待的修正。没有把这些失败次数计为通过。

未测试实体手机或原生触摸设备，也未重配或完整实测经济消耗。此次可复核结果限于地图、既有功能入口、碰撞、桌面与小屏模拟窗口。

## 后续维护

权威指针：`Project/art-source/maps/mengzhong-active.json`，其 `previousSource` 保留旧城镇。源、素材、用户 JSON、编辑器依赖和运行快照均在同名 `art-source/maps` 目录。原始 before 不覆盖。

```powershell
python tools/town-natural-approved.py verify
python tools/town-natural-approved.py compiled
node tools/town-natural-nav.cjs
node tools/town-natural-browser.cjs
```

重复安装拒绝执行；旧 mengzhong-map、return-to-town、town-interactions 的安装/finish 入口已防止恢复旧城镇。旧回城和 NPC 核对入口跟随当前专用验证。后续不要用旧布局、旧环路、城门或外部树木覆盖本次布局，也不要重新显示用户隐藏的铁匠人物。
