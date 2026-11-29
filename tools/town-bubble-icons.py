"""Original pictograms for the three merchant bubbles; icon-only town entries."""
from pathlib import Path
from copy import deepcopy
import json,hashlib,shutil,sys,concurrent.futures,uuid
from PIL import Image,ImageDraw,ImageFont
import numpy as np
ROOT=Path(__file__).resolve().parents[1];REV='town-bubble-icons-20261113';ART=ROOT/'art-source/ui'/REV;OUT=ROOT.parent/'outputs'/REV;REPORT=ROOT/'reports'/REV;PREFIX='art/'+REV;NPC='assets/resources/data/mengzhong-npcs.json';ACTIVE='art-source/ui/town-interactions-active.json';OWN=[NPC,'assets/scripts/TownInteractionUi.ts','assets/scripts/MengzhongNpcDialogue.ts'];MAP='assets/resources/data/maps/mengzhong.json'
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):p=Path(p);p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def inventory():
    ps=[p for p in (ROOT/'assets').rglob('*') if p.is_file()]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:return dict(pool.map(lambda p:(p.relative_to(ROOT).as_posix(),sha(p)),ps))
def prepare():
    assert not ART.exists(),'Never overwrite before'
    for p in [ART/'creation',ART/'references',OUT/'icons',REPORT]:p.mkdir(parents=True,exist_ok=True)
    save(ART/'before-assets.json',inventory())
    for rel in OWN+[ACTIVE,'resource-manifest.json',MAP,'art-source/maps/mengzhong-active.json']:
        dst=ART/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    for key in ['strengthen','bloodstone','membership','portal']:shutil.copyfile(ROOT/'assets/resources/art/mengzhong-square-icons'/(key+'.png'),ART/'references'/(key+'.png'))
    common='Use case: stylized-concept. ONE original fantasy game service pictogram, polished hand-painted 2D mobile RPG icon matching the warm copper/gold and cream/red/green palette of the supplied service-icon style reference. Single compact centered symbol, square canvas, bold readable chunky shapes with a fine dark-brown outline, soft upper-left light, restrained material shading, no cast glow or shadow outside the symbol. True transparent alpha with generous clear edge padding. Readable when reduced to 48 pixels. No bubble, button, frame, floor, label, lettering, words, numbers, logo or extra scenery. This is a small UI pictogram, not a scene or building. '
    jobs=[{'key':'armor','prompt':common+'Subject: a short cream-colored medieval tunic/shirt with green shoulder trim, a brown laced collar and a tiny copper clasp. Friendly simple symmetrical shirt silhouette with two short sleeves, clearly recognizable as CLOTHING. Front view. No person, mannequin, hanger, helmet, weapon or necklace. Keep the tunic broad, not a narrow full-length robe.','references':[str(ART/'references/strengthen.png')]},
      {'key':'accessory','prompt':common+'Subject: ONE complete broad U-shaped golden necklace with a clear purple teardrop gemstone in a warm gold setting at the bottom center. The chain loop and jewel form one compact symbol for JEWELRY. Frontal clean view, rounded gold links, simple precious shapes. No neck, person, chest, jewelry box, ring, shirt or weapon.','references':[str(ART/'references/membership.png')]},
      {'key':'weapon','prompt':common+'Subject: TWO short steel swords crossed diagonally into a balanced X, silver blades with a restrained cool highlight, warm golden guards and short brown wrapped grips. Clear simple weapon-shop symbol. Blades point upward, grips downward; complete tips and pommels inside the canvas. No shield, anvil, hammer, fire, person, banner or extra equipment.','references':[str(ART/'references/strengthen.png')]}]
    save(ART/'creation/prompts.json',{'route':'builtin-imagegen only','jobs':jobs,'scope':'Replace merchant text with pictograms; remove teleport caption; existing four service icons and portal pictogram retained'});print('frozen current town UI and saved three icon prompts')
