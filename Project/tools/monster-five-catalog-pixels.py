"""Resample five existing monster PNGs against measured catalogue bodies; do not change geometry."""
from pathlib import Path
from PIL import Image,ImageDraw
import hashlib,json,math,shutil,sys
import numpy as np

R=Path(__file__).resolve().parents[1]
REV='monster-five-catalog-pixels-20261105';A=R/'art-source/monsters'/REV;P=R/'reports'/REV
IDS=['steelFangSpider','evilCentipede','flowerKissSpider','giantWorm','niumoKing']
DIRECTIONS=[2,2,2,6,4]
read=lambda p:json.loads(p.read_text('utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,v):
    p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n','utf8')
def copy(a,b):
    b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory():
    return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}

def prepare():
    assert not (A/'recipe.json').exists(),'Immutable import already exists'
    active=read(R/'art-source/monsters/size-standard-active.json')
    prior=read(R/active['textureSource'])
    original_recipe=read(R/'art-source/monsters/monster-texture-four-pixels-20261105/recipe.json')
    body={m['id']:m for m in read(P/'current-body-measurements.json')}
    directions=read(P/'catalog-directions.json');bounds=read(P/'catalog-body-bounds.json');items=[]
    save(P/'before-assets.json',inventory())
    for p in (R/'art-source/monsters').glob('*-active.json'):copy(p,A/'before-active'/p.name)
    for i,id in enumerate(IDS):
        old=next(m for m in original_recipe['items'] if m['id']==id)
        receipt=next(m for m in prior['receipts'] if m['id']==id)
        assert sha(R/old['runtime'])==receipt['sha256']
        base=R/old['base'];assert Path(str(base)+'.json').exists()
        for rel in [old['runtime'],old['runtime']+'.meta',old['base']+'.json',old['base']+'.json.meta',old['base']+'.atlas',old['base']+'.atlas.meta']:
            copy(R/rel,A/'before'/rel)
        master=A/'masters'/old['runtime'];copy(R/old['master'],master)
        assert sha(master)==old['masterSha256']
        f=next(f for f in directions[i]['frames'] if f['direction']==DIRECTIONS[i])
        cb=next(f for f in bounds[i]['frames'] if f['direction']==DIRECTIONS[i])
        reference=Image.open(f['source']).convert('RGBA');arr=np.asarray(reference)
        mask=(arr[:,:,3]>=32)&(arr[:,:,:3].max(2)>24)
        exclusions=[]
        if id=='niumoKing':
            # The left blade is held art, not body; both attached head wings remain included.
            mask[:,:8]=False;exclusions=['left blade strip x < 8']
        yy,xx=np.where(mask);bbox=[int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)]
        refsize=[bbox[2]-bbox[0],bbox[3]-bbox[1]];target=[v*4 for v in refsize]
        path=A/'reference'/id;copy(Path(f['source']),path/'catalog-original.png')
        Image.fromarray((mask*255).astype('uint8')).save(path/'catalog-body-mask.png')
        Image.composite(reference,Image.new('RGBA',reference.size),Image.fromarray((mask*255).astype('uint8'))).save(path/'catalog-body.png')
        before_size=list(Image.open(R/old['runtime']).size)
        density=before_size[0]/old['logicalAtlasSize'][0]/old['calibration']['unitsPerStoredTexel']
        equivalent=[v*density for v in body[id]['bodySize']]
        factor=min(target[k]/equivalent[k] for k in [0,1])
        target_size=[math.floor(v*factor+.5) for v in before_size]
        items.append({'id':id,'number':[4,5,6,7,25][i],'name':directions[i]['name'],'runtime':old['runtime'],'base':old['base'],
            'master':master.relative_to(R).as_posix(),'masterSha256':sha(master),'masterSize':list(Image.open(master).size),
            'beforeSha256':sha(R/old['runtime']),'beforeSize':before_size,'logicalAtlasSize':old['logicalAtlasSize'],
            'catalog':{'id':directions[i]['id'],'library':directions[i]['library'],'direction':DIRECTIONS[i],'frame':f['frame'],
                'original':f['source'],'originalSha256':sha(Path(f['source'])),'bodyMask':(path/'catalog-body-mask.png').relative_to(R).as_posix(),
                'maskSha256':sha(path/'catalog-body-mask.png'),'bodyBounds':bbox,'bodySize':refsize,'exclusions':exclusions,'targetBody4x':target},
            'assembly':{'pose':'idle at 0','bodyNativeSize':body[id]['bodySize'],'excludedSlots':['polearm'] if id=='niumoKing' else [],
                'unitsPerMasterTexel':old['calibration']['unitsPerStoredTexel'],'beforeMedianTexturePixelsPerNativeUnit':density,
                'beforeBodyAtMedianPixelDensity':equivalent},'uniformFactor':factor,'targetSize':target_size})
    save(A/'recipe.json',{'revision':REV,'previousSource':active['textureSource'],'pixelsPerCatalogPixel':4,
        'policy':'Preserve artwork aspect ratio and fit the assembled alpha body into the same-direction catalogue body x4 bounding rectangle. This normalizes texture resolution only, as explicitly requested. Packed page dimensions are not catalogue body dimensions.',
        'bodyDefinition':'Original catalogue: alpha >=32 and max stored RGB >24 to remove baked black ground shadow; include attached legs, fangs, wings. Niumo excludes weapon on both catalogue and assembled rig. Existing differences in drawing proportions and per-part density are retained.',
        'sampling':'Measure assembled current idle alpha at native units, convert with frozen UV-area-weighted median texel density, then choose min(targetWidth/currentWidth,targetHeight/currentHeight). Round page dimensions once, resample from immutable pre-migration art, never from prior exports.',
        'geometryPolicy':'PNG physical dimensions are independent of fixed logical atlas UVs and skeleton geometry. No automatic gameplay/display size change is claimed or introduced.',
        'imageGenerationCalls':0,'paidApiCalls':0,'items':items})
    print('Prepared five immutable imports and body masks; runtime unchanged')

