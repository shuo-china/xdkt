"""Install and audit the user's approved native-art town; no runtime art generation."""
from pathlib import Path
from PIL import Image
from copy import deepcopy
import json,hashlib,shutil,uuid,sys,concurrent.futures

ROOT=Path(__file__).resolve().parents[1];REV='town-natural-approved-20261112'
ART=ROOT/'art-source/maps'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV
CHANGED=['assets/resources/data/maps/mengzhong.json','assets/resources/data/mengzhong-npcs.json',
         'assets/scripts/DemoGame.ts','assets/scripts/PopupManager.ts','assets/scripts/TownInteractionUi.ts']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,v):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def freeze(path):
    path=Path(path);dest=ART/'before'/path.relative_to(ROOT)
    if not dest.exists():dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(path,dest)
def meta(path):
    path=Path(path);target=Path(str(path)+'.meta')
    assert not target.exists(),'New resource meta exists: '+str(target)
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+REV+'/'+path.relative_to(ROOT).as_posix()))
    if path.suffix=='.png':
        template=ROOT/'assets/resources/maps/mengzhong-center/ground-0-0.png.meta'
        raw=template.read_text(encoding='utf8');old=json.loads(raw)['uuid'];data=json.loads(raw.replace(old,uid));w,h=Image.open(path).size
        for sub in data['subMetas'].values():
            sub['displayName']=path.stem
            if sub['importer']=='sprite-frame':
                u=sub['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False)
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],
                    'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
        data['userData']['hasAlpha']=Image.open(path).mode=='RGBA'
    else:data={'ver':'1.2.0','importer':'directory','imported':True,'uuid':uid,'files':[],'subMetas':{},'userData':{}}
    save(target,data)
def replace_once(text,old,new):
    assert old in text,'Expected current source not found: '+old[:90]
    return text.replace(old,new)
def inventory(root):
    ps=[p for p in (root/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(root).as_posix(),sha(p)),ps))