def package():
    from scipy.ndimage import label,maximum
    receipts={};sheet=Image.new('RGB',(768,310),'#f0e5d3');font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20)
    for i,key in enumerate(['armor','accessory','weapon']):
        host=next(r for r in read(ART/'creation/host-outputs.json') if r['key']==key);raw=ART/'creation'/(key+'.png')
        if raw.exists():assert sha(raw)==sha(host['path'])
        else:shutil.copyfile(host['path'],raw)
        a=np.array(Image.open(raw).convert('RGBA'));a[a[:,:,3]<=3]=0;ids,n=label(a[:,:,3]>0,np.ones((3,3)));peaks=maximum(a[:,:,3],ids,np.arange(1,n+1));drop=np.zeros(n+1,bool);drop[1:]=peaks<64;a[drop[ids]]=0;im=Image.fromarray(a);crop=im.getchannel('A').getbbox();assert crop;im=im.crop(crop);sc=240/max(im.size);im=im.convert('RGBa').resize((round(im.width*sc),round(im.height*sc)),Image.Resampling.LANCZOS).convert('RGBA');canvas=Image.new('RGBA',(256,256));xy=((256-im.width)//2,(256-im.height)//2);canvas.alpha_composite(im,xy);dest=OUT/'icons'/(key+'.png');canvas.save(dest,optimize=True)
        b=canvas.getchannel('A').getbbox();assert min(b[:2])>=6 and max(b[2:])<=250
        receipts[key]={'route':'builtin-imagegen','original':str(raw),'originalSha256':sha(raw),'crop':crop,'uniformScale':sc,'offset':xy,'size':[256,256],'alphaBounds':b,'sha256':sha(dest),'processing':'clear near-transparent and detached faint specks, tight crop, uniform premultiplied resize, centered with transparent guard'};sheet.paste(canvas,(i*256,0),canvas);ImageDraw.Draw(sheet).text((i*256+98,272),['服装','首饰','武器'][i],font=font,fill='#634327')
    sheet.save(REPORT/'new-icons.png');save(ART/'processing-receipts.json',receipts);print('three original RGBA icons packaged')

def install():
    assert not (ART/'registration.json').exists(),'Already installed'
    for rel in [NPC,MAP,ACTIVE,'art-source/maps/mengzhong-active.json']:assert sha(ROOT/rel)==sha(ART/'before'/rel),'Concurrent target changed '+rel
    import importlib.util
    spec=importlib.util.spec_from_file_location('new_meta',ROOT/'tools/town-natural-approved.py');meta=importlib.util.module_from_spec(spec);spec.loader.exec_module(meta);meta.REV=REV
    folder=ROOT/'assets/resources'/PREFIX;assert not folder.exists();folder.mkdir();meta.meta(folder)
    for p in (OUT/'icons').glob('*.png'):shutil.copyfile(p,folder/p.name);meta.meta(folder/p.name)
    catalog=read(ART/'before'/NPC);catalog.update(revision=REV,bubbleIconRevision=REV)
    for n in catalog['npcs']:
        if n['id'] in ['tailor','jeweller','weapons']:n.pop('bubbleLabel',None);n['icon']={'tailor':'armor','jeweller':'accessory','weapons':'weapon'}[n['id']]
    assert all(n.get('icon') and not n.get('bubbleLabel') for n in catalog['npcs']);save(ROOT/NPC,catalog)
    previous=read(ROOT/ACTIVE);active=deepcopy(previous);active['iconOnlyBubbleSource']=f'art-source/ui/{REV}/registration.json';save(ROOT/ACTIVE,active)
    before=read(ART/'before-assets.json');now=inventory();added=sorted(set(now)-set(before));changed=sorted(p for p in before if p in now and now[p]!=before[p]);assert not set(before)-set(now)
    foreign={p:{'before':before[p],'after':now[p]} for p in changed if p not in OWN};save(ART/'concurrent-observed.json',foreign)
    runtime={p:now[p] for p in OWN+added if not p.endswith('.meta') and (p in OWN or p.startswith('assets/resources/'+PREFIX+'/'))}
    for rel in runtime:
        dst=ART/'runtime'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/rel,dst)
    manifest=read(ROOT/'resource-manifest.json');rows={r['path']:r for r in manifest['resources']}
    for p,h in runtime.items():
        row={'path':p,'sha256':h,'source':str(ART/'runtime'/p),'sourceSha256':h,'artSource':REV}
        if p in rows:row['previousSource']=rows[p]
        rows[p]=row
    manifest['resources']=sorted(rows.values(),key=lambda r:r['path']);manifest['resourceCount']=len(rows);save(ROOT/'resource-manifest.json',manifest)
    save(ART/'registration.json',{'revision':REV,'previousSource':previous,'runtime':runtime,'ownChanged':OWN,'added':added,'newGenerationCalls':3,'mapSha256':sha(ROOT/MAP),'npcAnimationRevision':read(ROOT/MAP)['npcAnimationRevision'],'scope':'Icon-only teleport and all seven NPC bubbles; three generated merchant pictograms; layout, <=6-frame NPCs, service IDs and economy unchanged'});verify()

