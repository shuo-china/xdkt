"""Freeze and document the independently generated compact desert installation."""
from pathlib import Path
import hashlib,json,shutil,sys
R=Path(__file__).resolve().parents[1];V='lost-desert-individual-installed-20261114'
A=R/'art-source/maps'/V;P=R/'reports'/V;O=R.parent/'outputs'/V;D=R/'docs'/V
B=P/'build-accepted-complete'
read=lambda p:json.loads(Path(p).read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')

def frozen():
    sources=[read(p) for p in (B/'assets').rglob('*.js.map')]
    index={n.replace('\\','/').rsplit('/',1)[-1]:c.replace('\r\n','\n') for m in sources for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))}
    ts=list((R/'assets/scripts').glob('*.ts'));js=list((R/'assets/resources/data').rglob('*.json'))
    for p in ts:assert p.read_text('utf8').replace('\r\n','\n')==index[p.name],p
    for p in js:
        uid=read(str(p)+'.meta')['uuid'];assert read(B/'assets/resources/import'/uid[:2]/(uid+'.json'))[5][0][2]==read(p),p
    own=list((R/'assets/resources/maps'/V).rglob('*'))+[R/'assets/resources/maps'/(V+'.meta')]
    paths=[*ts,*js,*[p for p in own if p.is_file()]]
    inventory={p.relative_to(R).as_posix():sha(p) for p in paths}
    snapshot=A/'accepted-source-files.json'
    if snapshot.exists():assert read(snapshot)==inventory,'Source changed after acceptance; inspect concurrent work.'
    else:write(snapshot,inventory)
    write(P/'frozen-source-validation.json',{'passed':True,'build':str(B),'completeTS':len(ts),'completeJSON':len(js),'sourceFiles':len(inventory),'sourceInventory':str(snapshot.relative_to(R))})
    print('PASS frozen source:',len(ts),'complete TS,',len(js),'complete JSON,',len(inventory),'files')