def install():
    assert not (ART/'registration.json').exists(),'Already installed; use verify/compiled, never reinstall over current art.'
    baseline=read(ART/'Project-before-assets.json')
    for rel in CHANGED:
        assert sha(ROOT/rel)==baseline[rel],'Concurrent change; not overwriting '+rel
        freeze(ROOT/rel)
    freeze(ROOT/'resource-manifest.json')
    for name in ['source-assets.json','design-record.json','map.json','build_town.py','environment-candidates.json']:
        shutil.copyfile(OUT/name,ART/name)
    for folder in ['assets','ground-chunks','sources']:
        shutil.copytree(OUT/folder,ART/'generated'/folder,dirs_exist_ok=False)
    runtime={};new=[];run=ROOT/'assets/resources/maps/mengzhong-natural';run.mkdir(exist_ok=False);meta(run);new.append(run.relative_to(ROOT).as_posix()+'.meta')
    for folder in ['assets','ground-chunks']:
        for src in sorted((ART/'generated'/folder).glob('*.png')):
            dst=run/src.name;shutil.copyfile(src,dst);meta(dst);rel=dst.relative_to(ROOT).as_posix();runtime[rel]=sha(dst);new.extend([rel,rel+'.meta'])
    icon_src=ROOT.parent/'Top-Heroes-Original/resources/textures/AncestralTotemMainPanelSkin.prefab(016d39f6a11faf60d618cc653_959538e0cdb1/icon_Array_Recycle_-7194001129893434290.png'
    shutil.copyfile(icon_src,ART/'recycle-icon-original.png')
    im=Image.open(icon_src).convert('RGBA');box=im.getchannel('A').getbbox();im=im.crop(box);side=max(im.size);square=Image.new('RGBA',(side,side));square.alpha_composite(im,((side-im.width)//2,(side-im.height)//2))
    icon=ROOT/'assets/resources/art/mengzhong-square-icons/recycle.png';assert not icon.exists();square.save(icon);meta(icon);rel=icon.relative_to(ROOT).as_posix();runtime[rel]=sha(icon);new.extend([rel,rel+'.meta'])
    map_data=read(ART/'map.json');save(ROOT/CHANGED[0],map_data)
    catalog=read(ART/'before'/CHANGED[1]);catalog['revision']=REV;catalog['npcs']=[
        {'id':'north','assetId':'subject-smith-building','name':'铁匠铺','functionId':'strengthen','functionTitle':'装备强化','icon':'strengthen'},
        {'id':'west','assetId':'subject-bloodstone-npc','name':'血石升级师','functionId':'bloodstone','functionTitle':'魔血石升级','icon':'bloodstone'},
        {'id':'east','assetId':'subject-vip-npc','name':'VIP升级使者','functionId':'membership','functionTitle':'会员升级','icon':'membership'},
        {'id':'south','assetId':'subject-recycle-npc','name':'装备回收商人','functionId':'recycle','functionTitle':'装备回收','icon':'recycle'}]
    catalog['layoutSource']=REV;save(ROOT/CHANGED[1],catalog)
    patches={}
    p=ROOT/'assets/scripts/DemoGame.ts';text=p.read_text(encoding='utf8');text=replace_once(text,"id==='strengthen'||id==='bloodstone'||id==='membership'","id==='strengthen'||id==='bloodstone'||id==='membership'||id==='recycle'");patches[p]=text
    p=ROOT/'assets/scripts/PopupManager.ts';text=p.read_text(encoding='utf8');text=replace_once(text,"'strengthen'|'bloodstone'|'membership'","'strengthen'|'bloodstone'|'membership'|'recycle'")
    text=replace_once(text,"if(townFunction==='strengthen')await this.showEquipmentEnhancement();","if(townFunction==='strengthen')await this.showEquipmentEnhancement();\n            else if(townFunction==='recycle')await this.showEquipmentRecycle();")
    text=replace_once(text,"if(this.recyclePanel?.active){this.recyclePanel.hide();this.main.root.active=true;return;}","if(this.recyclePanel?.active){if(this.townFunction==='recycle'){this.close();return;}this.recyclePanel.hide();this.main.root.active=true;return;}");patches[p]=text
    p=ROOT/'assets/scripts/TownInteractionUi.ts';text=p.read_text(encoding='utf8');text=replace_once(text,"'membership','berserk','portal-frame'","'membership','berserk','recycle','portal-frame'");text=replace_once(text,"'membership','berserk','portal'","'membership','berserk','recycle','portal'");patches[p]=text
    for p,text in patches.items():p.write_text(text,encoding='utf8',newline='\r\n')
    for rel in CHANGED:runtime[rel]=sha(ROOT/rel)
    active=read(ART/'before/art-source/maps/mengzhong-active.json');active={'revision':REV,'source':f'art-source/maps/{REV}/registration.json','mode':'safe','tool':'tools/town-natural-approved.py','previousSource':active,
        'sourceRevision':REV,'interactionsRevision':REV,'interactionsSource':f'art-source/maps/{REV}/registration.json'};save(ROOT/'art-source/maps/mengzhong-active.json',active)
    ui=read(ROOT/'art-source/ui/town-interactions-active.json');ui['townLayoutOverrideSource']=f'art-source/maps/{REV}/registration.json';save(ROOT/'art-source/ui/town-interactions-active.json',ui)
    # An old generator must never replace this approved layout implicitly.
    for rel,function in [('tools/mengzhong-map.py','assemble'),('tools/return-to-town.py','install')]:
        p=ROOT/rel;freeze(p);text=p.read_text(encoding='utf8');needle=f'def {function}():\n'
        guard="    if json.loads(("+('ROOT' if 'return-to-town' in rel else 'ROOT')+"/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8')).get('revision')=='"+REV+"':\n        raise RuntimeError('Current approved town is protected; use tools/town-natural-approved.py verify.')\n"
        text=replace_once(text,needle,needle+guard);p.write_text(text,encoding='utf8')
    manifest=read(ROOT/'resource-manifest.json');entries={e['path']:e for e in manifest['resources']}
    for rel,digest in runtime.items():
        old=entries.get(rel);row={'path':rel,'sha256':digest,'source':str(ART/'runtime'/rel),'sourceSha256':digest,'artSource':REV}
        if old:row['previousSource']=old
        entries[rel]=row
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    manifest['resources']=sorted(entries.values(),key=lambda e:e['path']);manifest['resourceCount']=len(manifest['resources']);save(ROOT/'resource-manifest.json',manifest)
    save(ART/'registration.json',{'revision':REV,'inputReceipt':'input-receipt.json','map':'assets/resources/data/maps/mengzhong.json','runtimeHashes':runtime,'ownChanged':CHANGED,'ownAdded':new,
        'originalAssetRegistry':'source-assets.json','approvedPositionsFrozen':True,'hiddenSmithPreserved':True,'sourcePixelsPerWorldUnit':64,'world':[96,96],
        'maxTextureSize':max(max(Image.open(ROOT/rel).size) for rel in runtime if rel.endswith('.png')),
        'imageGenerationCalls':0,'externalApiCalls':0,'economyRulesChanged':False,'recycleUsesExistingPanelAndUnconfiguredRules':True})
    verify();print('Installed approved natural town.')

def verify():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-editor-layout-install.py'),'verify'],check=True);return
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='town-reference-interior-20261112':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-reference-interior.py'),'verify'],check=True)
        return
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='town-native-terrain-edges-20261112':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-terrain-edges.py'),'verify'],check=True)
        return
    reg=read(ART/'registration.json')
    for rel,digest in reg['runtimeHashes'].items():assert sha(ROOT/rel)==digest,rel
    manifest={v['path']:v for v in read(ROOT/'resource-manifest.json')['resources']}
    for rel,digest in reg['runtimeHashes'].items():
        assert manifest[rel]['sha256']==digest and manifest[rel]['sourceSha256']==digest,'Current manifest '+rel
    sources=read(ART/'source-assets.json')
    for key,receipt in sources['originals'].items():
        assert sha(ART/'generated'/receipt['copy'])==receipt['sha256'],'Archived original '+key
    for key,receipt in sources['derived'].items():
        assert sha(ART/'generated/assets'/f'{key}.png')==receipt['sha256'],'Archived derived '+key
    layout=read(ART/'user-layout.json');map_data=read(ROOT/reg['map']);assert map_data['approvedLayout']['entities']==layout['entities']
    props=map_data['scene']['props']
    for item in layout['entities']:
        matches=[p for p in props if p.get('editorId')==item['id']]
        assert len(matches)==(0 if item['hidden'] else 1),item['id']
        if matches:
            p=matches[0];assert p['x']==item['x'] and p['y']==item['y'] and p['scale']==item['scale'],item['id']
    for p in props:
        if p['role']!='tree':continue
        dx=(p['x']-3072)/2700;dy=(p['y']-1520)/(1350*565/924*2)
        u,v=(dy+dx)/2,(dy-dx)/2
        assert 0<u<1 and 0<v<1,'Tree outside closed walls'
    assert map_data['id']=='mengzhong' and map_data['safeZone'] and not map_data['wolfSpawns']
    assert read(ROOT/'assets/resources/data/map-catalog.json')==read(ART/'before/assets/resources/data/map-catalog.json')
    prop_ids={p['assetId'] for p in map_data['scene']['props']};npcs=read(ROOT/'assets/resources/data/mengzhong-npcs.json')['npcs']
    assert len(npcs)==4 and {n['functionId'] for n in npcs}=={'strengthen','bloodstone','membership','recycle'}
    assert all(n['assetId'] in prop_ids for n in npcs) and 'mengzhong-center-teleport-stone' in prop_ids
    assert not any(p.get('editorId')=='smith-npc' for p in map_data['scene']['props'])
    seen={}
    for p in (ROOT/'assets').rglob('*.meta'):
        uid=read(p)['uuid'];assert uid not in seen,(p,seen.get(uid));seen[uid]=str(p)
    before=read(ART/'Project-before-assets.json');now=inventory(ROOT)
    changed=[x for x in before if x in now and before[x]!=now[x]];added=sorted(set(now)-set(before));deleted=sorted(set(before)-set(now))
    concurrent=read(ART/'concurrent-observed.json') if (ART/'concurrent-observed.json').exists() else {}
    assert set(changed)==set(CHANGED)|set(concurrent),(changed,CHANGED)
    for rel,receipt in concurrent.items():assert sha(ROOT/rel)==receipt['observed'],'Concurrent file changed again: '+rel
    assert not deleted and set(added)==set(reg['ownAdded']),{'unexpected':sorted(set(added)-set(reg['ownAdded'])),'missing':sorted(set(reg['ownAdded'])-set(added)),'deleted':deleted}
    demo=inventory(ROOT.parent/'Demo');assert demo==read(ART/'Demo-before-assets.json'),'Demo changed outside authorized scope'
    for rel in CHANGED:
        if (ROOT/(rel+'.meta')).exists():assert sha(ROOT/(rel+'.meta'))==before[rel+'.meta'],'Existing UUID/meta changed'
    save(REPORT/'verification.json',{'status':'pass','ownChanged':CHANGED,'concurrentChangesPreserved':list(concurrent),'added':len(added),'deleted':0,'unrelatedProjectFilesPreserved':len(before)-len(changed),'demoFilesPreserved':len(demo),
        'approvedPositionsFrozen':True,'sourcePixelsPerWorldUnit':64,'safeTown':True,'fourServiceEntries':True,'existingMetaUUIDsPreserved':True,'imageGenerationCalls':0,'externalApiCalls':0})
    print('PASS approved layout, original PNGs, five scoped runtime edits and unchanged remainder.')

def compiled():
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision') in ('town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-editor-layout-install.py'),'compiled'],check=True);return
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='town-reference-interior-20261112':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-reference-interior.py'),'compiled'],check=True)
        return
    if read(ROOT/'art-source/maps/mengzhong-active.json').get('revision')=='town-native-terrain-edges-20261112':
        import subprocess
        subprocess.run([sys.executable,str(ROOT/'tools/town-terrain-edges.py'),'compiled'],check=True)
        return
    reg=read(ART/'registration.json');base=ROOT/'build/web-desktop/assets/resources';source_map={}
    for p in (ROOT/'build/web-desktop').rglob('*.js.map'):
        d=read(p)
        for name,text in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if text is not None:source_map[Path(name).name]=text.replace('\r\n','\n')
    for name in ['DemoGame','PopupManager','TownInteractionUi','SharedMapScene','MengzhongNpcDialogue','MengzhongWorldMap']:
        assert source_map.get(name+'.ts')==(ROOT/f'assets/scripts/{name}.ts').read_text(encoding='utf8').replace('\r\n','\n'),name
    count=0
    for rel,digest in reg['runtimeHashes'].items():
        if not rel.endswith('.png'):continue
        uid=read(ROOT/(rel+'.meta'))['uuid'];files=list((base/'native').rglob(uid+'*.png'));assert len(files)==1 and sha(files[0])==digest,rel;count+=1
    def contains(obj,wanted):
        if obj==wanted:return True
        if isinstance(obj,dict):return any(contains(v,wanted) for v in obj.values())
        return isinstance(obj,list) and any(contains(v,wanted) for v in obj)
    for rel in CHANGED[:2]:
        uid=read(ROOT/(rel+'.meta'))['uuid'];files=list(base.rglob(uid+'.json'));assert len(files)==1 and contains(read(files[0]),read(ROOT/rel)),rel
    save(REPORT/'compiled.json',{'status':'pass','nativePngs':count,'jsonAssets':2,'fullTsSources':6});print('PASS compiled',count,'native PNGs, two JSON assets and six complete TS sources.')

def refine_collision():
    """One-time conservative cell/base intersection after the initial raster audit."""
    import numpy as np
    verify();history=ART/'qa-history';history.mkdir(exist_ok=True)
    assert not (history/'map-before-base-cell-refine.json').exists(),'Collision refinement already applied.'
    reg=read(ART/'registration.json');path=ROOT/'assets/resources/data/maps/mengzhong.json';old=read(path)
    shutil.copyfile(path,history/'map-before-base-cell-refine.json');shutil.copyfile(ART/'registration.json',history/'registration-before-base-cell-refine.json')
    data=deepcopy(old);water=np.array(Image.open(OUT/'qa/water-block-mask.png').convert('L'))>127;blockers=data['landscape']['blockers'];lines=[]
    ax=2700;ay=1350*565/924*2
    for row in range(192):
        y=(row+.5)*32;line=[]
        for col in range(192):
            x=(col+.5)*32;dx=(x-3072)/ax;dy=(y-1520)/ay;u,v=(dy+dx)/2,(dy-dx)/2
            ok=.022<u<.978 and .022<v<.978 and not water[round(y),round(x)]
            if ok:
                for b in blockers:
                    if (max(0,abs(x-b['x'])-16)/b['rx'])**2+(max(0,abs(y-b['y'])-16)/b['ry'])**2<1:ok=False;break
            line.append('1' if ok else '0')
        lines.append(''.join(line))
    data['collisionGrid']['passable']=lines
    for dest in [path,ART/'map.json',OUT/'map.json',ART/'runtime/assets/resources/data/maps/mengzhong.json']:save(dest,data)
    rel=path.relative_to(ROOT).as_posix();reg['runtimeHashes'][rel]=sha(path);reg['collisionRefinement']='Conservative raster-cell intersection with native trunk/building ground bases.';save(ART/'registration.json',reg)
    manifest=read(ROOT/'resource-manifest.json');entry=next(v for v in manifest['resources'] if v['path']==rel)
    previous=deepcopy(entry);previous['source']=str(history/'map-before-base-cell-refine.json');entry.update(sha256=sha(path),sourceSha256=sha(path),previousSource=previous);save(ROOT/'resource-manifest.json',manifest)
    shutil.copyfile(OUT/'build_town.py',ART/'build_town.py');verify()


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

if __name__=='__main__':globals()[sys.argv[1] if len(sys.argv)>1 else 'verify']()
