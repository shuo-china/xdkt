"""Generated 63 equipment icons: repeatable alpha-safe packaging and guarded installation."""
from pathlib import Path
import json, hashlib, shutil, uuid, math, argparse
from PIL import Image, ImageDraw, ImageFont
R=Path(__file__).resolve().parents[1]
VERSION='inventory-redesign-20261110'
S=R/'art-source/ui'/VERSION
D=R/'assets/resources/art/backpack/redesign-20261110'
REPORT=R/'reports'/VERSION
CAT=R/'assets/resources/data/backpack-catalog.json'
ACTIVE=R/'art-source/ui/inventory-icons-active.json'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def build():
 if (R/'art-source/ui/outfit-approved-512-20261110/registration.json').exists():raise RuntimeError('Approved edge512 outfit overrides are active; do not rebuild legacy masters')
 original=read(S/'inventory-original.json'); rows=[]
 (S/'final').mkdir(exist_ok=True);REPORT.mkdir(parents=True,exist_ok=True)
 for item in original['items']:
  source=S/(item['id']+'-source.png')
  if item['id']=='outfit-cloth-male-items-8x-20261030':source=S/'cloth-source.png'
  im=Image.open(source).convert('RGBA')
  # Remove only near-invisible generator dust (alpha<=3), never recolor the artwork.
  a=im.getchannel('A').point(lambda n:0 if n<=3 else n);im.putalpha(a)
  b=a.getbbox();assert b
  im=im.crop(b);factor=420/max(im.size);size=tuple(max(1,round(v*factor)) for v in im.size)
  # Premultiplied-alpha resampling prevents a white/black matte from entering edge pixels.
  im=im.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA')
  final=Image.new('RGBA',(512,512));final.alpha_composite(im,((512-size[0])//2,(512-size[1])//2))
  output=S/'final'/(item['id']+'.png');final.save(output)
  old=R/'assets/resources'/(item['texture']+'.png');oldim=Image.open(old).convert('RGBA')
  ob=oldim.getchannel('A').getbbox();angle=math.radians(item.get('displayRotation',0));c=abs(math.cos(angle));sn=abs(math.sin(angle))
  ow,oh=ob[2]-ob[0],ob[3]-ob[1];legacy=max(ow*c+oh*sn,ow*sn+oh*c)
  fb=final.getchannel('A').getbbox();visible=max(fb[2]-fb[0],fb[3]-fb[1])
  rows.append(dict(id=item['id'],name=item['name'],kind=item['kind'],source=source.relative_to(R).as_posix(),sourceSha256=sha(source),master=output.relative_to(R).as_posix(),output=output.relative_to(R).as_posix(),runtime=(D/output.name).relative_to(R).as_posix(),sha256=sha(output),size=[512,512],alphaBounds=list(fb),dropIconScale=legacy/visible,legacyVisibleExtent=legacy,previousRuntime=old.relative_to(R).as_posix(),previousSha256=sha(old)))
 save(S/'registration.json',dict(version=VERSION,generation='Built-in image_gen, one independent image per equipment item',normalization='Alpha<=3 dust removed, premultiplied-alpha uniform resize to max420, center in512; no artwork repainting',count=len(rows),receipts=rows,weapons=[r for r in rows if r['kind']=='weapon']))
 bounds={r['id']:[r['alphaBounds'][0]-256,256-r['alphaBounds'][3],r['alphaBounds'][2]-256,256-r['alphaBounds'][1]] for r in rows};save(REPORT/'alpha-bounds.json',bounds)
 font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18)
 for kind in ['weapon','outfit','bracelet','ring','necklace']:
  selected=[r for r in rows if r['kind']==kind];sheet=Image.new('RGBA',(1200,math.ceil(len(selected)/6)*240),(18,23,31,255));draw=ImageDraw.Draw(sheet)
  for n,row in enumerate(selected):
   x=n%6*200;y=n//6*240;bg=[(14,19,29,255),(77,20,83,255),(0,86,96,255)][n%3];draw.rectangle((x,y,x+200,y+240),fill=bg)
   icon=Image.open(R/row['master']).resize((192,192),Image.Resampling.LANCZOS);sheet.alpha_composite(icon,(x+4,y+4));draw.text((x+6,y+201),row['name'],font=font,fill='white')
  sheet.convert('RGB').save(REPORT/(kind+'-final.jpg'),quality=94)
 print('Packaged',len(rows),'unique 512x512 icons')
def install():
 reg=read(S/'registration.json');old=read(S/'inventory-original.json');current=read(CAT)
 assert [i['id'] for i in current['items']]==[i['id'] for i in old['items']]
 assert current==old or ACTIVE.exists(),'Catalog changed independently; reconcile before installation'
 backup=S/'before';backup.mkdir(exist_ok=True)
 if not (backup/'backpack-catalog.json').exists():shutil.copy2(CAT,backup/'backpack-catalog.json')
 D.mkdir(parents=True,exist_ok=True)
 if not Path(str(D)+'.meta').exists():save(Path(str(D)+'.meta'),dict(ver='1.2.0',importer='directory',imported=True,uuid=str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+str(D.relative_to(R)))),files=[],subMetas={},userData={}))
 byid={r['id']:r for r in reg['receipts']}
 for item in current['items']:
  row=byid[item['id']];src=R/row['previousRuntime'];bm=backup/(item['id']+'.png')
  if not bm.exists():shutil.copy2(src,bm);shutil.copy2(Path(str(src)+'.meta'),Path(str(bm)+'.meta'))
  dest=R/row['runtime'];shutil.copy2(R/row['master'],dest)
  mp=Path(str(dest)+'.meta')
  if not mp.exists():
   meta=read(Path(str(src)+'.meta'));oldid=meta['uuid'];uid=str(uuid.uuid5(uuid.NAMESPACE_URL,'Project/'+row['runtime']));meta=json.loads(json.dumps(meta).replace(oldid,uid))
   for sub in meta['subMetas'].values():
    sub['displayName']=item['id']
    if sub['importer']=='sprite-frame':
     sub['userData'].update(trimType='none',trimX=0,trimY=0,offsetX=0,offsetY=0,width=512,height=512,rawWidth=512,rawHeight=512);sub['userData'].pop('vertices',None)
   save(mp,meta)
  item.update(texture=dest.relative_to(R/'assets/resources').with_suffix('').as_posix(),width=512,height=512,displayRotation=0,displayOffset=[0,0],iconCanvasSize=512,dropIconScale=row['dropIconScale'])
  item.pop('displayOffsetAdjustment',None);item.pop('displayScale',None)
 save(CAT,current);save(ACTIVE,dict(version=VERSION,source=(S/'registration.json').relative_to(R).as_posix(),tool='tools/inventory-redesign.py',size=[512,512],count=63))
 print('Installed 63 new icons; original textures and equipment statistics retained')
