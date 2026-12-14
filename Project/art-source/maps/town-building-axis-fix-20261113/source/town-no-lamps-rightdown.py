"""Remove town lamps and correct the weapon shop/NPCs to U+ (down-right)."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,importlib.util
ROOT=Path(__file__).resolve().parents[1];REV='town-no-lamps-rightdown-20261113';ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;EDITOR=ROOT/'tools/town-map-editor';TARGET=EDITOR/'versions/town-editor-reference-axis-20261113/public';PUB=OUT/'editor/public';IDS=['smith-building','smith-npc','weapon-seller-npc']
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def prepare():
    assert not ART.exists(),'Immutable before already exists'
    (ART/'before').mkdir(parents=True);REPORT.mkdir(parents=True,exist_ok=True);shutil.copytree(TARGET,PUB)
    for name in ['scene.json','app.js','preview/data.json']:(ART/'before'/name).parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(TARGET/name,ART/'before'/name)
    shutil.copyfile(EDITOR/'registration.json',ART/'before/registration.json')
    shutil.copyfile(ROOT/'art-source/maps/town-service-districts-20261113/before/town-harmony-nav.py',ART/'before/town-harmony-nav.py')
    s=read(TARGET/'scene.json');refs={s['background'],*[p['src'] for e in s['entities'] for p in e['sprites']],*[p['src'] for p in s['fixedProps']]};save(ART/'unchanged-png-sha256.json',{p:sha(TARGET/p) for p in refs});save(ART/'input.json',{'gameMapSha256':sha(ROOT/'assets/resources/data/maps/mengzhong.json')})
    s['fixedProps']=[p for p in s['fixedProps'] if p['role']!='lamp'];s['grid']['blockedCells']=[p for p in s['grid']['blockedCells'] if p['reason'] not in ['lamp','路灯']];s['harmony'].update(lampPlacements=[],weaponFacing='u+');s['presentationRevision']=REV;s['presentationCorrection']={'revision':REV,'facingRightDownIds':IDS,'preserveSavedPositions':True}
    for rows in [s['entities'],s['initialLayout']['entities']]:
        for e in rows:
            if e['id'] in IDS:e.update(flip=False,facingAxis='u+',rotation=0)
    save(PUB/'scene.json',s)
    a=(PUB/'app.js').read_text(encoding='utf8').replace('sourceRevision:scene.sourceRevision,','sourceRevision:scene.sourceRevision,presentationRevision:scene.presentationRevision,')
    a=a.replace("grid=TownGrid.model(scene);\n // Planning","grid=TownGrid.model(scene);let restoredPresentation=null;\n // Planning")
    a=a.replace("state=grid.validate(JSON.parse(modern));","const doc=JSON.parse(modern);state=grid.validate(doc);restoredPresentation=doc.map?.presentationRevision;")
    a=a.replace("state=grid.validate(await result.json());","const doc=await result.json();state=grid.validate(doc);restoredPresentation=doc.map?.presentationRevision;")
    marker=' const assets=new Set('
    correction=""" // Apply this requested facing correction once, preserving the user's cells.
 if(scene.presentationCorrection&&restoredPresentation!==scene.presentationRevision){
  const backup=KEY+'-before-'+scene.presentationRevision;if(modern&&!localStorage.getItem(backup))localStorage.setItem(backup,modern);
  const ids=new Set(scene.presentationCorrection.facingRightDownIds);state.entities=state.entities.map(e=>ids.has(e.id)?grid.located({...e,flip:false},e.col,e.row):e);
 }
