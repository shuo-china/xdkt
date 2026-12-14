"""Archive built-in imagegen outputs; this script makes no media/API calls."""
from pathlib import Path
import argparse,hashlib,json,shutil
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];REV='zuma-individual-hd-tiles-20261113';ART=ROOT/'art-source/maps'/REV
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,d):Path(p).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('id');p.add_argument('source');p.add_argument('--failed',action='store_true');a=p.parse_args()
 plan=json.loads((ART/'asset-plan.json').read_text('utf8'));entry=next(e for e in plan if e['id']==a.id)
 ledger=ART/'generation-ledger.json';records=json.loads(ledger.read_text('utf8')) if ledger.exists() else []
 if a.failed:
  records.append({'id':a.id,'route':'host_image','status':'failed','message':a.source,'promptSHA256':sha(entry['prompt'])});entry['status']='failed'
 else:
  src=Path(a.source);dest=ART/'generated'/(a.id+'.png');assert not dest.exists();shutil.copyfile(src,dest)
  with Image.open(dest) as im:
   alpha=im.convert('RGBA').getchannel('A');bounds=alpha.point(lambda x:255 if x>16 else 0).getbbox()
   record={'id':a.id,'route':'host_image','status':'success','source':str(src),'archive':str(dest),'sha256':sha(dest),'pixels':list(im.size),'alphaExtrema':list(alpha.getextrema()),'bounds':list(bounds),'promptSHA256':sha(entry['prompt']),'referenceSHA256':sha(entry['reference']),'model':None,'estimateUsd':None}
   assert min(im.size)>=768,'Native output unexpectedly small'
   if entry['transparent']:assert alpha.getextrema()[0]==0,'Object must have native transparency'
  assert sha(src)==sha(dest);records.append(record);entry['status']='generated'
 write(ledger,records);write(ART/'asset-plan.json',plan);print(json.dumps(records[-1],ensure_ascii=False))
