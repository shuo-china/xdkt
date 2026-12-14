from pathlib import Path
from functools import lru_cache
import json,hashlib,shutil
from PIL import Image
R=Path(__file__).resolve().parents[1];REV='zuma-individual-hd-tiles-20261113';A=R/'art-source/maps'/REV;Q=R/'reports'/REV;O=R.parent/'outputs'/REV;D=R/'docs/reports'/REV
read=lambda p:json.loads(p.read_text('utf8'))
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
reg=read(A/'registration.json');assets=read(A/'individual-assets.json');placements=read(A/'placements.json');m=read(R/'assets/resources/data/maps/woma-forest-temple.json')
# A high-resolution flattened export is for visual review only, never loaded in the game.
target=Q/'woma-temple-hd-overview.png'
if not target.exists():
 canvas=Image.new('RGBA',(9216,9216))
 for c in read(A/'terrain-chunks.json'):canvas.paste(Image.open(A/c['file']).convert('RGBA'),(c['x'],c['y']))
 @lru_cache(maxsize=128)
 def sprite(key,width):
  src=Image.open(A/assets[key]['file']).convert('RGBA');height=max(1,round(src.height*width/src.width))
  return src.convert('RGBa').resize((width,height),Image.Resampling.LANCZOS).convert('RGBA')
 for p in sorted(placements,key=lambda p:(p['layer']!='rear',p['depth'])):
  a=assets[p['assetId']];s=sprite(p['assetId'],max(1,round(a['width']*p['scale'])))
  canvas.alpha_composite(s,(round(p['x']-s.width*p['pivot'][0]),round(p['y']-s.height*p['pivot'][1])))
 canvas.convert('RGB').save(target,compress_level=6)
selected=sorted(set(a['selectedMaster'] for a in assets.values()));ledger=read(A/'generation-ledger.json')
write(Q/'selected-art-provenance.json',{'route':'host_image: built-in image_gen','calls':len(ledger),'apiCalls':0,'cliCalls':0,'selectedMasters':selected,
 'originalsUnmodified':True,'nativeArtDimensions':{e['id']:e['pixels'] for e in ledger if e['id'] in selected},'types':16,'distinctSelectedMasters':15,
 'treeSlotReuse':'tree-a and tree-b intentionally share the selected rounded-crown master. All original trials retained.',
 'rejectedLatestTrial':'sapling-canopy has a visible pale backdrop and is not used; sapling-clean selected instead.',
 'runtimeDesignPixelsPerNativePixel':{'ground':m['scene']['displayScale'],'maximumProp':max(p['scale']*m['scene']['displayScale'] for p in placements)},
 'rgbFromOldDesign':0,'oldDesignUse':'layout coordinates, pond outline and semantic ground masks only',
 'highResolutionFlattenedExport':{'path':str(target),'dimensions':[9216,9216],'sha256':sha(target),'runtimeUsed':False}})
warnings=[]
for file in Q.glob('nav*/nav-report.json'):
 for c in read(file)['checks']:
  if c['status']!='pass':warnings.append({'file':file.relative_to(R).as_posix(),'id':c['id'],'status':c['status'],'value':c['value'],'threshold':c['threshold']})
write(Q/'qa-notices.json',{'publishedNavNoticesVerbatim':warnings,'finalNativeNavigation':read(Q/'native-navigation.json'),
 'finalStandardNotice':next(x for x in warnings if 'nav-masonry-final/' in x['file']),
 'interpretation':'The standard four-neighbour centre sampler reports 10 one-cell pockets. Native eight-direction movement has 341273 standable positions, all connected; all 17 routes complete. These are different algorithms, not a claim of zero standard warnings.',
 'initialPreviewVerifier':'SKIPPED: downloaded Chromium missing. Installed Chrome ran the final scene-preview-masonry-final and all 17 routes passed.',
 'doctor':'python.path WARN (alternate WindowsApps python.exe), optional resvg and unused providers/CLI missing; actual interpreter C:/Python311/python.exe, built-in image_gen succeeded.',
 'creator':'Exit 36, build finished and finish-build completed. Logs retain two trackTimeEnd diagnostics and a build-script worker SIGTERM debug line after script success; compiled source/texture and HTTP checks passed.',
 'devices':'Three desktop Chrome viewport sizes and CDP touch simulation; no physical phone or native touch testing.',
 'otherConcurrentChanges':'Recorded in scope.json, preserved; this task does not certify their complete behavior.'})
contract=read(A/'design-contract.json');contract['finalIntegration']={'name':'沃玛寺庙','runtimeId':'womaForestTemple','resource':'data/maps/woma-forest-temple','world':[144,144],
 'userClarification':'这个作为新的地图','preservedZuma':'womaTemple / zuma-open-sanctuary-installed-20261113 / 256x256','enemySpawns':0};write(A/'design-contract.json',contract)
