"""Publish the generated shorter Crimson blade at the existing shared weapon density."""
from pathlib import Path
from io import BytesIO
import hashlib,json,math,re,shutil,statistics,sys
from PIL import Image,ImageDraw,ImageFont

R=Path(__file__).resolve().parents[1]
REV='crimson-short-redraw-20261102'
S=R/'art-source/weapons'/REV
O=R/'reports'/REV
ID='crimson-magic-sword-405-width15-20261028'
HAND=f'assets/resources/art/weapons/{ID}.png'
ICON=f'assets/resources/art/backpack/icons/weapon-{ID}.png'
BAG='assets/resources/data/backpack-catalog.json'
TIPS='assets/scripts/WeaponVfxTips.ts'
GRIP=[45.37290502793296,352.76955602537]
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,v):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def png(p,im):
 b=BytesIO();im.save(b,format='PNG');p.write_bytes(b.getvalue())
def snapshot(root):
 return {p.relative_to(root).as_posix():sha(p) for folder in ['assets/scripts','assets/resources'] for p in (root/folder).rglob('*') if p.is_file()}
def prepare():
 assert not (O/'baseline.json').exists(),'Immutable baseline already exists'
 save(O/'baseline.json',snapshot(R));save(O/'demo-baseline.json',snapshot(R.parent/'Demo'))
 for rel in [HAND,HAND+'.meta',ICON,ICON+'.meta',BAG,TIPS,'tools/verify-resources.py']:
  target=S/'before'/rel;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(R/rel,target)
 print('Saved runtime and Demo baselines')
def assemble():
 raw=Image.open(S/'generated-a1.png').convert('RGBA');old=Image.open(S/'original.png').convert('RGBA')
 box=raw.getchannel('A').point(lambda v:255 if v>=8 else 0).getbbox()
 # Match the approved middle-blade density; the original hilt sets total length.
 scale=0.296
 # A single equal X/Y scale samples new artwork. There is no blade-axis compression.
 # Align the generated central axis with the original handle axis in source pixels.
 centers=[]
 for y in range(450,951):
  b=raw.getchannel('A').crop((0,y,raw.width,y+1)).point(lambda v:255 if v>=128 else 0).getbbox()
  if b:centers.append((b[0]+b[2])/2)
 axis=statistics.median(centers)
 im=raw.transform((91,385),Image.Transform.AFFINE,(1/scale,0,axis-GRIP[0]/scale,0,1/scale,box[1]),Image.Resampling.BICUBIC)
 # Approved guard, hand-contact, pommel: unchanged RGBA, translated by -20px only.
 hilt_box=(0,273,91,405);im.paste(old.crop(hilt_box),(0,253))
 assert im.crop((0,253,91,385)).tobytes()==old.crop(hilt_box).tobytes()
 grip=[GRIP[0],GRIP[1]-20]
 a=im.getchannel('A');widths=[]
 for y in range(85,233):
  b=a.crop((0,y,im.width,y+1)).point(lambda v:255 if v>=128 else 0).getbbox();widths.append(b[2]-b[0])
 body=statistics.median(widths);assert body==32,(body,widths)
 png(S/'crimson-short.png',im)
 c=math.cos(math.radians(-78));s=math.sin(math.radians(-78));gx,gy=grip
 packed=im.transform((896,480),Image.Transform.AFFINE,(c,-s,gx-c*176+s*288,s,c,gy-s*176-c*288),Image.Resampling.BICUBIC)
 png(S/'packed-straight-alpha.png',packed)
 pixels=bytearray(packed.tobytes())
 for i in range(0,len(pixels),4):
  for ch in range(3):pixels[i+ch]=pixels[i+ch]*pixels[i+3]//255
 png(S/'packed.png',Image.frombytes('RGBA',packed.size,bytes(pixels)))
 pa=packed.getchannel('A')
 candidates=((x,y) for y in range(480) for x in range(896) if pa.getpixel((x,y))>=128)
 tip=max(candidates,key=lambda p:(p[0]-176)**2+(p[1]-288)**2)
 save(S/'measurement.json',dict(rawSize=list(raw.size),alphaCrop=box,uniformExportScale=scale,generatedAxis=axis,
  oldSize=[91,405],size=[91,385],shorterPercent=20/405*100,oldBodyWidth=32,bodyWidth=body,bodyRows=[85,233],
  hiltOriginalBox=hilt_box,hiltIntegerTranslation=[0,-20],hiltRgbaIdentical=True,sourceGrip=grip,
  sharedCanvas=[896,480],sharedGrip=[176,288],rotation=-78,scale=[1,1],noRuntimeScale=True,
  tip=tip,tipUV=[round(tip[0]/896,6),round(tip[1]/480,6)],generatedSha256=sha(S/'generated-a1.png')))
 # Same scale and same grip alignment, for human visual QA.
 sheet=Image.new('RGB',(640,1000),'#e6e0d3');d=ImageDraw.Draw(sheet);font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',22)
 d.text((28,22),'赤血魔剑 · 同尺度 / 握点对齐',font=font,fill='#332b27')
 for x,image,point,label in [(110,old,GRIP,'原稿 405px'),(380,im,grip,'重绘 385px')]:
  y=870-round(point[1]*2);large=image.resize((182,image.height*2),Image.Resampling.NEAREST)
  sheet.paste(large,(x,y),large);d.text((x-12,930),label,font=font,fill='#332b27')
 d.line((60,870,590,870),fill='#258a96',width=2);sheet.save(O/'same-scale-comparison.png')
 print('Generated blade export:',im.size,'body',body,'tip',tip)