def verify(compiled=False):
 reg=read(S/'registration.json');cat=read(CAT);old=read(S/'inventory-original.json');approved_path=R/'art-source/ui/outfit-approved-512-20261110/registration.json';approved={v['id']:v['sha256'] for v in read(approved_path)['records']} if approved_path.exists() else {};weapon_approved_path=R/'art-source/ui/weapon-approved-hd-20261110/registration.json';weapon_approved={v['id']:v['sha256'] for v in read(weapon_approved_path)['records']} if weapon_approved_path.exists() else {};mutable={'texture','width','height','displayRotation','displayOffset','displayOffsetAdjustment','displayScale','iconCanvasSize','dropIconScale','attack','attributes'}
 # Wear levels belong to the gameplay catalog and postdate the icon registration.
 mutable.update({'requiredLevel','tier','legacyAffixTier'})
 active=read(ACTIVE)
 additional=[(R/path,read(R/path)) for path in active.get('additionalSources',[])]
 base_count=len(reg['receipts'])
 assert base_count==len(old['items'])==63
 aliases=active.get('appearanceAliases',{})
 retired=set(active.get('retiredCatalogIds',[]))
 assert retired <= {row['id'] for row in reg['receipts']}
 active_rows=[row for row in reg['receipts'] if row['id'] not in retired]
 original_by_id={item['id']:item for item in old['items']}
 base_count=len(active_rows)
 assert len(cat['items'])==base_count+len(additional)+len(aliases)==active['count']
 assert not retired.intersection(item['id'] for item in cat['items'])
 thunder_approved={}
 for key in ('thunderBracersOverrideSource','thunderGloveOverrideSource','thunderGlovesPairOverrideSource'):
  thunder_source=active.get(key)
  if thunder_source:thunder_approved.update({r['id']:r['sha256'] for r in read(R/thunder_source)['receipts']})
 assert len({r['sha256'] for r in reg['receipts']})==63
 for row,item in zip(active_rows,cat['items']):
  prior=original_by_id[row['id']]
  assert row['id']==item['id']==prior['id']
  # Keep the archived label intact, but allow this approved display rename for the same item ID.
  if item['id']=='necklace-blue-jade-necklace-8x-20261103':
   assert prior['name']=='蓝色翡翠项链'
   prior={**prior,'name':'蓝翡翠项链'}
  assert type(item.get('requiredLevel')) is int and item['requiredLevel']>=1,item['id']
  gameplay_overrides={'outfit-war-god-armor-male-8x-20261030':{'tier','rank'},
                      'ring-black-crystal-ring-8x-20261030':{'tier','requiredLevel'}}
  gameplay_fields=mutable | gameplay_overrides.get(item['id'],set())
  assert {k:v for k,v in item.items() if k not in gameplay_fields}=={k:v for k,v in prior.items() if k not in gameplay_fields},item['id']
  assert sha(R/row['previousRuntime'])==row['previousSha256']
  assert sha(R/row['master'])==sha(R/row['runtime'])==row['sha256']
  assert sha(R/row['source'])==row['sourceSha256']
  im=Image.open(R/row['runtime']);assert im.size==(512,512) and im.mode=='RGBA'
  a=im.getchannel('A');assert a.getextrema()==(0,255);b=a.getbbox();assert (row.get('normalization')=='approved-edge-512-20261110' and approved.get(row['id'])==row['sha256'] and row['kind']=='outfit' and list(b)==row['alphaBounds'] and max(b[2]-b[0],b[3]-b[1])==512) or (row.get('normalization')=='approved-hd-weapon-512-20261110' and row['kind']=='weapon' and weapon_approved.get(row['id'])==row['sha256'] and list(b)==row['alphaBounds'] and min(b[0],b[1],512-b[2],512-b[3])==0) or (row.get('normalization') in ['approved-thunder-handpaint-edge512-20261112','approved-thunder-glove-edge512-20261112'] and row['kind']=='bracelet' and thunder_approved.get(row['id'])==row['sha256'] and list(b)==row['alphaBounds'] and max(b[2]-b[0],b[3]-b[1])==512) or (row.get('normalization') not in ['approved-edge-512-20261110','approved-hd-weapon-512-20261110','approved-thunder-handpaint-edge512-20261112','approved-thunder-glove-edge512-20261112'] and min(b[0],b[1],512-b[2],512-b[3])>=40)
  assert item['width']==item['height']==item['iconCanvasSize']==512 and item['displayRotation']==0
  assert abs(max(b[2]-b[0],b[3]-b[1])*item['dropIconScale']-row['legacyVisibleExtent'])<1e-6
 receipts=list(active_rows)
 for item,(path,addition) in zip(cat['items'][base_count:base_count+len(additional)],additional):
  assert addition['approvedForRuntime']
  assert {k:v for k,v in item.items() if k not in mutable}=={k:v for k,v in addition['item'].items() if k not in mutable},item['id']
  row,=addition['receipts']
  assert row['runtime']=='assets/resources/'+item['texture']+'.png',item['id']
  assert sha(R/row['master'])==sha(R/row['runtime'])==row['sha256']
  assert sha(path.parent/addition.get('approvedFile','approved-272x240.png'))==addition['selectedAssetSha256']
  with Image.open(R/row['runtime']) as icon:
   assert icon.mode=='RGBA' and icon.size==(item['width'],item['height'])==(512,512)
   alpha=icon.getchannel('A')
   assert alpha.getextrema()==(0,255) and list(alpha.getbbox())==addition['runtimeAlphaBounds']
  assert item['iconCanvasSize']==512 and item['displayRotation']==0 and item['displayOffset']==[0,0]
  l,t,r,b=addition['runtimeAlphaBounds']
  assert min(l,t,512-r,512-b)>=40
  assert abs(max(r-l,b-t)*item['dropIconScale']-max(addition['outputSize']))<1e-6
  receipts.append(row)
 canonical={item['id']:item for item in cat['items'][:base_count+len(additional)]}
 alias_items=cat['items'][base_count+len(additional):]
 assert {item['id'] for item in alias_items}==set(aliases)
 alias_gameplay_keys={'legacyAffixTier','id','name','rank','tier','requiredLevel','attack','attributes'}
 for item in alias_items:
  model=canonical[aliases[item['id']]]
  assert item['kind']==model['kind']=='outfit'
  assert {k:v for k,v in item.items() if k not in alias_gameplay_keys}=={k:v for k,v in model.items() if k not in alias_gameplay_keys}
 count=len(receipts)
 assert len({row['sha256'] for row in receipts})==count
 if compiled:
  for row in receipts:
   uid=read(R/(row['runtime']+'.meta'))['uuid'];p=R/f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png';assert sha(p)==row['sha256'],str(p)
 save(REPORT/('compiled-validation.json' if compiled else 'validation.json'),dict(passed=True,count=count,all512=True,uniqueImages=count,transparentAlpha=True,approvedEdge512Outfits=len(approved),allLegacyTexturesUnchanged=True,equipmentAttributesValidatedSeparately=True,worldDropVisibleExtentPreserved=True,compiled=compiled))
 print(f'PASS: {count} unique512 RGBA, registered alpha bounds, immutable masters/originals, unchanged item identity, preserved world-drop extents'+('; compiled bytes match' if compiled else ''))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['build','install','verify','compiled']);a=p.parse_args();{'build':build,'install':install,'verify':verify,'compiled':lambda:verify(True)}[a.action]()
