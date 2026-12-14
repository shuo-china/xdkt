"""Bind the two user-uploaded approved gloves to their respective equipment."""
from pathlib import Path
import argparse, copy, hashlib, json, shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'thunder-gloves-approved-pair-20261112'
SOURCE = ROOT/'art-source/ui'/VERSION
REPORT = ROOT/'reports'/VERSION
INDEX = ROOT/'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE = ROOT/'art-source/ui/inventory-icons-active.json'
BOUNDS = ROOT/'reports/inventory-redesign-20261110/alpha-bounds.json'
CATALOG = ROOT/'assets/resources/data/backpack-catalog.json'
MANIFEST = ROOT/'resource-manifest.json'
ACTIVE_KEY = 'thunderGlovesPairOverrideSource'
SPECS = [
    dict(id='bracelet-strengthened-thunder-wristguard-8x-20261030', name='强化雷霆护腕', appearance='强化雷霆手套-拳峰短直刺', image=1,
         upload='C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-6f84be79-672c-41db-8367-86f708a179ae.png',
         uploadSha='c19adbea875196573ebc3865e7a70c5e7779597936210f2db6a7d7109dfaf011',
         previousSha='f170f8f51f21cef0de90699f4f27ab880b4c5730dee752f9d1ac5d98b2eeed35',
         expectedSha='facd583d646c2f3dd258edd491c01e7adc7078f2ee21ad7ac8790ec749a2e774'),
    dict(id='bracelet-thunder-wristguard-8x-20261030', name='雷霆护腕', appearance='雷霆手套-银色无刺', image=2,
         upload='C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-b348e38a-e8f3-4c15-a16f-2bb89743ab62.png',
         uploadSha='0e9d2bd846ab537564bbff05ef8f7c9bf29c08608200b0a5099688bc0a5a3b3e',
         previousSha='904dd4e589e05da5b221e0529aa1bc567a6d2f8db5e72c201e82efe8c254a81f',
         expectedSha='904dd4e589e05da5b221e0529aa1bc567a6d2f8db5e72c201e82efe8c254a81f'),
]
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
rel = lambda p: p.relative_to(ROOT).as_posix()

def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')

def snapshot():
    return {rel(p):sha(p) for p in sorted((ROOT/'assets').rglob('*')) if p.is_file()}

