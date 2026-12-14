"""Re-export the current approved art at the ratios selected in the lineup.
The game keeps the same 0.28 actor density. Authoring originals are not deleted.
"""
from pathlib import Path
import hashlib, json, re, math, shutil, sys, os
from PIL import Image
R=Path('E:/game/Project').resolve()
D=Path(__file__).resolve().parent
OUT=D/'install-stage'
REV='field-monster-native-height-20261129'
SRC=Path('art-source/monsters')/REV
MASTER=Path('art-source/monsters/frame-runtime-masters')
ACTIVE=Path('art-source/monsters/frame-animation-active.json')
CAT=Path('assets/resources/data/monster-catalog.json')
MET=Path('assets/resources/data/monster-pixels.json')
RES=Path('resource-manifest.json')
SPINE=Path('assets/resources/spine')
ratios={
 'blackJawSpider':105,'sheep':95,'steelFangSpiderNew':95,'deer':90,
 'scorpionSnake':103,'redBoar':103,'scorpion':98,'whiteBoar':103,
 'niumoGuard':110,'womaGuard':105,'niutoumo':107,'womaWarlord':104,
 'orc':95,'zumaStatue':102,'zumaGuardian':102,'demonDragonBladesman':100,
 'demonDragonBruiser':100,'bloodZombie':100,
 'evilCentipede':95,'corpseKing':105,'niumoKing':112,'womaLeader':100,
 'huangquanLeader':103,'magicDragonLord':100,
}
retired={
 'chicken':['chicken','chicken-frames'],
 'redSnake':['red-snake','red-snake-frames','red-snake-approved-20261103','red-snake-compact-20261104','red-snake-flat-face'],
 'flowerKissSpider':['flower-kiss-spider','flower-kiss-spider-frames','flower-kiss-spider-sideview'],
 'giantWorm':['giant-worm','giant-worm-frames'],
 'blackBoar':['black-boar','black-boar-frames'],
 'zumaLeader':['zuma-leader','zuma-leader-frames'],
 'fireDragonGod':['fire-dragon-god','fire-dragon-god-frames'],
 'wolf':['mir-wolf','wolf-frames'],
 'hookCat':['hook-cat','hook-cat-frames'],
 'scarecrow':['scarecrow','scarecrow-frames'],
 'womaWarrior':['woma-warrior','woma-warrior-frames'],
 'hongmoPigGuard':['hongmo-pig-guard','hongmo-pig-guard-frames'],
 'centipede':['centipede','centipede-frames'],
}
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rnd(n):return math.floor(n+0.5)
def bbox(im):return im.getchannel('A').point(lambda n:255 if n>=32 else 0).getbbox()
def scale_atlas(rel,factor):
 source=R/rel
 lines=source.read_text(encoding='utf-8-sig').splitlines()
 pages=[i for i,line in enumerate(lines) if re.fullmatch(r'[^\s].*\.png',line)]
 changes={}; info={}
 for i,end in zip(pages,pages[1:]+[len(lines)]):
  pname=lines[i]; imrel=rel.parent/pname
  out=OUT/imrel;out.parent.mkdir(parents=True,exist_ok=True)
  with Image.open(R/imrel) as a: orig=a.convert('RGBA')
  size=tuple(rnd(x*factor) for x in orig.size); assert 0<min(size)<=max(size)<=4096,(pname,size)
  new=Image.new('RGBA',size)
  assert lines[i+1].startswith('size:')
  lines[i+1]='size: '+','.join(map(str,size))
  for j in range(i+5,end):
   if not lines[j] or lines[j][:1].isspace():continue
   name=lines[j]
   ci={}
   for k in range(j+1,end):
    if not lines[k] or not lines[k][:1].isspace():break
    key,value=lines[k].split(':',1);ci[key.strip()]=(k,value.strip())
   assert set(ci)=={'rotate','xy','size','orig','offset','index'},(name,ci)
   pair=lambda key:tuple(int(x) for x in ci[key][1].split(','))
   def setpair(key,x,y):lines[ci[key][0]]=f'  {key}: {x}, {y}'
   rotated=ci['rotate'][1] in ('90','true'); assert rotated or ci['rotate'][1] in ('0','false')
   x,y=pair('xy');w,h=pair('size');ow,oh=pair('orig'); ox,oy=pair('offset')
   bw,bh=(h,w) if rotated else (w,h)
   x1,y1=rnd(x*factor),rnd(y*factor)
   x2,y2=rnd((x+bw)*factor),rnd((y+bh)*factor)
   assert x2>x1 and y2>y1 and x2<=size[0] and y2<=size[1]
   before=orig.crop((x,y,x+bw,y+bh))
   after=before.resize((x2-x1,y2-y1),Image.Resampling.LANCZOS)
   # Sample each frame on its own, so resampling cannot bleed across atlas cells.
   new.paste(after,(x1,y1))
   nw,nh=(y2-y1,x2-x1) if rotated else (x2-x1,y2-y1)
   dx,dy=rnd(ox*factor),rnd(oy*factor)
   no_w,no_h=max(dx+nw,rnd(ow*factor)),max(dy+nh,rnd(oh*factor))
   setpair('xy',x1,y1);setpair('size',nw,nh);setpair('orig',no_w,no_h);setpair('offset',dx,dy)
   def extent(a):
    if rotated:a=a.transpose(Image.Transpose.ROTATE_270)
    b=bbox(a);return (b[2]-b[0],b[3]-b[1]) if b else (0,0)
   # Blank/closure artwork, if present, stays blank.
   before_box,after_box=extent(before),extent(after)
   assert bool(before_box[0])==bool(after_box[0]),name
   assert name not in info,name
   info[name]={'oldExtent':before_box,'newExtent':after_box,'oldOrig':(ow,oh),'newOrig':(no_w,no_h)}
  new.save(out,compress_level=5)
  changes[imrel]=(orig.size,size)
 dest=OUT/rel;dest.write_text('\n'.join(lines)+'\n',encoding='utf-8')
 return changes,info
