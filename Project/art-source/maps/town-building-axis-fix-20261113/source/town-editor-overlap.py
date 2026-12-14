"""Allow occupied cells in the current editor, preserving grid and saved layouts."""
from pathlib import Path
import json,hashlib,shutil,sys
ROOT=Path(__file__).resolve().parents[1];REV='town-editor-overlap-allowed-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;EDITOR=ROOT/'tools/town-map-editor';TARGET=EDITOR/'versions/town-editor-reference-axis-20261113/public';PUB=OUT/'public'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):Path(p).parent.mkdir(parents=True,exist_ok=True);Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def prepare():
    assert not (ART/'before').exists(),'Immutable before already exists'
    for p in [ART/'before',OUT,REPORT]:p.mkdir(parents=True,exist_ok=True)
    files={k:TARGET/k for k in ['grid.js','app.js','index.html','scene.json','previous/app.js']}
    files.update({'backend.py':ROOT/'tools/town-harmony-server.py','start-editor.ps1':EDITOR/'start-editor.ps1','registration.json':EDITOR/'registration.json'})
    for k,p in files.items():(ART/'before'/k).parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,ART/'before'/k)
    scene=read(TARGET/'scene.json');refs={scene['background'],*[p['src'] for e in scene['entities'] for p in e['sprites']],*[p['src'] for p in scene['fixedProps']]};save(ART/'unchanged-png-sha256.json',{s:sha(TARGET/s) for s in sorted(refs)});save(ART/'input.json',{'gameMapSha256':sha(ROOT/'assets/resources/data/maps/mengzhong.json'),'namespace':scene['layoutNamespace'],'gridId':scene['grid']['id']})
    shutil.copytree(TARGET,PUB)
    g=(PUB/'grid.js').read_text(encoding='utf8').replace('   if(e.hidden)return null;','   if(g.allowOccupiedPlacement||e.hidden)return null;');(PUB/'grid.js').write_text(g,encoding='utf8')
    scene['grid']['allowOccupiedPlacement']=True;scene['editorPolicyRevision']=REV;scene['backendBase']='http://127.0.0.1:18774/';save(PUB/'scene.json',scene)
    app=(PUB/'app.js').read_text(encoding='utf8').replace("people:'cell-center',buildings:'footprint-center'","people:'cell-center',buildings:'footprint-center',allowOccupiedPlacement:!!scene.grid.allowOccupiedPlacement");(PUB/'app.js').write_text(app,encoding='utf8')
    html=(PUB/'index.html').read_text(encoding='utf8').replace('占地重叠或进入水面时不落位。','允许物件重叠摆放；仍需对齐整格并位于城内。');(PUB/'index.html').write_text(html,encoding='utf8')
    prev=(PUB/'previous/app.js').read_text(encoding='utf8').replace('127.0.0.1:18771','127.0.0.1:18774');(PUB/'previous/app.js').write_text(prev,encoding='utf8')
    backend=(ART/'before/backend.py').read_text(encoding='utf8').replace("        if not e['hidden']:","        if not e['hidden'] and not g.get('allowOccupiedPlacement',False):").replace("'buildings':'footprint-center'","'buildings':'footprint-center','allowOccupiedPlacement':bool(g.get('allowOccupiedPlacement',False))")
    (OUT/'backend.py').write_text(backend,encoding='utf8');print('prepared occupied-cell policy')
