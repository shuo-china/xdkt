from pathlib import Path
import json,urllib.request
P=Path(r'E:\game\Project');Q=P/'reports/idle-audit-20261113';read=lambda p:json.loads(p.read_text('utf-8-sig'));active=read(P/'art-source/monsters/frame-animation-active.json')['monsters'];ids=[r['id'] for r in read(Q/'compiled-http-all22.json')['results']];results=[]
for id in ids:
 f=P/next(k for k in active[id]['files'] if k.endswith('.json'));uuid=read(Path(str(f)+'.meta'))['uuid'];rel='assets/resources/import/'+uuid[:2]+'/'+uuid+'.json';c=P/'build/web-desktop'/rel;d=read(f);found=[]
 def walk(x):
  if isinstance(x,dict):
   if 'skins' in x:found.append(x)
   for v in x.values():walk(v)
  elif isinstance(x,list):
   for v in x:walk(v)
 walk(read(c));assert found[0]==d,id;assert urllib.request.urlopen('http://127.0.0.1:9400/'+rel).read()==c.read_bytes(),id;results.append({'id':id,'sourceCompiledHTTPMatch':True})
(Q/'compiled-http-all22-final.json').write_text(json.dumps({'passed':True,'results':results},indent=2),'utf-8');print('PASS all22 after latest build')
