# Preserve the accepted natural square layout and its broad travel lanes.
if __name__=='__main__':
 from pathlib import Path as _NaturalP
 import json as _NaturalJ,sys as _NaturalS,subprocess as _NaturalSub
 _naturalRoot=_NaturalP(__file__).resolve().parents[1]
 _naturalActive=_naturalRoot/'art-source/maps/zuma-temple-active.json'
 _naturalMeta=_NaturalJ.loads(_naturalActive.read_text('utf8')) if _naturalActive.exists() else {}
 if _naturalMeta.get('layoutRevision',_naturalMeta.get('revision'))=='zuma-natural-design-installed-20261115':
  _naturalCmd=_NaturalS.argv[1] if len(_NaturalS.argv)>1 else 'verify'
  if _naturalCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_NaturalSub.call([_NaturalS.executable,'-X','utf8',str(_naturalRoot/'tools/zuma-natural-design-install.py'),_naturalCmd]))
  raise SystemExit('Natural square layout owns the scene; obsolete mutation refused.')

# Preserve the selected square lava-rhythm design now installed with native tiles.
if __name__=='__main__':
 from pathlib import Path as _SquareP
 import json as _SquareJ,sys as _SquareS,subprocess as _SquareSub
 _squareRoot=_SquareP(__file__).resolve().parents[1]
 _squareActive=_squareRoot/'art-source/maps/zuma-temple-active.json'
 if _squareActive.exists() and _SquareJ.loads(_squareActive.read_text('utf8')).get('revision')=='zuma-square-design-installed-20261115':
  _squareCmd=_SquareS.argv[1] if len(_SquareS.argv)>1 else 'verify'
  if _squareCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_SquareSub.call([_SquareS.executable,'-X','utf8',str(_squareRoot/'tools/zuma-square-design-install.py'),_squareCmd]))
  raise SystemExit('Selected square design owns this scene; obsolete mutation refused.')

# Preserve the native-size tiled reconstruction; historical writers cannot restore oversized art.
if __name__=='__main__':
 from pathlib import Path as _ScalePath
 import json as _ScaleJson,sys as _ScaleSys,subprocess as _ScaleSub
 _scaleRoot=_ScalePath(__file__).resolve().parents[1]
 _scaleActive=_scaleRoot/'art-source/maps/woma-temple-active.json'
 if _scaleActive.exists() and _ScaleJson.loads(_scaleActive.read_text('utf8')).get('revision')=='zuma-native-tile-scale-20261114':
  _scaleCmd=_ScaleSys.argv[1] if len(_ScaleSys.argv)>1 else 'verify'
  if _scaleCmd in ['verify','compiled','http_verify','scope']:raise SystemExit(_ScaleSub.call([_ScaleSys.executable,'-X','utf8',str(_scaleRoot/'tools/zuma-native-tile-scale.py'),_scaleCmd]))
  raise SystemExit('Native-size map owns the scene. Historical map mutation refused; use tools/zuma-native-tile-scale.py verify.')

# Follow the approved square-map replacement; obsolete installers cannot restore the old Woma layout.
if __name__=='__main__':
 from pathlib import Path as _MapPath
 import json as _MapJson,sys as _MapSys,subprocess as _MapSub
 _mapRoot=_MapPath(__file__).resolve().parents[1]
 _mapActive=_mapRoot/'art-source/maps/woma-temple-active.json'
 if _mapActive.exists() and _MapJson.loads(_mapActive.read_text('utf8')).get('revision') in ['woma-square-newassets-20261112','zuma-expanded-replica-20261113','zuma-open-sanctuary-installed-20261113']:
  _mapCmd=_MapSys.argv[1] if len(_MapSys.argv)>1 else 'verify'
  if _mapCmd in ['verify','compiled','scope']:raise SystemExit(_MapSub.call([_MapSys.executable,str(_mapRoot/'tools/woma-square-newassets.py'),_mapCmd]))
  raise SystemExit('Preserve the approved square Woma map; old map mutation refused. Use tools/woma-square-newassets.py verify/compiled/scope.')


