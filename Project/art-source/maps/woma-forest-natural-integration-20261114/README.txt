沃玛寺庙：整图自然衔接修订（woma-forest-natural-integration-20261114）

已更新游戏 http://127.0.0.1:9400/?map=womaForestTemple 。它是独立的新沃玛，祖玛仍为 womaTemple；没有覆盖祖玛、城镇、世界图或装备等同期修改。

按用户截图指出的问题，参照本地 Top Heroes 的形体、材质和落地关系检查整张图。直墙改为完整石块逐层组合，端头完整、同块尺寸、短段不悬空；保留一段完整弧墙。树木统一为两个相关树型，石头改圆润低矮体块；柱脚、树根、石脚用生成的暗接触影落地。七处破损地砖替代规则小板阵列。两个水池使用完整水面、浅滩、湿岸和碎草边，重新混合道路与草地，去掉矩形土草色洞。

保留144×144世界、三遗迹、双池、环行路线、既有主体脚点、正常人物和镜头尺度。源9216×9216，64源像素/世界单位；81地面块、736独立摆放（729前景/7后景）、110运行PNG。树石仍独立按脚点排序，整图仅是审阅图。新地图怪物继续留空，未改经济与存档规则。

美术使用内置 image_gen：19次调用、18张成功母图、1次网络失败；0备用API/CLI。原始PNG、每项提示词和调用来源保存在 art-source/maps/woma-forest-natural-integration-20261114/generated、prompts、generation-ledger.json。运行采用13种新生成母图并沿用2张此前生成的草地/土壤母图。Top Heroes原图仅供参考，0原版RGB接入。模型与费用没有从内置工具得到，未猜测。production-provenance.json列出了裁透明边、等比缩放、完整石块组合、地面合成等处理。

已人工复查108个连续游戏镜头，14张无缩放联系页覆盖整图；全部直墙收口、弧墙、三个遗迹、两池、树根、石脚、道路和地面接缝另作近景检查。最终复查未再发现明显硬裁口、白晕或矩形衔接问题。这是目前的视觉审阅结果，不承诺所有人的审美判断一致。实际普通模式四处截图和墙问题对照可直接查看。

最终检查：typecheck、完整npm test、Creator退出36及finish-build通过；完整74TS/31JSON与8914源文件冻结一致；110PNG、地图和目录编译/112项9400实际HTTP SHA通过。标准 map_bundle validate 和 map_nav check 最终均pass，孤立区0、薄缝0、17目标全通。原生.54半径341321合法站位全连通，17路7151实际tick。便携预览安装Chrome17/17路线通过。1280/390/320独立Chrome检查摆放、遮挡、真实键盘/模拟触控、回城重进、暂停及全存储刷新；9400普通模式另核对新沃玛与祖玛两入口，error/warn为0。

历史提示全部保留：早期标准nav存在单格孤立采样，已在现有基座边关闭436个原始格，最终nav-final通过；每轮id/value/threshold及文件见qa-history-notices.json。首版便携预览有多objects层WARN、默认Chromium缺失SKIPPED，后改单层且用安装Chrome补测；scene-preview-final保留初稿，scene-preview-final-pass为最终通过版。初期白色“阴影”、方向不准的整段墙未接入；一次网络失败、透明度/画布过严归档校验历史、安装时发现同期祖玛变更的恢复过程保留，未回退其他地图。初次普通模式截图有异步绘制导致的位置标签不对应，旧图留normal-initial-unfenced，最终相机更新后等待3帧重拍；最终108扫查图有107张与已人工审阅帧在RGB RMSE1/255内一致，余下第一帧另看，render-fence-comparison.json留证。creator日志保留已有配置提示及debug诊断，不作为零日志宣称。

范围：本任务仅1个既有运行JSON（woma-forest-temple.json）改变；新增110PNG及meta/目录共221文件；0删除、0运行TS修改、0旧PNG自身修改。同期1改/931增仅留证保留，scope.json逐项列出，不认证其完整功能。未操作用户正式浏览器、真实存档或编辑器服务；未测实体手机/原生触摸。

查看：before-after.jpg（旧左新右）；wall-fix-gameplay.jpg（用户截图与当前实景）；map-overview.png（独立贴片合成全图）；normal-390-northeast-court.png、normal-390-west-water-west.png；all-wall-ends-on-grass-final.jpg；inspection-pages-final/和gpu-environment-final/（逐点等3帧确认绘制，旧快照另留历史）；scene-preview-final-pass/preview.html。

复核：python -X utf8 tools/woma-natural-map.py verify / compiled / http_verify / scope；python -X utf8 tools/woma-natural-finish.py frozen；node tools/woma-natural-navigation.cjs；node tools/woma-natural-browser.cjs（设置WOMA_QA_URL和WOMA_BUILD_ROOT）；node tools/woma-natural-primary.cjs；node tools/woma-natural-preview.cjs。旧zuma-individual-hd.py只读核对转当前，旧安装/制作拒绝回退。before与所有原稿不可覆盖。
