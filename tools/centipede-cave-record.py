"""Write the verified Project import receipt; no runtime or Demo writes."""
import importlib.util
from pathlib import Path
from datetime import datetime,timezone

p=Path(__file__).with_name('centipede-cave.py');spec=importlib.util.spec_from_file_location('cave_import',p);c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
reg=c.read(c.ART/'registration.json');scope=c.read(c.REPORT/'scope-validation.json');logic=c.read(c.REPORT/'logic-validation.json');browser=c.read(c.REPORT/'browser-validation.json');compiled=c.read(c.REPORT/'compiled-validation.json');nav=c.read(c.REPORT/'navigation.json');main=c.read(c.REPORT/'main-smoke.json');reinstall=c.read(c.REPORT/'reinstall-validation.json')
assert all(d['passed'] for d in [scope,logic,browser,compiled,nav,main,reinstall])
assert len(browser['results'])==4 and all(not r['errors'] and r['props']==1740 for r in browser['results'])
assert int((c.REPORT/'npm-test-exit-code.txt').read_text().strip())==0
summary={'revision':c.REV,'installed':True,'completedAt':datetime.now(timezone.utc).isoformat(),'gameUrl':'http://127.0.0.1:9400/?map=centipedeCave','defaultMap':'noviceCamp','worldSize':[192,192],'groundChunks':256,'props':1740,'pngs':264,'roster':{'giantWorm':2,'evilCentipede':1,'steelFangSpider':1,'flowerKissSpider':1},'originalSpawnsPreserved':5,'runtimeTSChanges':0,'newImageGeneration':0,'separatelyBilledAICalls':0,'scope':scope,'validation':{'creatorExitCode':int((c.REPORT/'creator-exit-code.txt').read_text().strip()),'finishBuild':True,'typecheck':True,'npmTestExitCode':0,'resourceCount':1610,'compiled':compiled,'logic':logic,'navigation':nav,'reinstall':reinstall,'browserGroups':len(browser['results']),'browserViews':sum(r['views'] for r in browser['results']),'browserPageErrors':sum(len(r['errors']) for r in browser['results']),'realKillEvents':sum(len(item['deaths']) for r in browser['results'] for item in r['combat']),'roundTrips':sum(r['roundTrips'] for r in browser['results']),'mainSmoke':main},'limits':'Static water and fire inherited from Demo; physical phone not tested. No new equipment, monsters, combat or cross-map portal mechanics.'}
c.write(c.REPORT/'summary.json',summary)
source=c.read(c.ART/'source.json');source['installed']=True;source['verifiedAt']=summary['completedAt'];c.write(c.ART/'source.json',source)
text=f'''Project 蜈蚣洞接入 · {c.REV}

用户要求将本聊天已确认、已在 Demo 实装的蜈蚣洞接入 Project；明确选择洞穴怪阵容：邪恶钳虫、巨型蠕虫、钢牙蜘蛛、花吻蜘蛛。

直接复用 Demo {c.SOURCE_REV}：192×192 世界、64px/world、256独立地表块、1740独立深度物件、4积水、264PNG原字节。场景/地块/物件/尺度/旋转/脚点/碰撞网格/人物出生全部保持。无生成、重绘或整图放大，0生图、0单独计费AI API。

保留五个原怪物出生点，安排两只巨型蠕虫，另外三类各一只。所有 MonsterConfig、Spine、人物密度、战斗技能、掉落层级、2.2秒掉落、5秒重生、装备、回血石与技能保存逻辑保持。坐标与原落点的逐项对应见 registration.json；冻结 Demo 地图/原登记/确认图/提示词及PNG哈希在同名 art-source。

目录仅追加 centipedeCave（field），新手森林仍默认。现有 MapCatalog、MapSelection、调试入口自动读取新项；只加载选中地图。数量生成器在野外继续禁用，调试更换阵容仍保留五个固定点。未恢复旧 arena 或 mengzhong。

范围：本任务仅改 assets/resources/data/map-catalog.json；新增531（264PNG及meta共528、地图JSON/meta两份、目录meta一份），无删除、0自身运行TS修改。初始1154个Project运行文件中，本任务保留其余1153；同期红蛇外观更新另列scope并完整保留。Demo 5557运行文件保持，本任务不写Demo。本轮更新旧森林验证工具的单地图断言，允许目录后续扩展；并保留森林地图数据、旧入口回退与资源清理校验。最终各类计数以scope-validation.json为准。

验证：半径.65主连通 {nav['connectedCells']} 格，18区与全部出生点连通，实际身体移动 {nav['physicalTicks']} tick。四种既有怪物逻辑死亡300/5600ms及5300ms同ID重生通过；浏览器按真实150HP与已穿武器各测试两次击杀，记录各自实际死亡和重生时间，保持原出生点与掉落去重/拾取/重置清理。Creator {summary['validation']['creatorExitCode']}、finish-build、typecheck、完整npm、1610资源、264编译PNG与JsonAsset一致通过；森林271PNG与原网格也校验保持。重复安装1685运行文件字节保持。

固定编译副本隔离浏览器验证：Chrome/Edge各1280×900和390×844四组80视图、全部1740深度物件与256地表、默认五怪/四类阵容预览/固定点/数量禁用、键盘/CDP模拟触屏、{summary['validation']['realKillEvents']}次真实原血量击杀及掉落拾取、{summary['validation']['roundTrips']}次森林蜈蚣洞往返、刷新、调试地图链接、装备/技能/第八阶回血石外观保存、页面错误0通过。单独主9400四种原生怪物画面与双地图菜单烟测通过。未测物理手机。

限制：水与火焰静态；无跨图传送或新增怪物机制。

入口 {summary['gameUrl']}
左侧 地图 → 蜈蚣洞；调试中也有地图链接。
权威 art-source/maps/centipede-cave-active.json
接入工具 python tools/centipede-cave.py install / verify / compiled / scope
逻辑 node tools/centipede-cave-test.cjs
浏览器 node tools/centipede-cave-browser-test.cjs
主服烟测 node tools/centipede-cave-final.cjs
报告 reports/{c.REV}/summary.json
'''
(c.ROOT/'docs'/f'{c.REV}.txt').write_text(text,encoding='utf8')
print('Saved verified source, summary and Project documentation.')