"""
    assert a.count(marker)==1;a=a.replace(marker,correction+marker);(PUB/'app.js').write_text(a,encoding='utf8')
    print('prepared zero lamps and U+ weapon group; saved positions preserved')
def nav():
    spec=importlib.util.spec_from_file_location('service',ROOT/'tools/town-service-districts.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.REV=REV;m.ART=ART;m.OUT=OUT;m.REPORT=REPORT;m.PUB=PUB;m.nav()
def verify(pub=TARGET):
    if pub==TARGET and read(pub/'scene.json').get('sourceRevision') in ['town-plot-building-style-20261113','town-building-axis-fix-20261113']:
        m=module_current();m.installed();return
    s=read(pub/'scene.json');old=read(ART/'before/scene.json');assert s['presentationRevision']==REV and not any(p['role']=='lamp' for p in s['fixedProps']);assert s['fixedProps']==[p for p in old['fixedProps'] if p['role']!='lamp']
    assert s['layoutNamespace']==old['layoutNamespace'] and s['grid']['id']==old['grid']['id'] and s['grid']['allowOccupiedPlacement']
    for e,b in zip(s['entities'],old['entities']):
        assert e['id']==b['id'];q=deepcopy(b)
        if e['id'] in IDS:q.update(flip=False,facingAxis='u+',rotation=0)
        assert e==q,e['id']
    for p,v in read(ART/'unchanged-png-sha256.json').items():assert sha(pub/p)==v,p
    assert sha(ROOT/'assets/resources/data/maps/mengzhong.json')==read(ART/'input.json')['gameMapSha256']
    print(json.dumps({'status':'pass','lamps':0,'weaponShopAndNpcsFacing':'u+','allPlacementsAndPngsUnchanged':True,'cacheAndSaveNamespaceUnchanged':True,'gameMapUnchanged':True}))
def install():
    assert read(REPORT/'verification.json')['status']=='pass' and read(REPORT/'navigation.json')['status']=='pass';assert not (ART/'registration.json').exists();verify(PUB)
    for name in ['scene.json','app.js','preview/data.json']:assert sha(TARGET/name)==sha(ART/'before'/name),name
    for name in ['scene.json','app.js','preview/data.json']:shutil.copyfile(PUB/name,TARGET/name)
    r=read(ART/'before/registration.json');previous=deepcopy(r);r.update(version=REV,source=str(ART),reports=str(REPORT),previousSource=previous,scope='editor-only; zero lamps and weapon shop/two NPCs face down-right; saved cells unchanged')
    r['sourceFiles']={name:sha(TARGET.parent/name) for name in r['sourceFiles']}
    for p in [ART/'registration.json',EDITOR/'registration.json',TARGET.parent/'registration.json']:save(p,r)
    verify()
def module_current():
    spec=importlib.util.spec_from_file_location('town_plot',ROOT/'tools/town-plot-building-style.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def installed():verify()
def finalize():
    assert read(REPORT/'verification.json')['status']=='pass';verify()
    from PIL import Image
    image=Image.open(OUT/'town-overview-6144.png').convert('RGB').crop((160,1180,5984,5140));image.thumbnail((1920,1400),Image.Resampling.LANCZOS);image.save(OUT/'town-overview.jpg',quality=94)
    save(ART/'before-file-sha256.json',{str(p.relative_to(ART/'before')):sha(p) for p in (ART/'before').rglob('*') if p.is_file()})
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'before/registration.json'),'newImagesGenerated':0,'removedVisibleLamps':8,'weaponGroupFacing':'u+','pngsUnchanged':read(ART/'unchanged-png-sha256.json'),'savedPositionsAndNamespacePreserved':True,'oneTimeCorrectionBacksUpOriginalCache':True,'formalGameAndUserSavesUnchanged':True})
    (ART/'source').mkdir(exist_ok=True)
    for name in ['town-no-lamps-rightdown.py','town-no-lamps-rightdown-test.cjs','town-no-lamps-walk-test.cjs']:shutil.copyfile(ROOT/'tools'/name,ART/'source'/name)
    save(REPORT/'qa-history.json',{'resolved':['Initial parallel headless cold loads timed out; sequential editor and preview runs passed','Mobile test opened inspector before accessing hidden grid checkbox'],'finalPageErrors':0,'userBrowserOperated':False,'formalLayoutsWritten':False})
    text=f'''# 城镇去灯与右下朝向

`{REV}`：当前编辑器移除8盏路灯及其预览碰撞，武器铺、武器商人、强化铁匠三者统一为右下U+，覆盖上版V+的解释。PNG、坐标、比例、人物和道具组合、两座独立篱笆院、城墙、道路和池塘保持。没有生成新图。

18768入口、18774后端、grid ID、缓存键与保存目录沿用。旧17物件缓存或旧保存首次载入本次修正时，只修正三者朝向，保留用户坐标，旧缓存独立备份；导出携带presentationRevision，随后用户主动翻面可正常保存和恢复。没有读取或操作用户正式浏览器。

独立Chrome1280/390/320零路灯/右下方向/旧缓存位置保留与备份/保存重载/冷恢复通过，页面异常0。原始PNG全部SHA保持，正式mengzhong地图SHA保持。预览实际角色半径.54，25887采样全部连通，7服务/传送石/池塘/两院门共11路线，三尺寸每组4189步身体检查通过。预览额外9像素余量排除原有6边界采样，单列于导航报告。未接入正式游戏、未修改用户存档或售卖经济，未运行Creator构建。

总览：E:/game/outputs/{REV}/town-overview.jpg；近景：E:/game/Project/reports/{REV}/weapons-rightdown.png。来源继承上版，before不可覆盖。tools/town-no-lamps-rightdown.py verify 可复核，旧installed核对转发当前。
'''
    (ROOT/'docs'/f'{REV}.md').write_text(text,encoding='utf8')
    note=f'Project 城镇编辑器当前修正为 `{REV}`：用户明确“灯先去掉，武器铺和武器NPC朝右下”，覆盖上版8灯/V+。当前固定路灯0，移除其预览碰撞；武器铺、武器商人、强化铁匠统一U+，不再依据旧红线推断V+。三者坐标/比例/PNG与组合、其余17项、两座左侧篱笆院、墙/路/池塘保持。18768/18774及缓存保存目录不变，首次恢复旧缓存只修朝向并备份、保留用户位置；新导出presentationRevision标记允许后续手动翻面正常保存。独立Chrome1280/390/320旧缓存迁移/右下/无灯/保存重载冷恢复通过error0；实际半径.54的25887站位连通，11路线各三尺寸4189步身体检查通过，PNG和正式地图SHA保持。0生图/API，未操作正式浏览器/写用户布局/改游戏经济或Creator构建；源/docs/reports/outputs同名，before不可覆盖，tools/town-no-lamps-rightdown.py verify、旧installed可核对。后续勿恢复路灯或擅自翻回左下。\n\n'
    p=ROOT.parent/'AGENTS.md';old=p.read_text(encoding='utf-8-sig')
    if not old.startswith(f'Project 城镇编辑器当前修正为 `{REV}`'):p.write_text(note+old,encoding='utf-8-sig')
    print('archived correction and delivery')
if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
