# 城镇水岸和土路边缘修正

已更新 Project 的盟重土城，当前修订为 `town-native-terrain-edges-20261112`。入口：<http://127.0.0.1:9400/?map=mengzhong&rev=town-native-terrain-edges-20261112>。

上一版把原版 `Tile_Water_1` 里的短浪线随水岸采样，扩展成了环绕水面的连续浅色轮廓。本次采用原贴片的沙岸、浅水过渡带，与 `Tile_Water_5` 的平静水面组合，避开浪线采样区，并延伸半透明边缘的岸色以消除黑色杂边。河流外形和 alpha 完全保持，水面碰撞没有改变。

原版 `Tile_Road_12–17` 自带小缺口和不齐的边缘；`Tile_Road_18` 有较宽的圆头轮廓。此次从它们的 alpha 测量路肩和转角，替换原来几何直切的路缘。十字主路保持，路肩有小幅弯曲和宽窄变化；路口四块草地采用较宽的原版圆角。土色和纹理由原 PNG 提供，没有添加路边石或支路。

用户最新 JSON 中八个主体、178 个场景摆放、25 棵树、城墙和所有服务入口保持原值。只修改 8 张既有地面 PNG 和地图 JSON，共 9 个运行文件；0 新增、0 删除、原 meta/UUID 保持。另观察到 8 份共享界面 TS 的同期改动，保留精确 SHA 和源码快照，未回退或改写；其中底栏代码在补查期间仍有更新，当前 SHA 单独记录，未把其完整功能计入本次认证。其余 Project 5253 项资产和 Demo 17910 项资产字节保持。TS、NPC 目录、经济配置、装备和怪物没有由此次修改。

## 交付

输出目录 `E:/game/outputs/town-native-terrain-edges-20261112`：

- `terrain-before-after.jpg`：同视角修改前后对比。
- `town-3072.png`：3072 方形无字图。
- `town-final.png`：6144 方形源合成图。
- `references/native-tiles.jpg`：检查过的原版道路、水面素材。
- `source-assets.json`、`design-record.json`、`repair_terrain.py`：来源、方法和可复核制作记录。
- `qa/playable/preview.html`：单文件可行走预览。

源、原图、before、修改后运行快照和登记在 `Project/art-source/maps/town-native-terrain-edges-20261112`。地图 active 保留完整 previousSource，前一版档案没有覆盖。本次使用现有原版 PNG 编辑组合，生图 0 次、外部 API 0 次。

## 验证

- 水面 alpha 逐像素相同；旧采样浪线的亮蓝像素 3507 → 0。定义为 alpha>200、B>183、R<140、G>129，数值用于确认这条采样浪线，未泛指所有浅色。路面/水面修正范围外草地差异为 0。
- Creator 构建与 finish-build 成功。84 张城镇运行 PNG、地图 JSON 和 6 份完整 TS 编译内容匹配源文件；主 9400 服务实际返回的 84 张 PNG SHA 匹配。
- 原生碰撞数据完全不变，6425 个可站立格连通；9 条实际移动路线共 716 tick，36 个地面基座阻挡，安全城无怪物和伤害。
- 独立无界面 Chrome 在 1280×900、390×844、320×568 下，键盘行走、四个功能入口物理点击、传送地图、遮挡排序、关闭重载、暂停恢复和存储保持通过；野外回城加载本次修订。同期界面改动后的最新构建已重新检查这三组城镇路径，未把先前构建结果当作最终结果；不据此认证其他共享界面的完整功能。页面错误、警告为 0。没有操作或刷新用户正式浏览器。
- 最终 bundle 和导航报告通过，5 个目标全部可达、thin gaps 为 0。独立预览每条路线 `ok: true`，Y 排序像素检查通过；预览沿用上一版保守碰撞适配，不改变原生地图。
- 重复安装和旧版地图/NPC/回城工具的覆盖操作均拒绝执行，旧核对入口跟随当前验证。

没有 TS 运行逻辑变化，本轮没有重复完整 TS 单元测试。未测实体手机和原生触摸设备，也没有重测完整经济。Creator 保留两条既有配置提示，见报告的 `final-build-stderr.log`：

```text
web-desktop 插件构建配置无版本号，将跳过数据迁移
构建参数 mainBundleCompressionType (merge_dep) 校验失败,  compression type(undefined) is invalid for this platform!, 将会使用默认值 "merge_dep"
```

早期未采用的水岸斜向采样、较小转角稿保留在输出 qa 的 first 图片中；它们没有安装到游戏。最终检查无 QA WARN/FAIL。

复核命令：

```powershell
python tools/town-terrain-edges.py verify
python tools/town-terrain-edges.py compiled
node tools/town-terrain-nav.cjs
node tools/town-terrain-browser.cjs
```
