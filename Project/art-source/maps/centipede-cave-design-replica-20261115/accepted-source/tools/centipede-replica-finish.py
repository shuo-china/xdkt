"""Freeze the verified cave evidence; never replace a before archive."""
from pathlib import Path
import json,hashlib,shutil
R=Path(__file__).resolve().parents[1];REV='centipede-cave-design-replica-20261115';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):
 p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def finish():
 reg=read(A/'registration.json');browser=read(Q/'browser.json');primary=read(Q/'primary-normal.json');native=read(Q/'native-navigation.json');compiled=read(Q/'compiled.json');http=read(Q/'http-primary.json');verify=read(Q/'source-verification.json')
 assert all(d['passed'] for d in [browser,primary,native,compiled,http,verify,read(Q/'primary-browser.json')]);assert read(Q/'nav-accepted/nav-report.json')['status']=='pass';assert read(Q/'bundle-accepted.json')['status']=='pass'
 assert all(r['passed'] and not r['errors'] and not r['warnings'] for r in browser['results'])
 ledger=read(A/'generation-ledger.json');assert len(ledger)==23
 for e in ledger:
  assert sha(A/e['file'])==e['sha256'];assert sha(e['actualPrompt'])==e['actualPromptSHA256']
 baseline=read(A/'baseline-assets.json');oldhash=set(baseline.values());assert all(h not in oldhash for h in reg['runtimeTextures'].values())
 warnings=[c for c in read(Q/'nav-first/nav-report.json')['checks'] if c['status']!='pass']
 notices={'publishedEarlyNavigation':warnings,'earlyNavigationFile':'nav-first/nav-report.json','resolution':'The single radius-grid sample at [610,1266] was closed. nav-final and nav-accepted pass with no pockets or thin gaps; native physical grid also has no isolated body position.',
 'capabilityDoctor':{'file':'doctor.json','note':'python.path warning (WindowsApps second interpreter); optional codeart renderer and alternative providers/CLI missing; built-in image_gen used for all 23 assets. No codeart, API or CLI fallback.'},
 'previewFirstAttempt':{'status':'FAIL, no output published','value':'html-size 17027010','resolution':'Independent review-only PNGs uniformly reduced to <=512 pixels; runtime PNGs unchanged. Final self-contained preview is 6452311 bytes.'},
 'previewDefaultVerify':{'status':'SKIPPED','reason':'the playwright npm package was not found (npm install playwright, then npx playwright install chromium)','file':'scene-preview-final/preview-qa.json','resolution':'Installed Chrome through Project playwright traversed 23/23 actual portable walker routes; scene-snapshot-chrome.json.'},
 'archiveRace':{'status':'FAIL in initial archive helper','value':'JSONDecodeError: Extra data: line 150 column 1 (char 7575)','file':'generation-ledger-race-original.txt','resolution':'Generated image originals untouched; rebuilt all entries sequentially and verified all 23 original SHA values and actual prompts.'},
 'initialBrowserPort':{'status':'FAIL','file':'browser-wrong-port-first.json','value':'9601 was already serving an unrelated world-map snapshot; expected new cave revision, observed centipede-cave-approved-20261104','resolution':'Left that service intact; selected free 9617 and verified HTTP identities before the accepted three-size browser run.'},
 'testConstruction':{'items':['PowerShell quoting in one test-generator command failed before writing a test; replaced with a repository Python helper.','Initial extra origin equality assertion rejected the intended coordinate remap; current checks preserve counts/IDs/combat values and separately record remapped positions.']},
 'creatorDiagnostics':{'files':['creator-review.log','creator-review-stderr.log','creator-main.log','creator-main-stderr.log'],'retained':['trackTimeEnd failed! Can not find the track time asset-db:worker-startup-database[internal] start','trackTimeEnd failed! Can not find the track time asset-db:worker-startup-database[assets] start','debug: Error: Exit process with code:null, signal:SIGTERM in task build-script'],'finalResult':'Both invoked build wrappers enforced Creator exit 36; finish-build succeeded. Full compiled sources, map JSON and PNG HTTP identities passed.'}}
 write(Q/'qa-history-notices.json',notices)
 summary={'revision':REV,'installed':True,'worldSize':[96,96],'generatedOriginals':23,'route':'built-in image_gen','apiCalls':0,'cliCalls':0,'runtimePNG':43,'floorChunks':36,'independentProps':1338,'runtimeOwnChanges':['assets/resources/data/maps/centipede-cave.json'],'runtimeOwnNewFiles':87,'runtimeDeleted':0,'runtimeTsChanges':0,'existingPNG':4225,'oldPNGChanges':0,'normalActorAndCameraPreserved':True,'baseConfiguredEnemies':3,'approvedDisplayedEnemies':2,'monsterCountAndStatsPreserved':True,'native':native,'browserViewportChecks':[[r['width'],r['height']]for r in browser['results']],'browserLandmarkVisits':sum(r['visits']for r in browser['results']),'currentCompiledFullTS':compiled['fullTS'],'allCompiledDataJSON':http['allRuntimeDataJSON'],'candidateHTTP':read(Q/'http-candidate.json')['requests'],'primaryHTTP':http['requests'],'concurrentRuntimeChangesRetained':verify['concurrentChanges'],'visualReview':['map-overview.png','reference-comparison.jpg','gameplay-review.jpg','8 normal primary 390 screenshots'],'limits':['Layout and semantic landmarks follow supplied design; newly generated stone shapes/details are not pixel-identical.','Water and cave props are static.','Physical phone and native device touch not tested; CDP touch was simulated.','No user regular browser/profile or real save data accessed.','Other concurrent UI changes preserved; their full workflows were not certified by this map task.'],'history':'qa-history-notices.json'}
 write(Q/'summary.json',summary);reg.update(status='installed; native, portable, candidate browser and primary normal browser verified',qa=f'reports/{REV}/summary.json',qaHistory=f'reports/{REV}/qa-history-notices.json');write(A/'registration.json',reg)
 snapshot=A/'accepted-source';snapshot.mkdir(exist_ok=True)
 for p in list((R/'assets/scripts').glob('*.ts'))+list((R/'assets/resources/data').rglob('*.json')):
  dest=snapshot/p.relative_to(R);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dest)
 for p in (R/'tools').glob('centipede-replica*'):
  if p.is_file():dest=snapshot/'tools'/p.name;dest.parent.mkdir(exist_ok=True);shutil.copy2(p,dest)
 write(A/'accepted-source-sha256.json',{p.relative_to(snapshot).as_posix():sha(p)for p in snapshot.rglob('*')if p.is_file()})
 prompt_text='\n\n'.join('===== '+e['id']+' =====\n'+Path(e['actualPrompt']).read_text('utf8')for e in ledger);(O/'all-generation-prompts.txt').write_text(prompt_text,'utf8')
 for name in ['map-overview.png','reference-comparison.jpg','gameplay-review.jpg','normal-390-mine-front.png','normal-390-ruin-court.png','normal-390-nest-inside.png','normal-390-east-pool-west.png','normal-390-west-pool-south.png','summary.json','qa-history-notices.json']:
  shutil.copy2(Q/name,O/name)
 text='''蜈蚣洞独立贴片重建：centipede-cave-design-replica-20261115

已接入 Project centipedeCave / data/maps/centipede-cave，主预览 http://127.0.0.1:9400/?map=centipedeCave 。
按照用户1254×1254设计稿重建方形洞穴、18组内部岩带、双水池、双拱遗迹与三柱断墙、左侧矿洞/S弯轨/矿车、右侧木支撑、绿矿脉、右下虫巢/卵及多组虫骨、蘑菇。
23次内置image_gen生成23份独立原稿，0 API/CLI备用。采用22透明物件母版加1地表母版；43运行PNG（含地表边缘变体）、36地表块、1338独立摆放。设计原图只用于语义与布局，运行RGB复用0；未用的生成槽位仍保留来源与资源记录。
96×96世界范围，6144×6144源坐标，64源px/世界；场景显示0.769230769与现有正常人物/镜头源码保持。世界范围从旧192缩小为0.5后按安全点映射出生；3配置怪物/2当前批准显示及数值、ID、掉落和经济规则保持。
新增造型与设计稿细节存在重绘差异，不称像素逐点相同。各PNG与运行节点均等比；并非整张设计图作为运行底图。

验收：typecheck、完整npm、Creator两次exit36+finish-build；候选与主构建78完整TS/31完整JSON及43新PNG编译、两来源各47HTTP身份通过。原生半径0.54身体95795可站位置全连通，23路5189tick/544.845距离，0孤立。标准bundle/nav最终pass/0薄缝0孤立，独立安装Chrome便携预览23/23 walker通过。
独立Chrome1280×900/390×844/320×568：4000+物件节点几何、69区域访问、遮挡前后、编译实际移动、键盘/CDP模拟触摸、暂停与刷新全存储、回城重进通过，error/warn0。9400普通390再测八实景及祖玛/新沃玛/沙漠/蜈蚣洞四入口与全存储保持。实体手机及原生设备触摸未测，未操作用户正式浏览器或真实存档。
自身仅1既有运行地图JSON改，43PNG及meta/目录共87运行增，0运行删/TS改；4225旧PNG原字节保持。12同期JSON/TS变更保留，详细scope见source-verification，不认证其完整UI流程。
历史单格WARN、便携预览首次html-size超限、默认验证SKIPPED、归档并发及独立端口冲突、测试断言/命令修正和Creator原debug诊断全部记录在qa-history-notices.json；最终采用重新验证通过的独立候选及主构建，不冒称初轮全部通过。

源：art-source/maps/centipede-cave-design-replica-20261115/（原图、实际提示词、SHA收据、独立切片、布局、出生映射、before与accepted-source）
报告：reports/centipede-cave-design-replica-20261115/summary.json
导出：E:/game/outputs/centipede-cave-design-replica-20261115/
核验：python -X utf8 tools/centipede-replica.py verify / compiled / http_verify；node tools/centipede-replica-navigation.cjs --installed；node tools/centipede-replica-primary.cjs。
旧centipede-cave.py只读核验转本版，旧写入拒覆盖。当前active继承旧roster链；未完成centipede-natural-20261114原稿与工具不动。before、用户设计及全部生成母图不可覆盖，不恢复旧192洞穴或改变人物缩放补偿。
'''
 (R/'docs'/(REV+'.txt')).write_text(text,'utf8');(O/'README.txt').write_text(text,'utf8')
 print('Frozen source, prompts, report and exports')
if __name__=='__main__':finish()
