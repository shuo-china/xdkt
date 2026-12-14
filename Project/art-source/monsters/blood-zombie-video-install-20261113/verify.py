from pathlib import Path
import json,hashlib,urllib.request
P=Path(r'E:\game\Project');O=Path(r'E:\game\outputs\blood-zombie-video-install-20261113');read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def contains(x,t):
 if x==t:return True
 if isinstance(x,dict):return any(contains(v,t) for v in x.values())
 if isinstance(x,list):return any(contains(v,t) for v in x)
 return False
r=read(O/'receipt.json');out=[]
for rel,h in r['hashes'].items():
 p=P/rel;assert sha(p)==h;uid=read(Path(str(p)+'.meta'))['uuid'];rt=P/'build/web-desktop/assets/resources'
 if p.suffix=='.json':
  q=rt/'import'/uid[:2]/(uid+'.json');assert contains(read(q),read(p))
 else:
  q=rt/'native'/uid[:2]/(uid+p.suffix);assert sha(q)==h
 url='http://127.0.0.1:9400/'+q.relative_to(P/'build/web-desktop').as_posix();assert hashlib.sha256(urllib.request.urlopen(url).read()).hexdigest()==sha(q);out.append({'source':rel,'sourceCompiledHTTP':True})
(O/'compiled-validation.json').write_text(json.dumps({'passed':True,'files':out,'runtimeBytes':sum((P/x).stat().st_size for x in r['hashes'])},indent=2));print(out)