def timeline_sha(animations):
 from copy import deepcopy
 data=deepcopy(animations)
 for clip in data.values():
  for timelines in clip.get('bones',{}).values():
   for entry in timelines.get('translate',[]):
    for k in ('x','y'):entry.pop(k,None)
 return hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()
def stage():
 assert not OUT.exists(),OUT
 OUT.mkdir(); active=read(R/ACTIVE);cat=read(R/CAT);metrics=read(R/MET)
 byid={m['id']:m for m in cat['monsters'] if m.get('skeleton')}
 assert set(byid)==set(ratios)|set(retired)==set(active['monsters']) and set(byid)<=set(metrics['monsters'])
 roster=(R/'assets/scripts/MonsterRoster.ts').read_text(encoding='utf-8-sig')
 chosen=set(re.findall(r"'([A-Za-z]+)'",re.search(r"APPROVED_DISPLAY_MONSTERS:readonly string\[\]=\[[^\]]+",roster)[0]))
 assert chosen==set(ratios)
 map_src=(R/'assets/scripts/MapMonsterSpawns.ts').read_text(encoding='utf-8-sig');spawns=set(re.findall(r'"monsterId":\s*"([^"]+)"',map_src));assert spawns==chosen
 plan={'revision':REV,'artSource':'existing approved native atlas frames','renderDensityUnchanged':0.28,
       'requestedPercent':ratios,'retired':list(retired),'resized':{},'before':{},'writes':{},'archive':{}}
 def track(rel):
  dig=sha(R/rel);plan['before'][rel.as_posix()]=dig;return dig
 def written(rel):
  plan['writes'][rel.as_posix()]=sha(OUT/rel)
 def master(rel):
  fp=OUT/rel;dg=sha(fp);m=MASTER/dg/rel.name;dest=OUT/m
  dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(fp,dest);written(m);return m.as_posix()
 for id,pct in ratios.items():
  if pct==100:continue
  ratio=pct/100
  record=active['monsters'][id]; skrel=Path('assets/resources')/(byid[id]['skeleton']+'Pixels.json'); atlas=skrel.with_suffix('.atlas')
  sk=read(R/skrel); geom=sk['skins'][0]['attachments']['frame']; assert sk['bones'][0]=={'name':'root'} and sk['slots'][0]['bone']=='root'
  attachments=sk['animations'];assert attachments
  anim_sha=timeline_sha(attachments)
  pages,info=scale_atlas(atlas,ratio)
  first=attachments['idle']['slots']['frame']['attachment'][0]['name']
  idle={}
  a0=geom[first];b0=info[a0.get('path',first)]
  # Compensate integer packing and alpha-edge rounding once for the whole rig,
  # not independently per frame. Runtime actor density remains unchanged.
  geometry_ratio=ratio*(b0['oldExtent'][1]/b0['oldOrig'][1])/(b0['newExtent'][1]/b0['newOrig'][1])
  assert abs(geometry_ratio-ratio)<.03,(id,ratio,geometry_ratio)
  for name,a in geom.items():
   path=a.get('path',name);stats=info[path];kind=a.get('type','region')
   assert kind=='region' or (id=='deer' and kind in ('mesh','linkedmesh')),(id,name,kind)
   if kind=='mesh':
    v=a['vertices']; j=0; vertices=0
    while j<len(v):
     influence=v[j];assert isinstance(influence,int) and influence>0
     j+=1
     for _ in range(influence):
      v[j+1]=round(v[j+1]*geometry_ratio,8);v[j+2]=round(v[j+2]*geometry_ratio,8)
      j+=4
     vertices+=1
    assert j==len(v) and vertices*2==len(a['uvs'])
   if name==first:
    for axis,dim,i in [('width','W',0),('height','H',1)]:
     idle['before'+dim]=a[axis]*stats['oldExtent'][i]/stats['oldOrig'][i]
     idle['after'+dim]=a[axis]*geometry_ratio*stats['newExtent'][i]/stats['newOrig'][i]
   for key in ('x','y','width','height'):
    if key in a:a[key]=round(a[key]*geometry_ratio,8)
  assert abs(idle['afterH']-idle['beforeH']*ratio)<4,(id,idle)
  for bone in sk['bones']:
   for k in ('x','y','length'):
    if k in bone:bone[k]=round(bone[k]*geometry_ratio,8)
  for clip in sk['animations'].values():
   for timelines in clip.get('bones',{}).values():
    for entry in timelines.get('translate',[]):
     for k in ('x','y'):
      if k in entry:entry[k]=round(entry[k]*geometry_ratio,8)
  for k in ('x','y','width','height'):
   if k in sk['skeleton']:sk['skeleton'][k]=round(sk['skeleton'][k]*geometry_ratio,8)
  assert timeline_sha(sk['animations'])==anim_sha
  save(OUT/skrel,sk)
  for rel in (*pages,atlas,skrel):
   assert track(rel)==record['files'][rel.as_posix()],rel
   written(rel); record['files'][rel.as_posix()]=plan['writes'][rel.as_posix()]
   record['masters'][rel.as_posix()]=master(rel)
  m=metrics['monsters'][id];m.update(height=round(idle['afterH'],6),width=round(idle['afterW'],6),
       shadowX=round(m['shadowX']*geometry_ratio,8),shadowWidth=round(m['shadowWidth']*geometry_ratio,8),
       previewBounds=[round(v*geometry_ratio,8) for v in m['previewBounds']])
  record['metrics']=m
  record['nativeHeightRevision']={'source':(SRC/'registration.json').as_posix(),'percent':pct}
  plan['resized'][id]={'percent':pct,'geometry':idle,'calibratedGeometryRatio':geometry_ratio,'texturePages':{k.as_posix():v for k,v in pages.items()},'frameCount':len(geom),
       'clipTimelineSha256':anim_sha,'runtimeScaleChanged':False}
  print(id,pct,round(idle['beforeH']*.28,2),round(idle['afterH']*.28,2),flush=True)
 cat['monsters']=[m for m in cat['monsters'] if m['id'] not in retired]
 remove=[]
 for id,names in retired.items():
  assert Path(byid[id]['skeleton']).parts[-2] in names,id
  del active['monsters'][id];del metrics['monsters'][id]
  for name in names:
   folder=SPINE/name;target=R/folder
   assert target.resolve().parent==(R/SPINE).resolve() and target.is_dir() and not target.is_symlink(),folder
   remove.extend(p.relative_to(R) for p in target.iterdir() if p.is_file())
   assert not any(p.is_dir() for p in target.iterdir()),folder
   remove.append(Path(str(folder)+'.meta'))
   plan['archive'][folder.as_posix()]=sorted(p.name for p in target.iterdir())
 for p in remove:track(p)
 for rel,val in ((CAT,cat),(MET,metrics)):
  track(rel);save(OUT/rel,val);written(rel)
 active['dataReceipts']=[r for r in active.get('dataReceipts',[]) if r['runtime'] not in {CAT.as_posix(),MET.as_posix()}]
 for rel in (CAT,MET):
  active['dataReceipts'].append({'runtime':rel.as_posix(),'master':master(rel),'sha256':plan['writes'][rel.as_posix()]})
 track(ACTIVE);save(OUT/ACTIVE,active);written(ACTIVE)
 manifest=read(R/RES)
 gone={p.as_posix() for p in remove}
 manifest['resources']=[e for e in manifest['resources'] if e['path'] not in gone]
 for e in manifest['resources']:
  path=e['path']
  if path not in plan['writes']:continue
  dg=plan['writes'][path]; e['sha256']=dg
  m=R/MASTER/dg/Path(path).name
  if m.relative_to(R).as_posix() in plan['writes']:e.update(source=m.as_posix(),sourceSha256=dg)
 manifest['resourceCount']=len(manifest['resources'])
 track(RES);save(OUT/RES,manifest);written(RES)
 plan['removedFiles']=len(remove);plan['removedBytes']=sum((R/p).stat().st_size for p in remove)
 plan['removedAssetUuids']=[]
 for p in remove:
  if p.suffix=='.meta':
   j=read(R/p)
   def collect(v):
    if isinstance(v,dict):
     if 'uuid' in v:plan['removedAssetUuids'].append(v['uuid'])
     for x in v.get('subMetas',{}).values():collect(x)
   collect(j)
 save(OUT/SRC/'registration.json',plan)
 print('Prepared',len(plan['resized']), 'retired',len(retired),len(plan['archive']),plan['removedFiles'],plan['removedBytes'])
