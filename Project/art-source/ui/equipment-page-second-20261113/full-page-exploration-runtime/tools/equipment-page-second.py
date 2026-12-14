"""Build and verify equipment-only sprites from approved references; preserve raw masters."""
from pathlib import Path
import argparse, hashlib, json, shutil, uuid
import cv2
import numpy as np
from PIL import Image

R=Path(__file__).resolve().parents[1]
REV='equipment-page-second-20261113'
S=R/'art-source/ui'/REV
G=S/'generated'
P=R/'reports'/REV
ART=R/'assets/resources/art'/f'{REV}.png'
DATA=R/'assets/resources/data'/f'{REV}.json'

def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def rel(p): return p.relative_to(R).as_posix()
def save(p,data):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def clean(im,rect,largest=True):
    x,y,w,h=rect
    a=np.array(im.crop((x,y,x+w,y+h)).convert('RGBA'))
    a[a[:,:,3]<=3]=0
    if largest:
        n,labels,stats,_=cv2.connectedComponentsWithStats((a[:,:,3]>3).astype('uint8'),8)
        assert n>1
        keep=1+int(stats[1:,cv2.CC_STAT_AREA].argmax())
        # Include antialiasing attached to the true sprite; reject isolated generator dust.
        mask=cv2.dilate((labels==keep).astype('uint8'),np.ones((3,3),np.uint8))>0
        a[~mask]=0
    return Image.fromarray(a)

def user_buttons():
    im=np.array(Image.open(S/'user-category-strip.png').convert('RGBA'))
    # Exact uploaded foreground RGB is retained; only connected exterior paper is keyed out.
    boxes=[(12,7,114,49),(126,9,103,45),(230,9,102,45),(333,9,100,45),(434,9,108,45)]
    result=[]
    for x,y,w,h in boxes:
        a=im[y:y+h,x:x+w].copy()
        background=np.median(np.concatenate([a[0,:,:3],a[-1,:,:3],a[:,0,:3],a[:,-1,:3]]),axis=0)
        distance=np.sqrt(((a[:,:,:3].astype(float)-background)**2).sum(axis=2))
        outside=(distance<31).astype('uint8')
        count,labels,stats,_=cv2.connectedComponentsWithStats(outside,8)
        edge=set(np.concatenate([labels[0],labels[-1],labels[:,0],labels[:,-1]]).tolist())-{0}
        a[np.isin(labels,list(edge))]=0
        result.append(Image.fromarray(a))
    return result

def build():
    P.mkdir(parents=True,exist_ok=True)
    well=G/'inventory-well.png'
    if not well.exists():shutil.copy2(Path('D:/Codex/Home/generated_images/01a1d0b1-2b93-7ae1-8529-20d70d09063a/exec-d37d8960-63c4-4392-8f86-5c6e177ed202.png'),well)
    tiles=Image.open(G/'equipment-page-tiles.png').convert('RGBA')
    tile_defs=read(G/'equipment-page-tiles-source.json')['frames']
    cats=Image.open(G/'category-states.png').convert('RGBA')
    cat_defs=read(G/'category-states.json')['frames']
    sprites={name:clean(tiles,rect) for name,rect in tile_defs.items()}
    for name,d in cat_defs.items():sprites['category-'+name]=clean(cats,d['rect'])
    original=user_buttons()
    # The five supplied buttons are the actual default appearance, not a redrawn imitation.
    for i,kind in enumerate(['weapon','outfit','bracelet','ring','necklace']):
        sprites['category-'+kind+('-selected' if i==0 else '-normal')]=original[i]
    src=Image.open(well).convert('RGBA')
    a=np.array(src.getchannel('A'));ys,xs=np.where(a>3)
    sprites['inventoryWell']=clean(src,[int(xs.min()),int(ys.min()),int(xs.max()-xs.min()+1),int(ys.max()-ys.min()+1)])
    atlas=Image.new('RGBA',(2048,3072));frames={};x=y=8;row_height=0
    for name,im in sprites.items():
        if x+im.width+8>atlas.width:x=8;y+=row_height+8;row_height=0
        assert y+im.height+8<=atlas.height,(name,y,im.size)
        atlas.paste(im,(x,y));frames[name]={'rect':[x,y,im.width,im.height]}
        if name=='inventoryWell':frames[name]['insets']=[48,48,48,48]
        x+=im.width+8;row_height=max(row_height,im.height)
    atlas=atlas.crop((0,0,2048,y+row_height+8))
    master=S/'equipment-page-atlas.png';atlas.save(master,optimize=True)
    manifest={'version':REV,'size':list(atlas.size),'frames':frames,'provenance':rel(S/'registration.json'),
              'userButtons':{'source':rel(S/'user-category-strip.png'),'sha256':sha(S/'user-category-strip.png'),'extraction':'Original foreground RGB; exterior background alpha only'},
              'pageDesign':{'nativePopupHeight':1440,'designWidth':720,'categories':['weapon','outfit','bracelet','ring','necklace']}}
    save(S/'equipment-page-atlas.json',manifest)
    ART.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(master,ART);shutil.copy2(S/'equipment-page-atlas.json',DATA)
    for p,importer,version in [(ART,'image','1.0.27'),(DATA,'json','2.0.1')]:
        if not Path(str(p)+'.meta').exists():
            save(Path(str(p)+'.meta'),{'ver':version,'importer':importer,'imported':False,'uuid':str(uuid.uuid4()),'files':[],'subMetas':{},'userData':{'type':'sprite-frame','fixAlphaTransparencyArtifacts':False,'hasAlpha':True} if importer=='image' else {}})
    print('Built scoped equipment atlas',atlas.size,len(frames),'frames')