def render(row):
    p=R/row['master'];assert sha(p)==row['masterSha256']
    im=Image.open(p).convert('RGBA');target=tuple(row['targetSize'])
    # Match the established stored-channel interpolation, preserving straight/PMA conventions.
    affine=(im.width/target[0],0,0,0,im.height/target[1],0)
    return Image.merge('RGBA',[c.transform(target,Image.Transform.AFFINE,affine,Image.Resampling.BICUBIC) for c in im.split()])

def build():
    recipe=read(A/'recipe.json');prior=read(R/recipe['previousSource']);receipts=[]
    for row in recipe['items']:
        out=A/'generated'/row['runtime'];out.parent.mkdir(parents=True,exist_ok=True);render(row).save(out)
        receipts.append({'id':row['id'],'runtime':row['runtime'],'master':out.relative_to(R).as_posix(),'sha256':sha(out),
            'beforeSha256':row['beforeSha256'],'size':row['targetSize'],'logicalAtlasSize':row['logicalAtlasSize'],'revised':True})
    merged=[next((n for n in receipts if n['id']==r['id']),{**r,'inherited':True}) for r in prior['receipts']]
    assert len(merged)==28 and len({r['runtime'] for r in merged})==28
    save(A/'registration.json',{'revision':REV,'previousSource':recipe['previousSource'],'recipe':f'art-source/monsters/{REV}/recipe.json',
        'changedIds':IDS,'receipts':merged,'geometryAndNormalizedUVsUnchanged':True,'imageGenerationCalls':0,'paidApiCalls':0})
    print('Built five resampled PNGs and inherited the other 23 receipts')

