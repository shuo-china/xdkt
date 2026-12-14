# BOSS 之家 · 2026-12-13

[本地游戏试玩](http://127.0.0.1:19427/?test=1&map=bossHome&view=scene)使用原有的测试入口，可用方向键或拖动移动，点击右上角小地图可见十个首领位置。服务停止时双击 Project/tools/preview-boss-home.cmd 即可重新启动。没有注册到正式世界地图。

## 原稿与布局

用户指定的图保存在 before/confirmed.png。它对应 boss-home-rounded-walls-20261130。原数据、缩略地图和启动脚本都在 before。美术依据和镜头约定见 plan.md。

沿用 168 × 112 世界单位、6720 × 4480 源平面、全部原地块矩形、场景缩放、33 个摆件的大小、脚点、翻转和遮挡排序，以及出生点和首领坐标。地图 JSON 仅更新 revision、sourceMapId、纹理路径和 SHA。五条墙线的 registrySha256 沿用原几何摘要。弯墙内沿用连续的宽度变化贴合原不可通行区域。眼前一侧的墙托、155 处原地饰、火把暖光和中心纹样都烘焙在地表里，不增加节点或碰撞。只对齐试玩目录中本图的背景色，宽屏侧边样式限于试玩构建。

## 美术来源

内置 ImageGen 绘制七张原稿，originals 目录中同名 JSON 保存实际请求及参考图。工具没有返回模型名称和费用，art-register.json 中相应项为 null。首次请求石板和砌块时连接失败，重试后成功。贴图合成还使用了工程原有的祖玛地表和接触阴影。所有文件摘要和图集切分范围见 art-register.json。

## 重建和验证

在 E:/game 下使用 PowerShell。离线工具需要 Node、Sharp、Python、NumPy、OpenCV 和 SciPy。Cocos Creator 3.8.8 使用独立临时工程，产物在 Project/build/boss-home-restyle-review。

```powershell
$src = 'Project/art-source/maps/boss-home-restyle-20261213'
$out = 'outputs/boss-home-restyle-20261213'
npm.cmd install --prefix "$src/tools" --no-audit --no-fund
python "$src/layout.py"
node "$src/tools/build.cjs"
node "$src/tools/install.cjs"
node "$src/tools/check.cjs"
& "$src/tools/preview-build.ps1"
```

在本机 19427 预览服务运行时，使用 node "$out/viewport.cjs" after 390 可复测，另支持 320 和 1280。三组完成后用 node "$out/verify.cjs" 核对。旧图截取自本地 12 月 10 日的独立构建，加载的地图版本及十个出生点均在对照记录中。

原生导航单独移除测试场中的怪物干扰，逐步移动，检验环廊、十个首领点和返回中心。浏览器实点展开、收起小地图，使用方向键和模拟触控拖动，确认刷新后仍载入本图。中心与实时画面保留正常运行的界面，其余定机位画面在隔离测试中暂停战斗以保持原始站位。离线行走器用于核对路径，战斗请使用 Cocos 试玩页。
