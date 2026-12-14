"""Increase the approved equipment frame's transparent gutter, retaining game layout."""
from pathlib import Path
import argparse,copy,hashlib,json,shutil
import numpy as np
from PIL import Image

R=Path(__file__).resolve().parents[1]
REV='equipment-frame-safety-20261113'
S=R/'art-source/ui'/REV
P=R/'reports'/REV
TARGET='assets/resources/art/popup-skin.png'
NAMES=['brown','green','blue','purple','gold','empty','selection']
PADDING=6
COLORS={'brown':[156,114,88],'green':[57,173,64],'blue':[54,124,197],
        'purple':[151,58,229],'gold':[217,156,37],'empty':[143,129,120]}
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
rel=lambda p:p.relative_to(R).as_posix()
def save(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')

def gutter(im):
    b=im.getchannel('A').getbbox();assert b
    return [b[0],b[1],im.width-b[2],im.height-b[3]]

def build():
    assert not (S/'registration.json').exists(),'Already registered; verify instead'
    P.mkdir(parents=True,exist_ok=True)
    baseline=read(S/'before-assets.json')
    assert sha(R/TARGET)==baseline[TARGET],'Atlas changed since preparation'
    previous=read(S/'before/art-source/ui/equipment-frames-active.json')
    previous_reg=read(R/previous['source'])
    receipt=next(r for r in previous_reg['receipts'] if r['runtime']==TARGET)
    assert receipt['sha256']==baseline[TARGET]
    source=Image.open(S/'before'/TARGET).convert('RGBA');atlas=source.copy()
    definitions=read(R/'assets/resources/data/popup-skin.json')['frames']
    (S/'frames').mkdir(exist_ok=True);rows={}
    for name in NAMES:
        x,y,w,h=definitions[name]['rect'];old=source.crop((x,y,x+w,y+h))
        bbox=old.getchannel('A').getbbox();assert bbox
        sprite=old.crop(bbox)
        factor=min((w-2*PADDING)/sprite.width,(h-2*PADDING)/sprite.height)
        size=(max(1,round(sprite.width*factor)),max(1,round(sprite.height*factor)))
        resized=sprite.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA')
        tile=Image.new('RGBA',(w,h));tile.paste(resized,((w-size[0])//2,(h-size[1])//2))
        assert min(gutter(tile))>=PADDING,(name,gutter(tile))
        tile.save(S/'frames'/f'{name}.png');atlas.paste(tile,(x,y))
        rows[name]={'rect':[x,y,w,h],'previousGutter':gutter(old),'gutter':gutter(tile),
                    'previousVisibleBounds':list(bbox),'visibleBounds':list(tile.getchannel('A').getbbox()),
                    'resamplingSize':list(size),'uniformFactor':factor,'sha256':sha(S/'frames'/f'{name}.png')}
    atlas.save(S/'popup-skin.png',optimize=True)
    save(S/'packaging.json',{'revision':REV,'padding':PADDING,'previousFrames':previous,'frames':rows,
         'method':'Reuse approved RGBA frame artwork; alpha-tight crop, uniform premultiplied LANCZOS downsample and centered transparent padding. No repaint, recoloring or generation.'})
    shutil.copy2(S/'popup-skin.png',R/TARGET)
    print('Installed seven frames with at least 6px transparent gutter; cell and icon geometry untouched')

def verify(compiled=False):
    baseline=read(S/'before-assets.json')
    current={rel(p):sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    changed=[p for p in baseline if current.get(p)!=baseline[p]]
    assert changed==[TARGET],changed
    assert set(baseline)==set(current),'Runtime additions/removals'
    assert sha(R/TARGET)==sha(S/'popup-skin.png')
    for name in ['assets/resources/data/popup-skin.json',TARGET+'.meta']:
        assert sha(R/name)==sha(S/'before'/name),name
    a=np.array(Image.open(R/TARGET).convert('RGBA'));b=np.array(Image.open(S/'before'/TARGET).convert('RGBA'))
    assert a.shape==b.shape
    mask=np.zeros(a.shape[:2],bool);checks={}
    for name in NAMES:
        x,y,w,h=read(R/'assets/resources/data/popup-skin.json')['frames'][name]['rect']
        mask[y:y+h,x:x+w]=True;tile=Image.fromarray(a[y:y+h,x:x+w]);g=gutter(tile)
        assert min(g)>=PADDING,(name,g)
        center=np.array(tile)[h//3:2*h//3,w//3:2*w//3]
        if name=='selection':assert not center[:,:,3].any(),'Transparent selected center'
        else:assert np.all(center==np.array(COLORS[name]+[255])),name+' strict solid face'
        checks[name]={'gutter':g,'center':COLORS.get(name)}
    assert not np.any(a[~mask]!=b[~mask]),'Changes outside seven frame slices'
    assert sha(R/'art-source/ui/bottom-navigation-active.json')==sha(S/'before/art-source/ui/bottom-navigation-active.json')
    assert sha(R/'art-source/ui/equipment-preview-active.json')==sha(S/'before/art-source/ui/equipment-preview-active.json')
    if compiled:
        ident=read(R/(TARGET+'.meta'))['uuid']
        native=R/'build/web-desktop/assets/resources/native'/ident[:2]/f'{ident}.png'
        assert sha(native)==sha(R/TARGET)
        m=read(R/'build/web-desktop/assets/main/index.js.map')
        for name in ['PopupSkin','EquipmentViews','PopupManager','ReferencePopup','BackpackPanel','EquipmentDetailFaithful']:
            index=next(i for i,p in enumerate(m['sources']) if p.endswith('/'+name+'.ts'))
            norm=lambda s:s.replace('\r\n','\n').lstrip('\ufeff')
            assert norm(m['sourcesContent'][index])==norm((R/'assets/scripts'/f'{name}.ts').read_text(encoding='utf8'))
    result={'revision':REV,'changed':changed,'unchangedAssets':len(baseline)-1,'added':[],'removed':[],
            'outsideSlicePixelDifference':0,'requiredGutter':PADDING,'frames':checks,'compiled':compiled}
    save(P/('compiled-validation.json' if compiled else 'validation.json'),result)
    print('PASS 6px gutter, six solid colors, transparent selection, original metadata/layout/icons and',len(baseline)-1,'other assets; compiled',compiled)

def finalize():
    assert not (S/'registration.json').exists(),'Already registered; verify instead'
    verify(True)
    previous=read(R/'art-source/ui/shared-popup-active.json');base=read(R/previous['source'])
    registration=copy.deepcopy(base)
    registration.update(revision=REV,previousSharedPopup=previous,previousEquipmentFrames=read(S/'before/art-source/ui/equipment-frames-active.json'),
                        packaging=read(S/'packaging.json'),scope=read(P/'compiled-validation.json'),
                        notes='Only approved equipment frame transparent gutter increased from >=2px to >=6px. Current compact 2x2 layout, labels, live avatar/shadow, item textures/size, popup field and footer preserved.')
    receipt=next(row for row in registration['receipts'] if row['runtime']==TARGET);old=copy.deepcopy(receipt)
    receipt.update(master=rel(S/'popup-skin.png'),sha256=sha(R/TARGET),previousReceipt=old)
    save(S/'registration.json',registration)
    save(R/'art-source/ui/equipment-frames-active.json',{'revision':REV,'source':rel(S/'registration.json'),'previousSource':read(S/'before/art-source/ui/equipment-frames-active.json')['source']})
    save(R/'art-source/ui/shared-popup-active.json',{'revision':REV,'source':rel(S/'registration.json'),'previousSource':previous['source'],'popupBackgroundSource':previous.get('popupBackgroundSource','art-source/ui/popup-light-terracotta-20261113/registration.json')})
    m=read(R/'resource-manifest.json');row=next(row for row in m['resources'] if row['path']==TARGET)
    assert row['sha256']==read(S/'before-assets.json')[TARGET]
    row.update(sha256=sha(R/TARGET),source=str(S/'popup-skin.png').replace('\\','/'),sourceSha256=sha(S/'popup-skin.png'))
    save(R/'resource-manifest.json',m)
    print('Registered larger safety gutter and synchronized one manifest row; previous receipts retained')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('action',choices=['build','verify','compiled','finalize']);args=p.parse_args()
    {'build':build,'verify':verify,'compiled':lambda:verify(True),'finalize':finalize}[args.action]()
