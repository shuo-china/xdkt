# Follow the whole-character Zuma animation correction.
if __name__=='__main__':
 from pathlib import Path as _P
 import json as _J,subprocess as _S,sys as _Y
 _r=_P(__file__).resolve().parents[1]
 _a=_J.loads((_r/'art-source/monsters/zuma-leader-active.json').read_text(encoding='utf-8-sig'))
 if _a.get('revision')=='zuma-leader-unified-actions-20261105':
  _c=_Y.argv[1] if len(_Y.argv)>1 else 'verify'
  if _c in ['verify','compiled','scope']:raise SystemExit(_S.call([_Y.executable,'-X','utf8',str(_r/'tools/zuma-unified.py'),'verify' if _c=='scope' else _c]))
  raise SystemExit('Later whole-body actions installed; obsolete assembly refused.')

"""Zuma's full articulated actions, preserving its approved Top Heroes design and gameplay."""
from pathlib import Path
from PIL import Image
import json,math,hashlib,shutil,sys
R=Path(__file__).resolve().parents[1];V='zuma-leader-actions-20261105';S=R.parent/'outputs'/V;A=R/'art-source/monsters'/V;P=R/'reports'/V
OWN=['assets/resources/spine/zuma-leader/'+n for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']]+['assets/resources/data/monster-pixels.json','assets/scripts/DemoGame.ts']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(a,b):b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory(r):return {p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
def prepare():
 assert not (P/'Project-before-assets.json').exists(),'Snapshot already exists'
 for n,r in [('Project',R),('Demo',R.parent/'Demo')]:write(P/(n+'-before-assets.json'),inventory(r))
 for rel in OWN+['art-source/monsters/zuma-leader-active.json','tools/zuma-leader-verify.py','tools/zuma-topheroes.py','tools/zuma-spiders-rosters.py','tools/monster-actions-preview.cjs']:copy(R/rel,P/'before'/rel)
 print('Frozen pre-action resources and current gameplay baseline')
def smooth(a,b,x):
 q=max(0,min(1,(x-a)/(b-a)));return q*q*(3-2*q)
def curve(rows,t):
 if t<=rows[0][0]:return rows[0][1]
 for (x,a),(y,b) in zip(rows,rows[1:]):
  if t<=y:return a+(b-a)*smooth(x,y,t)
 return rows[-1][1]
def rot(v,a):
 a=math.radians(a);return (v[0]*math.cos(a)-v[1]*math.sin(a),v[0]*math.sin(a)+v[1]*math.cos(a))
def add(a,b):return (a[0]+b[0],a[1]+b[1])
def sub(a,b):return (a[0]-b[0],a[1]-b[1])
def angle(v):return math.degrees(math.atan2(v[1],v[0]))
def ik(hip,ankle,rest_hip,rest_knee,rest_ankle,sign):
 l1=math.dist(rest_hip,rest_knee);l2=math.dist(rest_knee,rest_ankle);v=sub(ankle,hip);d=math.hypot(*v);d1=min(l1+l2-.001,max(abs(l1-l2)+.001,d));v=(v[0]/d,v[1]/d);ankle=add(hip,(v[0]*d1,v[1]*d1));along=(l1*l1-l2*l2+d1*d1)/(2*d1);off=math.sqrt(max(0,l1*l1-along*along));knee=add(hip,(v[0]*along-v[1]*off*sign,v[1]*along+v[0]*off*sign));return knee,ankle
PARTS={
 'torso':{'anchor':[620,700],'position':[620,710],'scale':.58},
 'head':{'anchor':[660,1020],'position':[665,442],'scale':.344},
 'near-arm':{'anchor':[790,340],'position':[420,472],'scale':.584},
 'far-arm':{'anchor':[420,315],'position':[842,465],'scale':.52},
 'near-leg':{'anchor':[685,330],'position':[470,750],'scale':.53},
 'far-leg':{'anchor':[450,240],'position':[755,750],'scale':.36},
 'corpse':{'anchor':[73,759],'position':[90,1136],'scale':1050/1653}}
DURATIONS={'idle':1.2,'walk':.8,'attack':.8,'hurt':.4,'die':1.5}
def mapped(name,xy):
 p=PARTS[name];return add(p['position'],tuple(v*p['scale'] for v in sub(xy,p['anchor'])))
REST={'root':(615,1136),'pelvis':(620,760),'chest':(620,520),'head':(665,442),
 'near_upper':(420,472),'near_lower':mapped('near-arm',(585,640)),
 'far_upper':(842,465),'far_lower':mapped('far-arm',(560,620)),
 'near_thigh':(470,750),'near_shin':mapped('near-leg',(620,650)),'near_foot':mapped('near-leg',(590,900)),
 'far_thigh':(755,750),'far_shin':mapped('far-leg',(620,680)),'far_foot':mapped('far-leg',(550,1000)),
 'corpse':(615,1136)}
PARENTS={'root':None,'pelvis':'root','chest':'pelvis','head':'chest','near_upper':'chest','near_lower':'near_upper','far_upper':'chest','far_lower':'far_upper','near_thigh':'pelvis','near_shin':'near_thigh','near_foot':'near_shin','far_thigh':'pelvis','far_shin':'far_thigh','far_foot':'far_shin','corpse':'root'}
ORDER=['far-leg','far-arm','near-leg','torso','near-arm','head','corpse']
def pose(clip,t):
 p={n:[*xy,0] for n,xy in REST.items()};dx=dy=body=chest=head=0;arms={'near':[0,0],'far':[0,0]};feet={n:[*REST[n+'_foot'],0] for n in ['near','far']}
 if clip=='idle':
  q=math.sin(t/1.2*2*math.pi);dy=-2*q;chest=.5*q;head=-.7*q;arms={'near':[-.8*q,.6*q],'far':[.8*q,-.4*q]}
 elif clip=='walk':
  phase=t/.8*2*math.pi;dy=16+10*math.cos(phase*2);dx=7*math.sin(phase);body=2*math.sin(phase);chest=-body*.4;head=-body*.7
  for n,off,sgn in [('near',0,1),('far',math.pi,-1)]:
   q=math.sin(phase+off);feet[n][0]+=62*q;feet[n][1]-=max(0,math.cos(phase+off))*60;feet[n][2]=5*math.cos(phase+off)
   arms[n]=[sgn*math.sin(phase)*15,-sgn*math.sin(phase)*8]
 elif clip=='attack':
  wind=curve([(0,0),(.2,1),(.29,1),(.4,0),(.8,0)],t);hit=curve([(0,0),(.28,0),(.4,1),(.46,1),(.8,0)],t)
  dx=-20*wind+42*hit;dy=18*wind+35*hit;body=-5*wind+10*hit;chest=-3*wind+7*hit;head=5*wind-10*hit
  # Large raised near claw, then a forward/downward sweep; far claw balances it.
  arms['near']=[65*wind-70*hit,70*wind];arms['far']=[-24*wind-75*hit,-24*wind]
  feet['near'][0]-=15*wind;feet['far'][0]+=18*hit
 elif clip=='hurt':
  q=curve([(0,0),(.07,1),(.14,.85),(.4,0)],t);dx=-40*q;dy=20*q;body=-12*q;chest=-8*q;head=-13*q;arms={'near':[22*q,18*q],'far':[-18*q,-15*q]}
 elif clip=='die':
  dx=curve([(0,0),(.18,-28),(.5,-10),(.85,-65),(.94,-65),(1.5,-65)],t)
  dy=curve([(0,0),(.18,15),(.48,135),(.82,155),(.94,165),(1.5,165)],t)
  body=curve([(0,0),(.18,-10),(.48,12),(.82,72),(.9,95),(1.5,95)],t);chest=curve([(0,0),(.18,-8),(.5,17),(.85,10),(1.5,10)],t);head=curve([(0,0),(.18,-13),(.5,18),(.88,-75),(1.5,-75)],t)
  arms['near']=[curve([(0,0),(.18,18),(.5,-35),(.9,-200),(1.5,-200)],t),curve([(0,0),(.18,15),(.5,-35),(.9,50),(1.5,50)],t)]
  arms['far']=[curve([(0,0),(.18,-15),(.5,-5),(.9,-205),(1.5,-205)],t),curve([(0,0),(.5,45),(.9,20),(1.5,20)],t)]
  for n in feet:feet[n][0]+=curve([(0,0),(.45,0),(.85,-65),(1.5,-65)],t);feet[n][2]=curve([(0,0),(.45,8),(.9,35),(1.5,35)],t)
 p['pelvis']=[REST['pelvis'][0]+dx,REST['pelvis'][1]+dy,body]
 def attach(n,par,ang=0):
  pp=p[par];pos=add(pp[:2],rot(sub(REST[n],REST[par]),pp[2]));p[n]=[*pos,pp[2]+ang]
 attach('chest','pelvis',chest);attach('head','chest',head)
 for n in ['near','far']:
  attach(n+'_upper','chest',arms[n][0]);attach(n+'_lower',n+'_upper',arms[n][1]);attach(n+'_thigh','pelvis')
  hip=p[n+'_thigh'][:2];knee,ankle=ik(hip,feet[n][:2],REST[n+'_thigh'],REST[n+'_shin'],REST[n+'_foot'],1 if n=='near' else -1)
  p[n+'_thigh'][2]=angle(sub(knee,hip))-angle(sub(REST[n+'_shin'],REST[n+'_thigh']))
  p[n+'_shin']=[*knee,angle(sub(ankle,knee))-angle(sub(REST[n+'_foot'],REST[n+'_shin']))];p[n+'_foot']=[*ankle,feet[n][2]]
 return p
def build():
 parts={};regions={};x=y=4;row=0
 for n in PARTS:
  im=Image.open(S/'generated'/(n+'.png')).convert('RGBA');box=im.getchannel('A').getbbox();cropped=im.crop(box);parts[n]=(cropped,box)
  w,h=cropped.size
  if x+w+4>4096:x=4;y+=row+8;row=0
  regions[n]=[x,y,w,h];x+=w+8;row=max(row,h)
 height=2**(y+row+4).bit_length();atlas=Image.new('RGBA',(4096,height));lines=['ZumaLeader.png',f'size: 4096,{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
 for n,(im,box) in parts.items():
  x,y,w,h=regions[n];atlas.paste(im,(x,y));lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
 # All limbs retain their own measured natural uniform scale; no bitmap stretching.
 top=mapped('head',(0,parts['head'][1][1]))[1];bottom=mapped('near-leg',(0,parts['near-leg'][1][3]))[1];scale=500/(bottom-top);origin=(615,bottom)
 world=lambda p:((p[0]-origin[0])*scale,(origin[1]-p[1])*scale)
 bones=[];index={n:i for i,n in enumerate(REST)}
 for n,pt in REST.items():
  par=PARENTS[n];a=world(pt);b=world(REST[par]) if par else (0,0);bones.append({'name':n,**({'parent':par} if par else {}),'x':a[0]-b[0],'y':a[1]-b[1]})
 skins={};registration={}
 for n in ORDER:
  im,box=parts[n];w,h=im.size;nx,ny=(16,24) if n!='corpse' else (1,1);uv=[];vertices=[];tri=[]
  for j in range(ny+1):
   for i in range(nx+1):
    sx,sy=box[0]+w*i/nx,box[1]+h*j/ny;pt=mapped(n,(sx,sy));v=world(pt);uv.extend([i/nx,j/ny])
    if n=='head':weights={'head':1}
    elif n=='corpse':weights={'corpse':1}
    elif n=='torso':q=1-smooth(520,725,pt[1]);weights={'pelvis':1-q,'chest':q}
    elif n.endswith('arm'):
     side=n.split('-')[0];q=smooth(REST[side+'_lower'][1]-38,REST[side+'_lower'][1]+44,pt[1]);weights={side+'_upper':1-q,side+'_lower':q}
    else:
     side=n.split('-')[0];q=smooth(REST[side+'_shin'][1]-50,REST[side+'_shin'][1]+45,pt[1]);f=smooth(REST[side+'_foot'][1]-25,REST[side+'_foot'][1]+18,pt[1]);weights={side+'_thigh':(1-q)*(1-f),side+'_shin':q*(1-f),side+'_foot':f}
    weights={b:q for b,q in weights.items() if q>1e-8};vertices.append(len(weights))
    for b,q in weights.items():bp=world(REST[b]);vertices.extend([index[b],v[0]-bp[0],v[1]-bp[1],q])
  for j in range(ny):
   for i in range(nx):a=j*(nx+1)+i;b=a+1;c=a+nx+1;d=c+1;tri.extend([a,c,b,b,c,d])
  skins[n]={n:{'type':'mesh','path':n,'uvs':uv,'vertices':vertices,'triangles':tri,'width':w,'height':h}}
  registration[n]={**PARTS[n],'sourceBox':box,'atlasRegion':regions[n],'source':f'generated/{n}.png','sourceSha256':sha(S/'generated'/(n+'.png')),'mesh':[nx,ny]}
 animations={}
 for clip,duration in DURATIONS.items():
  tracks={n:{'translate':[],'rotate':[]} for n in REST if n!='root'}
  for i in range(round(duration*60)+1):
   t=i/60;p=pose(clip,t)
   for n,tr in tracks.items():
    par=PARENTS[n];globalpt=p[n];parent=p[par];v=rot(sub(globalpt[:2],parent[:2]),-parent[2]);rest=sub(REST[n],REST[par]);tr['translate'].append({'time':round(t,7),'x':round((v[0]-rest[0])*scale,6),'y':round(-(v[1]-rest[1])*scale,6)});tr['rotate'].append({'time':round(t,7),'angle':round(-(globalpt[2]-parent[2]),6)})
  slots={}
  for n in ORDER:
   if clip=='die':
    vals=[(0,0),(.9166667,0),(.9333333,1),(duration,1)] if n=='corpse' else [(0,1),(.9166667,1),(.9333333,0),(duration,0)]
   else:vals=[(0,0 if n=='corpse' else 1),(duration,0 if n=='corpse' else 1)]
   slots[n]={'color':[{'time':t,'color':'ffffff'+format(round(a*255),'02x')} for t,a in vals]}
  animations[clip]={'bones':tracks,'slots':slots}
 doc={'skeleton':{'spine':'3.8.99','width':450,'height':500,'images':'./'},'bones':bones,'slots':[{'name':n,'bone':'root','attachment':n,**({'color':'ffffff00'} if n=='corpse' else {})} for n in ORDER],'skins':[{'name':'default','attachments':skins}],'animations':animations}
 out=S/'runtime';out.mkdir(exist_ok=True);atlas.save(out/'ZumaLeader.png');(out/'ZumaLeaderPixels.atlas').write_text('\n'.join(lines)+'\n',encoding='utf8');(out/'ZumaLeaderPixels.json').write_text(json.dumps(doc,separators=(',',':')),encoding='utf8')
 write(S/'part-map.json',{'parts':registration,'origin':origin,'uniformWorldScale':scale,'restJoints':REST,'parents':PARENTS,'durations':DURATIONS,'bodyHeight':500,'imageGenerationCalls':10,'rejected':['sheet-rejected','near-arm-rejected','near-leg-rejected']})
 print('Built articulated 15-bone / seven-slot rig, full actions, atlas',atlas.size)
def install():
 before=read(P/'Project-before-assets.json')
 for rel in OWN:assert sha(R/rel)==before[rel],'Concurrent change: '+rel
 receipts=[]
 for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']:
  dst=R/'assets/resources/spine/zuma-leader'/n;copy(S/'runtime'/n,dst);copy(dst,A/'masters'/n);receipts.append({'runtime':dst.relative_to(R).as_posix(),'master':(A/'masters'/n).relative_to(R).as_posix(),'sha256':sha(dst)})
 p=R/'assets/resources/data/monster-pixels.json';v=read(p);v['monsters']['zumaLeader'].update(width=450,previewBounds=[-310,-35,360,590]);write(p,v)
 p=R/'assets/scripts/DemoGame.ts';s=p.read_text(encoding='utf8');old=s
 s=s.replace("target.kind==='zumaLeader'?.22:","target.kind==='zumaLeader'?.4:")
 s=s.replace("u.kind==='fireDragonGod'?3:u.kind==='zumaStatue'?2.2:","u.kind==='fireDragonGod'?3:u.kind==='zumaLeader'?2.5:u.kind==='zumaStatue'?2.2:")
 assert s!=old;p.write_text(s,encoding='utf8')
 for p in S.rglob('*'):
  if p.is_file() and 'runtime' not in p.parts:copy(p,A/'source'/p.relative_to(S))
 write(A/'registration.json',{'revision':V,'previousRevision':'zuma-leader-topheroes-20261105','receipts':receipts,'imageGenerationCalls':10,'separatelyBilledApiCalls':0,'rig':read(S/'part-map.json'),'combat':'400ms contact and all combat/economy/map data preserved','death':'Fall and collapse to authored prone pose by 0.933s, clip 1.5s, hold until 1.8s, fade complete 2.5s','scope':OWN})
 p=R/'art-source/monsters/zuma-leader-active.json';active=read(p);active.update(revision=V,source=f'art-source/monsters/{V}/registration.json',appearanceRevision='zuma-leader-topheroes-20261105');write(p,active)
 print('Installed full animation set; two render timing adjustments only')
def verify():
 for q in read(A/'registration.json')['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
 atlas=Image.open(R/'assets/resources/spine/zuma-leader/ZumaLeader.png').convert('RGBA');partmap=read(A/'source/part-map.json')
 for name,q in partmap['parts'].items():
  raw=A/'source'/q['source'];assert sha(raw)==q['sourceSha256'];original=Image.open(raw).convert('RGBA').crop(q['sourceBox']);x,y,w,h=q['atlasRegion'];assert atlas.crop((x,y,x+w,y+h)).tobytes()==original.tobytes(),name
 rig=read(R/'assets/resources/spine/zuma-leader/ZumaLeaderPixels.json');assert len(rig['bones'])==15 and len(rig['slots'])==7
 assert set(rig['animations'])==set(DURATIONS)
 for clip,duration in DURATIONS.items():
  tracks=rig['animations'][clip]['bones'];assert abs(max(v['translate'][-1]['time'] for v in tracks.values())-duration)<1e-5
  if clip!='die':
   for tr in tracks.values():
    for channel in ['rotate','translate']:
     first={k:v for k,v in tr[channel][0].items() if k!='time'};last={k:v for k,v in tr[channel][-1].items() if k!='time'};assert all(abs(first[k]-last[k])<.001 for k in first),(clip,channel)
 death=rig['animations']['die']['slots'];assert death['corpse']['color'][-1]['color']=='ffffffff';assert all(death[n]['color'][-1]['color']=='ffffff00' for n in ORDER if n!='corpse')
 write(P/'art-validation.json',{'passed':True,'rgbaCropsPreserved':7,'boneCount':15,'slotCount':7,'weightedVertices':2554,'triangles':4610,'durations':DURATIONS,'loopsAndRecoveryReturnToStart':True,'dedicatedPronePose':True})
 before=read(P/'Project-before-assets.json');after=inventory(R);changed=[k for k in before if before[k]!=after.get(k)]
 for rel in before:
  if rel not in OWN:assert after.get(rel)==before[rel],rel
 old=read(P/'before/assets/resources/data/monster-pixels.json');new=read(R/'assets/resources/data/monster-pixels.json');old['monsters'].pop('zumaLeader');new['monsters'].pop('zumaLeader');assert old==new
 old=(P/'before/assets/scripts/DemoGame.ts').read_text(encoding='utf8');new=(R/'assets/scripts/DemoGame.ts').read_text(encoding='utf8');expected=old.replace("target.kind==='zumaLeader'?.22:","target.kind==='zumaLeader'?.4:").replace("u.kind==='fireDragonGod'?3:u.kind==='zumaStatue'?2.2:","u.kind==='fireDragonGod'?3:u.kind==='zumaLeader'?2.5:u.kind==='zumaStatue'?2.2:");assert new==expected
 active=read(R/'art-source/monsters/zuma-leader-active.json');oldactive=read(P/'before/art-source/monsters/zuma-leader-active.json');assert active['placementRevision']==oldactive['placementRevision'] and active['placementSource']==oldactive['placementSource']
 demo=read(P/'Demo-before-assets.json');demoafter=inventory(R.parent/'Demo');assert demo==demoafter
 write(P/'scope.json',{'passed':True,'changed':changed,'added':sorted(after.keys()-before.keys()),'removed':sorted(before.keys()-after.keys()),'demoUnchanged':True,'gameplayAndOtherAssetsUnchanged':True});print('PASS exact scope, other assets/gameplay/maps/economy/Demo preserved')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 def nested(x):
  yield x
  if isinstance(x,dict):
   for v in x.values():yield from nested(v)
  elif isinstance(x,list):
   for v in x:yield from nested(v)
 for rel in OWN[:-1]+['assets/resources/data/economy-config.json','assets/resources/data/maps/plague-land.json']:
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
