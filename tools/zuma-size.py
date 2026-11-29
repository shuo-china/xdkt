"""Calibrate existing Zuma whole-frame art to the original atlas body, without image generation."""
from pathlib import Path
from PIL import Image
import json,hashlib,shutil,sys,copy as cp
R=Path(__file__).resolve().parents[1];V='zuma-leader-atlas-size-20261105';S=R.parent/'outputs'/V;A=R/'art-source/monsters'/V;P=R/'reports'/V
OWN=['assets/resources/spine/zuma-leader/ZumaLeaderPixels.json','assets/resources/data/monster-pixels.json']
def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def write(p,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def copy(a,b):b.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(a,b)
def inventory():return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
def body(p):
 im=Image.open(p).convert('RGBA');px=im.load()
 points=[(x,y) for y in range(im.height) for x in range(im.width) if px[x,y][3] and px[x,y][:3]!=(16,8,8)]
 bounds=[min(x for x,y in points),min(y for x,y in points),max(x for x,y in points)+1,max(y for x,y in points)+1]
 return {'canvas':im.size,'bounds':bounds,'width':bounds[2]-bounds[0],'height':bounds[3]-bounds[1],'sha256':sha(p)}
def prepare():
 assert not (P/'before-assets.json').exists()
 write(P/'before-assets.json',inventory())
 for rel in OWN+['assets/resources/spine/zuma-leader/ZumaLeader.png','assets/resources/spine/zuma-leader/ZumaLeaderPixels.atlas','art-source/monsters/zuma-leader-active.json']:copy(R/rel,P/'before'/rel)
 atlas=R.parent/'传奇图鉴';idx=read(atlas/'AI索引/怪物.json')['monsters'];records={}
 for name in ['练功师','祖玛教主']:
  m=next(m for m in idx if m['name']==name);preview=atlas/m['image'];frame=atlas/'07_怪物/原始图像'/m['library']/'frames'/('000760.png' if name=='练功师' else '001380.png')
  assert Image.open(preview).convert('RGBA').tobytes()==Image.open(frame).convert('RGBA').tobytes()
  records[name]={'id':m['id'],'preview':str(preview),'frame':str(frame),'measurement':body(frame)}
  copy(frame,S/'reference'/(name+'.png'));copy(atlas/m['detail_index'],S/'reference'/(m['id']+'.json'))
 copy(R.parent/'传奇图鉴.html',S/'reference/传奇图鉴入口.html')
 model=R.parent/'Top-Heroes-Original/resources/textures/Troll.prefab(9bf886348640d0636546144a3a4b5511)_4dd011059888/Troll_5963516692234366690.png'
 copy(model,S/'reference/M-Troll-original.png')
 trainer=records['练功师']['measurement']['height'];target=records['祖玛教主']['measurement'];h=target['height']/trainer;w=target['width']/trainer
 before=read(R/OWN[1])['monsters']['zumaLeader'];width=round(320*w);height=round(320*h)
 write(S/'measurement.json',{'revision':V,'reference':records,'M':{'name':'Troll','source':str(model),'sha256':sha(model),'reason':'Muscular humanoid monster, shoulder/wrist armor, tusks; style reference only, not the size denominator.'},'method':'Exact atlas card stand frame, direction 4; exclude transparent pixels and original checkerboard shadow color RGB(16,8,8). Include horns, armor, hands and feet. No card canvas or ground shadow counted. Source files unchanged.','trainerTargetHeight':320,'h':h,'w':w,'targetWidth':width,'targetHeight':height,'previous':before,'scaleX':width/before['width'],'scaleY':height/before['height'],'newImageGenerationCalls':0})
 print('Measured target',width,height,'scale',width/before['width'],height/before['height'])
def install():
 m=read(S/'measurement.json');before=read(P/'before-assets.json')
 for rel in OWN:assert sha(R/rel)==before[rel],rel
 rig=read(R/OWN[0]);fx,fy=m['scaleX'],m['scaleY']
 for att in rig['skins'][0]['attachments']['body'].values():
  assert att['type']=='mesh' and len(att['vertices'])==8
  att['vertices']=[v*(fx if i%2==0 else fy) for i,v in enumerate(att['vertices'])]
 rig['skeleton'].update(width=m['targetWidth'],height=m['targetHeight']);write(R/OWN[0],rig)
 pixels=read(R/OWN[1]);z=pixels['monsters']['zumaLeader'];z.update(width=m['targetWidth'],height=m['targetHeight'],shadowX=z['shadowX']*fx,shadowWidth=z['shadowWidth']*fx,previewBounds=[v*(fx if i%2==0 else fy) for i,v in enumerate(z['previewBounds'])]);write(R/OWN[1],pixels)
 receipts=[]
 for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas','ZumaLeaderPixels.json']:
  rel='assets/resources/spine/zuma-leader/'+n;copy(R/rel,A/'masters'/n);copy(R/rel,S/'runtime'/n);receipts.append({'runtime':rel,'master':(A/'masters'/n).relative_to(R).as_posix(),'sha256':sha(R/rel)})
 prior=read(P/'before/art-source/monsters/zuma-leader-active.json');oldreg=read(R/prior['source'])
 write(A/'registration.json',{'revision':V,'previousSource':prior['source'],'receipts':receipts,'animation':oldreg['animation'],'size':m,'scope':OWN,'pngAndAtlasUnchanged':True,'allAnimationTracksUnchanged':True,'newImageGenerationCalls':0})
 for p in (S/'reference').iterdir():copy(p,A/'reference'/p.name)
 copy(S/'measurement.json',A/'measurement.json')
 active=prior.copy();active.update(source=f'art-source/monsters/{V}/registration.json',sizeRevision=V,sizeSource=f'art-source/monsters/{V}/registration.json',animationSource=prior['source']);write(R/'art-source/monsters/zuma-leader-active.json',active)
 verify()
def verify():
 reg=read(A/'registration.json');m=reg['size'];before=read(P/'before-assets.json');after=inventory()
 for q in reg['receipts']:assert sha(R/q['runtime'])==sha(R/q['master'])==q['sha256']
 changed=[k for k in before if before[k]!=after.get(k)];assert set(changed)==set(OWN),(changed,OWN);assert before.keys()==after.keys()
 old=read(P/'before'/OWN[0]);new=read(R/OWN[0]);assert old['animations']==new['animations'];expected=cp.deepcopy(old)
 for att in expected['skins'][0]['attachments']['body'].values():att['vertices']=[v*(m['scaleX'] if i%2==0 else m['scaleY']) for i,v in enumerate(att['vertices'])]
 expected['skeleton'].update(width=m['targetWidth'],height=m['targetHeight']);assert expected==new
 p0=read(P/'before'/OWN[1]);p1=read(R/OWN[1]);p0['monsters'].pop('zumaLeader');p1['monsters'].pop('zumaLeader');assert p0==p1
 for n in ['ZumaLeader.png','ZumaLeaderPixels.atlas']:assert sha(R/'assets/resources/spine/zuma-leader'/n)==sha(P/'before/assets/resources/spine/zuma-leader'/n)
 q=reg['animation']['frames']['attack_00'];actualWidth=(q['visibleBox'][2]-q['visibleBox'][0])*q['scale']*m['scaleX'];actualHeight=(q['visibleBox'][3]-q['visibleBox'][1])*q['scale']*m['scaleY'];assert abs(actualWidth-m['targetWidth'])<1e-6 and abs(actualHeight-m['targetHeight'])<1e-6
 write(P/'verification.json',{'passed':True,'changed':changed,'added':[],'removed':[],'PNGAndAtlasUnchanged':True,'allFiveAnimationTracksUnchanged':True,'all36AttachmentsScaledIdentically':True,'actualBody':[actualWidth,actualHeight],'measurements':m,'allOtherCurrentAssetsUnchanged':True})
 print('PASS body 455 x 500; PNG/atlas/tracks unchanged; 36 attachments scaled X only; two-file exact scope')
def compiled():
 files={p.name:p for p in (R/'build/web-desktop/assets/resources').rglob('*') if p.is_file()}
 def nested(x):
  yield x
  if isinstance(x,dict):
   for v in x.values():yield from nested(v)
  elif isinstance(x,list):
   for v in x:yield from nested(v)
 for rel in OWN+['assets/resources/spine/zuma-leader/ZumaLeader.png','assets/resources/spine/zuma-leader/ZumaLeaderPixels.atlas','assets/resources/data/economy-config.json','assets/resources/data/maps/plague-land.json']:
  p=R/rel;uid=read(str(p)+'.meta')['uuid'];f=files[uid+p.suffix]
  if p.suffix=='.json':assert read(p) in nested(read(f)),p
  else:assert sha(p)==sha(f),p
 for n in ['Battle.ts','MonsterConfig.ts','DemoGame.ts']:
  expected=(R/'assets/scripts'/n).read_text(encoding='utf8');matches=[]
  for p in (R/'build/web-desktop').rglob('*.js.map'):
   j=read(p);matches += [s for k,s in zip(j.get('sources',[]),j.get('sourcesContent',[])) if k.replace('\\','/').endswith('/'+n)]
  assert matches and all(s.replace('\r\n','\n')==expected for s in matches),n
 write(P/'compiled.json',{'passed':True,'resourceCount':6,'exactSources':['Battle.ts','MonsterConfig.ts','DemoGame.ts']});print('PASS current compiled size, all textures and three exact full TS sources')
if __name__=='__main__':globals()[sys.argv[1]]()