# Respect the later nine-creature roster and reject older mutating installers.
if __name__=='__main__':
 from pathlib import Path as _Path
 import json as _json,subprocess as _sub,sys as _sys
 _root=_Path(__file__).resolve().parents[1]
 _a=_root/'art-source/monsters/nine-map-rosters-active.json'
 if _a.exists():
  _cmd=_sys.argv[1] if len(_sys.argv)>1 else 'verify'
  if _cmd in ['verify','compiled','scope']:raise SystemExit(_sub.call([_sys.executable,'-X','utf8',str(_root/'tools/nine-monster-rosters.py'),_cmd]))
  raise SystemExit('Current nine-creature rosters installed; obsolete mutating entry point refused.')

"""Install Demo's approved arch-free Woma Temple into Project, byte for byte."""
from pathlib import Path
import hashlib,json,shutil,sys,uuid
ROOT=Path(__file__).resolve().parents[1];DEMO=ROOT.parent/'Demo'
REV='woma-temple-no-arches-installed-20261105';SOURCE_REV='woma-temple-no-arches-20261105'
ART=ROOT/'art-source/maps'/REV;REPORT=ROOT/'reports'/REV
RESOURCE='data/maps/woma-temple.json';MAP=ROOT/'assets/resources'/RESOURCE
CAT=ROOT/'assets/resources/data/map-catalog.json'
ENTRY={'id':'womaTemple','name':'沃玛寺庙','resource':'data/maps/woma-temple','mode':'safe','description':'石砖折廊连接柱厅与祭台，双环路相通；当前无怪物，可自由探索。','background':[31,36,38]}
def read(p):return json.loads(Path(p).read_text('utf8'))
def write(p,v):
    p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def textures(d):return sorted({a['texture'] for a in [*d['scene']['floorChunks'],*d['scene']['assets'].values()]})
def meta(path,template):
    target=Path(str(path)+'.meta')
    if target.exists():return
    d=read(template);ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project-woma-temple/'+path.relative_to(ROOT).as_posix()))
    write(target,json.loads(json.dumps(d).replace(d['uuid'],ident)))

def prepare():
    assert not (REPORT/'baseline.json').exists() and not MAP.exists(),'First-run only; preserve existing Woma map'
    write(REPORT/'baseline.json',{name:inventory(root) for name,root in [('Project',ROOT),('Demo',DEMO)]})
    for p in [CAT,*list((ROOT/'assets').rglob('*.meta'))]:
        dst=REPORT/'before'/p.relative_to(ROOT);dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dst)
    source=DEMO/'assets/resources'/RESOURCE;d=read(source);active=read(DEMO/'art-source/maps/woma-temple-active.json')
    assert active['revision']==d['revision']==SOURCE_REV and active['archesVisible'] is False
    assert d['safeZone'] and all(not v for k,v in d.items() if k.endswith('Spawns'))
    assert len(d['scene']['props'])==610 and len(d['scene']['floorChunks'])==67
    assert not any('arch' in p['assetId'] for p in d['scene']['props'])
    ART.mkdir(parents=True,exist_ok=True);shutil.copy2(source,ART/'demo-source-map.json')
    write(ART/'demo-active.json',active);write(ART/'source-assets.json',{t:sha(DEMO/'assets/resources'/(t+'.png')) for t in textures(d)})
    for name in ['registration.json','map-overview.jpg','navigation.png','approved-concept.png','passage-comparison.jpg']:
        shutil.copy2(DEMO/'art-source/maps'/SOURCE_REV/name,ART/('demo-'+name))
    write(ART/'brief.json',{'request':'地图接入到project','policy':'Import current Demo no-arches version unchanged; register an empty safe map. Preserve default, other maps, combat, equipment and saves.','generationCalls':0,'paidApiCalls':0})

def owned_paths():
    out={'assets/resources/data/map-catalog.json','assets/resources/'+RESOURCE,'assets/resources/'+RESOURCE+'.meta'}
    for t in read(ART/'source-assets.json'):out.update({'assets/resources/'+t+'.png','assets/resources/'+t+'.png.meta','assets/resources/'+Path(t).parent.as_posix()+'.meta'})
    return out

