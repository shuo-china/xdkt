from pathlib import Path
import json,hashlib,zipfile
R=Path(__file__).resolve().parent
excluded={'manifest-sha256.json','qa/package-verification.json'}
def include(p):
 rel=p.relative_to(R).as_posix()
 return p.is_file() and p.suffix!='.zip' and rel not in excluded and not rel.startswith('qa/preview-server')
files=sorted(p for p in R.rglob('*') if include(p));manifest={p.relative_to(R).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files};mp=R/'manifest-sha256.json';mp.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8');files.append(mp)
zpath=R/'魔龙刀兵-素材与全部动作.zip'
with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for p in files:z.write(p,p.relative_to(R).as_posix())
with zipfile.ZipFile(zpath) as z:
 assert z.testzip() is None
 for rel,h in manifest.items():assert hashlib.sha256(z.read(rel)).hexdigest()==h,rel
report={'zip':zpath.name,'fileCount':len(files),'bytes':zpath.stat().st_size,'sha256':hashlib.sha256(zpath.read_bytes()).hexdigest(),'crcPassed':True,'allPayloadSha256Matched':True,'portablePage':'index.html','excluded':'ZIP itself, volatile local-preview process records/logs, and this post-package verification report'}
(R/'qa/package-verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report,ensure_ascii=False))