active=read(R/'art-source/maps/woma-concept-active.json')
if active.get('runtimeInstalledAs',{}).get('mapId')!='womaForestTemple':active['previousRuntimeInstalledAs']=active.get('runtimeInstalledAs')
active['runtimeInstalledAs']={'displayName':'沃玛寺庙','mapId':'womaForestTemple','source':f'art-source/maps/{REV}/registration.json'}
active['runtimeInstalled']=True;active['runtimeArtPolicy']='Independent high-resolution regenerated pieces; the concept is used as layout reference only.';write(R/'art-source/maps/woma-concept-active.json',active)
reg.update(status='installed and verified; standard four-neighbour sampler retains 10 one-cell notices, native connectivity and all routes passed',validation={
 'typecheck':True,'npmTests':True,'creatorExitCode':36,'nativeStandableConnected':341273,'nativeRoutes':17,'nativeTicks':7149,
 'standardSamplerNotice':{'id':'unreachable_walkable_area','value':{'pockets':10,'cells':10},'threshold':'reported'},
 'portableChromeRoutes':17,'browserViewports':[[1280,900],[390,844],[320,568]],'browserErrors':0,'browserWarnings':0,
 'primaryNormalMode':True,'mainAndReviewHTTP':195,'existingZumaPreserved':True,'physicalMobileTested':False})
write(A/'registration.json',reg)
for p in [O,D]:p.mkdir(parents=True,exist_ok=True)
shutil.copy2(Q/'map-overview.png',Q/'woma-temple-overview.png');shutil.copy2(Q/'normal-390-northeast-court.png',Q/'preview-390.png')
report='''沃玛寺庙已作为独立新地图接入，入口为“地图 → 沃玛寺庙”，地址 http://127.0.0.1:9400/?map=womaForestTemple 。祖玛仍为 womaTemple 的 256×256 大雕像版，本任务没有替换它。

新图为 144×144 世界单位，三处遗迹、两处池塘、环路与原设计的树群位置保持。素材逐项通过内置 image_gen 生成：24 次请求全部产出，选用 15 张母图形成 16 类素材槽位；两棵成熟树槽位复用圆树母图。所有原稿和提示词保留，API/CLI 调用为 0。新图 810 件摆放、81 块地面、193 PNG（含墙体/边界裁片与制作留件），运行不使用低清设计图的 RGB。墙段统一砖块尺寸，按长度裁切/拼接。草地、水、树石和墙柱是新生成美术；这是布局复刻，重绘后的树冠与石材细节不承诺像素相同。

运行源标定为 9216×9216、64 像素/世界单位，地面原像素显示为 .76923 设计像素，物件最大 .55821，无需放大源贴片。woma-temple-hd-overview.png 是 9216² 视觉导出，仅用于审阅；游戏仍加载独立贴片并按脚点遮挡。怪物先留空，不复制祖玛首领、掉落或存档规则。世界地图传送未在本任务开放。

typecheck、完整 npm、Creator exit36+finish、主/独立构建的全部193 PNG/新地图与目录/4份完整地图相关TS、两来源195 HTTP SHA均核对。独立 Chrome 的1280/390/320画面、810摆放/736遮挡节点/81地面、17区域、深度排序、键盘及CDP触控模拟、回城往返、全存储重载通过，console/page error和warn为0。9400普通模式另核对沃玛/祖玛独立入口、三处实景及刷新全存储。

实际人物半径 .54，341273 个可站位置全连通，17区实际行走7149 tick；便携预览使用已安装Chrome补做17路线通过。标准4邻采样仍有提示：id=unreachable_walkable_area，value={"pockets":10,"cells":10}，threshold="reported"，file=reports/zuma-individual-hd-tiles-20261113/nav-masonry-final/nav-report.json。不同算法的差异保留，没有声称标准采样零提示。所有已发布历史WARN原文见 qa-notices.json。标准预览自带Chromium缺失而SKIPPED，已安装Chrome补查；设备医生的Python PATH与可选依赖提示、Creator既有计时/工作进程诊断留存。未操作用户正式浏览器/真实存档，未测实体手机或原生触摸，也未认证同期其他任务完整功能。

本任务仅1既有运行JSON（目录）改、新地图/193PNG及meta目录共389项增加，0删除、0自身运行TS或旧PNG修改。同期12项修改和196项新增只留证保留。权威 art-source/maps/woma-forest-temple-active.json；制作历史目录沿用 zuma-individual-hd-tiles-20261113，不表示覆盖祖玛。原 before 不覆盖。

复核：python -X utf8 tools/zuma-individual-hd.py verify / compiled / http_verify / scope；node tools/woma-forest-navigation.cjs；浏览器脚本 tools/woma-forest-browser.cjs、woma-forest-primary.cjs。已安装版不要重复执行 pack/layout/terrain/collision/install/refresh 等制作步骤；不要把旧 womaTemple 当新沃玛或覆盖新版祖玛、城镇、世界图、底栏和存档。
'''
(Q/'README.txt').write_text(report,'utf8')
for folder in [O,D]:
 for f in Q.iterdir():
  if f.is_file() and f.suffix.lower() in ['.png','.jpg','.json','.txt','.log']:shutil.copy2(f,folder/f.name)
 for name in ['registration.json','generation-ledger.json','asset-plan.json','design-contract.json']:shutil.copy2(A/name,folder/name)
 (folder/'prompts').mkdir(exist_ok=True)
 for f in (A/'prompts').glob('*.txt'):shutil.copy2(f,folder/'prompts'/f.name)
print(json.dumps({'newMap':'沃玛寺庙','world':[144,144],'export':str(O/'woma-temple-overview.png'),'nativeOverview':str(target),'QA':'17 native and 17 portable routes, three viewports, primary normal mode','standardNoticeRetained':10},ensure_ascii=False))