def package(p):
    im = Image.open(p).convert('RGBA')
    alpha = im.getchannel('A').point(lambda a:0 if a<=8 else a)
    im.putalpha(alpha)
    im = im.crop(alpha.getbbox())
    factor = 512/max(im.size)
    size = tuple(round(v*factor) for v in im.size)
    im = im.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA')
    im.putalpha(im.getchannel('A').point(lambda a:0 if a<=3 else a))
    final = Image.new('RGBA',(512,512),(0,0,0,0))
    final.paste(im,((512-size[0])//2,(512-size[1])//2))
    return final

def install():
    assert not SOURCE.exists(), 'Immutable revision exists; use verify. Do not overwrite before.'
    index, active, bounds, manifest = map(read,(INDEX,ACTIVE,BOUNDS,MANIFEST))
    shared = [INDEX,ACTIVE,BOUNDS,CATALOG,MANIFEST]
    priors = {}
    for spec in SPECS:
        assert sha(Path(spec['upload'])) == spec['uploadSha']
        row = next(r for r in index['receipts'] if r['id']==spec['id'])
        assert sha(ROOT/row['runtime']) == sha(ROOT/row['master']) == row['sha256'] == spec['previousSha']
        item = next(i for i in read(CATALOG)['items'] if i['id']==row['id'])
        assert item['dropIconScale'] == row['dropIconScale']
        assert abs(512*row['dropIconScale']-row['legacyVisibleExtent'])<1e-9
        priors[row['id']] = copy.deepcopy(row)
        shared += [ROOT/row['runtime'],ROOT/(row['runtime']+'.meta')]
        record = next(r for r in manifest['resources'] if r['path']==row['runtime'])
        chain, cursor = [], row
        while cursor:
            chain.append(cursor['sha256']); cursor=cursor.get('previousApprovedReceipt')
        assert record['sha256'] in chain
        assert sha(Path(record['source'])) == record['sourceSha256'] == record['sha256']
    shared += [ROOT/'tools'/n for n in ['inventory-redesign.py','thunder-glove-approved.py','thunder-bracers-handpaint.py']]
    guarded = {p:sha(p) for p in shared}
    baseline = snapshot()
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True)
    save(SOURCE/'before-assets-sha256.json',baseline)
    for p in shared:
        target=SOURCE/'before'/rel(p); target.parent.mkdir(parents=True,exist_ok=True); shutil.copy2(p,target)
    receipts, changes = [], []
    for spec in SPECS:
        raw=SOURCE/'approved-originals'/f"image-{spec['image']}.png"
        raw.parent.mkdir(exist_ok=True); shutil.copy2(spec['upload'],raw)
        final=SOURCE/'final'/(spec['appearance']+'.png')
        final.parent.mkdir(exist_ok=True); image=package(raw); image.save(final)
        assert sha(final)==spec['expectedSha'], 'Approved export differs; do not install'
        box=list(image.getchannel('A').getbbox())
        assert max(box[2]-box[0],box[3]-box[1])==512
        row=next(r for r in index['receipts'] if r['id']==spec['id'])
        row.update(source=rel(raw),sourceSha256=spec['uploadSha'],master=rel(final),output=rel(final),sha256=sha(final),
                   alphaBounds=box,normalization='approved-thunder-glove-edge512-20261112',
                   revisionSource=rel(SOURCE/'registration.json'),previousApprovedReceipt=priors[spec['id']])
        bounds[row['id']]=[box[0]-256,256-box[3],box[2]-256,256-box[1]]
        if row['sha256']!=spec['previousSha']:
            changes.append(row['runtime'])
            record=next(r for r in manifest['resources'] if r['path']==row['runtime'])
            record.update(sha256=row['sha256'],source=final.as_posix(),sourceSha256=row['sha256'])
        receipts.append(copy.deepcopy(row))
    active[ACTIVE_KEY]=rel(SOURCE/'registration.json')
    save(SOURCE/'registration.json',dict(
        version=VERSION,installationStatus='installed',authorization='User attached two images: image1 enhanced thunder, image2 ordinary thunder; replace in game.',
        generationDuringInstallation=0,billedApiCalls=0,specs=SPECS,receipts=receipts,runtimeChanged=sorted(changes),
        ordinaryAlreadyMatched=True,normalization='Archive upload bytes; alpha<=8/<=3 cleanup, uniform premultiplied LANCZOS longest512, centered RGBA512. No redraw or rotation.',
        preserved='Names/IDs/category/attack1-5 and1-4/tier/rank/UI transforms/dropIconScale/meta UUID; all other runtime assets.',
        previousActive=read(ACTIVE),previousReceipts=priors))
    for p,expected in guarded.items():
        assert sha(p)==expected,f'Concurrent edit; reconcile before installation: {p}'
    for row in receipts:
        if row['runtime'] in changes: shutil.copy2(ROOT/row['master'],ROOT/row['runtime'])
    for p,value in [(INDEX,index),(ACTIVE,active),(BOUNDS,bounds),(MANIFEST,manifest)]:save(p,value)
    verify()

def verify(compiled=False):
    reg=read(SOURCE/'registration.json'); ids={s['id'] for s in SPECS}; runtime=set(reg['runtimeChanged'])
    index=read(INDEX); before_index=read(SOURCE/'before'/rel(INDEX))
    assert [r for r in index['receipts'] if r['id'] not in ids]==[r for r in before_index['receipts'] if r['id'] not in ids]
    for spec,row in zip(SPECS,reg['receipts']):
        assert row['id']==spec['id']
        assert next(r for r in index['receipts'] if r['id']==row['id'])==row
        assert row['previousApprovedReceipt']==next(r for r in before_index['receipts'] if r['id']==row['id'])
        assert sha(ROOT/row['source'])==spec['uploadSha']==row['sourceSha256']
        assert sha(ROOT/row['master'])==sha(ROOT/row['runtime'])==spec['expectedSha']==row['sha256']
        im=Image.open(ROOT/row['runtime'])
        assert im.mode=='RGBA' and im.size==(512,512)
        assert im.tobytes()==package(ROOT/row['source']).tobytes()
        box=list(im.getchannel('A').getbbox()); assert box==row['alphaBounds']
        assert max(box[2]-box[0],box[3]-box[1])==512 and im.getchannel('A').getextrema()==(0,255)
        assert read(BOUNDS)[row['id']]==[box[0]-256,256-box[3],box[2]-256,256-box[1]]
        meta=ROOT/(row['runtime']+'.meta'); assert sha(meta)==sha(SOURCE/'before'/rel(meta))
    assert sha(CATALOG)==sha(SOURCE/'before'/rel(CATALOG))
    active,previous=read(ACTIVE),read(SOURCE/'before'/rel(ACTIVE))
    assert active.pop(ACTIVE_KEY)==rel(SOURCE/'registration.json'); assert active==previous
    bounds,previous=read(BOUNDS),read(SOURCE/'before'/rel(BOUNDS))
    assert {k:v for k,v in bounds.items() if k not in ids}=={k:v for k,v in previous.items() if k not in ids}
    manifest,before=read(MANIFEST),read(SOURCE/'before'/rel(MANIFEST))
    assert [r for r in manifest['resources'] if r['path'] not in runtime]==[r for r in before['resources'] if r['path'] not in runtime]
    for record in manifest['resources']:
        if record['path'] in runtime:
            assert sha(Path(record['source']))==sha(ROOT/record['path'])==record['sha256']==record['sourceSha256']
    baseline,current=read(SOURCE/'before-assets-sha256.json'),snapshot()
    changed=sorted(p for p in baseline.keys()|current.keys() if baseline.get(p)!=current.get(p))
    assert changed==sorted(runtime),changed
    compiled_rows=[]
    if compiled:
        for row in index['receipts']:
            uid=read(ROOT/(row['runtime']+'.meta'))['uuid']
            native=ROOT/f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native)==sha(ROOT/row['runtime'])==row['sha256'],str(native)
            compiled_rows.append(dict(id=row['id'],sha256=row['sha256']))
    result=dict(passed=True,runtimeChanged=changed,unchangedAssets=len(baseline)-len(changed),
                uploadMappingCorrect=True,ordinaryRuntimeAlreadyMatched=True,catalogBytesUnchanged=True,metaBytesUnchanged=True,
                other61ReceiptsUnchanged=True,reproducibleUploadExports=True,compiledIcons=compiled_rows)
    save(REPORT/('compiled-validation.json' if compiled else 'validation.json'),result)
    print(json.dumps({k:v for k,v in result.items() if k!='compiledIcons'},ensure_ascii=False))
    if compiled:print('PASS:',len(compiled_rows),'compiled equipment PNGs match registered runtime bytes')

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('action',choices=['install','verify','compiled']);a=parser.parse_args().action
    install() if a=='install' else verify(a=='compiled')