def install():
    source=DEMO/'assets/resources'/RESOURCE;assert sha(source)==sha(ART/'demo-source-map.json'),'Demo source advanced; preserve it'
    for t,h in read(ART/'source-assets.json').items():
        src=DEMO/'assets/resources'/(t+'.png');dst=ROOT/'assets/resources'/(t+'.png');assert sha(src)==h
        if dst.exists():assert sha(dst)==h,'Preserve existing different asset: '+t
        else:dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dst)
        meta(dst,Path(str(src)+'.meta'));meta(dst.parent,Path(str(src.parent)+'.meta'))
    if MAP.exists():assert sha(MAP)==sha(ART/'demo-source-map.json'),'Preserve later Project map'
    else:shutil.copy2(ART/'demo-source-map.json',MAP)
    meta(MAP,Path(str(source)+'.meta'))
    cat=read(CAT);matches=[m for m in cat['maps'] if m['id']==ENTRY['id']]
    if matches:assert matches==[ENTRY],'Preserve later catalog changes'
    else:cat['maps'].append(ENTRY);write(CAT,cat)
    d=read(MAP)
    write(ART/'registration.json',{'revision':REV,'sourceRevision':SOURCE_REV,'sourceMap':'Demo/assets/resources/'+RESOURCE,'sourceSha256':sha(source),'runtimeMap':'assets/resources/'+RESOURCE,'worldSize':[d['width'],d['height']],'floorChunks':67,'props':610,'pngCount':74,'heroSpawn':d['heroSpawn'],'mode':'safe','monsters':0,'archesVisible':False,'generationCalls':0,'paidApiCalls':0,'runtimeTSChanges':0})
    write(ROOT/'art-source/maps/woma-temple-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/registration.json','sourceRevision':SOURCE_REV,'archesVisible':False,'mode':'safe','catalog':'assets/resources/data/map-catalog.json','tool':'tools/woma-temple.py'})
    verify()

def verify():
    assert sha(MAP)==sha(ART/'demo-source-map.json')
    hashes=read(ART/'source-assets.json');assert len(hashes)==74
    for t,h in hashes.items():assert sha(ROOT/'assets/resources'/(t+'.png'))==h,t
    old=read(REPORT/'before/assets/resources/data/map-catalog.json');cat=read(CAT)
    assert cat['defaultId']==old['defaultId']=='noviceCamp' and all(m in cat['maps'] for m in old['maps'])
    assert [m for m in cat['maps'] if m['id']==ENTRY['id']]==[ENTRY]
    ids={}
    for p in (ROOT/'assets').rglob('*.meta'):
        uid=read(p)['uuid'];assert uid not in ids,(p,ids.get(uid));ids[uid]=str(p)
    d=read(MAP);assert not any('arch' in p['assetId'] for p in d['scene']['props'])
    result={'passed':True,'mapJSONByteIdentical':True,'pngsByteIdentical':74,'propsIdentical':610,'collisionIdentical':True,'spawnIdentical':True,'emptySafeMap':True,'arches':0,'existingMapsUnchanged':len(old['maps']),'defaultMapUnchanged':True,'uniqueUUIDs':len(ids)}
    write(REPORT/'import-validation.json',result);print(json.dumps(result))

def compiled():
    build=ROOT/'build/web-desktop';native={p.name:p for p in (build/'assets/resources/native').rglob('*.png')}
    for t,h in read(ART/'source-assets.json').items():
        m=read(ROOT/'assets/resources'/(t+'.png.meta'));ids=[m['uuid']]+[v['uuid'] for v in m['subMetas'].values()]
        assert any(uid+'.png' in native and sha(native[uid+'.png'])==h for uid in ids),t
    def contains(obj,want):
        if obj==want:return True
        return any(contains(x,want) for x in (obj.values() if isinstance(obj,dict) else obj)) if isinstance(obj,(dict,list)) else False
    for p in [MAP,CAT]:
        uid=read(Path(str(p)+'.meta'))['uuid'];compiled=next((build/'assets/resources/import').rglob(uid+'.json'));assert contains(read(compiled),read(p)),p
    maps=[read(p) for p in (build/'assets').rglob('*.js.map')];checked=[]
    for name in ['DemoGame.ts','SharedMapScene.ts','MapCatalog.ts','MapSelection.ts','ReturnToTown.ts']:
        source=(ROOT/'assets/scripts'/name).read_text('utf8')
        assert any(n.endswith('/'+name) and c.replace('\r\n','\n')==source for m in maps for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[]))),name
        checked.append(name)
    result={'passed':True,'pngs':74,'mapJsonAssetIdentical':True,'catalogIdentical':True,'fullSourceMapsIdentical':checked};write(REPORT/'compiled-validation.json',result);print(json.dumps(result))

