from pathlib import Path
import json,hashlib,shutil
R=Path(__file__).resolve().parents[1];V='woma-leader-temple-installed-20261105';A=R/'art-source/monsters'/V;P=R/'reports'/V;S=R.parent/'outputs/woma-leader-letsgo-20261105'
read=lambda p:json.loads(p.read_text('utf8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
checks={n:read(P/(n+'.json')) for n in ['import-validation','compiled-validation','logic-validation','browser-validation','scope-validation']}
assert all(checks[n]['passed'] for n in checks if n!='scope-validation')
assert (P/'creator-exit-code.txt').read_text().strip()=='36'
scope=checks['scope-validation'];assert len(scope['Project']['ownChanged'])==7 and len(scope['Project']['ownAdded'])==7
assert all(not scope[x][k] for x in ['Project','Demo'] for k in ['concurrentChanged','concurrentAdded','deleted'])
m=read(R/'assets/resources/data/maps/woma-temple.json');textures={a['texture'] for a in [*m['scene']['floorChunks'],*m['scene']['assets'].values()]};native={p.name:p for p in (R/'build/web-desktop/assets/resources/native').rglob('*.png')}
for t in textures:
 src=R/'assets/resources'/(t+'.png');meta=read(Path(str(src)+'.meta'));ids=[meta['uuid']]+[v['uuid'] for v in meta['subMetas'].values()];assert any(uid+'.png' in native and sha(src)==sha(native[uid+'.png']) for uid in ids),t
write(P/'map-png-validation.json',{'passed':True,'compiledPNGsByteIdentical':len(textures)})
for name in ['hip-before-after.jpg','all-actions.jpg','assembled-idle.png']:
 shutil.copyfile(S/name,P/name)
summary={'passed':True,'revision':V,'map':'womaTemple','spawn':[55.25,-9.75],'quantity':1,'body':[428,509],'hipRepair':'continuous pelvis and both legs; 10 body textures and 2 FX','nativeMaxErrorPixels':checks['logic-validation']['sourceNativeCheck']['maxVertexErrorPixels'],'creatorExit':36,'typecheck':True,'fullNpmTests':True,'resourceValidation':4235,'compiledMapPNGs':len(textures),'desktopAndMobileBrowsers':6,'physicalPhone':False,'nativeTouch':False,'scope':scope,'imageGeneration':{'tool':'built-in image_gen','repairCalls':1,'allHistoricalCalls':8,'paidApiCalls':0},'iab':{'formalEntryOpenedAndObserved':True,'viewportUnchanged':True,'bossAtAltarObservedViaIndependentBrowsers':True,'iabBossAtAltarNotTested':True},'url':'http://127.0.0.1:9400/?map=womaTemple&monster=mixed&rev='+V}
write(P/'verification.json',summary)
note='''沃玛教主接入 Project 沃玛寺庙 · 2026-11-05

用户指出大腿和身体连接不协调，随后要求“接入到project的沃玛寺庙”。
最终使用适度Q版，保留角、獠牙、蝠翼、利爪、长尾及暗黄褐色皮肤。
髋部原两层圆帽轮廓改为一张连续腰髋/双腿皮肤，内置imagegen生成1次。上半身原RGBA保持，26新建骨骼与原动作保留。
主体组装428×509，对419×518目标在5%容差内。完整概念416×518保留。10主体贴图+2独立FX，原12主体分件中的骨盆与双腿已合并，旧分件归档。

接入：womaLeader / 610034，资源spine/woma-leader/WomaLeaderPixels.json、atlas、PNG与独立输出原字节一致。
沃玛寺庙祭台大厅放1只，世界坐标(55.25,-9.75)。catalog改field，safeZone改false，覆盖旧空图约束。
全部67地表、610摆件、74PNG、无拱门、碰撞及英雄出生保持；其他地图阵容保持当前配置，包括火龙峡谷已有魔龙教主。
沿用通用接入数值HP150/攻8/速1.55、400ms命中、5秒重生与原装备掉落；不视为教主专属平衡配表。
保留idle/move/attack/hurt/die五动作，攻击以1.5倍播放将素材0.6秒挥击对齐0.4秒命中。
受击0.4秒恢复；死亡1.4秒播放完，保持至1.7秒后淡出，2.4秒消失。公共密度、朝向与姓名血条接入。

验证：typecheck、完整npm、4235资源通过；Creator退出36，finish-build通过；三资源、四JSON与三TS完整源码编译一致，74编译地图PNG原字节一致。
Spine3.8运行库329姿态、3526551顶点误差最大0.0001220703125px，小于0.02px。独立预览620双向姿态、167透明帧无裁边；Chrome/Edge离线预览和控件通过。
寺庙20790个0.65身体安全格保持连通，出生到教主361格路线、1045次真实移动tick通过。400ms攻击、两次死亡/5秒重生通过。
Chrome与Edge各1280/390/320共六组正式构建：五动作镜像、连续下身附件、1.5攻击速度、受击恢复、死亡停留淡出、两轮真实Battle死亡/掉落/重生、刷新及真实点击回盟重/返回寺庙通过，error/warn0，隔离浏览器存储保持。
IAB正式入口已打开并观察“地图·沃玛寺庙”，保留当前井中月/战神盔甲与默认视口；没有在IAB移动到祭台或执行战斗，祭台实拍来自隔离Chrome/Edge。
未测实体手机或原生触摸。

范围：7既有运行文件改、7新增、0删除；Demo17910文件全保持，无并发资源差异。
首轮测试的跨VM数组比较及回城导航等待断言已修正，重新六组通过，browser-failure.json保留历史。Creator stderr有现存window.json解析提示，但退出36且构建及编译核对通过；不称编辑器零警告。

权威：art-source/monsters/woma-leader-active.json；地图active保留原地表revision/source，并追加rosterRevision/rosterSource。
源与接入代码：art-source/monsters/woma-leader-temple-installed-20261105/。
报告：reports/woma-leader-temple-installed-20261105/。chrome-390-field.png为实际祭台大厅画面，hip-before-after.jpg为关节对照。
工具：python tools/woma-leader.py verify / compiled / scope；prepare/install仅首次。旧woma-temple检查跟随新版本，旧安装拒恢复空图。
独立素材包、提示词及动作：E:/game/outputs/woma-leader-letsgo-20261105/，本轮Prompt为prompt-hip-continuity.txt。
正式入口：http://127.0.0.1:9400/?map=womaTemple&monster=mixed&rev=woma-leader-temple-installed-20261105
'''
(R/'docs'/f'{V}.txt').write_text(note,'utf8');(A/'说明.txt').write_text(note,'utf8')
files=[R/p for p in scope['Project']['ownChanged']+scope['Project']['ownAdded']]+[R/'tools'/n for n in ['woma-leader.py','woma-leader-test.cjs','woma-leader-browser-test.cjs','woma-leader-build.ps1','woma-leader-finalize.py','woma-temple.py']]
manifest={}
for p in files:
 rel=p.relative_to(R);q=A/'code'/rel;q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q);manifest[rel.as_posix()]=sha(p)
write(A/'code-sha256.json',manifest)
agents=R.parent/'AGENTS.md';current=agents.read_text('utf8');entry='''Project沃玛教主已接入 `woma-leader-temple-installed-20261105`：用户要求修顺大腿身体连接并“接入到project的沃玛寺庙”。适度Q版沿用，内置imagegen1次将骨盆与双腿改成连续皮肤，10主体贴图+2FX、26新建加权骨骼，组装428×509（目标419×518容差内）。原上身RGBA保持；idle/move/attack/hurt/die五动作Spine3.8三资源原字节接入，攻击1.5倍将0.6秒挥击对齐400ms；hurt0.4，die1.4后停留至1.7再淡出至2.4。新增womaLeader/610034，沿HP150/攻8/速1.55/5秒重生与原掉落，非教主专属配表。
沃玛寺庙祭台大厅(55.25,-9.75)放1只，field与safeZone false覆盖旧无怪要求；67地表/610摆件/74PNG/无拱门/碰撞/英雄出生保持，其他地图当前阵容保持（含火龙峡谷魔龙教主）。自身7运行改7增0删，Demo17910全保持、无并发资源差异。
typecheck/完整npm/4235资源/Creator36/finish-build/七资源与三TS完整编译映射、74地图PNG字节一致通过；20790身体格与361格路线1045tick、400ms命中/两次死亡5秒重生通过。原生Spine329姿态3526551顶点最大误差0.000122px；独立预览167帧、620双向姿态及离线控制通过。ChromeEdge桌面390/320六组五动作/镜像/受击恢复/死亡停留淡出/真实事件掉落重生/回城刷新存储通过error/warn0。IAB正式寺庙入口观察保留、默认视口及井中月战神盔甲未改，未在IAB走至祭台；祭台实拍来自隔离浏览器。未测实体手机/原生触摸。初轮QA数组跨VM比较与导航等待修正，历史failure保留；Creator stderr现存window.json提示不计运行warn。
权威Project/art-source/monsters/woma-leader-active.json，地图active保留地表revision/source追加rosterRevision；源/docs/reports同名，chrome-390-field.png和hip-before-after.jpg。tools/woma-leader.py verify/compiled/scope，旧woma-temple检查跟随并拒旧安装覆盖。独立outputs/woma-leader-letsgo-20261105为连续髋部最终版与完整提示词/素材包。后续勿恢复旧大腿圆块或沃玛空图。

'''
if not current.startswith('Project沃玛教主已接入 `'+V+'`'):agents.write_text(entry+current,'utf8')
print('Final records saved; six browser cases and compiled map art verified.')