def install():
 assert not (R/'art-source/weapons/handheld-active.json').exists(), 'Hand-held weapons now use the active reference-pixel pipeline; this historical installer would restore an obsolete page density.'
 m=read(S/'measurement.json');shutil.copyfile(S/'packed.png',R/HAND);shutil.copyfile(S/'crimson-short.png',R/ICON)
 bag=read(R/BAG);item=next(i for i in bag['items'] if i['equipId']==ID);item['width']=91;item['height']=385
 # Source-pixel offsets follow the existing Project 400x400 frame convention.
 from importlib.util import spec_from_file_location,module_from_spec
 spec=spec_from_file_location('layout',R/'tools/equipment-icon-layout.py');layout=module_from_spec(spec);spec.loader.exec_module(layout)
 b,_=layout.measure(item);item['displayOffset']=[round(-(b[0]+b[2])/2,10),round(-(b[1]+b[3])/2,10)]
 save(R/BAG,bag)
 text=(R/TIPS).read_text(encoding='utf8');uv=m['tipUV']
 text,n=re.subn(r"('"+ID+r"':)\[[\d.]+,[\d.]+\]",lambda x:x[1]+f'[{uv[0]},{uv[1]}]',text);assert n==1
 (R/TIPS).write_text(text,encoding='utf8')
 receipts=[]
 for runtime,master in [(HAND,'packed.png'),(ICON,'crimson-short.png'),(TIPS,None)]:
  if master is None:master='WeaponVfxTips.ts';shutil.copyfile(R/runtime,S/master)
  receipts.append(dict(runtime=runtime,master=(S/master).relative_to(R).as_posix(),sha256=sha(R/runtime),before=sha(S/'before'/runtime)))
 save(S/'source.json',dict(version=REV,weaponId=ID,target='Project',generator='built-in image_gen',generationCount=1,
  prompt='prompt.txt',reference='original.png',referenceSha256=sha(S/'original.png'),generated='generated-a1.png',
  measurement='measurement.json',receipts=receipts,notes='New generated blade, one uniform export. Original lower guard/grip/pommel translated intact; existing ID, attributes, shared canvas and density retained. Demo unchanged.'))
 print('Installed Project hand/icon/tip; original IDs and combat attributes preserved')
def verify():
 baseline=read(O/'baseline.json');live=snapshot(R);changed=sorted(p for p in baseline if live.get(p)!=baseline[p])
 allowed={HAND,HAND+'.meta',ICON,ICON+'.meta',BAG,TIPS}
 assert set(live)==set(baseline),(set(live)-set(baseline))
 assert set(changed)<=allowed,changed
 for p in [HAND,ICON,BAG,TIPS]:assert p in changed
 assert snapshot(R.parent/'Demo')==read(O/'demo-baseline.json'),'Demo runtime changed'
 bag=read(R/BAG);old=read(S/'before'/BAG)
 assert bag.keys()==old.keys()
 assert {k:v for k,v in bag.items() if k!='items'}=={k:v for k,v in old.items() if k!='items'}
 for x,y in zip(bag['items'],old['items']):
  if x['name']=='井中月' and (O/'concurrent.json').exists():
   concurrent=read(O/'concurrent.json');assert x==concurrent['item']
   assert {k:v for k,v in x.items() if k not in ['displayRotation','displayOffset','displayOffsetAdjustment']}=={k:v for k,v in y.items() if k not in ['displayRotation','displayOffset','displayOffsetAdjustment']}
  elif x['equipId']!=ID:assert x==y,x['id']
  else:assert {k:v for k,v in x.items() if k not in ['height','displayOffset']}=={k:v for k,v in y.items() if k not in ['height','displayOffset']}
 im=Image.open(S/'crimson-short.png').convert('RGBA');old_im=Image.open(S/'original.png').convert('RGBA')
 assert im.crop((0,253,91,385)).tobytes()==old_im.crop((0,273,91,405)).tobytes()
 pattern=r"('"+ID+r"':)\[[\d.]+,[\d.]+\]"
 assert re.sub(pattern,'TARGET',(R/TIPS).read_text(encoding='utf8'))==re.sub(pattern,'TARGET',(S/'before'/TIPS).read_text(encoding='utf8'))
 for rel in [HAND,ICON]:
  meta=read(R/(rel+'.meta'));before=read(S/'before'/(rel+'.meta'));assert meta['uuid']==before['uuid']
  uuid=meta['uuid'];compiled=R/f'build/web-desktop/assets/resources/native/{uuid[:2]}/{uuid}.png';assert sha(compiled)==sha(R/rel),rel
 for x in read(S/'source.json')['receipts']:assert sha(R/x['runtime'])==sha(R/x['master'])==x['sha256']
 result=dict(version=REV,changed=changed,unchangedRuntimeFiles=len(live)-len(changed),newRuntimeFiles=[],DemoUnchanged=True,hiltPixelsIdentical=True,measurement=read(S/'measurement.json'),concurrent=read(O/'concurrent.json') if (O/'concurrent.json').exists() else None)
 save(O/'verification.json',result);print('PASS:',len(live),'runtime files;',changed)
if __name__=='__main__':{'prepare':prepare,'assemble':assemble,'install':install,'verify':verify}[sys.argv[1]]()