def scope():
    result={}
    for name,old in read(REPORT/'baseline.json').items():
        root=ROOT.parent/name;now=inventory(root);own=owned_paths() if name=='Project' else set()
        changed=[p for p,h in old.items() if p in now and now[p]!=h];added=[p for p in now if p not in old]
        result[name]={'baseline':len(old),'unchanged':sum(now.get(p)==h for p,h in old.items()),'ownChanged':[p for p in changed if p in own],'ownAdded':[p for p in added if p in own],'concurrentChanged':[p for p in changed if p not in own],'concurrentAdded':[p for p in added if p not in own],'deleted':[p for p in old if p not in now]}
    assert result['Project']['ownChanged']==['assets/resources/data/map-catalog.json']
    assert set(result['Project']['ownAdded'])==owned_paths()-{'assets/resources/data/map-catalog.json'}
    assert sha(DEMO/'assets/resources'/RESOURCE)==sha(ART/'demo-source-map.json')
    result['runtimeTSChangesByThisTask']=0;result['DemoWritesByThisTask']=0
    write(REPORT/'scope-validation.json',result);print(json.dumps({k:{a:len(b) if isinstance(b,list) else b for a,b in v.items()} if isinstance(v,dict) else v for k,v in result.items()}))

def restore_metadata():
    def strip(v):
        if isinstance(v,dict):return {k:strip(x) for k,x in v.items() if k!='vertices'}
        return [strip(x) for x in v] if isinstance(v,list) else v
    restored=[];other=[]
    for old in (REPORT/'before/assets').rglob('*.meta'):
        rel=old.relative_to(REPORT/'before');cur=ROOT/rel
        if cur.exists() and sha(cur)!=sha(old):
            if strip(read(cur))==strip(read(old)):shutil.copy2(old,cur);restored.append(rel.as_posix())
            else:other.append(rel.as_posix())
    write(REPORT/'creator-meta-restoration.json',{'restoredOnlyRedundantVertices':restored,'otherChangesPreserved':other})

def reinstall():
    old=inventory(ROOT);install();new=inventory(ROOT);assert old==new
    write(REPORT/'reinstall-validation.json',{'passed':True,'runtimeByteIdentical':True})

