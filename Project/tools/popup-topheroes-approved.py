"""Install and verify the fully remade, approved Top Heroes popup materials."""
from pathlib import Path
import argparse, copy, hashlib, json, shutil
from PIL import Image
import cv2
import numpy as np

R = Path(__file__).resolve().parents[1]
REV = 'popup-topheroes-remade-20261112'
S = R / 'art-source/ui' / REV
P = R / 'reports' / REV
G = Path('D:/Codex/Home/generated_images/01a1cf19-7f75-72c0-b237-4fd95e91b4da')
APPROVED = G / 'exec-1bf6cef9-8c56-4e84-ab25-445f3d82634a.png'
GENERATED = {
    'popup': G / 'exec-dc1ccaca-ebeb-4ec6-91fa-a42af62a51a3.png',
    'navigation': G / 'exec-ef524afa-64c0-44c5-95dd-286cba051e03.png',
}
TARGETS = ['assets/resources/art/popup-skin.png',
           'assets/resources/art/bottom-navigation.png',
           'assets/resources/data/popup-skin.json']
SCRIPTS = ['BottomNavigation.ts', 'PopupSkin.ts', 'DemoGame.ts']
NAMES = ['panel','brown','green','blue','purple','gold','empty','tab',
         'tabSelected','action','close','lock','weapon','outfit','bracelet',
         'ring','selection','on','off','badge']
NAV_NAMES = ['base','normal','active','close','character','skills','equipment',
             'backpack','shop','reserved','notification','upgrade']

def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def rel(p): return p.relative_to(R).as_posix()
def save(p, x):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(x, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
def inventory():
    return {rel(p):sha(p) for p in sorted((R/'assets').rglob('*')) if p.is_file()}

def bounds(im, box):
    x,y,x2,y2 = box
    alpha = np.asarray(im.getchannel('A').crop(box))
    count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha>=32).astype('uint8'), 8)
    assert count > 1, box
    areas = stats[1:, cv2.CC_STAT_AREA]
    largest = 1+int(areas.argmax())
    xx, yy, w, h, area = map(int, stats[largest])
    assert area > 100, (box, area)
    l,t=max(x,x+xx-3),max(y,y+yy-3)
    rr,b=min(x2,x+xx+w+3),min(y2,y+yy+h+3)
    return [l,t,rr-l,b-t]

def prepare():
    assert not S.exists(), 'Revision already exists; do not overwrite immutable originals.'
    S.mkdir(parents=True); P.mkdir(parents=True,exist_ok=True)
    save(S/'before-assets.json',inventory())
    paths = TARGETS + [x+'.meta' for x in TARGETS] + ['assets/scripts/'+x for x in SCRIPTS]
    paths += ['resource-manifest.json','art-source/ui/bottom-navigation-active.json',
              'art-source/ui/shared-popup-active.json','tools/verify-resources.py']
    for name in paths:
        p=R/name
        if p.exists():
            q=S/'before'/name; q.parent.mkdir(parents=True,exist_ok=True); shutil.copy2(p,q)
    shutil.copy2(APPROVED,S/'approved-layout.png')
    for key,p in GENERATED.items(): shutil.copy2(p,S/('production-'+key+'-atlas.png'))
    (S/'authorization.txt').write_text('用户确认最新Top Heroes风格纯色弹窗并要求接入游戏，随后明确“素材全部重做”。本次整套共享弹窗20项以及底栏12项素材全部重绘；保留五个现有功能入口与存档规则。\n',encoding='utf-8')
    popup=Image.open(S/'production-popup-atlas.png').convert('RGBA')
    xs=[0,233,460,685,popup.width]; ys=[0,400,700,990,1270,popup.height]
    frames={}
    for i,name in enumerate(NAMES):
        c,r=i%4,i//4
        rect=bounds(popup,(xs[c],ys[r],xs[c+1],ys[r+1]))
        d={'rect':rect}
        if name=='panel': d['insets']=[12,12,30,30]
        elif name in ['tab','tabSelected','action']: d['insets']=[28,28,20,20]
        elif name=='badge': d['insets']=[24,24,18,18]
        frames[name]=d
    # Independent top/bottom rails use the new sheet. The live center is a solid fill.
    frames['panelTop']={'rect':[18,145,207,30],'insets':[14,14,0,0]}
    frames['panelBottom']={'rect':[18,332,207,29],'insets':[14,14,0,0]}
    nav=Image.open(S/'production-navigation-atlas.png').convert('RGBA')
    navframes={}
    for i,name in enumerate(NAV_NAMES):
        c,r=i%4,i//4
        navframes[name]=bounds(nav,(round(c*nav.width/4),round(r*nav.height/3),round((c+1)*nav.width/4),round((r+1)*nav.height/3)))
    manifest={'version':REV,'size':list(popup.size),'frames':frames,'flatPanelColor':[240,229,211],
              'provenance':rel(S/'registration.json')}
    save(S/'popup-skin.json',manifest)
    save(S/'navigation-frames.json',navframes)
    save(S/'preparation.json',{'version':REV,'approvedSha256':sha(S/'approved-layout.png'),
          'generationCount':2,'popupSize':list(popup.size),'navigationSize':list(nav.size),
          'newMaterialCount':32,'popupFrames':frames,'navigationFrames':navframes,
          'runtimeNavigation':{'width':720,'height':96,'touchHeight':104,'slots':['character','skills','equipment','backpack','shop']},
          'scope':'shared popup materials and navigation; live page content and game rules retained'})
    print('Prepared immutable baseline and 32 freshly generated material frames')
    print(json.dumps(navframes))

