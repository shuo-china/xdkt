"""Install the reviewed 37 accessory images, preserving IDs/stats and world-drop size."""
from pathlib import Path
import argparse, copy, hashlib, json, shutil
from PIL import Image, ImageDraw, ImageFont
R=Path(__file__).resolve().parents[1]
V='accessories-outline-final-installed-20261112'
S=R/'art-source/ui'/V
Q=R/'reports'/V
INDEX=R/'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE=R/'art-source/ui/inventory-icons-active.json'
BOUNDS=R/'reports/inventory-redesign-20261110/alpha-bounds.json'
CAT=R/'assets/resources/data/backpack-catalog.json'
MAN=R/'resource-manifest.json'
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rel(p):return p.relative_to(R).as_posix()
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def snapshot():return {rel(p):sha(p) for p in sorted((R/'assets').rglob('*')) if p.is_file()}
def package(p):
 im=Image.open(p).convert('RGBA');a=im.getchannel('A').point(lambda v:0 if v<=3 else v);im.putalpha(a)
 b=a.getbbox();assert b;im=im.crop(b);size=tuple(max(1,round(v*420/max(im.size))) for v in im.size)
 im=im.convert('RGBa').resize(size,Image.Resampling.LANCZOS).convert('RGBA');o=Image.new('RGBA',(512,512));o.alpha_composite(im,((512-size[0])//2,(512-size[1])//2));return o

def install(source_manifest):
 assert not S.exists(),'Immutable revision already exists: verify rather than overwrite backup'
 source_manifest=Path(source_manifest).resolve();src=read(source_manifest);items=src['items']
 assert len(items)==37 and len({i['id'] for i in items})==37
 index,active,bounds,cat,man=map(read,(INDEX,ACTIVE,BOUNDS,CAT,MAN))
 receipts={i['id']:i for i in index['receipts']};byid={i['id']:i for i in cat['items']};records={i['path']:i for i in man['resources']}
 expected={i['id'] for i in index['receipts'] if i['kind'] in ('bracelet','ring','necklace')};assert {i['id'] for i in items}==expected
 shared=[INDEX,ACTIVE,BOUNDS,CAT,MAN];before={p:sha(p) for p in shared};baseline=snapshot()
 prepared=[]
 for item in items:
  p=Path(item['final']);assert p.is_file();assert sha(p)==item['sha256'],str(p)
  row=receipts[item['id']];assert sha(R/row['runtime'])==sha(R/row['master'])==row['sha256']
  old_record=records[row['runtime']];assert old_record['sha256']==old_record['sourceSha256']==sha(Path(old_record['source'])), 'Stale manifest source cannot be verified';im=package(p);box=list(im.getchannel('A').getbbox());assert max(box[2]-box[0],box[3]-box[1])==420
  prepared.append((item,p,im,box,copy.deepcopy(row)))
 S.mkdir(parents=True);Q.mkdir(parents=True,exist_ok=True)
 save(S/'before-assets-sha256.json',baseline)
 for p in shared+[R/r['runtime'] for _,_,_,_,r in prepared]+[R/(r['runtime']+'.meta') for _,_,_,_,r in prepared]:
  d=S/'before'/rel(p);d.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,d)
 shutil.copy2(source_manifest,S/'source-manifest.json')
 newrows=[]
 for item,p,im,box,old in prepared:
  ident=item['id'];original=S/'approved-source'/(ident+'.png');original.parent.mkdir(exist_ok=True);shutil.copy2(p,original)
  master=S/'runtime-master'/(ident+'.png');master.parent.mkdir(exist_ok=True);im.save(master);digest=sha(master)
  row=receipts[ident];row.update(source=rel(original),sourceSha256=sha(original),master=rel(master),output=rel(master),sha256=digest,size=[512,512],alphaBounds=box,normalization='approved-accessories-outline-longest420-20261112',revisionSource=rel(S/'registration.json'),previousApprovedReceipt=old)
  row['dropIconScale']=row['legacyVisibleExtent']/420
  byid[ident]['dropIconScale']=row['dropIconScale']
  bounds[ident]=[box[0]-256,256-box[3],box[2]-256,256-box[1]]
  records[row['runtime']].update(sha256=digest,source=master.as_posix(),sourceSha256=digest)
  newrows.append(copy.deepcopy(row))
 save(S/'registration.json',dict(version=V,sourceManifest=str(source_manifest),count=37,receipts=newrows,previousActive=active,normalization='alpha<=3; premultiplied proportional resize; max420 on512 transparent',authorization='User final-approved all37 bracelets/rings/necklaces; requested check and thicken thin outlines and install all; newest5 supplied originals supersede previous drafts.',preserved='IDs/names/stats/categories/UUID/legacy drop extents; unrelated assets and all existing code'))
 # No shared or runtime write until all inputs are prepared and concurrent guards pass.
 for p,d in before.items():assert sha(p)==d,'Concurrent shared edit: '+str(p)
 for row in newrows:assert sha(R/row['runtime'])==baseline[row['runtime']]
 for row in newrows:shutil.copy2(R/row['master'],R/row['runtime'])
 active['accessoriesOutlineFinalSource']=rel(S/'registration.json')
 for p,d in [(INDEX,index),(ACTIVE,active),(BOUNDS,bounds),(CAT,cat),(MAN,man)]:save(p,d)
 verify()

def verify(compiled=False):
 reg=read(S/'registration.json');ids={r['id'] for r in reg['receipts']};cat=read(CAT);oldcat=read(S/'before'/rel(CAT));expected=copy.deepcopy(oldcat)
 for i in expected['items']:
  if i['id'] in ids:i['dropIconScale']=next(r['dropIconScale'] for r in reg['receipts'] if r['id']==i['id'])
 assert cat==expected,'Catalog changed beyond intended drop normalization'
 idx=read(INDEX);oldidx=read(S/'before'/rel(INDEX));assert [r for r in idx['receipts'] if r['id'] not in ids]==[r for r in oldidx['receipts'] if r['id'] not in ids]
 assert read(ACTIVE)['accessoriesOutlineFinalSource']==rel(S/'registration.json')
 man=read(MAN);oldman=read(S/'before'/rel(MAN));paths={r['runtime'] for r in reg['receipts']}
 assert [r for r in man['resources'] if r['path'] not in paths]==[r for r in oldman['resources'] if r['path'] not in paths]
 for row in reg['receipts']:
  assert row==next(r for r in idx['receipts'] if r['id']==row['id']);assert sha(R/row['source'])==row['sourceSha256']
  assert sha(R/row['runtime'])==sha(R/row['master'])==row['sha256'];im=Image.open(R/row['runtime'])
  assert im.mode=='RGBA' and im.size==(512,512);assert list(im.getchannel('A').getbbox())==row['alphaBounds'];assert im.tobytes()==package(R/row['source']).tobytes()
  b=row['alphaBounds'];assert max(b[2]-b[0],b[3]-b[1])==420;assert min(b[0],b[1],512-b[2],512-b[3])>=40
  assert abs(row['dropIconScale']*420-row['legacyVisibleExtent'])<1e-7
  meta=R/(row['runtime']+'.meta');assert sha(meta)==sha(S/'before'/rel(meta))
  record=next(r for r in man['resources'] if r['path']==row['runtime']);assert record['sha256']==record['sourceSha256']==sha(Path(record['source']))==row['sha256']
 baseline=read(S/'before-assets-sha256.json');now=snapshot();changed=[p for p in baseline.keys()|now.keys() if baseline.get(p)!=now.get(p)]
 allowed=paths|{rel(CAT)};extra=sorted(set(changed)-allowed)
 assert not extra,'Unexpected or concurrent assets changed: '+str(extra)
 count=0
 if compiled:
  for row in idx['receipts']:
   uid=read(R/(row['runtime']+'.meta'))['uuid'];f=R/f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png';assert sha(f)==row['sha256'],str(f);count+=1
 report=dict(passed=True,count=37,actualChanged=sorted(changed),all63Compiled=count,sourceImagesArchived=True,masterPixelExact=True,UUIDUnchanged=True,equipmentStatsUnchanged=True,dropVisibleExtentPreserved=True,unexpectedAssetChanges=extra)
 save(Q/('compiled-validation.json' if compiled else 'validation.json'),report);print(json.dumps(report,ensure_ascii=True))

def sheets():
 reg=read(S/'registration.json');font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',24);titlefont=ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc',36)
 names={'bracelet':'手镯与手套','ring':'戒指','necklace':'项链'}
 for kind in names:
  rows=[r for r in reg['receipts'] if r['kind']==kind];cols=4;cw=320;ch=350;h=100+((len(rows)+cols-1)//cols)*ch
  out=Image.new('RGB',(cols*cw,h),(238,233,222));d=ImageDraw.Draw(out);d.text((28,25),names[kind]+' · 游戏当前素材',font=titlefont,fill=(52,46,39))
  for n,row in enumerate(rows):
   x=(n%cols)*cw;y=100+(n//cols)*ch;d.rounded_rectangle((x+10,y+8,x+cw-10,y+ch-12),radius=18,fill=(251,248,240),outline=(201,190,170),width=2)
   icon=Image.open(R/row['runtime']).convert('RGBA');icon.thumbnail((290,290),Image.Resampling.LANCZOS);out.paste(icon,(x+(cw-icon.width)//2,y+5),icon)
   b=d.textbbox((0,0),row['name'],font=font);d.text((x+(cw-b[2])/2,y+296),row['name'],font=font,fill=(52,46,39))
  out.save(Q/(kind+'-current.png'))
 print('Created 3 sheets from actual runtime PNGs')
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('action',choices=['install','verify','compiled','sheets']);p.add_argument('--source-manifest');a=p.parse_args()
 if a.action=='install':assert a.source_manifest;install(a.source_manifest)
 elif a.action=='sheets':sheets()
 else:verify(a.action=='compiled')
