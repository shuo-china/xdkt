"""Package verified final artifacts without overwriting before/frozen builds."""
from pathlib import Path
import hashlib,json,shutil,runpy
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];REV='public-modal-paper-direct-20261113';DETAIL='equipment-detail-pixel-faithful-20261113'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV;OUT=ROOT.parent/'outputs'/REV
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
runpy.run_path(str(ROOT/'tools/public-modal-paper-direct.py'))['verify']()
runpy.run_path(str(ROOT/'tools/equipment-detail-exact.py'))['verify']()
browser=read(REPORT/'browser-validation.json');assert browser['status']=='pass' and browser['storageUnchanged'] and not browser['logs']
assert browser['noNativeOverlay'] and browser['html']['pseudoContent']=='none' and browser['html']['background']=='rgba(0, 0, 0, 0)'
assert all(v['action']['h']>=44 for v in browser['viewports'])
proof=read(ROOT/'reports/public-modal-paper-peach-20261113/current-build-creator-paper-direct-final.json');assert proof['status']=='pass' and proof['currentTS']==73
http=read(ROOT/'reports'/DETAIL/'http.json');assert http['status']=='pass' and len(http['checks'])==158
im=Image.open(REPORT/'detail-390.png').convert('RGB');samples={str(p):im.getpixel(p) for p in [(50,480),(190,480),(338,480)]}
assert all(max(abs(a-b) for a,b in zip(c,(247,223,206)))<=1 for c in samples.values()),samples
save(REPORT/'paper-screen-pixels.json',{'status':'pass','sourcePngRgb':[247,223,206],'samples':samples,'maxGpuRoundingPerChannel':1})
save(ART/'creation/receipt.json',{'route':'built-in image_gen, one edit, no API/CLI fallback','generatedSource':'D:/Codex/Home/generated_images/01a1d4bb-b090-7832-a24a-7a1abb023a52/exec-91595a2d-618e-42af-8ee0-3a68b64853bf.png','generatedSha256':sha(ART/'creation/generated-edit.png'),'prompt':'prompt.txt','finalMaster':'../master/panel.png','finalSha256':sha(ART/'master/panel.png'),'paperMask':'../master/paper-mask.png','originalProtectedPixelsFrom':'../before/assets/resources/art/scene-modal-template-topheroes-20261113/panel.png'})
shutil.copy2(ROOT/'reports'/DETAIL/'design-qa.md',ROOT/'design-qa.md')
shutil.copy2(ROOT/'reports'/DETAIL/'design-qa.md',ROOT/'docs'/(DETAIL+'.md'))
for p in ['source.json']:
    path=ROOT/'art-source/ui'/DETAIL/p;d=read(path);d['paperColorSource']='art-source/ui/'+REV+'/registration.json';save(path,d)
path=ROOT/'art-source/ui/equipment-detail-active.json';d=read(path);d['paperColorSource']='art-source/ui/'+REV+'/registration.json';save(path,d)
summary={'status':'pass','revision':REV,'sharedPaper':'#f7dfce','implementation':'Existing panel.png paper pixels directly recolored. Native Graphics/HTML pseudo-element overlays removed.','paper':read(REPORT/'scope.json'),'build':read(ROOT/'reports'/DETAIL/'stable-build.json'),'currentSourceGate':proof,'httpIdentities':158,'typecheck':'pass','npmTest':'pass','creatorExit':36,'finishBuild':'pass','browser':browser,'userFormalBrowserOrSavesOperated':False,'physicalPhoneTested':False}
save(REPORT/'final-summary.json',summary);save(ART/'final-summary.json',summary)
for p in REPORT.iterdir():
    if p.is_file() and p.suffix in ['.json','.md','.png']:
        OUT.mkdir(parents=True,exist_ok=True);shutil.copy2(p,OUT/p.name)
for rel in ['tools/public-modal-paper-direct.py','tools/public-modal-paper-direct.ps1','tools/public-modal-paper-direct-finalize.py','tools/public-modal-build-current.py','docs/'+REV+'.md']:
    p=ART/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