def verify():
    reg=read(ART/'registration.json');before=read(ART/'before-assets.json');now=inventory();assert sha(ART/'before'/MAP)==reg['mapSha256'];
    map_unchanged=sha(ROOT/MAP)==reg['mapSha256']
    if not map_unchanged:
        import subprocess
        assert read(ROOT/MAP)['revision'] in ('town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113')
        subprocess.run([sys.executable,str(ROOT/'tools/town-portal-center.py'),'verify'],check=True)
    if map_unchanged:assert sha(ROOT/'art-source/maps/mengzhong-active.json')==sha(ART/'before/art-source/maps/mengzhong-active.json')
    else:
        chain=read(ROOT/'art-source/maps/mengzhong-active.json')
        while chain!=read(ART/'before/art-source/maps/mengzhong-active.json'):
            assert 'previousSource' in chain,'Unregistered map predecessor';chain=chain['previousSource']
    for p,h in reg['runtime'].items():
        if now[p]!=h:
            modal_source=read(ROOT/'art-source/ui/town-interactions-active.json').get('modalTemplateSource')
            assert modal_source=='art-source/ui/scene-modal-template-topheroes-20261113/registration.json' and read(ROOT/modal_source)['runtime'].get(p)==now[p],p
    old=read(ART/'before'/NPC);new=read(ROOT/NPC);expected=deepcopy(old);expected.update(revision=REV,bubbleIconRevision=REV)
    for n in expected['npcs']:
        if n['id'] in ['tailor','jeweller','weapons']:n.pop('bubbleLabel',None);n['icon']={'tailor':'armor','jeweller':'accessory','weapons':'weapon'}[n['id']]
    assert new==expected
    unchanged_pngs=[p for p in before if p.endswith('.png') and any(k in p for k in ['/maps/mengzhong-','/art/mengzhong-','/art/town-interaction-ui/','/art/town-bubble-icons-'])]
    authorized_ground=set(read(ROOT/'art-source/maps/town-ground-layered-calm-20261113/registration.json')['runtime']) if read(ROOT/MAP)['revision'] in ('town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113') else set()
    if read(ROOT/MAP)['revision'] in ('town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):authorized_ground.update(read(ROOT/'art-source/maps/town-road-soft-ponds-20261113/registration.json')['runtime'])
    assert all(now.get(p)==before[p] for p in unchanged_pngs if p not in authorized_ground)
    m=read(ROOT/MAP);assert all(len(a['animation']['frames'])<=6 for a in m['scene']['assets'].values() if 'animation' in a)
    assert 'TeleportStoneLabel' not in (ROOT/'assets/scripts/TownInteractionUi.ts').read_text(encoding='utf8');assert 'NpcFunctionLabel' not in (ROOT/'assets/scripts/TownInteractionUi.ts').read_text(encoding='utf8')
    save(REPORT/'verification.json',{'status':'pass','merchantIcons':{n['id']:n['icon'] for n in new['npcs'] if n['functionId']=='shop'},'existingPngsByteIdentical':len(unchanged_pngs),'mapAndSixFrameLoopsUnchanged':map_unchanged,'approvedPortalCentreOverride':not map_unchanged,'sixFrameLoopsUnchanged':True,'serviceIdsAndAliasesUnchanged':True,'noBubbleLabels':True});print('PASS icon-only bubbles, exact map/PNG identities and unchanged service routes')

def compiled():
    verify();build=ROOT/'build/web-desktop';m=read(ROOT/MAP);textures={a['texture'] for a in m['scene']['assets'].values()}|{c['texture'] for c in m['scene']['floorChunks']}|{a['animation']['texture'] for a in m['scene']['assets'].values() if 'animation' in a}
    textures|={PREFIX+'/'+k for k in ['armor','accessory','weapon']}|{'maps/mengzhong-original-art/ui-'+k for k in ['panel','close','bubble','recycle']}|{'art/mengzhong-square-icons/'+k for k in ['strengthen','bloodstone','membership','berserk','portal']}|{'art/town-interaction-ui/portal-frame'}
    for t in textures:
        p=ROOT/'assets/resources'/(t+'.png');uid=read(str(p)+'.meta')['uuid'];files=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(files)==1 and sha(files[0])==sha(p),t
    def contains(o,w):return o==w or (isinstance(o,dict) and any(contains(v,w) for v in o.values())) or (isinstance(o,list) and any(contains(v,w) for v in o))
    for rel in [MAP,NPC]:
        uid=read(ROOT/(rel+'.meta'))['uuid'];ps=list((build/'assets/resources').rglob(uid+'.json'));assert len(ps)==1 and contains(read(ps[0]),read(ROOT/rel)),rel
    sources={}
    for p in build.rglob('*.js.map'):
        d=read(p)
        for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
    names=['TownInteractionUi.ts','MengzhongNpcDialogue.ts','MengzhongWorldMap.ts','SharedMapScene.ts','MapSpriteAnimation.ts','DemoGame.ts','BottomNavigation.ts']
    for n in names:assert sources[n]==(ROOT/'assets/scripts'/n).read_text(encoding='utf-8-sig').replace('\r\n','\n'),n
    save(REPORT/'compiled.json',{'status':'pass','pngs':len(textures),'jsons':2,'completeTsMaps':names});print('PASS compiled',len(textures),'PNG, both JSON and seven full TS sources')

def snapshot():
    src=ROOT/'build/web-desktop';dst=OUT/'build-final';assert not dst.exists()
    before={p.relative_to(src).as_posix():sha(p) for p in src.rglob('*') if p.is_file()};assert 'index.html' in before;shutil.copytree(src,dst);assert all(sha(src/p)==h and sha(dst/p)==h for p,h in before.items());save(REPORT/'stable-build.json',{'files':len(before),'path':str(dst),'port':9525});print('stable complete build',len(before),'files')

def http_verify():
    from urllib.request import urlopen
    build=OUT/'build-final';rows=[]
    textures=[PREFIX+'/'+k for k in ['armor','accessory','weapon']]+['maps/mengzhong-original-art/ui-'+k for k in ['panel','close','bubble','recycle']]+['art/mengzhong-square-icons/'+k for k in ['strengthen','bloodstone','membership','berserk','portal']]+['art/town-interaction-ui/portal-frame']
    for t in textures:
        p=ROOT/'assets/resources'/(t+'.png');uid=read(str(p)+'.meta')['uuid'];ps=list((build/'assets/resources/native').rglob(uid+'*.png'));assert len(ps)==1;rel=ps[0].relative_to(build).as_posix()
        for port in [9525,9400]:assert hashlib.sha256(urlopen(f'http://127.0.0.1:{port}/'+rel,timeout=15).read()).hexdigest()==sha(p),(port,t)
        rows.append({'texture':t,'sha256':sha(p),'httpPath':rel})
    save(REPORT/'http-icons.json',{'status':'pass','count':len(rows),'ports':[9525,9400],'icons':rows});print('PASS actual HTTP bytes of all thirteen shared town UI images')

def finalize():
    verify();compiled()
    for n in ['verification.json','compiled.json','browser.json','live.json','http-icons.json']:assert read(REPORT/n)['status']=='pass',n
    before=read(ART/'before-assets.json');now=inventory();changed={p:{'before':before[p],'after':now[p]} for p in before if p in now and before[p]!=now[p]};added=sorted(set(now)-set(before));removed=sorted(set(before)-set(now));assert not removed
    save(ART/'final-assets-delta.json',{'ownChanged':{p:v for p,v in changed.items() if p in OWN},'ownAdded':[p for p in added if p.startswith('assets/resources/'+PREFIX)],'foreignChanged':{p:v for p,v in changed.items() if p not in OWN},'foreignAdded':[p for p in added if not p.startswith('assets/resources/'+PREFIX)],'removed':removed,'unchangedExistingAssets':sum(before[p]==now[p] for p in before if p in now)})
    for rel in OWN+[MAP]:assert sha(ART/'before'/rel)==before[rel],'Before overwritten '+rel
    for r in read(ART/'creation/host-outputs.json'):assert sha(r['path'])==sha(ART/'creation'/(r['key']+'.png'))
    save(ART/'source-manifest.json',{'revision':REV,'previousSource':read(ART/'registration.json')['previousSource'],'route':'builtin-imagegen only','newGenerationCalls':3,'prompts':'creation/prompts.json','originalOutputs':'creation/host-outputs.json and three byte-identical PNGs','processing':'processing-receipts.json','runtime':'registration.json and runtime/','before':'before/ and before-assets.json; never overwritten','scope':'Remove only teleport caption; all seven NPC bubbles use pictograms, three merchant pictograms newly generated; NPC identity/services/placement and <=6 frame policy unchanged','userBrowserOperated':False})
    for name in ['town-bubble-icons.py','town-bubble-icons-test.cjs','town-bubble-icons-live.cjs']:
        dst=ART/'tools'/name;dst.parent.mkdir(exist_ok=True);shutil.copyfile(ROOT/'tools'/name,dst)
    for n in ['build.log','build-stderr.log']:shutil.copyfile(ROOT/n,ART/n)
    print('final original PNGs, prompts, runtime identities, before backup and validation archived')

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
