from pathlib import Path
import json,hashlib,shutil
from PIL import Image,ImageDraw
R=Path(__file__).resolve().parents[1];REV='centipede-cave-natural-integration-20261115';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
def finish():
 native=read(Q/'native-navigation.json');browser=read(Q/'browser.json');primary=read(Q/'primary-normal.json');coverage=read(Q/'full-map-review/coverage.json');compiled=read(Q/'compiled.json');http=read(Q/'http-primary.json');source=read(Q/'source-verification.json');reg=read(A/'registration.json')
 for d in [native,browser,primary,coverage,compiled,http,source]:assert d['passed']
 status=read(Q/'compiled-current-status.json');assert status['passed'];deltas=[p for p,h in status['sourceSHA256'].items()if sha(R/p)!=h]
 owned=['assets/resources/data/maps/centipede-cave.json','assets/resources/data/map-catalog.json']+['assets/scripts/'+n for n in ['DemoGame.ts','SharedMapScene.ts','Battle.ts','MapCatalog.ts','MonsterRoster.ts']]
 assert not set(deltas)&set(owned),'Own map or map runtime changed after build'
 write(Q/'later-concurrent-source-differences.json',{'passedOwnedScope':True,'differencesAfterPassingFullBuild':deltas,'criticalMapSourcesExact':owned,'policy':'Keep later unrelated source edits. Full 78-TS compiled snapshot is historical evidence, not a claim of identity to later unrelated updates.'})
 assert len(coverage['frames'])==35 and read(Q/'nav-final/nav-report.json')['status']=='pass' and read(Q/'bundle-final.json')['status']=='pass'
 portable=read(Q/'scene-preview-final/scene-snapshot-chrome.json');assert portable['routes']['ok'] and len(portable['routes']['results'])==23
 ledger=read(A/'generation-ledger.json');assert len(ledger)==11 and sum(e['selection']=='selected'for e in ledger)==9
 for e in ledger:assert sha(A/e['file'])==e['sha256'] and sha(e['actualPrompt'])==e['promptSHA256']
 notices={'generationQualityIterations':[{'id':'arcade-weathered','result':'not installed','reason':'Initial new arcade was too frontal; v2 restored the previous camera direction.'},{'id':'ground-silt','result':'not installed','reason':'Initial decal had a pale outer rim when composited on actual cave soil; v2 removed the white rim.'}],
 'firstSweepVisualFinding':{'file':'full-map-review-initial-green-edge/coverage.json','finding':'Default green camera clear colour visible beyond source map at top/bottom camera limits.','resolution':'Only the existing centipedeCave catalog entry received background=[54,37,27]; all 35 final normal frames recaptured and visually reviewed in six contact sheets.'},
 'initialCompiledFullSourceMismatch':{'value':'AssertionError: PickupFeed.ts','reason':'Concurrent unrelated PickupFeed.ts source changed after the first isolated build. First HTTP map/PNG/31 JSON identity still passed, but the 78 full TS check was not counted as passed.','resolution':'Rebuilt isolated candidate with current source, then separately rebuilt main; both full 78 TS and 31 JSON checks passed. No old snapshot copied back.'},
 'previewDefaultVerify':{'status':'SKIPPED','reason':'the playwright npm package was not found (npm install playwright, then npx playwright install chromium)','file':'scene-preview-final/preview-qa.json','resolution':'Project Playwright and installed Chrome traversed all 23 portable routes; scene-snapshot-chrome.json.'},
 'initialComparisonHelper':{'status':'interrupted own helper session','reason':'The first capture invocation left its tool session open; the accepted rerun completed and recorded matching camera coordinates. Interrupted only that owned session, no other service or user browser.','acceptedEvidence':'comparison-capture.json'},
 'lateConcurrentBloodstoneSource':{'value':'AssertionError: BloodstoneUpgradePanel.ts','laterCandidateSourceDifferences':['BloodstoneUpgradePanel.ts','ModalTemplate.ts','PickupFeed.ts'],'resolution':'A later final audit detected unrelated UI source updates after the previously passing main build. Rebuilt main from latest source and required an exact current-source SHA manifest before final acceptance. Candidate sourceContent was captured in full (78 TS) as the earlier independently tested map/UI snapshot; no older snapshot was restored.'},
 'commandPolicy':{'status':'Rejected','action':'Combined background server launch plus dependent compilation/HTTP command','reason':'blocked by policy','resolution':'Used a separate foreground Node server session and subsequent independent check commands. No approval requested, no other process terminated.'},
 'creatorDiagnostics':{'files':['creator-initial-review.log','creator-review.log','creator-review-stderr.log','creator-main.log','creator-main-stderr.log'],'retained':['trackTimeEnd failed! Can not find the track time asset-db:worker-startup-database[internal] start','trackTimeEnd failed! Can not find the track time asset-db:worker-startup-database[assets] start','debug: Error: Exit process with code:null, signal:SIGTERM in task build-script'],'final':'Both accepted build wrappers enforced Creator exit 36, followed by successful finish-build, full source/JSON/PNG and actual HTTP checks.'}}
 write(Q/'qa-history-notices.json',notices)
 summary={'revision':REV,'installed':True,'sourceStudy':{'prefab':'Top-Heroes-Original/resources/structures/area3_1.prefab/objects.json','spriteRenderersStudied':43,'originalArtworkSamples':12,'codeFiles':['AbstractTileRenderer.cs','DecorateTileRenders.cs','CreateMapDecorateSystem.cs','SmallGameSceneChunkData.cs'],'TopHeroesOriginalRGBInstalled':0},'generationCalls':11,'successfulCalls':11,'selectedMasters':9,'apiCalls':0,'cliCalls':0,'art_source':'host_image','newRuntimePNG':41,'newRuntimeFiles':83,'runtimeOwnChanges':['assets/resources/data/maps/centipede-cave.json','assets/resources/data/map-catalog.json (only centipedeCave.background)'],'runtimeTSChanges':0,'oldPNG':source['existingPNG'],'oldPNGChanges':0,'world':[96,96],'source':[6144,6144],'ppu':64,'props':reg['props'],'floorChunks':36,'groundDetailStamps':337,'worldCollisionSpawnsIdentical':True,'native':native,'browserViewports':[[r['width'],r['height']]for r in browser['results']],'landmarkVisits':sum(r['visits']for r in browser['results']),'portableRoutes':23,'fullNormalCameraFrames':35,'visualReviewFiles':[f'full-map-review/review-{i}.jpg'for i in range(6)],'visualConclusion':'Within reviewed camera regions, repaired clean monument feet, isolated paving patches, pale transition fringe and green outer bands; cave perimeter remains intentionally composed of repeating modules. No claim of absolute aesthetic approval.','compiledFullTS':compiled['fullTS'],'compiledFullJSON':http['allRuntimeDataJSON'],'candidateHTTP':read(Q/'http-candidate.json')['requests'],'primaryHTTP':http['requests'],'otherRuntimeChangesRetained':source['otherChangesRetained'],'limits':['Static water and props.','No physical phone or native touch test; CDP touch simulated.','Only independent Chrome contexts; no user regular profile or real saves touched.','Concurrent other UI changes preserved without certifying their complete workflows.','Reference layout retained; generated art is not pixel-identical to the concept.'],'history':'qa-history-notices.json'}
 write(Q/'summary.json',summary);reg.update(status='installed; source, native, portable, three browser viewports, 35-frame visual sweep and primary normal verified',qa=f'reports/{REV}/summary.json',qaHistory=f'reports/{REV}/qa-history-notices.json');write(A/'registration.json',reg)
 summary['candidateFullSourceSnapshot']=read(Q/'candidate-compiled-source-capture.json');summary['laterConcurrentDifferencesAfterMainValidation']=deltas;summary['currentOwnedScopeExact']=True;write(Q/'summary.json',summary)
 # Actual matching-camera before/after for the user's flagged region.
 before=Image.open(R/'reports/centipede-cave-design-replica-20261115/390-ruin-court.png').convert('RGB');after=Image.open(Q/'normal-390-ruin-court.png').convert('RGB')
 im=Image.new('RGB',(780,875),(34,29,24));im.paste(before,(0,25));im.paste(after,(390,25));d=ImageDraw.Draw(im);d.text((12,6),'BEFORE',fill='white');d.text((402,6),'AFTER',fill='white');im.save(Q/'before-after-game.jpg',quality=96)
 # Focused crop, both views at the same screenshot scale. Do not alter source pixels.
 if (Q/'comparison-capture.json').exists():
  assert read(Q/'comparison-capture.json')['passed'];b=Image.open(Q/'arch-full-before.png').convert('RGB').crop((12,75,378,565));a=Image.open(Q/'arch-full-after.png').convert('RGB').crop((12,75,378,565));im=Image.new('RGB',(732,515),(34,29,24));im.paste(b,(0,25));im.paste(a,(366,25));d=ImageDraw.Draw(im);d.text((12,7),'BEFORE',fill='white');d.text((378,7),'AFTER',fill='white');im.save(Q/'arch-detail-before-after.jpg',quality=96)
 frozen=A/'accepted-source';frozen.mkdir(exist_ok=True)
 files=list((R/'assets/scripts').glob('*.ts'))+list((R/'assets/resources/data').rglob('*.json'))+list((R/'tools').glob('centipede-natural2*'))+[R/'tools/centipede-replica.py',R/'tools/centipede-cave.py']
 for p in files:
  if not p.is_file():continue
  dest=frozen/p.relative_to(R);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dest)
 write(A/'accepted-source-sha256.json',{p.relative_to(frozen).as_posix():sha(p)for p in frozen.rglob('*')if p.is_file()})
 for name in ['summary.json','qa-history-notices.json','map-overview.png','before-after-game.jpg','arch-detail-before-after.jpg','normal-390-ruin-court.png','normal-390-west-pool-south.png','normal-390-nest-inside.png','normal-390-mine-front.png']:shutil.copy2(Q/name,O/name)
 (O/'generation-prompts.txt').write_text('\n\n'.join('===== '+e['id']+' / '+e['selection']+' =====\n'+Path(e['actualPrompt']).read_text('utf8')for e in ledger),'utf8')
 text='''蜈蚣洞自然衔接修正：centipede-cave-natural-integration-20261115

用户指出双拱门突兀，要求参考本地Top Heroes源码地图设计并检查地图每个细节。本轮读取4份装饰/图块代码、area3_1预制件43个SpriteRenderer及对应Transform/排序，取样研究12张原生墙、岩、石、路、水岸PNG。只研究形态、完整脚边、地面过渡与图块组织，Top Heroes原版RGB运行接入0。
内置image_gen11次均产出：最终9母版用于旧化双拱、断墙、短柱、低旧铺地、细碎石、接触影、湿土、洞壁变化及柔和地表；第一版拱门视角/第一版湿土白边未采用并完整留存，0 API/CLI。所有生成原图、完整实际提示词、参考SHA与收据在art-source/maps同名目录。

新遗迹完整斜向透视，顶部不规则破损，脚边碎石/接触影和尘土衔接；三块独立铺地改为渐稀相连旧石面。全图岩脚、水岸、矿洞、绿矿脉、虫巢补接触与湿土；洞壁交错新轮廓减少相同模块重复。337地面衔接/铺地印花烘入36全球对齐地表块，仍独立物件脚点遮挡，非整张概念底图。
保留96²/6144²/64px-world、正常人物镜头及场景.769230769、完整碰撞和所有出生数组逐字段相同，3配置/2批准显示及经济规则保持。全图1334独立摆放；41新运行PNG及meta目录83增，0旧PNG改/运行TS改/删除。既有4280PNG保持。自身地图JSON与catalog两既有运行文件改，后者仅本蜈蚣条目background=[54,37,27]消除上下边界默认绿色；其他地图条目逐字段不变。

typecheck/完整npm、独立及主Creator36+finish通过。独立候选及主分别在核验时78全文TS/31完整JSON/41新PNG通过，源码时间清单留存；其后血石/公共模板/拾取和同期祖玛地图仍更新，后续差异见later-concurrent-source-differences.json。蜈蚣自身两JSON与5完整地图TS再次精确核对，保持当前；不把旧候选回写源，不冒称旧快照含其他任务较后全部更新。9631/9400各45HTTP身份已核验。原生半径.54身体95795可站位置全连通、23路5189tick/544.845距离，标准bundle/nav pass且0孤立0薄缝；安装Chrome便携23/23 walker通过。
独立Chrome1280/390/320三尺寸共69地标访问、1334各节点几何/遮挡前后/实际移动/键盘或CDP模拟触摸、暂停刷新全存储与回城重进error warn0。35正常模式连续重叠镜头覆盖全图，六联系页逐张复查，另23地标近景；初轮发现绿色外带后单独修正底色并全部重拍。9400普通390八实景与祖玛/新沃玛/沙漠/蜈蚣四地图身份及存储再核对。
不承诺审美绝对无异议；保留原稿语义布局但重绘细节有差异。未测实体手机/原生设备触摸，水静态；未操作正式浏览器/真实存档。同期间其他界面代码保留，不认证其完整流程。

qa-history-notices保留两次质量迭代、初轮绿色边带、同期PickupFeed较后改变造成第一次全TS拒验（最终独立及主一致重建通过）、默认便携验证SKIPPED（安装Chrome补验）、组合服务命令策略拒绝（改独立Node会话）和Creator已有debug诊断。不冒称初轮全部通过。
复核：python -X utf8 tools/centipede-natural2.py verify / compiled / http_verify；node tools/centipede-natural2-navigation.cjs --installed；node tools/centipede-natural2-primary.cjs。
源/报告/说明与E:/game/outputs同名，before、上版、用户截图、未采用原稿不可覆盖。旧centipede-replica.py和centipede-cave.py只读检查转当前，旧写入拒覆盖。
主入口：http://127.0.0.1:9400/?map=centipedeCave
'''
 (R/'docs'/(REV+'.txt')).write_text(text,'utf8');(O/'README.txt').write_text(text,'utf8')
 print('Frozen accepted source, final visual review, provenance and export')
if __name__=='__main__':finish()