def install():
    recipe=read(A/'recipe.json');active=read(R/'art-source/monsters/size-standard-active.json')
    assert active['textureSource']==recipe['previousSource'],'Already installed or later texture revision active'
    for r in read(A/'registration.json')['receipts']:
        assert sha(R/r['runtime'])==(r['beforeSha256'] if r.get('revised') else r['sha256']),r['runtime']
    for r in read(A/'registration.json')['receipts']:
        if r.get('revised'):copy(R/r['master'],R/r['runtime'])
    for p in (R/'art-source/monsters').glob('*-active.json'):
        state=read(p)
        if p.name=='size-standard-active.json':
            state.update(textureRevision=REV,textureSource=f'art-source/monsters/{REV}/registration.json',textureVerificationTool='tools/monster-five-catalog-pixels.py')
        else:state.update(textureStandardRevision=REV,textureStandardSource=f'art-source/monsters/{REV}/registration.json')
        save(p,state)
    print('Installed only five PNGs; fixed atlas, skeletons, animation, TS and gameplay remain unchanged')

def verify():
    recipe=read(A/'recipe.json');reg=read(A/'registration.json');before=read(P/'before-assets.json');now=inventory()
    assert before.keys()==now.keys(),'Runtime assets added or removed'
    changed=[p for p in before if before[p]!=now[p]]
    own={r['runtime'] for r in reg['receipts'] if r.get('revised')};allowed=own|{p+'.meta' for p in own}
    assert set(changed)<=allowed,sorted(set(changed)-allowed)
    assert own<=set(changed),'Expected all five pixel corrections'
    for row in recipe['items']:
        assert Image.open(R/row['runtime']).convert('RGBA').tobytes()==render(row).tobytes(),row['id']
        assert list(Image.open(R/row['runtime']).size)==row['targetSize']
        meta=read(R/(row['runtime']+'.meta'));old=read(A/'before'/(row['runtime']+'.meta'))
        assert meta['uuid']==old['uuid']
        assert {k:v['uuid'] for k,v in meta['subMetas'].items()}=={k:v['uuid'] for k,v in old['subMetas'].items()}
        master=Image.open(R/row['master']);out=Image.open(R/row['runtime'])
        assert abs(out.width/master.width-out.height/master.height)<=1/min(master.size)
        for suffix in ['.json','.atlas']:assert sha(R/(row['base']+suffix))==sha(A/'before'/(row['base']+suffix)),row['id']+suffix
    for r in reg['receipts']:assert sha(R/r['runtime'])==sha(R/r['master'])==r['sha256'],r['runtime']
    save(P/'verification.json',{'passed':True,'scope':{'changed':changed,'PNGCount':5,'added':[],'removed':[]},
        'unchangedOtherRuntimeFiles':len(before)-len(changed),'all28CurrentRigsAndActionsUnchanged':True,'atlasUVAndDisplayedSizeUnchanged':True,
        'all23OtherMonsterPngsUnchanged':True,'deterministicResamplingFromOriginalArt':True,'imageGenerationCalls':0,'paidApiCalls':0})
    print('PASS five physical PNG corrections; all skeletons/atlas/TS/other 23 textures and gameplay byte-identical')

def compiled():
    native=R/'build/web-desktop/assets/resources/native'
    for r in read(A/'registration.json')['receipts']:
        uid=read(R/(r['runtime']+'.meta'))['uuid'];p=native/uid[:2]/(uid+'.png')
        assert sha(p)==r['sha256'],r['runtime']
    sources={}
    for p in (R/'build/web-desktop').rglob('*.js.map'):
        m=read(p)
        for n,c in zip(m.get('sources',[]),m.get('sourcesContent',[])):
            if c is not None:sources[Path(n).name]=c.replace('\r\n','\n')
    names=['DemoGame.ts','MonsterTestViewer.ts','MonsterConfig.ts','Battle.ts','DisplaySettings.ts','PickupFeed.ts']
    for n in names:assert sources[n]==(R/'assets/scripts'/n).read_text('utf-8-sig'),n
    save(P/'compiled.json',{'passed':True,'physicalPNGs':28,'completeTsMappings':names})
    print('PASS 28 compiled PNGs and six complete TS source mappings')

if __name__=='__main__':
    commands={'prepare':prepare,'build':build,'install':install,'verify':verify,'compiled':compiled}
    commands[sys.argv[1]]()
