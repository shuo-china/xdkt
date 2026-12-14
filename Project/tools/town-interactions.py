"""Install Demo town artwork unchanged; record and verify the Project integration."""
from pathlib import Path
import hashlib, json, shutil, sys, uuid, difflib
R=Path(__file__).resolve().parents[1]; D=R.parent/'Demo'
REV='mengzhong-npc-interactions-installed-20261105'
P=R/'art-source/ui'/REV
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,v):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory(root):return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
SCRIPTS=['TownInteractionUi','TownFunctionPopup','MengzhongNpcDialogue','MengzhongWorldMap']
COMPILED_SCRIPTS=SCRIPTS+['DemoGame','PopupManager','Battle','EconomyStore','EquipmentEnhancementAssets','EquipmentEnhancementPanel','SkillListPanel','SkillListPreview']
ART={'town-interaction-ui':['panel','close','bubble','portal-frame'],'mengzhong-square-icons':['strengthen','bloodstone','membership','berserk','portal'],'mengzhong-world-map':['world-map'],'world-map-highlight':['ui-atlas'],'world-map-selected-clean-20261105':['plate']}
FILES=[f'assets/scripts/{n}.ts' for n in SCRIPTS]+[f'assets/resources/data/{n}.json' for n in ['mengzhong-npcs','mengzhong-world-map']]+[f'assets/resources/art/{folder}/{name}.png' for folder,names in ART.items() for name in names]
def prepare():
    assert not P.exists(), 'Baseline already exists'
    save(P/'Project-before-assets.json',inventory(R));save(P/'Demo-before-assets.json',inventory(D))
    for rel in ['assets/scripts/DemoGame.ts','assets/scripts/PopupManager.ts','art-source/maps/mengzhong-active.json']:
        dst=P/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/rel,dst)
    for rel in FILES:
        dst=P/'demo-source'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(D/rel,dst)
    save(P/'source.json',{'revision':REV,'source':'Demo current town NPCs and detached-header world map','files':{rel:sha(D/rel) for rel in FILES},'imageGeneration':0,'rules':'Existing Project panels for strengthen/bloodstone/membership; Demo berserk shell and unconfigured world-map travel.'})
    print('baseline and Demo source frozen')
def install():
    if read(R/'art-source/maps/mengzhong-active.json').get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        raise RuntimeError('Approved natural town is current; do not reinstall historical NPC catalogs.')
    assert (P/'source.json').exists()
    for folder in ART:
        rel='assets/resources/art/'+folder;target=R/rel;target.mkdir(parents=True,exist_ok=True)
        if not Path(str(target)+'.meta').exists():
            meta=read(Path(str(D/rel)+'.meta'));meta['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+rel));save(Path(str(target)+'.meta'),meta)
    for rel in FILES:
        target=R/rel;assert not target.exists(),rel
        target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(P/'demo-source'/rel,target)
        metaPath=Path(str(D/rel)+'.meta');meta=metaPath.read_text(encoding='utf-8-sig')
        old=json.loads(meta)['uuid'];meta=meta.replace(old,str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+rel)))
        Path(str(target)+'.meta').write_text(meta,encoding='utf-8')
    print('copied 12 original PNGs, 2 catalogs and 4 scripts with distinct Project UUIDs')
def verify():
    if read(R/'art-source/maps/mengzhong-active.json').get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(R/'tools/town-natural-approved.py'),'verify'],check=True)
        return
    for rel,digest in read(P/'source.json')['files'].items():
        if not rel.endswith('.ts'):assert sha(R/rel)==digest,rel
    before=read(P/'Project-before-assets.json')
    assert sha(R/'assets/resources/data/maps/mengzhong.json')==before['assets/resources/data/maps/mengzhong.json']
    town=next(m for m in read(R/'assets/resources/data/map-catalog.json')['maps'] if m['id']=='mengzhong')
    assert town['mode']=='safe' and town['resource']=='data/maps/mengzhong'
    ids={}
    for p in (R/'assets').rglob('*.meta'):
        value=read(p).get('uuid');assert value not in ids,(p,ids.get(value));ids[value]=str(p)
    print('PASS original artwork/NPC catalogs, unchanged town map and safe mode, unique UUIDs')
def scope():
    result={}
    for name,root in [('Project',R),('Demo',D)]:
        before=read(P/(name+'-before-assets.json'));now=inventory(root)
        result[name]={'modified':[x for x in before if x in now and before[x]!=now[x]],'added':sorted(set(now)-set(before)),'deleted':sorted(set(before)-set(now))}
    result['ownExistingChanges']=['assets/scripts/DemoGame.ts','assets/scripts/PopupManager.ts']
    result['ownAdded']=[rel for p in FILES for rel in [p,p+'.meta']]+['assets/resources/art/'+f+'.meta' for f in ART]
    result['concurrentChanges']=[p for p in result['Project']['modified'] if p not in result['ownExistingChanges']]
    result['concurrentAdded']=sorted(set(result['Project']['added'])-set(result['ownAdded']))
    result['concurrentMapChanges']=[p for p in result['concurrentChanges'] if '/data/maps/' in p or p.endswith('/map-catalog.json')]
    save(P/'scope.json',result);print(json.dumps({k:{a:len(b) for a,b in v.items()} for k,v in result.items() if k in ['Project','Demo']},ensure_ascii=False))
