# Follow the user's later atlas size calibration without regenerating images.
if __name__=='__main__':
 from pathlib import Path as _P
 import json as _J,subprocess as _S,sys as _Y
 _r=_P(__file__).resolve().parents[1]
 _a=_J.loads((_r/'art-source/monsters/zuma-leader-active.json').read_text(encoding='utf-8-sig'))
 if _a.get('sizeRevision')=='zuma-leader-atlas-size-20261105':
  _c=_Y.argv[1] if len(_Y.argv)>1 else 'verify'
  if _c in ['verify','compiled','scope']:raise SystemExit(_S.call([_Y.executable,'-X','utf8',str(_r/'tools/zuma-size.py'),'verify' if _c=='scope' else _c]))
  raise SystemExit('Later size calibration installed; obsolete-size mutation refused.')

"""Whole-character Zuma animation frames. No articulated limb assembly."""
from pathlib import Path
from PIL import Image
import json,math,hashlib,shutil,sys
R=Path(__file__).resolve().parents[1];V='zuma-leader-unified-actions-20261105';S=R.parent/'outputs'/V;A=R/'art-source/monsters'/V;P=R/'reports'/V
PRE=R/'reports/zuma-leader-actions-20261105'
OWN=['assets/resources/spine/zuma-leader/'+n for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']]+['assets/resources/data/monster-pixels.json']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(a,b):b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
DUR={'idle':1.2,'walk':.8,'attack':.8,'hurt':.4,'die':1.5}
def prepare():
 assert not (P/'Project-before-assets.json').exists()
 for n,r in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(n+'-before-assets.json'),inventory(r))
 for rel in OWN+['assets/scripts/DemoGame.ts','art-source/monsters/zuma-leader-active.json']:copy(R/rel,P/'before'/rel)
 print('Frozen rejected articulated revision and current project')
def box(im):
 return im.getchannel('A').point(lambda a:255 if a>96 else 0).getbbox()
def anchor(im,b,clip,i):
 # Registration only; raw RGBA pixels are never repainted, stretched, or cleaned.
 l,t,r,d=b;pix=im.load()
 if clip=='walk':
  options=[]
  for y in range(round(t+(d-t)*.53),round(t+(d-t)*.66)):
   run=[]
   for x in range(round(l+(r-l)*.25),round(l+(r-l)*.85)):
    rr,g,bb,a=pix[x,y]
    grey=a>128 and max(rr,g,bb)-min(rr,g,bb)<45 and 20<rr<145
    if grey:run.append(x)
    elif run:
     if len(run)>20:options.append((len(run),sum(run)/len(run),y))
     run=[]
   if len(run)>20:options.append((len(run),sum(run)/len(run),y))
  if options:return max(options)[1]
 # Foot registration for planted attack / recoil; a single scene-space root for the fall.
 if clip=='die':return im.width*.52
 xs=[]
 for y in range(max(t,d-12),d):
  xs.extend(x for x in range(l,r) if pix[x,y][3]>128)
 return (min(xs)+max(xs))/2 if xs else (l+r)/2