def atomic_copy(src,dst):
 dst.parent.mkdir(parents=True,exist_ok=True); temp=dst.with_name(dst.name+'.native-height.tmp')
 shutil.copy2(src,temp);os.replace(temp,dst)
def install():
 plan=read(OUT/SRC/'registration.json')
 assert not (R/SRC).exists()
 for rel,dg in plan['before'].items():assert sha(R/rel)==dg,rel
 for rel,dg in plan['writes'].items():assert sha(OUT/rel)==dg,rel
 for rel,names in plan['archive'].items():
  p=(R/rel).resolve();assert p.parent==(R/SPINE).resolve() and set(names)=={f.name for f in p.iterdir()},p
 base=R/SRC
 base.mkdir(parents=True)
 backup=base/'before'; archival=base/'retired-unpacked'
 # Keep both original content and Cocos UUIDs for rollback without carrying it into the game.
 runtime=[Path(rel) for rel in plan['writes'] if not rel.startswith(MASTER.as_posix()+'/')]
 for rel in runtime:
  target=backup/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/rel,target)
 moved=[]
 try:
  for rel,dg in plan['writes'].items():
   if rel.startswith(MASTER.as_posix()+'/'):
    if (R/rel).exists():assert sha(R/rel)==dg,rel
    else:atomic_copy(OUT/rel,R/rel)
  for rel in plan['archive']:
   source=(R/rel).resolve();dest=archival/rel;dest.parent.mkdir(parents=True,exist_ok=True)
   assert dest.resolve().is_relative_to(archival.resolve()) and source.parent==(R/SPINE).resolve()
   shutil.move(source,dest);moved.append((source,dest))
   source=Path(str(source)+'.meta');dest=Path(str(dest)+'.meta');shutil.move(source,dest);moved.append((source,dest))
  for rel in runtime:atomic_copy(OUT/rel,R/rel)
  for rel in runtime:assert sha(R/rel)==plan['writes'][rel.as_posix()]
  shutil.copy2(OUT/SRC/'registration.json',base/'registration.json')
  shutil.copy2(Path(__file__),base/'reexport.py')
 except BaseException:
  for rel in runtime:atomic_copy(backup/rel,R/rel)
  for source,dest in reversed(moved):shutil.move(dest,source)
  raise
 print('Installed native atlas change and archived retired source assets outside assets/')
if __name__=='__main__': {'stage':stage,'install':install}[sys.argv[1]]()
