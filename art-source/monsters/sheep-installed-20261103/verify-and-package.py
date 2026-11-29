from pathlib import Path
from PIL import Image
import json,hashlib,math,zipfile
R=Path(__file__).resolve().parent
samples=json.loads((R/'sampled-animation.json').read_text('utf-8'))
out=[]
for a in ['idle','walk','run','attack','hit','die']:
    rows=[{'phase':x['phase'],'leg':l['id'],'error':math.dist(l['joints'][-1],l['target'])} for x in samples if x['action']==a for l in x['rig']['legs']]
    worst=max(rows,key=lambda x:x['error']);assert worst['error']<1e-6,(a,worst)
    out.append({'action':a,'samples':len(rows),'maxEndpointTargetError':worst['error'],'worst':worst})
(R/'joint-validation.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
v=json.loads((R/'validation.json').read_text('utf-8'))
assert len(v)==2 and all(not r['pageErrors'] and not r['mobileOverflow'] and r['poses']==252 for r in v)
for n in ['sheep.png','parts-generated.png','full-generated.png']:
    im=Image.open(R/n);assert im.mode=='RGBA' and im.getchannel('A').getextrema()==(0,255)
for p in (R/'parts').glob('*.png'):
    im=Image.open(p);assert im.getchannel('A').getbbox()
assert len(list((R/'parts').glob('*.png')))==8
hashfiles=list((R/'reference').glob('*'))+list((R/'parts').glob('*.png'))+[R/n for n in ['full-generated.png','parts-generated.png','sheep.png','prompt-full.txt','prompt-parts.txt']]
(R/'source-hashes.json').write_text(json.dumps({str(p.relative_to(R)):hashlib.sha256(p.read_bytes()).hexdigest() for p in hashfiles if p.is_file()},ensure_ascii=False,indent=2),encoding='utf-8')
names=['index.html','preview.js','data.js','说明.txt','sheep.png','parts-generated.png','full-generated.png','rig.json','part-map.json','parts-crops.json','measurement.json','sampled-animation.json','source-hashes.json','validation.json','joint-validation.json','all-actions.gif','assembly-comparison.png','action-poses.jpg','prepare-parts.py','build-preview.py','package.py','check.cjs','export-check.cjs','verify-and-package.py','prompt-full.txt','prompt-parts.txt']
with zipfile.ZipFile(R/'sheep-kit.zip','w',zipfile.ZIP_DEFLATED,6) as z:
    for n in names:z.write(R/n,n)
    for folder in ['parts','animations','spritesheets','reference']:
        for p in (R/folder).glob('*'):
            if p.is_file():z.write(p,p.relative_to(R))
print('Validated 8 parts, 6 actions, 504 browser poses, RGBA transparency and joint reach; zip MB',round((R/'sheep-kit.zip').stat().st_size/1024/1024,2))
