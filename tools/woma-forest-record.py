from pathlib import Path
import shutil,json
R=Path(__file__).resolve().parents[1];REV='zuma-individual-hd-tiles-20261113';Q=R/'reports'/REV
note='''Project 新沃玛寺庙当前为 `zuma-individual-hd-tiles-20261113`（制作历史ID，实际新图 `womaForestTemple` / `data/maps/woma-forest-temple` / 显示“沃玛寺庙”）：用户要求贴片逐个高清生成并尽量1:1复刻，发现同期祖玛已改成256²大雕像版后，用户明确“这个作为新的地图”，因此三遗迹双池森林另建144²新图，不覆盖祖玛旧ID womaTemple。内置image_gen24次均产出，16素材槽位选15母图（两成熟树槽共用圆树），0备用API/CLI；原稿/提示词/未用白晕小树与多版树留存。原1254²设计只提供布局/语义遮罩/水岸向量，运行RGB复用0；64源px/世界单位、9216²标定、81地面/810摆放/736遮挡节点，193新PNG含原生裁片与留件，最大源像素显示.76923地面/.55821物件，无放大低清源。墙段统一12参考px高，原生裁切/拼接长度，拒绝长墙大砖短墙小砖初版。整体位置对照保留，重绘树冠石材有差异，不声称像素完全相同；9216²整图仅审阅导出，运行仍独立贴片脚点遮挡。新图怪物留空，不复制祖玛首领/掉落/经济；世界图传送仍不在此任务开放，未来沃玛关联应使用womaForestTemple，不能用仍是祖玛的womaTemple。

本轮仅目录1既有运行JSON改、新图/193PNG及meta目录389增、0删/0自身运行TS或旧PNG改；同期12改196增留证保留，不回退或认证完整流程。祖玛运行地图与世界图JSON原SHA保持；两active同期收尾更新留证保留，最终仍指256²雕像祖玛；城镇、世界图、底栏与存档不动。typecheck/完整npm/Creator36+finish、主/独立193PNG两JSON与4完整地图TS、当前全部74TS/31JSON一致、两来源195 HTTP SHA通过。原生.54半径341273合法站位全部连通、17区7149tick/750.645距离、便携安装Chrome17路通过。标准4邻采样最终仍WARN id=unreachable_walkable_area,value={pockets:10,cells:10},threshold=reported，nav-masonry-final/nav-report.json留原文；不冒称标准零提示。关闭136初始孤立/无方向采样格的记录与初版原生1孤点留史，实际0孤点。标准预览缺下载Chromium的SKIPPED已由安装Chrome补测；Python PATH/可选依赖与Creator计时/worker SIGTERM debug诊断留存，最终构建与HTTP身份通过。独立Chrome1280/390/320真实GPU/810摆放/17区/深度/键盘及CDP触控模拟/回城重进/全存储刷新通过error warn0；9400普通模式390另核对沃玛与256²大雕像祖玛独立入口、四实景与全存储。未操作用户正式浏览器/真实存档，未测实体手机或原生触摸。

权威art-source/maps/woma-forest-temple-active.json；zuma-temple-active及woma-temple-active仍归祖玛，同期版本勿覆盖。本任务woma-concept-active追加当前独立接入并保留旧installedAs历史。源/docs/reports与E:/game/outputs同制作ID，woma-temple-overview.png/preview-390.png/9216² woma-temple-hd-overview.png/README.txt可查。tools/zuma-individual-hd.py verify/compiled/http_verify/scope、woma-forest-navigation.cjs与woma-forest-browser.cjs/primary.cjs复核；before与integration-before不可覆盖，旧制作步骤不重复安装，勿把此新沃玛恢复成祖玛或恢复整张低清图放大方案。

'''
p=R.parent/'AGENTS.md';text=p.read_text('utf-8-sig')
if not text.startswith('Project 新沃玛寺庙当前为 `'+REV+'`'):p.write_text(note+text,'utf8')
for folder in [R/'docs/reports'/REV,R.parent/'outputs'/REV]:
 for filename in ['registration.json']:
  shutil.copy2(R/'art-source/maps'/REV/filename,folder/filename)
 for filename in ['protected-existing-zuma.json','release-consistency.json','verification.json','scope.json','compiled-primary.json','compiled-review.json']:
  if (Q/filename).exists():shutil.copy2(Q/filename,folder/filename)
print('Recorded new Woma separately and preserved all concurrent project notes.')
