"""Track the detail-footer move and the original Top Heroes replacement control."""
from pathlib import Path
import hashlib,json,os,runpy,shutil,sys
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
REV='equipment-detail-actions-20261105'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
ACTIVE=ROOT/'art-source/ui/equipment-detail-active.json'
DATA='assets/resources/data/equipment-detail-faithful.json'
RESOURCE='assets/resources/art/equipment-detail-actions-20261105'
EXISTING=['assets/scripts/PopupManager.ts','assets/scripts/EquipmentDetailFaithful.ts',DATA]
NEW=['assets/scripts/EquipmentReplacementPanel.ts','assets/scripts/EquipmentReplacementPanel.ts.meta',RESOURCE+'.meta']+[
    f'{RESOURCE}/button-{color}.png{suffix}' for color in ['blue','red'] for suffix in ['', '.meta']]
OWN=set(EXISTING+NEW)
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def capture():
    assert not (REPORT/'project-before.json').exists(),'Do not recapture the original state'
    write(REPORT/'project-before.json',{p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()})
    for rel in EXISTING+['assets/scripts/EquipmentDetailModel.ts','tools/equipment-detail-faithful.py','design-qa.md','art-source/ui/equipment-detail-active.json']:
        dest=REPORT/'before'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    original=ROOT.parent/'Top-Heroes-Original'
    prefab=original/'resources/structures/CommonEquipTips.prefab(15e0141b731522fa770d009b260994d1)_2bab8bca5a5a/objects.json'
    objects=read(prefab);go={x['object_id']:x['data']['m_Name'] for x in objects if x['type']=='GameObject'}
    rects={x['data']['m_GameObject']['m_PathID']:x for x in objects if x['type']=='RectTransform'}
    by_rect={x['object_id']:x for x in objects if x['type']=='RectTransform'}
    buttons=[]
    for gid,name in go.items():
        if name not in ['Btn_Equip','Btn_TakeOff']:continue
        rect=rects[gid]['data'];children=[by_rect[c['m_PathID']]['data']['m_GameObject']['m_PathID'] for c in rect['m_Children']]
        labels=[x['data'] for x in objects if x['data'].get('m_GameObject',{}).get('m_PathID') in children and 'm_fontSize' in x['data']]
        buttons.append({'name':name,'objectId':str(gid),'size':rect['m_SizeDelta'],'position':rect['m_AnchoredPosition'],
            'parentSize':by_rect[rect['m_Father']['m_PathID']]['data']['m_SizeDelta'],
            'fontSize':[x['m_fontSize'] for x in labels]})
    write(ART/'references/source-metrics.json',{'prefab':str(prefab),'sha256':sha(prefab),'buttons':buttons,
        'behavior':'CommonEquipTipsMediator.EquipEquip sends ShowEquipReplacePanel; EquipReplaceMediator filters equipment by slot type.',
        'adaptation':'Project keeps its existing mandatory weapon/outfit and two-handed accessory rules.'})
    for name in ['CommonEquipTipsSkin','CommonEquipTipsMediator','EquipReplacePanelSkin','EquipReplaceMediator','EquipReplaceRender']:
        source=original/f'code/csharp/ScriptProj/{name}.cs';shutil.copy2(source,ART/'references'/source.name)
    shutil.copy2(prefab,ART/'references/CommonEquipTips-objects.json')
    user=Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-b31362d3-0025-4774-a98b-3a89f8008706.png')
    shutil.copy2(user,ART/'references/removed-equipment-operation-bar.png')
    folder=original/'resources/textures/CommonEquipTips.prefab(15e0141b731522fa770d009b260994d1)_2bab8bca5a5a'
    for color,identifier in [('blue','-1539944867222764652'),('red','-8972297526576896900')]:
        shutil.copy2(folder/f'common_btn1_{color}_{identifier}.png',ART/f'references/button-{color}.png')
    print('Captured current Project baseline and exact original button geometry, source and images')
def assets():
    metadata=runpy.run_path(str(ROOT/'tools/equipment-detail-faithful.py'))['metadata']
    dest=ROOT/RESOURCE;dest.mkdir(parents=True,exist_ok=True);metadata(dest,'directory')
    for color in ['blue','red']:
        source=ART/f'references/button-{color}.png';target=dest/source.name
        if target.exists():assert sha(target)==sha(source)
        else:shutil.copy2(source,target)
        metadata(target,'image')
    script=ROOT/'assets/scripts/EquipmentReplacementPanel.ts'
    if script.exists():metadata(script,'typescript')
    print('Installed the two original RGBA button PNGs unchanged; no image generation')