def compiled():
    if read(R/'art-source/maps/mengzhong-active.json').get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(R/'tools/town-natural-approved.py'),'compiled'],check=True)
        return
    maps=list((R/'build/web-desktop').rglob('*.js.map'));sources={}
    for p in maps:
        m=read(p)
        for name,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
            if content is not None:sources[Path(name).name]=content.replace('\r\n','\n')
    for name in COMPILED_SCRIPTS:
        assert sources.get(name+'.ts')==(R/f'assets/scripts/{name}.ts').read_text(encoding='utf-8-sig').replace('\r\n','\n'),name
    assets=R/'build/web-desktop/assets/resources'
    for rel in FILES:
        if not rel.endswith('.png'):continue
        uid=read(Path(str(R/rel)+'.meta'))['uuid'];matches=list((assets/'native').rglob(uid+'*.png'))
        assert len(matches)==1 and sha(matches[0])==sha(R/rel),rel
    def nested(v):
        yield v
        if isinstance(v,dict):
            for x in v.values():yield from nested(x)
        if isinstance(v,list):
            for x in v:yield from nested(x)
    for name in ['mengzhong-npcs','mengzhong-world-map','map-catalog','maps/mengzhong','economy-config']:
        p=R/f'assets/resources/data/{name}.json';uid=read(Path(str(p)+'.meta'))['uuid']
        matches=list(assets.rglob(uid+'.json'));assert len(matches)==1 and read(p) in nested(read(matches[0])),name
    save(P/'compiled-validation.json',{'passed':True,'completeTs':len(COMPILED_SCRIPTS),'nativePngs':12,'jsonAssets':5})
    print(f'PASS {len(COMPILED_SCRIPTS)} complete compiled TS sources, 12 native PNGs and 5 catalogs/map/economy JSON assets')