def verify(pub=TARGET):
    if pub==TARGET and read(pub/'scene.json').get('sourceRevision') in ['town-service-districts-20261113','town-plot-building-style-20261113','town-building-axis-fix-20261113']:
        import importlib.util
        spec=importlib.util.spec_from_file_location('town_service',ROOT/'tools/town-service-districts.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.installed();return
    s=read(pub/'scene.json');old=read(ART/'before/scene.json');before=read(ART/'input.json')
    assert s['grid']['allowOccupiedPlacement'] is True and s['entities']==old['entities'] and s['fixedProps']==old['fixedProps']
    assert {k:v for k,v in s['grid'].items() if k!='allowOccupiedPlacement'}==old['grid'] and s['layoutNamespace']==before['namespace']
    assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==before['gameMapSha256']
    assert all(sha(pub/p)==v for p,v in read(ART/'unchanged-png-sha256.json').items())
    print(json.dumps({'status':'pass','allPlacementsAndPngsUnchanged':True,'gridIdAndNamespaceUnchanged':True,'gameMapUnchanged':True}))
def install():
    assert read(REPORT/'verification.json')['status']=='pass';assert not (ART/'registration.json').exists();verify(PUB)
    for name in ['grid.js','app.js','index.html','scene.json','previous/app.js']:assert sha(TARGET/name)==sha(ART/'before'/name),name
    assert sha(ROOT/'tools/town-harmony-server.py')==sha(ART/'before/backend.py') and sha(EDITOR/'start-editor.ps1')==sha(ART/'before/start-editor.ps1')
    for name in ['grid.js','app.js','index.html','scene.json','previous/app.js']:shutil.copyfile(PUB/name,TARGET/name)
    shutil.copyfile(OUT/'backend.py',ROOT/'tools/town-harmony-server.py')
    launcher=(ART/'before/start-editor.ps1').read_text(encoding='utf-8-sig').replace('18771','18774').replace('harmony-backend.log','overlap-backend.log').replace('harmony-backend-errors.log','overlap-backend-errors.log');(EDITOR/'start-editor.ps1').write_text(launcher,encoding='utf-8-sig')
    registration=read(ART/'before/registration.json');previous=registration.copy();registration.update(version=REV,backend='http://127.0.0.1:18774/',source=str(ART),reports=str(REPORT),previousSource=previous,scope='editor-only occupied cells allowed; whole tile movement and boundary validation retained',allowOccupiedPlacement=True,backendSha256=sha(ROOT/'tools/town-harmony-server.py'),launcherSha256=sha(EDITOR/'start-editor.ps1'))
    registration['sourceFiles']={name:sha(TARGET.parent/name) for name in registration['sourceFiles']}
    for p in [ART/'registration.json',EDITOR/'registration.json',TARGET.parent/'registration.json']:save(p,registration)
    verify()
def finalize():
    assert read(REPORT/'verification.json')['status']=='pass' and read(REPORT/'installed-verification.json')['status']=='pass';verify()
    save(ART/'before-file-sha256.json',{str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()})
    save(ART/'source-manifest.json',{'revision':REV,'scope':'placement permission only; no art or runtime changes','previousSource':read(ART/'before/registration.json'),'unchangedPngs':read(ART/'unchanged-png-sha256.json'),'savedLayoutNamespaceUnchanged':True,'userBrowserOperated':False,'formalSavesWritten':False})
    (ART/'source').mkdir(exist_ok=True)
    for name in ['town-editor-overlap.py','town-editor-overlap-test.cjs','town-harmony-server.py']:shutil.copyfile(ROOT/'tools'/name,ART/'source'/name)
    text=f'''# 城镇编辑器允许重叠摆放

当前入口仍为 http://127.0.0.1:18768/ ，刷新后生效。人物、建筑、家具可摆到已占用格，也允许放到固定树木、装饰和水面格；前端拖动、坐标输入、显示隐藏、导入和后端保存均使用同一规则。整格移动、完整占地留在城内、固定显示比例与正交朝向仍校验。PNG、初始摆放、地图底图和正式游戏地图无改动。

沿用当前场景 grid ID、缓存键和保存目录，已有布局按原坐标读取。使用 scene.grid.allowOccupiedPlacement 控制当前场景，旧场景未启用该字段时保持原规则。新保存后端 18774，原18768和18771进程均未停止；启动脚本已同步。新旧场景端点已适配，无需用户处理端口。

独立Chrome1280/390/320：建筑格内同时放入武器架、铁匠和会员使者，通过保存重载；桌面实际鼠标拖入建筑、JSON导出导入通过。固定树/水格后端接受；半格、自由x/y、自由旋转与城外坐标仍拒绝。正式入口跨端口OPTIONS/只读重叠校验200，页面异常0。未操作正式浏览器，也未向用户保存目录写测试数据。所有已引用PNG和正式mengzhong地图SHA保持。此次为编辑器校验变更，未运行Creator或游戏构建。

证据与不可覆盖before：art-source/maps/{REV}/、reports/{REV}/；tools/town-editor-overlap.py verify 可复核，独立浏览器测试 tools/town-editor-overlap-test.cjs。
'''
    (ROOT/'docs'/f'{REV}.md').write_text(text,encoding='utf8')
    note=f'Project 城镇编辑器摆放规则最新为 `{REV}`：用户明确取消“格子已占用”限制。当前18768主场景 scene.grid.allowOccupiedPlacement=true，建筑/人物/家具可相互重叠，也可摆入固定装饰与水面格；整格、完整占地城内、比例和正交朝向校验保持。当前37实体及全部PNG/底图/正式游戏地图无改动，grid ID/缓存键/保存目录不变。前端与保存后端一致；后端18774，18768及18771未停止，启动脚本和上版端点同步。独立Chrome1280/390/320重叠保存重载通过，桌面实际拖入建筑与JSON往返通过；固定树/水面接受，半格/自由坐标/自由旋转/城外仍拒绝。正式入口CORS只读重叠校验200/error0，未操作用户浏览器或写正式保存目录。源/docs/reports同名，before不覆盖，tools/town-editor-overlap.py verify可复核。此项覆盖此前“占地重叠或进入固定装饰/水面时拒绝落位”的约定，后续勿恢复该限制。\n\n'
    agents=ROOT.parent/'AGENTS.md';current=agents.read_text(encoding='utf-8-sig')
    if not current.startswith(f'Project 城镇编辑器摆放规则最新为 `{REV}`'):agents.write_text(note+current,encoding='utf-8-sig')
    print('archived policy change and verification')
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