def register():
    assert read(ACTIVE)['revision'] in ['equipment-detail-faithful-20261104',REV],'Protect a later equipment-detail revision'
    parent=read(REPORT/'before/art-source/ui/equipment-detail-active.json');old=read(ROOT/parent['source'])
    receipts=list(old['receipts'])
    for color in ['blue','red']:
        rel=f'{RESOURCE}/button-{color}.png';master=f'art-source/ui/{REV}/references/button-{color}.png'
        receipts.append({'runtime':rel,'master':master,'sha256':sha(ROOT/master),'originalBytes':True})
    source={'revision':REV,'parent':parent,'receipts':receipts,'runtimeSourceSha256':{rel:sha(ROOT/rel) for rel in sorted(OWN)},
        'interaction':{'removedEquipmentPage':['EquipmentEnhancementEntry','EquipmentRecycleEntry','EquipmentOperations'],
            'detailFooter':'Wear/remove/replace and fixed bloodstone upgrade are contextual detail actions.',
            'replace':'Open matching-slot candidates, explicitly click replace, update current detail; Escape returns one layer.',
            'information':'Still removed; no top-right X/i restored'},
        'rules':'Existing EquipmentStore and active profile values only; no enhancement/recycling/economy rules changed.',
        'generation':{'builtInCalls':0,'separatelyBilledApiCalls':0},'sourceMetrics':'references/source-metrics.json'}
    for rel in sorted(OWN):
        dest=ART/'runtime'/rel;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dest)
    write(ART/'source.json',source);write(ACTIVE,{'revision':REV,'appearanceRevision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/equipment-detail-actions.py'})
    verify()
def verify():
    source=read(ART/'source.json');assert read(ACTIVE)['revision']==REV
    for rel,h in source['runtimeSourceSha256'].items():assert sha(ROOT/rel)==h==sha(ART/'runtime'/rel),rel
    for item in source['receipts']:assert sha(ROOT/item['runtime'])==sha(ROOT/item['master'])==item['sha256'],item['runtime']
    popup=(ROOT/'assets/scripts/PopupManager.ts').read_text(encoding='utf-8')
    for name in ['EquipmentEnhancementEntry','EquipmentRecycleEntry','EquipmentOperations','EquipmentOperationContents','EquipmentViewDetail']:
        assert name not in popup,name
    panel=(ROOT/'assets/scripts/EquipmentDetailFaithful.ts').read_text(encoding='utf-8')
    assert 'DetailActions' in panel and 'DetailInfoButton' not in panel and 'showExplanation' not in panel
    definition=read(ROOT/DATA);assert definition['design']['height']==1343
    assert 'information' not in definition['textures']
    sizes={key:Image.open(ROOT/'assets/resources'/(path.removesuffix('/texture')+'.png')).size for key,path in definition['textures'].items()}
    for key,frame in definition['frames'].items():
        x,y,w,h=frame['rect'];tw,th=sizes[frame['texture']]
        assert x>=0 and y>=0 and x+w<=tw and y+h<=th,'SpriteFrame exceeds original PNG: '+key
        if 'insets' in frame:assert frame['insets'][0]+frame['insets'][1]<=w and frame['insets'][2]+frame['insets'][3]<=h,key
    for color in ['blue','red']:
        runtime=ROOT/f'{RESOURCE}/button-{color}.png';master=ART/f'references/button-{color}.png'
        assert Image.open(runtime).getchannel('A').tobytes()==Image.open(master).getchannel('A').tobytes()
    print('PASS: current action/footer sources, original button bytes/alpha, deleted equipment-page controls and no top-right information entry')
def scope():
    before=read(REPORT/'project-before.json');after={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
    changed=[p for p,h in before.items() if p in after and after[p]!=h];added=[p for p in after if p not in before];deleted=[p for p in before if p not in after]
    other=[p for p in changed+added+deleted if p not in OWN]
    write(REPORT/'scope.json',{'baseline':len(before),'current':len(after),'changed':changed,'added':added,'deleted':deleted,'owned':sorted(OWN),
        'otherChanges':{p:{'before':before.get(p),'after':after.get(p)} for p in other},'demoWrites':0})
    print('Recorded own',len([p for p in changed+added if p in OWN]),'runtime paths and',len(other),'concurrent paths; deleted',len(deleted))
def compiled():
    build=Path(os.environ.get('PROJECT_BUILD_ROOT',str(ROOT/'build/web-desktop')));pngs={p.name:p for p in (build/'assets').rglob('*.png')}
    for item in read(ART/'source.json')['receipts']:
        uid=read(Path(str(ROOT/item['runtime'])+'.meta'))['uuid'];assert sha(pngs[uid+'.png'])==item['sha256'],item['runtime']
    maps={}
    for path in build.rglob('*.js.map'):
        data=read(path)
        for rel,content in zip(data.get('sources',[]),data.get('sourcesContent',[])):
            if content is not None:maps[rel.replace('\\','/')]=content.replace('\r\n','\n')
    checked=[]
    for rel in sorted(p for p in OWN if p.endswith('.ts')):
        matching=[v for p,v in maps.items() if p.endswith('/'+rel) or p==rel]
        assert matching and all(v==(ROOT/rel).read_text(encoding='utf-8').replace('\r\n','\n') for v in matching),rel
        checked.append(rel)
    write(REPORT/'compiled.json',{'build':str(build),'pngBytesMatch':len(read(ART/'source.json')['receipts']),'sourceMapsMatch':checked})
    print('PASS: original PNG byte matches and exact current compiled action/footer/controller sources')
if __name__=='__main__':
    cmd=sys.argv[1] if len(sys.argv)>1 else 'verify'
    if read(ACTIVE).get('revision') in ['equipment-detail-third-installed-20261113','equipment-detail-pixel-faithful-20261113']:
        assert cmd in ['verify','scope','compiled'],'Protect the selected third detail design; use equipment-detail-third.py'
        runpy.run_path(str(ROOT/read(ACTIVE)['tool']))[cmd]()
        sys.exit(0)
    assert cmd in ['capture','assets','register','verify','scope','compiled'];globals()[cmd]()