shutil.copy2(ART/'master/panel.png',OUT/'panel.png');shutil.copy2(ART/'creation/prompt.txt',OUT/'prompt.txt')
detail_out=ROOT.parent/'outputs'/DETAIL;detail_out.mkdir(parents=True,exist_ok=True)
for name in ['design-qa.md','source.json']:
    src=(ROOT/'reports'/DETAIL/name) if name.endswith('.md') else ROOT/'art-source/ui'/DETAIL/name
    shutil.copy2(src,detail_out/name)
shutil.copy2(REPORT/'detail-390.png',detail_out/'after-390.png')
shutil.copy2(ROOT/'reports'/DETAIL/'matched-reference-direct-390.png',detail_out/'matched-reference-direct-390.png')
for name in ['compiled-primary.json','compiled-stable.json','http.json','browser-validation.json','typography-final-validation.json','reference-geometry.json','interactions.json','catalog.json']:
    shutil.copy2(ROOT/'reports'/DETAIL/name,detail_out/name)
save(detail_out/'final-summary.json',{'status':'pass','revision':DETAIL,'paperColorSource':REV,'detailWidthRatio':0.84,'reference':'E:/game/outputs/equipment-detail-three-styles-20261113/displayed-3.png','latestScreenshot':'after-390.png','sameStateComparison':'matched-reference-direct-390.png','oldGoldComparisonFiles':'Historical pre-color captures only; see current paperColorSource and latestScreenshot.','currentBuild':summary['build']})
prefix=('Project 公共弹窗底色当前为 `public-modal-paper-direct-20261113`：用户纠正必须直接改素材，禁止覆盖层。现原 `scene-modal-template-topheroes-20261113/panel.png` 纸面直接为精确不透明#f7dfce，1363555纸面像素精确RGBA、209309边框/外部像素逐值保持；1024×1536、meta/UUID与独立关闭PNG不变。已删除ModalPaper Graphics及HTML ::before，HTML背景透明，仅读取同一PNG。自身仅1PNG+2TS既有运行改、0运行增删，其他PNG/地图/城镇/经济不改；内置image_gen1次原稿和提示词、原纸面蒙版及精确色收尾、before/被拒覆盖方案全部保留，无CLI/API。typecheck/完整npm/Creator36+finish、9相关完整TS/71装备PNG/3JSON/原图字体、发布前当前73TS/29JSON/718并发PNG一致性及两origin158 HTTP通过；独立IAB9539实际390/320/1280、原生详情/HTML地图、关闭及全存储保持，error warn0，未操作正式浏览器/真实存档或实体手机。权威modal-template-active.paperColorSource指同名registration；源/docs/reports/outputs同名，tools/public-modal-paper-direct.py verify与equipment-detail-exact.py compiled/http_verify复核。旧颜色核验转当前，勿恢复黄金纸面、运行覆盖层或旧构建。\n\n'
'Project 装备详情当前为 `equipment-detail-pixel-faithful-20261113`：按本聊天实际第三张displayed-3原图内部坐标[43,260,892,1248]复刻，去原私有标题/右上X，用公共框与独立返回。宽度上限画布84%居中，两边留空；详情独立大主图按原稿，其他全游戏124框/60%主体规则不变。原图切片/原SourceHanBold字体保留字节，71实际装备图逐项验证；9锚点几何误差约1e-13CSSpx，原生字体与生成文字仍有轻微栅格差，不冒称生成字像素相同。真实等级/基本/附加属性及穿戴替换逻辑不造数值，原稿60/准确幸运仅隔离显示核对后恢复。仅2既有运行改+5资源/meta增，0本详情旧PNG改；公共纸面另由public-modal-paper-direct登记。四尺寸320短/320长/390/1280、71图、8基本3附加滚动632、真实穿戴替换/戒指项链/血石/暂停存储通过；新PNG最终三尺寸与两HTTP身份复核。源/docs/reports/outputs同名，equipment-detail-active指同名source，旧详情verify转当前、旧安装拒覆盖；before与前版近似/字体/覆盖失败历史保留。勿回退近似小主图、贴满左右、系统字体或恢复私有标题X；全城镇/地图并发内容保持。\n\n')
agents=ROOT.parent/'AGENTS.md';data=agents.read_bytes()
if not data.startswith(prefix.encode('utf-8')):agents.write_bytes(prefix.encode('utf-8')+data)
print('PASS packaged final direct-PNG screenshots, QA, immutable source receipts and current instructions')
