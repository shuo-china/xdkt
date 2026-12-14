"""Archive built-in image generation originals without modifying them."""
from pathlib import Path
import sys,json,hashlib,shutil
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
REV='centipede-cave-design-replica-20261115'
ART=ROOT/'art-source/maps'/REV
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def archive(key,source):
    plan=json.loads((ART/'asset-plan.json').read_text('utf8'))
    entry=next(p for p in plan if p['id']==key)
    dest=ART/'generated'/(key+'.png')
    if dest.exists():assert sha(dest)==sha(source),'Do not overwrite original'
    else:shutil.copy2(source,dest)
    im=Image.open(dest)
    if entry['transparent']:
        assert im.mode=='RGBA' and im.getchannel('A').getextrema()[0]==0,(key,im.mode)
    ledger=json.loads((ART/'generation-ledger.json').read_text('utf-8-sig'))
    if not any(r['id']==key for r in ledger):
        ledger.append({'id':key,'status':'success','art_source':'host_image','route':'built-in image_gen','original':str(source),'file':'generated/'+dest.name,'sha256':sha(dest),'size':list(im.size),'prompt':entry['prompt'],'promptSHA256':sha(entry['prompt']),'referenceSHA256':{p:sha(p) for p in entry['references']},'model':None,'estimateUsd':None})
        (ART/'generation-ledger.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n','utf8')
    print(json.dumps({'archived':key,'size':im.size,'sha256':sha(dest)}))
if __name__=='__main__':archive(*sys.argv[1:])