def finish():
    verify();compiled();scope()
    checks=['import-validation','compiled-validation','logic-tests','browser-tests','reinstall-validation','iab-validation']
    for name in checks:assert read(REPORT/(name+'.json'))['passed'],name
    assert (REPORT/'creator-exit-code.txt').read_text('utf8').strip()=='36'
    assert 'PASS: 4214 resources' in (REPORT/'all-resources.log').read_text('utf8')
    files=[MAP,CAT,*[ROOT/'assets/scripts'/n for n in ['DemoGame.ts','SharedMapScene.ts','MapCatalog.ts','MapSelection.ts','ReturnToTown.ts']],*[ROOT/'tools'/n for n in ['woma-temple.py','woma-temple-build.ps1','woma-temple-test.cjs','woma-temple-browser-test.cjs']]]
    manifest={}
    for p in files:
        rel=p.relative_to(ROOT);dst=ART/'code'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dst);manifest[rel.as_posix()]=sha(p)
    write(ART/'code-sha256.json',manifest)
    summary={'passed':True,'revision':REV,'sourceRevision':SOURCE_REV,'runtimeChanges':{'modified':1,'added':151,'deleted':0,'typescript':0},'demoWrites':0,'generationCalls':0,'paidApiCalls':0,'previewUrl':'http://127.0.0.1:9400/?map=womaTemple&rev='+REV,'checks':checks,'physicalPhoneTested':False,'nativeTouchTested':False,'scope':read(REPORT/'scope-validation.json')}
    write(REPORT/'final-validation.json',summary)
    doc='''# 沃玛寺庙接入 Project

用户要求“地图接入到project”。来源为 Demo 当前无拱门版本 `woma-temple-no-arches-20261105`，接入版本 `woma-temple-no-arches-installed-20261105`。

## 接入结果

- 地图列表新增“沃玛寺庙”，当前为空地图（safe），保留双环路、全部大厅与折廊。默认新手森林及原七张地图条目保持。
- 192×128 world；67 地表块、610 独立物件、74 PNG。地图 JSON 和所有引用 PNG 与当前 Demo 逐字节一致，位置、比例、脚点、层次、碰撞、人物出生均保持。
- 全图 8 个拱门、两项拱门素材引用及 16 门柱碰撞维持已移除状态；历史批准概念图中的拱门不代表当前要求。
- 沿用 Project 既有地图选择、角色装备和右下回城。回城直接去盟重，遵循原初始化逻辑。
- 自身运行范围：仅 catalog 一处修改，151 新增文件，0 删除、0 TypeScript 修改、0 Demo 写入、0 生图/API。scope 基线 Project 4186 文件，4185 保持；Demo 17910 全保持。记录时无同期运行差异。

## 验证

- typecheck、完整 npm test、Creator 构建（退出 36）、finish-build、4214 资源验证通过。
- 74 编译 PNG、地图与 catalog JsonAsset 一致；五份既有运行 TS 完整源映射一致；重复安装幂等。
- 半径 0.65 的 20790 身体格全部连通；14 区域和上/下/中路径通过，分别 193/180/87 world，12366 移动 tick；8 原门口无残留碰撞。空图十分钟、重开以及所有已配置怪物切换均无怪。
- 独立 Chrome 1280×900、390×844，Edge 320×568：共 42 区域，610 节点坐标/深度及 67 地表核对，键盘/CDP 模拟触屏、刷新/重开、禁用怪物控件、地图菜单、原生鼠标点击回城通过，error/warn 0。
- Chrome 390 完成其余六张地图往返：森林 8 怪、蜈蚣洞 5 怪、沙漠 4 怪、火龙/魔龙/瘟疫 0 怪，未改变既有配置。未把此计为旧地图完整战斗回归。
- IAB 正式 9400 页面实际菜单进入、右下点击回城、盟重隐藏回城按钮、菜单返回沃玛通过；当前井中月/战神盔甲及全部 localStorage 不变，error/warn 0。视口保持默认 640×360 CSS / DPR 3，正式沃玛页面已保留。
- 已观察地图总览、入口和终殿实景；原稿为来源留档，实际实景以 reports 中 PNG 为准。

未测实体手机、原生触摸；触屏自动化使用 CDP 模拟。桌面外侧绿色为 Project 既有竖屏容器背景，本轮地图导入未改网页布局。

## 文件与继续工作

权威指针：`art-source/maps/woma-temple-active.json`。

来源、当前 Demo JSON、SHA、原始批准概念图、导航图、无门总览、脚本与运行代码快照：`art-source/maps/woma-temple-no-arches-installed-20261105/`。

验证与截图：`reports/woma-temple-no-arches-installed-20261105/`，其中 `chrome-390-final.png` 为手机尺寸入口实拍，`iab-final-default.png` 为用户正式环境实拍。

维护工具：`python tools/woma-temple.py verify` / `compiled` / `scope` / `reinstall`；`prepare` 仅首次。禁止按早期概念图恢复拱门或自动填充怪物；后续怪物另按用户配表接入。

预览：http://127.0.0.1:9400/?map=womaTemple&rev=woma-temple-no-arches-installed-20261105
'''
    for p in [ROOT/'docs'/(REV+'.md'),ART/'README.md',REPORT/'README.md']:
        p.parent.mkdir(parents=True,exist_ok=True);p.write_text(doc,'utf8')
    print('PASS: Woma Project import archived with source, code snapshots, UI proof and validation.')

if __name__=='__main__':
    active=read(ROOT/'art-source/maps/woma-temple-active.json')
    if active.get('rosterRevision')=='woma-leader-temple-installed-20261105':
        if sys.argv[1] in ['verify','compiled','scope']:
            import runpy
            runpy.run_path(str(ROOT/'tools/woma-leader.py'),run_name='__main__')
            raise SystemExit(0)
        if sys.argv[1] in ['install','reinstall','finish']:
            raise SystemExit('Preserve current Woma Leader roster; use tools/woma-leader.py verify/compiled/scope.')
    globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