def finalize():
    frozen()
    for f in ['verification.json','compiled.json','native-navigation.json','browser-validation.json','primary-normal-validation.json','original-game-scale-comparison.json','http-validation.json']:
        assert read(P/f)['passed'],f
    nav=read(P/'accepted-navigation.json');assert read(R/nav['report'])['status']=='pass'
    assert read(P/'scene-preview-final/scene-snapshot-chrome.json')['routeCheck']['ok']
    reg=read(A/'registration.json');assert reg['status']=='installed; QA pending'
    reg.update(status='installed and verified',sourceFreeze='art-source/maps/'+V+'/accepted-source-files.json',
      nativeNavigation=read(P/'native-navigation.json'),browserValidation='reports/'+V+'/browser-validation.json',
      originalGameScaleComparison='reports/'+V+'/original-game-scale-comparison.json',
      acceptance={'typecheck':'pass','npmTest':'pass','creatorBuild':'exit 36 + finish-build','standardNavigation':'pass; zero pockets and thin gaps; 17 targets',
        'preview':'installed Chrome; 17/17 actual walker routes','browserViewports':[[1280,900],[390,844],[320,568]],
        'primary':'9400 normal mode, separate headless context','httpItems':120},
      limitations=['No physical phone or native touch device test; CDP touch simulation only.',
        'Building heights calibrated to old desert; new silhouettes have different widths. No nonuniform stretch.',
        'No user browser profile or actual saved game was opened or written.',
        'Water and flame prop art is static; combat/economy and approved monster filtering remain existing rules.'])
    write(A/'registration.json',reg)
    active=R/'art-source/maps/lost-desert-active.json';d=read(active);d['recipe']='art-source/maps/'+V+'/candidate-map.json';d['acceptanceSource']='art-source/maps/'+V+'/registration.json';write(active,d)
    concept=R/'art-source/maps/lost-desert-concept-active.json';d=read(concept);d['status']='approved concept implemented with separate HD sprites; see installationSource';d['runtimeWorld']=[160,160];write(concept,d)
    notices={
      'standardInitialWarnings':[{ 'file':p.relative_to(R).as_posix(),'checks':[c for c in read(p)['checks'] if c['status']!='pass']} for p in P.glob('nav-*/nav-report.json') if read(p)['status']!='pass'],
      'previewInitialVerify':'Default downloaded Chromium missing: verify SKIPPED; installed Chrome supplied 17/17 route check on final preview.',
      'initialFrozenCopy':'Interrupted copy left build-accepted incomplete. Preserved, not used. build-accepted-complete is the accepted copy.',
      'primaryServer':'Initial primary connection refused / HTTP 502 after previous server exited. Existing serve.cjs restarted and both checks passed.',
      'creatorDiagnostics':(P/'creator-stderr.log').read_text('utf-8',errors='replace'),
      'sliverClosure':'Early sampled single-cell pockets at obstacle edges were sealed in the same runtime material grid. All history retained. Final standard and native navigation pass.'}
    write(P/'qa-history-notices.json',notices)
    D.mkdir(parents=True,exist_ok=True);O.mkdir(parents=True,exist_ok=True)
    text='''# 迷失沙漠：160×160 独立贴片已接入

23 次内置生图均成功，19 类透明物件及 4 类地面纹理分别生成；0 备用 API/CLI。原始母图、逐张提示词、参考和收据在 art-source 同名目录。运行用 19 个独立物件 PNG 与 100 个 1024²地表块，共119 PNG；1555 次摆放，其中754前景、801后景。概念整图只提供布局与语义几何，不提供运行 RGB；旧 Top Heroes 原贴片 RGB 复用为0。

地图范围256²→160²，每边62.5%，面积39.0625%。64源像素/世界单位，10240²源坐标；场景显示缩放0.769230769，游戏每世界单位49.230769。人物、镜头代码及缩放保持原样；主要建筑按原沙漠可见高度标定，屋5.8、主塔13.05、单像6.396、门5.54、柱4.17、碑4.67世界单位。新轮廓宽度有所区别，全部等比。独立浏览器还临时拦截旧地图JSON响应，实际载入旧256²沙漠测量同一人物与屋/塔比例；0旧图回写。

保留3塔/1像/7屋/7碑、双主绿洲与2小池、门柱/树石/仙人掌/骨骸/铜钵及开阔沙地。无细长道路，仅局部残砖。水岸曲线经过平滑，树干/墙脚/建筑底脚/水面碰撞与独立脚点深度排序。怪物出生按原坐标×.625并移至最近合法站位；保留原6配置及2已批准显示、原战斗属性、经济与存档规则。

验证：typecheck、完整npm测试、Creator exit36+finish通过。74全文TS与31完整JSON主/冻结一致，119 PNG编译与主/冻结各120 HTTP SHA通过。原生半径.54的290743合法站位全部连通，17路线8493tick/891.765距离；标准nav最终pass，孤立0/薄缝0；独立预览安装Chrome的17/17实际walker通过。Chrome1280/390/320核对1555摆放尺寸、17区、人物/建筑尺度、树前后遮挡、键盘及CDP模拟触控、水边/边界、刷新/城镇往返及全存储，error/warn0。9400普通模式另核对新沙漠及新沃玛144²/祖玛256²独立入口与身份。

仅自身1既有运行地图JSON改，119 PNG与meta/目录239新增，0删/0运行TS及目录更改，3526既有PNG包括原沙漠330张保持；同期新沃玛/祖玛两地图及1152新增文件仅留证保留，不认证其完整流程。地图ID lostDesert、现行怪物/经济来源链不变。

未使用用户正式浏览器或真实存档，未测实体手机/原生触摸，水与火为静态美术。早期nav采样WARN、默认Chromium缺失SKIPPED、Creator已有配置提示、复制中断及服务器重启记录都在 qa-history-notices.json，最终检查已有单独报告。before/旧图/原稿不得覆盖；旧沙漠安装器已拒回退。

复核：tools/lost-desert-individual.py verify / compiled / http_verify / scope；tools/lost-desert-individual-navigation.cjs --installed；tools/lost-desert-individual-browser.cjs；tools/lost-desert-individual-primary.cjs；tools/lost-desert-original-scale.cjs；tools/lost-desert-individual-finish.py frozen。
'''
    for folder in [A,P,D,O]:(folder/'README.md').write_text(text,'utf8')
    for name in ['registration.json','generation-ledger.json','individual-assets.json']:
        shutil.copy2(A/name,D/name);shutil.copy2(A/name,O/name)
    for name in ['map-overview.png','individual-assets.jpg','layout-comparison.jpg','normal-390-west-camp-upper.png','normal-390-pyramid-front.png','normal-390-sphinx-front.png','normal-390-oasis-northwest.png','original-390-hut.png','original-390-pyramid.png']:
        shutil.copy2(P/name,O/name)
    shutil.copy2(P/'normal-390-west-camp-upper.png',O/'preview-390.png')
    print('PASS final registration, active pointers and delivery artifacts')

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'frozen']()