def install():
    assert not (S/'registration.json').exists(), 'Already installed; verify instead.'
    before=read(S/'before-assets.json')
    for name in TARGETS:
        assert sha(R/name)==before[name], 'Runtime changed while preparing: '+name
    for key,name in [('popup',TARGETS[0]),('navigation',TARGETS[1])]:
        shutil.copy2(S/('production-'+key+'-atlas.png'),R/name)
    shutil.copy2(S/'popup-skin.json',R/TARGETS[2])
    receipts=[{'runtime':name,'master':rel(S/master),'sha256':sha(R/name)} for name,master in
              [(TARGETS[0],'production-popup-atlas.png'),(TARGETS[1],'production-navigation-atlas.png'),(TARGETS[2],'popup-skin.json')]]
    old_nav=read(S/'before/art-source/ui/bottom-navigation-active.json')
    old_shared=read(S/'before/art-source/ui/shared-popup-active.json')
    save(S/'registration.json',{'version':REV,'generator':'built-in imagegen','generationCount':2,
         'approvedLayout':rel(S/'approved-layout.png'),'approvedSha256':sha(S/'approved-layout.png'),
         'runtime':TARGETS[1],'master':rel(S/'production-navigation-atlas.png'),
         'sha256':sha(R/TARGETS[1]),'frames':read(S/'navigation-frames.json'),
         'receipts':receipts,'previousNavigation':old_nav,'previousSharedPopup':old_shared,
         'originalRgbaBytesPreserved':True,'flatPanelColor':[240,229,211],
         'newMaterialCount':32,'gameplayChanged':False})
    save(R/'art-source/ui/bottom-navigation-active.json',{'version':REV,'source':rel(S/'registration.json'),'previousSource':old_nav['source']})
    save(R/'art-source/ui/shared-popup-active.json',{'revision':REV,'source':rel(S/'registration.json'),'previousSource':old_shared['source']})
    sync_manifest()
    print('Installed both original PNG sheets and current popup slicing manifest')

def sync_manifest():
    manifest=read(R/'resource-manifest.json')
    changed=[]
    for row in manifest['resources']:
        name=row['path']
        if name in TARGETS or name in [x+'.meta' for x in TARGETS]:
            p=R/name
            master=S/('runtime-meta/'+Path(name).name) if name.endswith('.meta') else S/{TARGETS[0]:'production-popup-atlas.png',TARGETS[1]:'production-navigation-atlas.png',TARGETS[2]:'popup-skin.json'}[name]
            if name.endswith('.meta'):
                master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,master)
            row.update(sha256=sha(p),source=master.as_posix(),sourceSha256=sha(master))
            changed.append(name)
    save(R/'resource-manifest.json',manifest)
    save(P/'manifest-updated-paths.json',changed)

def verify(compiled=False):
    reg=read(S/'registration.json'); before=read(S/'before-assets.json'); after=inventory()
    for row in reg['receipts']:
        assert sha(R/row['runtime'])==sha(R/row['master'])==row['sha256'],row['runtime']
    assert sha(S/'approved-layout.png')==reg['approvedSha256']
    changed=[p for p in before if p in after and before[p]!=after[p]]
    allowed=set(TARGETS+[x+'.meta' for x in TARGETS]+['assets/scripts/'+x for x in SCRIPTS])
    assert not set(changed)-allowed, 'Unrelated asset changes: '+str(set(changed)-allowed)
    assert set(before)==set(after),'No asset additions/deletions expected'
    old=Image.open(S/'before'/TARGETS[0]);new=Image.open(R/TARGETS[0]);assert old.tobytes()!=new.tobytes()
    meta_uuids={name:read(R/(name+'.meta'))['uuid'] for name in TARGETS}
    for name,uid in meta_uuids.items(): assert uid==read(S/'before'/(name+'.meta'))['uuid']
    result={'version':REV,'baselineCount':len(before),'changed':changed,'unchangedCount':len(before)-len(changed),
            'added':[],'deleted':[],'newMaterialCount':32,'metaUuids':meta_uuids,'rawGeneratedPngsPreserved':True}
    if compiled:
        build=R/'build/web-desktop'; matched={}
        for name in TARGETS[:2]:
            uid=meta_uuids[name];dest=build/'assets/resources/native'/uid[:2]/(uid+'.png')
            assert sha(dest)==sha(R/name),name
            matched[name]=rel(dest)
        mapped={}
        for p in build.rglob('*.js.map'):
            d=read(p)
            for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
                filename=name.replace('\\','/').split('/')[-1]
                if filename in SCRIPTS and content is not None:
                    assert content.replace('\r\n','\n').lstrip('\ufeff')==(R/'assets/scripts'/filename).read_text(encoding='utf-8-sig').replace('\r\n','\n'),filename
                    mapped[filename]=rel(p)
        assert set(mapped)==set(SCRIPTS),mapped
        result.update(compiledPngs=matched,compiledScripts=mapped)
    save(P/('compiled-validation.json' if compiled else 'validation.json'),result)
    print(json.dumps(result,ensure_ascii=False))

def finalize():
    sync_manifest()
    for name in SCRIPTS:
        p=S/'runtime'/name;p.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/'assets/scripts'/name,p)
    verify(True)

if __name__=='__main__':
    action=argparse.ArgumentParser();action.add_argument('action',choices=['prepare','install','verify','compiled','finalize'])
    name=action.parse_args().action
    {'prepare':prepare,'install':install,'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[name]()