def finish():
    if read(R/'art-source/maps/mengzhong-active.json').get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        raise RuntimeError('Approved natural town is current; historical finish must not replace its active pointer.')
    built={}
    for p in (R/'build/web-desktop').rglob('*.js.map'):
        m=read(p)
        for name,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
            if content is not None:built[Path(name).name]=content.replace('\r\n','\n')
    late={}
    for name in COMPILED_SCRIPTS:
        old=built[name+'.ts'];now=(R/f'assets/scripts/{name}.ts').read_text(encoding='utf-8-sig')
        if old!=now:late[name]=''.join(difflib.unified_diff(old.splitlines(True),now.splitlines(True),fromfile='validated-build',tofile='late-current'))
    assert not set(late)&set(SCRIPTS+['DemoGame','PopupManager']), 'Integration itself changed after browser verification'
    if late:
        assert read(P/'compiled-validation.json')['passed']
        save(P/'late-concurrent.json',{'sources':late,'note':'Unrelated changes after the successful complete compilation audit. Do not overwrite or claim these were tested. compiled remains strict.'})
    else:compiled()
    verify()
    source=read(P/'source.json');source['runtimeSourceHashes']={}
    for name in COMPILED_SCRIPTS:
        p=R/f'assets/scripts/{name}.ts';dst=P/'validated-build-source'/p.name;dst.parent.mkdir(exist_ok=True)
        dst.write_text(built[p.name],encoding='utf-8');source['runtimeSourceHashes'][p.relative_to(R).as_posix()]=sha(dst)
    source['receipts']=[{'runtime':rel,'master':f'art-source/ui/{REV}/demo-source/{rel}','sha256':digest} for rel,digest in source['files'].items() if rel.endswith('.png')]
    save(P/'source.json',source)
    save(R/'art-source/ui/town-interactions-active.json',{'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/town-interactions.py'})
    active=read(R/'art-source/maps/mengzhong-active.json');active.update(interactionsRevision=REV,interactionsSource=f'art-source/ui/{REV}/source.json');save(R/'art-source/maps/mengzhong-active.json',active)
    report=R/'docs/reports'/REV;report.mkdir(parents=True,exist_ok=True)
    if late:
        readme=P/'README.md';text=readme.read_text(encoding='utf-8');text+='\n末期同期怪物接入改变了 Battle.ts（加入祖玛卫士/雕像出生类型），发生在最后成功的12TS完整核验和浏览器验证之后。当前6个NPC接入TS与验证构建仍全文一致；Battle等后续源码不冒称已测，不回滚，不为此覆盖另项工作。validated-build-source冻结实际编译源；late-concurrent.json保留差异；compiled命令仍严格拒绝当前全文不一致，后续怪物工作完成后应统一构建。\n';readme.write_text(text,encoding='utf-8')
    for name in ['README.md','scope.json','compiled-validation.json','browser-validation.json','late-concurrent.json']:
        if (P/name).exists():shutil.copy2(P/name,report/name)
    note=f'''Project土城NPC交互已接入 `{REV}`：用户要求Demo气泡与交互，并明确强化/魔血石/会员直接打开Project对应面板。四NPC人物与气泡点击、南NPC狂暴空窗、传送石世界地图齐全；12原PNG和2目录JSON原字节，气泡76×89/图标48，0生图/API。共用现有经济规则，打开无消费；狂暴规则/世界地图费用与传送未开放，不擅自配置。世界图保留最新无火焰/单行/分离返回版；适配完整宽屏遮挡、物理像素尺寸API及退出样式恢复。暂停/拖动取消/返回与重开衔接Project。
自身2既有运行TS改、41新增0删，Demo未写；同期经济配置及5项经济/强化/技能TS变化保留。全部地图/阵容/碰撞/出生保持，盟重safe。typecheck/完整npm/Creator36/finish-build/4277资源、12完整编译TS/12PNG/5JSON通过。IAB桌面640×360、390×844、320×568实际点击四NPC与传送石、8地区选择/拖动滚轮/返回、加载失败重试/取消/暂停/刷新通过；最终地图宽窄屏error/warn0。未测实体手机/独立ChromeEdge/原生触摸双指，IAB不支持CDP触摸；未点升级消费。test=1独立QA存档已清理；单轮开关无写，期间正式经济存档另有沙漠击杀/规则迁移变化保留，不称全会话存储不变。正式土城已刷新保留，视口已reset，用户武器衣服保持。
权威Project/art-source/ui/town-interactions-active.json，土城active保留地图来源追加interactionsRevision；源/docs/reports同名，工具tools/town-interactions.py verify/compiled/scope，iab-final-town.png及iab-world-desktop-final.png。勿再按旧回城“只接地图”摘要移除NPC功能。

'''
    if late:note+='末期其他怪物工作新增祖玛卫士/雕像，Battle.ts与验证构建出现差异；本次6个NPC接入TS仍一致。已冻结实际验证构建源，late-concurrent记录差异；不称后续源码已验证，compiled严格全文检查不忽略差异，待该项完成统一构建。\n\n'
    agents=R.parent/'AGENTS.md';old=agents.read_bytes()
    if not old.startswith(note.splitlines()[0].encode('utf-8')):agents.write_bytes(note.encode('utf-8')+old)
    print('saved active pointers, frozen validated source, report and AGENTS integration record')

# The current accepted town supersedes historical runtime installers.

# Latest road floor artwork extends and preserves the accepted greenery scene.
if __name__ == '__main__':
    import sys as _road_sys, subprocess as _road_sub, json as _road_json
    from pathlib import Path as _RoadPath
    _road_root = _RoadPath(__file__).resolve().parents[1]
    _road_active = _road_json.loads((_road_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _road_active.get('revision') == 'town-road-ground-dressing-20261115':
        _road_cmd = _road_sys.argv[1] if len(_road_sys.argv)>1 else 'verify'
        if _road_cmd in ('verify','compiled','http_verify','scope','installed'):
            _road_cmd = 'verify' if _road_cmd in ('scope','installed') else _road_cmd
            _road_sys.exit(_road_sub.call([_road_sys.executable,'-X','utf8',str(_road_root/'tools/town-road-dressing.py'),_road_cmd]))
        raise SystemExit('Historical town writing disabled: preserve town-road-ground-dressing-20261115; use current source workflow.')

if __name__ == '__main__':
    import sys as _town_sys, subprocess as _town_sub
    from pathlib import Path as _TownPath
    import json as _town_json
    _town_root = _TownPath(__file__).resolve().parents[1]
    _town_active = _town_json.loads((_town_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _town_active.get('revision') == 'town-greenery-decoration-20261115':
        _town_cmd = _town_sys.argv[1] if len(_town_sys.argv)>1 else 'verify'
        if _town_cmd in ('verify','compiled','http_verify','scope','installed'):
            _town_cmd = 'verify' if _town_cmd in ('scope','installed') else _town_cmd
            _town_sys.exit(_town_sub.call([_town_sys.executable,'-X','utf8',str(_town_root/'tools/town-decoration.py'),_town_cmd]))
        raise SystemExit('Historical town writing is disabled: preserve town-greenery-decoration-20261115; use the current authoring workflow.')

if __name__=='__main__':globals()[sys.argv[1]]()
