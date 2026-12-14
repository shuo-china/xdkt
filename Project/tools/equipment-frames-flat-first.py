"""Package the approved double-rim equipment frames without changing layout or item art."""
from pathlib import Path
import argparse,copy,hashlib,json,shutil
import cv2
import numpy as np
from PIL import Image

R=Path(__file__).resolve().parents[1]
REV='equipment-frames-flat-first-20261113'
S=R/'art-source/ui'/REV
P=R/'reports'/REV
TARGET='assets/resources/art/popup-skin.png'
NAMES=['brown','green','blue','purple','gold','empty','selection']
COLORS={'brown':[156,114,88],'green':[57,173,64],'blue':[54,124,197],
        'purple':[151,58,229],'gold':[217,156,37],'empty':[143,129,120]}
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
rel=lambda p:p.relative_to(R).as_posix()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def clean_component(raw,rect):
    x,y,w,h=rect;a=np.array(raw.crop((x,y,x+w,y+h)).convert('RGBA'))
    a[a[:,:,3]<=3]=0
    n,labels,stats,_=cv2.connectedComponentsWithStats((a[:,:,3]>3).astype('uint8'),8)
    assert n>1
    keep=1+int(stats[1:,cv2.CC_STAT_AREA].argmax())
    protected=cv2.dilate((labels==keep).astype('uint8'),np.ones((3,3),np.uint8))>0
    a[~protected]=0
    return Image.fromarray(a)

