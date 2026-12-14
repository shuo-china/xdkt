from pathlib import Path
import json,shutil,runpy
ROOT=Path(__file__).resolve().parents[1];REV='equipment-detail-compact-autoheight-20261113'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV;OUT=ROOT.parent/'outputs'/REV
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
runpy.run_path(str(ROOT/'tools/equipment-detail-compact.py'))['verify']()
b=read(REPORT/'browser-validation.json');assert b['status']=='pass' and b['storageUnchanged'] and not b['logs']
c=read(REPORT/'catalog.json');assert c['status']=='pass' and c['count']==71
m=read(REPORT/'responsive.json')
assert all(r['empty']['snapshot']['sections']['additional']==[] and not r['empty']['snapshot']['design']['additionalVisible'] for r in m)
assert all(r['empty']['surface']['h']<r['full']['surface']['h'] for r in m)
assert all(r[k][v]['h']>=43.999 for r in m for k in ['empty','full'] for v in ['action','close'])
h=read(REPORT/'http.json');assert h['status']=='pass' and len(h['checks'])==160
for n in ['compiled-primary.json','compiled-stable.json']:assert read(REPORT/n)['status']=='pass'
assert '**Final result: passed**' in (REPORT/'design-qa.md').read_text()
shutil.copy2(REPORT/'design-qa.md',ROOT/'design-qa.md')
summary={'status':'pass','revision':REV,'source':'selected/reference.png','widthChange':{'before':.84,'after':.72,'shrinkPercent':14.2857142857},
    'autoHeight':True,'hideEntireEmptyAdditionalGroup':True,'sharedShellAndExistingPngsUnchanged':True,'referenceDisplayLevel60':True,'generationCalls':0,
    'scope':read(REPORT/'scope.json'),'browser':b,'viewports':m,'catalogImages':71,'httpChecks':160,'typecheck':'pass','npmTest':'pass','creatorExit':36,'finishBuild':'pass',
    'frozenBuild':read(REPORT/'stable-build.json'),'primaryUiSourceVerified':True,
    'publication':'Stale stage rejected due concurrent CharacterPanelFaithful/MengzhongWorldMap edits. Existing newer primary already included all nine final relevant UI modules and was adopted after compile/native/JSON and HTTP identity checks; no stale full-build promotion.',
    'concurrentWorldMap':'The global primary check observed a newer unrelated MengzhongWorldMap source. Its work is preserved and not functionally certified here.',
    'primaryScreenshot':'reference-item-no-extra-390.png','sameStateComparison':'reference-comparison.png','physicalPhoneTested':False,'userFormalBrowserOrRealSavesOperated':False}
save(REPORT/'final-summary.json',summary);save(ART/'final-summary.json',summary)
save(REPORT/'qa-history/history.json',{'footerP2':'First pass had insufficient visible bottom paper; added 14 design units for shared source alpha margin.',
    'resizeP2':'Live 390-to-320 resize retained stale HUD height and compressed content. An attempted wait timed out; actual Cocos canvas resize repair fixed it. Final open-resize circular close and aspect pass.',
    'rejectedStage':'E:/game/Project/build/web-desktop-compact-detail-stage remains historical and is not served. Main UI adopted only after current related source and HTTP proofs.',
    'fixtures':'Reference +5/accuracy/luck and long-row previews are display-only and were restored; no item was issued or roll/save edited.',
    'builds':'creator-final and creator-padded-final are historical; creator-resize-final is the validated isolated UI build.'})
for p in REPORT.iterdir():
    if p.is_file() and p.suffix in ['.json','.png','.md']:OUT.mkdir(parents=True,exist_ok=True);shutil.copy2(p,OUT/p.name)
for rel in ['source.json','atlas-extraction.json']:
    shutil.copy2(ART/rel,OUT/rel)
shutil.copy2(ART/'selected/reference.png',OUT/'selected-reference.png')
for rel in ['tools/equipment-detail-compact.py','tools/equipment-detail-compact-finalize.py','tools/equipment-detail-test.cjs','docs/'+REV+'.md']:
    p=ART/rel;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,p)
agents=ROOT.parent/'AGENTS.md';old=agents.read_bytes()
prefix=('Project 装备详情当前为 `equipment-detail-compact-autoheight-20261113`：用户最新附541×740图要求文案也复刻、无附加不显示、自动高度且整体缩小。原PNG字节作新atlas、原粗体沿用；宽84%→72%（缩小14.29%），图字行按钮同比。无附加整组/占位消失；自然高1基本0附加511、1基本3附加754（含公共框底alpha留白14），多行增长，短屏才滚动、操作区固定。天龙60级仅按用户原图显示，不新设等级限制；范围用ASCII连字符，准确/幸运/+5/+2/+1只作隔离对照不写极品或存档。公共模板及直接PNG底色#f7dfce/独立返回/全部旧PNG与共享124框不改。活动详情沿人物页既有方式同步Cocos画布，修复开窗resize压扁，销毁释放监听。自身3既有运行改（2TS+1JSON）/5增（helper及meta、新原图PNG及meta/目录），0删除/0生图API或CLI。typecheck/完整npm/Creator36+finish、9相关完整TS/76PNG字体/3JSON及两来源160HTTP通过；冻结74TS/30JSON/718并发PNG通过，拒绝会回退同期人物与世界图的旧整包，核验采用已含本UI的新版主构建；同期世界图更新只保留、不认证其流程。独立IAB9539四尺寸/71图/0及3附加/8基本3附加滚到底/开窗跨尺寸/真实替换和返回/全存储保持通过error warn0。未操作正式浏览器或真实存档、未测实体手机。equipment-detail-active指同名source；源/docs/reports/outputs同名，tools/equipment-detail-compact.py verify/compiled/http_verify核验，旧详情检查转当前且旧安装拒覆盖。参考图、before、三份构建与边距/resize/并发拒发布历史保留；勿恢复空附加标题、暂无文案、固定大留白、84%宽或纸面覆盖层。\n\n').encode('utf-8')
if not old.startswith(prefix):
    backup=ART/'AGENTS-at-finalize.md'
    if not backup.exists():backup.write_bytes(old)
    agents.write_bytes(prefix+old)
print('PASS final QA, selected source, current UI HTTP proofs, screenshots and source instructions packaged')
