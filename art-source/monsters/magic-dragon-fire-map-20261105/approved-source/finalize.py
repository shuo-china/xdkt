from pathlib import Path
from PIL import Image
import json, hashlib, zipfile

R = Path(__file__).resolve().parent
def read(name): return json.loads((R/name).read_text('utf-8'))
def write(name, data): (R/name).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(1024*1024), b''): h.update(block)
    return h.hexdigest()

gen=read('generation-record.json'); assets=read('asset-validation.json'); qa=read('qa/verification.json')
assert assets['passed'] and qa['passed']
originals=[]
for entry in gen['calls']:
    p=R/entry['file']; original=Path(entry['original'])
    assert sha(p)==entry['sha256']
    # Raw original may not accompany a kit copied to another machine.
    matched=sha(original)==sha(p) if original.is_file() else None
    assert matched is not False
    originals.append({'file':entry['file'],'originalPresent':original.is_file(),'originalBytesMatch':matched})
alphas=[]
for p in [R/'master.png',R/'assembled-idle.png',*sorted((R/'parts').glob('*.png'))]:
    with Image.open(p) as im:
        assert im.mode=='RGBA'
        low,high=im.getchannel('A').getextrema();assert low==0 and high>=250
        alphas.append({'file':p.relative_to(R).as_posix(),'mode':im.mode,'alphaExtrema':[low,high]})
native=list((R/'frames').glob('*.png'));assert len(native)==201
for p in native:
    with Image.open(p) as im: assert im.mode=='RGBA' and im.size==(2000,1500)
gif=[]
for p in sorted((R/'animations').glob('*.gif')):
    with Image.open(p) as im:
        total=0
        for i in range(im.n_frames): im.seek(i);total+=im.info.get('duration',0)
        assert total==assets['gifDurationsMs'][p.stem]
        gif.append({'file':p.relative_to(R).as_posix(),'frames':im.n_frames,'durationMs':total})
assert len(gif)==6
assert (R/'all-actions.gif').stat().st_size>0
write('qa/final-delivery-validation.json',{
    'passed':True,'revision':'magic-dragon-lord-lgl-20261105',
    'measurement':read('measurement.json'),'parts':assets['partCount'],'bones':assets['boneCount'],
    'transparentNativeFrames':len(native),'alphaChecks':alphas,'gifs':gif,
    'browserGroups':[ {k:g[k] for k in ['browser','viewport','errors','warnings','sampleCount','maxGripError','maxEndpointDelta','failures','horizontalOverflow']} for g in qa['groups']],
    'totalBrowserSamples':sum(g['sampleCount'] for g in qa['groups']),
    'originalGeneratedPNGs':originals,'builtInImagegenCalls':gen['builtInCalls'],
    'separatelyBilledApiCalls':0,'visualReview':'qa/visual-review.txt',
    'iab':{'url':'http://127.0.0.1:9458/index.html','screenshot':'qa/iab-final.png','errors':0,'warnings':0,'keptOpen':True},
    'limitations':['No physical phone test','Reconstructed custom JSON rig, not native M skeleton or Spine project','Part drawings have local detail differences from master'],
    'scope':'Independent output directory only; no Demo/Project/old asset integration'
})
excluded={'magic-dragon-lord-kit.zip','manifest.json','archive-validation.json'}
files=sorted(p for p in R.rglob('*') if p.is_file() and p.name not in excluded and '__pycache__' not in p.parts)
write('manifest.json',{'hash':'SHA256','selfExcluded':True,'archiveExcluded':True,'files':[{'path':p.relative_to(R).as_posix(),'bytes':p.stat().st_size,'sha256':sha(p)} for p in files]})
files.append(R/'manifest.json')
archive=R/'magic-dragon-lord-kit.zip'
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=4,allowZip64=True) as z:
    for p in files: z.write(p,p.relative_to(R).as_posix())
with zipfile.ZipFile(archive) as z:
    bad=z.testzip();assert bad is None
    assert len(z.namelist())==len(files)
summary={'passed':True,'file':archive.name,'bytes':archive.stat().st_size,'MiB':round(archive.stat().st_size/1024/1024,2),'sha256':sha(archive),'entries':len(files),'crcTest':'passed'}
write('archive-validation.json',summary)
print(json.dumps(summary,ensure_ascii=False))