def flat_face(im,color):
    """Normalize the generated face's color only; retain the generated rim and its shading."""
    a=np.array(im.convert('RGBA'));h,w=a.shape[:2]
    center=a[h//2,w//2,:3].astype(float)
    distance=np.sqrt(((a[:,:,:3].astype(float)-center)**2).sum(axis=2))
    face=((distance<46)&(a[:,:,3]>250)).astype('uint8')
    n,labels,stats,_=cv2.connectedComponentsWithStats(face,8)
    ident=labels[h//2,w//2];assert ident>0
    mask=labels==ident
    # A genuine closed face must be substantial and remain inside the generated rim.
    assert mask.sum()>w*h*.57,(mask.sum(),w*h)
    assert not(mask[0].any() or mask[-1].any() or mask[:,0].any() or mask[:,-1].any())
    a[mask,:3]=color;a[mask,3]=255
    return Image.fromarray(a),mask

def build():
    assert not (S/'registration.json').exists(),'Already installed; verify the registered version instead'
    P.mkdir(parents=True,exist_ok=True)
    raw=Image.open(S/'generated/frames-raw.png').convert('RGBA')
    definitions=read(S/'generated/frames-source.json')['frames']
    before=Image.open(S/'before'/TARGET).convert('RGBA');atlas=before.copy()
    target_defs=read(R/'assets/resources/data/popup-skin.json')['frames']
    source_info={}
    (S/'frames').mkdir(exist_ok=True)
    for name in NAMES:
        d=definitions[name];rect=d['rect'] if isinstance(d,dict) else d
        im=clean_component(raw,rect)
        if name!='selection':im,face=flat_face(im,COLORS[name])
        x,y,w,h=target_defs[name]['rect']
        # Uniform premultiplied resampling; 2px transparent protection on every side.
        factor=min((w-4)/im.width,(h-4)/im.height)
        size=(round(im.width*factor),round(im.height*factor))
        sprite=im.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA')
        if name!='selection':sprite,face=flat_face(sprite,COLORS[name])
        tile=Image.new('RGBA',(w,h));tile.paste(sprite,((w-size[0])//2,(h-size[1])//2))
        tile.save(S/'frames'/f'{name}.png')
        atlas.paste(tile,(x,y))
        source_info[name]={'sourceRect':rect,'targetRect':[x,y,w,h],'size':list(size),
                           'fill':COLORS.get(name),'sha256':sha(S/'frames'/f'{name}.png')}
    master=S/'popup-skin.png';atlas.save(master,optimize=True)
    save(S/'frame-packaging.json',{'frames':source_info,'size':list(atlas.size),'method':'Built-in generated rims, alpha<=3 dust cleanup, closed face color normalization, premultiplied uniform scaling, existing atlas rectangles only'})
    assert sha(R/TARGET)==read(S/'before-assets.json')[TARGET],'Runtime changed during material preparation'
    shutil.copy2(master,R/TARGET)
    print('Installed seven frame sprites into existing atlas; all coordinates and UUIDs retained')

def verify(compiled=False):
    baseline=read(S/'before-assets.json')
    current={rel(p):sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    changed=[p for p in baseline if current.get(p)!=baseline[p]]
    concurrent=read(S/'preserved-concurrent-assets.json') if (S/'preserved-concurrent-assets.json').exists() else {}
    for name,row in concurrent.items():
        assert baseline[name]==row['baselineSha256']
        assert current[name]==row['sha256']==sha(R/row['snapshot']),name+' concurrent content must be preserved'
    assert set(changed)=={TARGET,*concurrent},changed
    assert set(baseline)==set(current),'Runtime additions/deletions'
    assert sha(R/TARGET)==sha(S/'popup-skin.png')
    a=np.array(Image.open(R/TARGET).convert('RGBA'));b=np.array(Image.open(S/'before'/TARGET).convert('RGBA'))
    assert a.shape==b.shape
    diff=(a!=b).any(axis=2);allowed=np.zeros(diff.shape,bool)
    manifest=read(R/'assets/resources/data/popup-skin.json')
    checks={}
    for name in NAMES:
        x,y,w,h=manifest['frames'][name]['rect'];allowed[y:y+h,x:x+w]=True
        tile=a[y:y+h,x:x+w]
        assert not tile[:2,:,3].any() and not tile[-2:,:,3].any() and not tile[:,:2,3].any() and not tile[:,-2:,3].any(),name+' gutter'
        if name!='selection':
            center=tile[h//3:2*h//3,w//3:2*w//3]
            assert np.all(center==np.array(COLORS[name]+[255])),name+' solid face'
        else:assert not tile[h//3:2*h//3,w//3:2*w//3,3].any(),'Selection center must stay transparent'
        checks[name]={'rect':[x,y,w,h],'solidFill':COLORS.get(name),'transparentProtection':2}
    assert not diff[~allowed].any(),'Changes outside equipment frame slices'
    for name in ['assets/resources/data/popup-skin.json','assets/resources/art/popup-skin.png.meta']:
        assert sha(R/name)==sha(S/'before'/name),name
    if compiled:
        ident=read(R/(TARGET+'.meta'))['uuid']
        native=R/'build/web-desktop/assets/resources/native'/ident[:2]/f'{ident}.png'
        assert sha(native)==sha(R/TARGET)
        mapping=read(R/'build/web-desktop/assets/main/index.js.map')
        for name in ['EquipmentViews','PopupSkin','PopupManager','ReferencePopup','BackpackPanel','EquipmentDetailFaithful']:
            i=next(i for i,p in enumerate(mapping['sources']) if p.endswith('/'+name+'.ts'))
            norm=lambda s:s.replace('\r\n','\n').lstrip('\ufeff')
            assert norm(mapping['sourcesContent'][i])==norm((R/'assets/scripts'/f'{name}.ts').read_text(encoding='utf8'))
    result={'revision':REV,'changed':[TARGET],'concurrentChangesPreserved':concurrent,'added':[],'removed':[],'unchangedAssets':len(baseline)-len(changed),
            'outsideFramePixelDifference':int(diff[~allowed].sum()),'frames':checks,'compiled':compiled}
    save(P/('compiled-validation.json' if compiled else 'validation.json'),result)
    print('PASS seven frames, strict solid centers, transparent selection, unchanged atlas outside frame slices,',len(baseline)-len(changed),'other assets, preserved concurrent files',len(concurrent),'compiled',compiled)

def finalize():
    verify(True)
    previous=read(R/'art-source/ui/shared-popup-active.json')
    base=read(R/previous['source'])
    registration=copy.deepcopy(base)
    registration.update(revision=REV,previousSharedPopup=previous,popupBackgroundSource=previous['source'],
        approvedDesign=rel(S/'approved-design.png'),packaging=read(S/'frame-packaging.json'),
        scope=read(P/'compiled-validation.json'),notes='Approved first double-rim design; strict solid faces, no grade labels. Equipment icons, UI layouts, live avatar, popup field, copper rods, independent navigation and all rules retain their existing files.')
    receipt=next(row for row in registration['receipts'] if row['runtime']==TARGET)
    old=copy.deepcopy(receipt);receipt.update(master=rel(S/'popup-skin.png'),sha256=sha(R/TARGET),previousReceipt=old)
    save(S/'registration.json',registration)
    save(R/'art-source/ui/equipment-frames-active.json',{'revision':REV,'source':rel(S/'registration.json')})
    save(R/'art-source/ui/shared-popup-active.json',{'revision':REV,'source':rel(S/'registration.json'),'previousSource':previous['source'],'popupBackgroundSource':previous['source']})
    m=read(R/'resource-manifest.json')
    row=next(row for row in m['resources'] if row['path']==TARGET)
    assert row['sha256']==read(S/'before-assets.json')[TARGET]
    row.update(sha256=sha(R/TARGET),source=str(S/'popup-skin.png').replace('\\','/'),sourceSha256=sha(S/'popup-skin.png'))
    save(R/'resource-manifest.json',m)
    print('Registered approved frame override, preserved background/nav source chain, synchronized one manifest row')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['build','verify','compiled','finalize']);args=p.parse_args()
    active=R/'art-source/ui/equipment-frames-active.json'
    if args.action in ['verify','compiled'] and active.exists() and read(active).get('revision')=='equipment-frame-safety-20261113':
        import subprocess,sys
        sys.exit(subprocess.call([sys.executable,'-X','utf8',str(R/'tools/equipment-frame-safety.py'),args.action]))
    {'build':build,'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[args.action]()