def verify(compiled=False):
    baseline=read(S/'before-assets.json')
    current={rel(p):sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
    changed=[p for p,v in baseline.items() if current.get(p)!=v]
    allowed=['assets/scripts/PopupManager.ts','assets/scripts/EquipmentViews.ts','assets/scripts/ReferencePopup.ts']
    assert set(changed)<=set(allowed),changed
    added=sorted(set(current)-set(baseline))
    assert all(REV in p or '/EquipmentPageAssets.ts' in p for p in added),added
    assert sha(ART)==sha(S/'equipment-page-atlas.png')
    assert sha(DATA)==sha(S/'equipment-page-atlas.json')
    manifest=read(DATA);atlas=Image.open(ART).convert('RGBA')
    for i,kind in enumerate(['weapon','outfit','bracelet','ring','necklace']):
        key='category-'+kind+('-selected' if i==0 else '-normal')
        x,y,w,h=manifest['frames'][key]['rect'];actual=np.array(atlas.crop((x,y,x+w,y+h)));expected=np.array(user_buttons()[i])
        assert np.array_equal(actual,expected),key
    if compiled:
        mapping=read(R/'build/web-desktop/assets/main/index.js.map')
        for name in ['PopupManager','EquipmentViews','ReferencePopup','EquipmentPageAssets']:
            i=next(i for i,p in enumerate(mapping['sources']) if p.endswith('/'+name+'.ts'))
            normalize=lambda s:s.replace('\r\n','\n').lstrip('\ufeff')
            assert normalize(mapping['sourcesContent'][i])==normalize((R/'assets/scripts'/f'{name}.ts').read_text(encoding='utf8'))
        for p in [ART]:
            ident=read(Path(str(p)+'.meta'))['uuid']
            native=R/'build/web-desktop/assets/resources/native'/ident[:2]/f'{ident}.png'
            assert sha(native)==sha(p),str(native)
    save(P/'scope.json',{'revision':REV,'changed':changed,'added':added,'preservedExistingAssets':len(baseline)-len(changed),'compiled':compiled,'userButtonPixelCheck':True})
    print('PASS scoped assets, original uploaded button pixels, unchanged remaining',len(baseline)-len(changed),'existing assets; compiled',compiled)

def finalize():
    verify(True)
    receipts=[{'runtime':rel(p),'master':rel(S/('equipment-page-atlas.png' if p==ART else 'equipment-page-atlas.json')),'sha256':sha(p)} for p in [ART,DATA]]
    registration={'revision':REV,'selectedDesign':rel(S/'approved-second.png'),'categoryReference':rel(S/'user-category-strip.png'),
                  'receipts':receipts,'scope':read(P/'scope.json'),'runtimeScripts':['PopupManager.ts','EquipmentViews.ts','ReferencePopup.ts','EquipmentPageAssets.ts'],
                  'independentNavigationSource':read(R/'art-source/ui/bottom-navigation-active.json'),
                  'sharedPopupSource':read(R/'art-source/ui/shared-popup-active.json'),
                  'notes':'Equipment-only layout and frames; current live avatar, item PNGs, equipment rules and independent navigation remain. Real owned instances only; quantities are 1 per instance.'}
    save(S/'registration.json',registration)
    active=R/'art-source/ui/equipment-page-active.json'
    previous=read(active) if active.exists() else None
    save(active,{'revision':REV,'source':rel(S/'registration.json'),**({'previousSource':previous} if previous and previous.get('revision')!=REV else {})})
    m=read(R/'resource-manifest.json')
    for receipt in receipts:
        row={'path':receipt['runtime'],'sha256':receipt['sha256'],'source':str(R/receipt['master']).replace('\\','/'),'sourceSha256':receipt['sha256']}
        old=next((v for v in m['resources'] if v['path']==row['path']),None)
        if old:old.update(row)
        else:m['resources'].append(row)
    m['resourceCount']=len(m['resources']);save(R/'resource-manifest.json',m)
    print('Registered equipment-only page and source receipts')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('mode',choices=['build','verify','compiled','finalize']);args=p.parse_args()
    if args.mode=='build':build()
    elif args.mode=='finalize':finalize()
    else:verify(args.mode=='compiled')