def build():
 frames={};info={};scales={}
 for clip,rows in [('walk',3),('attack',2),('hurt',2),('die',2)]:
  im=Image.open(S/'generated'/(clip+'.png')).convert('RGBA');w,h=im.size
  for i in range(rows*4):
   cellbox=[i%4*w//4,i//4*h//rows,(i%4+1)*w//4,(i//4+1)*h//rows]
   cell=im.crop(cellbox);b=box(cell)
   if i==0:scales[clip]=500/(b[3]-b[1])
   ax=anchor(cell,b,clip,i);ay=b[3]
   # Fall uses the floor of each cell, not its head/torso bounding rectangle.
   if clip=='die':ay=419 if i<4 else 408
   name=f'{clip}_{i:02d}';frames[name]=cell
   info[name]={'source':f'generated/{clip}.png','sourceSha256':sha(S/'generated'/(clip+'.png')),'cell':cellbox,'visibleBox':b,'anchor':[ax,ay],'scale':scales[clip]}
 x=y=4;row=0;regions={}
 for name,im in sorted(frames.items(),key=lambda kv:-kv[1].height):
  w,h=im.size
  if x+w+4>4096:x=4;y+=row+8;row=0
  regions[name]=[x,y,w,h];x+=w+8;row=max(row,h)
 height=2**(y+row+4).bit_length();atlas=Image.new('RGBA',(4096,height));lines=['ZumaLeader.png',f'size: 4096,{height}','format: RGBA8888','filter: Linear,Linear','repeat: none'];attachments={}
 for name,im in frames.items():
  x,y,w,h=regions[name];atlas.paste(im,(x,y));lines += [name,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
  q=info[name];q['atlas']=regions[name];ax,ay=q['anchor'];s=q['scale']
  attachments[name]={'type':'mesh','path':name,'uvs':[0,0,1,0,1,1,0,1],'triangles':[0,3,1,1,3,2],'vertices':[-ax*s,ay*s,(w-ax)*s,ay*s,(w-ax)*s,(ay-h)*s,-ax*s,(ay-h)*s],'width':w,'height':h}
 sequences={
 'idle':[(0,'attack_00'),(1.2,'attack_00')],
 'walk':[(i*.8/12,f'walk_{i:02d}') for i in range(12)]+[(.8,'walk_00')],
 'attack':[(0,'attack_00'),(.06,'attack_01'),(.14,'attack_02'),(.25,'attack_03'),(.4,'attack_04'),(.48,'attack_05'),(.62,'attack_06'),(.76,'attack_00'),(.8,'attack_00')],
 'hurt':[(0,'attack_00'),(.0333333,'hurt_01'),(.0666667,'hurt_02'),(.1,'hurt_03'),(.14,'hurt_04'),(.2,'hurt_05'),(.28,'hurt_06'),(.36,'attack_00'),(.4,'attack_00')],
 'die':[(0,'attack_00'),(.12,'die_01'),(.28,'die_02'),(.46,'die_03'),(.67,'die_04'),(.9,'die_05'),(1.12,'die_06'),(1.35,'die_07'),(1.5,'die_07')]}
 animations={}
 for clip,seq in sequences.items():
  timeline=[{'time':round(t,7),'name':n} for t,n in seq]
  translate=[{'time':round(i/60,7),'x':0,'y':round(1.4*math.sin(i/60/1.2*2*math.pi),6) if clip=='idle' else 0} for i in range(round(DUR[clip]*60)+1)]
  animations[clip]={'slots':{'body':{'attachment':timeline}},'bones':{'root':{'translate':translate}}}
 width=(info['attack_00']['visibleBox'][2]-info['attack_00']['visibleBox'][0])*scales['attack']
 doc={'skeleton':{'spine':'3.8.99','width':width,'height':500,'images':'./'},'bones':[{'name':'root'}],'slots':[{'name':'body','bone':'root','attachment':'attack_00'}],'skins':[{'name':'default','attachments':{'body':attachments}}],'animations':animations}
 out=S/'runtime';out.mkdir(exist_ok=True);atlas.save(out/'ZumaLeader.png');(out/'ZumaLeaderPixels.atlas').write_text('\n'.join(lines)+'\n',encoding='utf8');write(out/'ZumaLeaderPixels.json',doc)
 write(S/'frame-registration.json',{'revision':V,'frames':info,'sequences':sequences,'durations':DUR,'atlasSize':atlas.size,'bodyHeight':500,'bodyWidth':width,'frameCount':36,'imageGenerationCalls':7,'paidApiCalls':0,'method':'Whole drawn poses in a single attachment slot; no skeletal limb assembly; raw cropped source RGBA unmodified'})
 print('Built 36 whole poses, five actions, one root/slot, atlas',atlas.size)
def install():
 before=read(P/'Project-before-assets.json')
 for rel in OWN:assert sha(R/rel)==before[rel],rel
 receipts=[]
 for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']:
  rel='assets/resources/spine/zuma-leader/'+n;copy(S/'runtime'/n,R/rel);copy(R/rel,A/'masters'/n);receipts.append({'runtime':rel,'master':(A/'masters'/n).relative_to(R).as_posix(),'sha256':sha(R/rel)})
 p=R/OWN[-1];d=read(p);d['monsters']['zumaLeader'].update(width=read(S/'frame-registration.json')['bodyWidth'],previewBounds=[-370,-30,420,560]);write(p,d)
 for p in S.rglob('*'):
  if p.is_file() and not {'runtime','rejected-assembled-runtime'}&set(p.parts):copy(p,A/'source'/p.relative_to(S))
 write(A/'registration.json',{'revision':V,'previousRevision':'zuma-leader-actions-20261105','rejectedReason':'User observed detached shoulders, sideways crab walk, assembled limbs and unnatural fall. Replaced all assembled deformation with complete drawn body poses.','appearanceReference':'zuma-leader-topheroes-20261105','receipts':receipts,'animation':read(S/'frame-registration.json'),'death':'complete drawn recoil/buckle/support/side fall; final 1.5s; hold to 1.8s and fade to 2.5s','gameplay':'unchanged 400ms hit, B3 rewards/45min respawn, map placement'})
 p=R/'art-source/monsters/zuma-leader-active.json';active=read(p);active.update(revision=V,source=f'art-source/monsters/{V}/registration.json');write(p,active)
 verify()
def verify():
 reg=read(A/'registration.json');registration=reg['animation'];atlas=Image.open(R/'assets/resources/spine/zuma-leader/ZumaLeader.png').convert('RGBA')
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
 for n,q in registration['frames'].items():
  src=A/'source'/q['source'];assert sha(src)==q['sourceSha256'];raw=Image.open(src).convert('RGBA').crop(q['cell']);x,y,w,h=q['atlas'];assert atlas.crop((x,y,x+w,y+h)).tobytes()==raw.tobytes(),n
 before=read(P/'Project-before-assets.json');after=inventory(R);changed=[k for k in before if before[k]!=after.get(k)]
 amendments={}
 review=read(R/'art-source/monsters/monster-review-active.json')
 if review.get('attackRevision')=='sideview-attack-amplitude-20261105':
  for q in read(R/review['attackSource'])['receipts']:
   assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256'];amendments[q['runtime']]={'source':review['attackSource'],'sha256':q['sha256']}
 pickup=read(R/'art-source/ui/pickup-feed-active.json')
 if pickup.get('version')=='pickup-feed-equal-icons-20261105':
  for rel,h in read(R/pickup['source'])['runtimeSha256'].items():
   assert sha(R/rel)==h;amendments[rel]={'source':pickup['source'],'sha256':h}
 concurrent={rel:amendments[rel] for rel in changed if rel not in OWN and rel in amendments}
 assert set(changed)-set(concurrent)==set(OWN);assert before.keys()==after.keys()
 demo=read(P/'Demo-before-assets.json');assert demo==inventory(R.parent/'Demo')
 old=read(P/'before'/OWN[-1]);new=read(R/OWN[-1]);old['monsters'].pop('zumaLeader');new['monsters'].pop('zumaLeader');assert old==new
 oldactive=read(P/'before/art-source/monsters/zuma-leader-active.json');active=read(R/'art-source/monsters/zuma-leader-active.json')
 for k in ['placementRevision','placementSource']:assert active[k]==oldactive[k]
 original=read(PRE/'Project-before-assets.json');overall=[k for k in original if original[k]!=after.get(k)];assert set(overall)-set(concurrent)==set(OWN+['assets/scripts/DemoGame.ts'])
 prev=(PRE/'before/assets/scripts/DemoGame.ts').read_text(encoding='utf8');current=(R/'assets/scripts/DemoGame.ts').read_text(encoding='utf8');assert current==prev.replace("target.kind==='zumaLeader'?.22:","target.kind==='zumaLeader'?.4:").replace("u.kind==='fireDragonGod'?3:u.kind==='zumaStatue'?2.2:","u.kind==='fireDragonGod'?3:u.kind==='zumaLeader'?2.5:u.kind==='zumaStatue'?2.2:")
 write(P/'scope.json',{'passed':True,'refinementChanged':[x for x in changed if x not in concurrent],'overallChanged':[x for x in overall if x not in concurrent],'laterConcurrentPreserved':concurrent,'added':[],'removed':[],'otherAssetsAndGameplayUnchanged':True,'demoUnchanged':True,'rawRgbaCellsPreserved':36})
 print('PASS exact 36 source RGBA cells; four refinement / five overall runtime edits; maps/economy/Demo preserved; explicit later spider attack and pickup icon revisions retained')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 def nested(x):
  yield x
  if isinstance(x,dict):
   for v in x.values():yield from nested(v)
  elif isinstance(x,list):
   for v in x:yield from nested(v)
 for rel in OWN+['assets/resources/data/economy-config.json','assets/resources/data/maps/plague-land.json']:
  p=R/rel;uid=read(str(p)+'.meta')['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in nested(read(f)),p
  else:assert sha(p)==sha(f),p
 for n in ['Battle.ts','MonsterConfig.ts','DemoGame.ts']:
  expected=(R/'assets/scripts'/n).read_text(encoding='utf8');matches=[]
  for p in (R/'build/web-desktop').rglob('*.js.map'):
   m=read(p);matches += [s for k,s in zip(m.get('sources',[]),m.get('sourcesContent',[])) if k.replace('\\','/').endswith('/'+n)]
  assert matches and all(s.replace('\r\n','\n')==expected for s in matches),n
 write(P/'compiled.json',{'passed':True,'resources':6,'exactTS':['Battle.ts','MonsterConfig.ts','DemoGame.ts']});print('PASS six compiled resources and three complete TS sources')
if __name__=='__main__':globals()[sys.argv[1]]()

