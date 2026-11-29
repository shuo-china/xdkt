**Final result: passed**

The user requested more padding inside the equipment detail. `before-390.png` captures the previous detail; `after-390.png` captures the new 390×844 browser result. Additional actual CSS sizes: 320×568 and 1280×900. No new art was generated. All original PNGs, reference text/data, the shared peach modal and its separate close image remain unchanged.

Added 20 design units on all four sides around the existing 541-unit content. The outer design width is now 581, still capped at 72% of the game canvas; the content retains its aspect and hierarchy and fits uniformly inside. At 390 CSS width, the new padding is 9.67 CSS px per side, with outer width still 280.8 CSS px. At 320/desktop sizes the padding is 7.92/12.55 CSS px. Header art and text, row ends and the footer now have more space from the visible frame. No content or control overlaps the border.

Auto height includes the top/bottom padding. With one basic row and no extras, height is 551 design units; the reference's three-extra-row display is 794. Empty additional sections remain absent. Three-size native browser results confirmed height changes, active-window resize, unchanged item copy and frame color, and a working public return. The visible button is smaller with the content; its transparent touch target and the return target stay at least 44 CSS px. The existing long-content geometry regressions pass.

Typecheck, full npm tests, Creator exit 36 and finish-build pass. Frozen build proof covers nine complete related TS modules, 76 original PNG/font resources and three complete JsonAssets. The full frozen source gate passed 74 TS modules, 31 JsonAssets and 718 concurrent PNG identities. Primary build/HTTP results are recorded in compiled-primary.json/http.json after publication. The change owns only EquipmentDetailFaithful.ts and EquipmentDetailLayout.ts; zero runtime assets were added/deleted and zero PNGs changed.

A later full-build staging gate detected concurrent MengzhongWorldMap.ts and its JSON advancing and retained that stage without promotion. The existing newer main build already contained this exact padded UI. Its nine relevant source mappings, native resources and three detail-related JsonAssets were verified, followed by 160 live HTTP identities. No stale world-map files were promoted and that unrelated flow is outside this padding check.

No actionable P0/P1/P2 findings remain. Typography, colors, images and copy retain the preceding approved version; the spacing change is deliberate. The original typeface rasterization difference from generated reference lettering remains a pre-existing P3. Read-only browser checks preserved all initial isolated-origin storage bytes; error/warning list is empty. No real user browser/save or physical phone was operated.


世界地图云纹标题 world-map-cloud-header-20261114

用户要求不显示“点击地区查看”，顶部世界地图栏违和，需要重新设计并应用。
已移除提示图片节点和整行布局占位，空选中时隐藏描述文本；没有用遮盖层盖住旧提示。顶部替换为云纹浅纸金边标题牌，动态“世界地图”文字，搭配独立青蓝圆形返回箭头。标题与返回等比缩放，返回48 CSS px触区/44图像；窄屏留出空间，不与标题文字重叠。
内置image_gen一次生成1254方形透明图集，原PNG字节保存。原生SpriteFrame寻址两部件，透明alpha1-3噪点只通过选框排除，原素材未修改像素，无备用API/CLI。原八地区/六区顺序、地貌/名称锚/地标/点击多边形、未开放传送、未点不显示详情面板、空白清空/重开无选中、底部云层保持。
本任务仅世界图TS+JSON两既有运行改，1PNG+2meta共3运行增，无删，无旧PNG改。同期装备详情两个TS变化保留并单列，不认证其完整功能。地图/城镇/经济与存档未由本任务改动。
Typecheck/完整npm/九尺寸布局/Creator+finish、全文件复制前SHA冻结、完整世界图TS与JSON及7PNG主与冻结编译、两来源HTTP SHA通过。独立Chrome五尺寸390x844/320x568/320x844/1280x900/543x595，40名称/40地标、标题返回可见/提示不存在/两入口/空白清空/重开重载/拖动缩放/变窗/返回Escape/暂停全存储通过，console error/warn 0。未操作用户正式浏览器/真实存档，未测实体手机或原生触摸。
权威world-map-portrait-active指同名registration。源art-source/ui、docs/reports及E:/game/outputs同名；390-idle.png和390-selected.png为实际浏览器截图。工具world-map-cloud-header.py verify/compiled/compiled primary/http_verify；旧cloud-idle/ordered/portrait核验转当前，旧安装拒覆盖。所有before与原稿/提示词/前版保留。

Final result: passed (world-map-cloud-header-20261114 only).


世界地图底栏上边框 world-map-footer-rim-match-20261115：原图末端3行旧边框已从运行切片排除，87行云尾等比，上沿与主页面同纹理/裁片及12/1207比例。自身1TS+catalog revision；4228基线PNG不改。9组尺寸DPR/72真实地区点击及最新主预览4尺寸通过，主78完整TS/31JSON/9PNG、11HTTP身份通过。同期其它UI保留、范围外未认证；失败历史见reports/world-map-footer-rim-match-20261115/qa-history-notices.json。
