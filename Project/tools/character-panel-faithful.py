"""Use the approved image's real pixels/coordinates, with local donor repairs for live fields."""
from pathlib import Path
import json,hashlib,uuid,shutil,sys,copy
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
ROOT=Path(__file__).resolve().parents[1];REV='character-panel-faithful-20261104';ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,d):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
# Every rectangle is in the actual approved 853 x 1844 image, never a redrawn substitute.
PARTS={
 'panel-body':[13,181,828,1527], 'portrait-background':[35,237,782,649], 'header':[13,110,828,145],
 'navigation-bar':[0,1716,853,128], 'experience-track':[102,795,650,54],
 'identity-left':[271,322,56,20], 'identity-right':[527,322,58,20],
 'attributes-title':[336,909,181,49], 'attributes-left':[109,925,168,19], 'attributes-right':[581,925,160,19],
 'heart':[83,990,80,72], 'max-hp-label':[174,997,195,48],
 'attack':[73,1107,70,71], 'attack-label':[148,1118,76,48],
 'defense':[453,1105,70,73], 'defense-label':[531,1118,80,48],
 'critical':[73,1202,70,70], 'critical-label':[148,1215,122,48],
 'critical-damage':[452,1202,72,70], 'critical-damage-label':[531,1215,157,48],
 'attack-speed':[72,1304,72,72], 'attack-speed-label':[147,1313,127,49],
 'move-speed':[452,1304,77,72], 'move-speed-label':[531,1313,159,49],
 'divider-0':[70,1078,715,10], 'divider-1':[70,1184,715,10], 'divider-2':[70,1279,715,10], 'divider-3':[70,1382,715,10],
 'vertical-0':[421,1090,10,85], 'vertical-1':[421,1196,10,77], 'vertical-2':[421,1291,10,86],
}
VALUES={
 'identity':{'center':[426.5,333],'width':210,'size':34,'align':'center'},
 'experience':{'center':[427,821],'width':560,'size':35,'align':'center'},
 'maxHp':{'center':[685,1018.5],'width':160,'size':43},
 'attack':{'center':[324,1139],'width':142,'size':36},
 'defense':{'center':[723,1139],'width':104,'size':36},
 'critical':{'center':[340,1236],'width':124,'size':36},
 'criticalDamage':{'center':[729,1236],'width':110,'size':36},
 'attackSpeed':{'center':[337,1334],'width':138,'size':32},
 'moveSpeed':{'center':[729.5,1333],'width':109,'size':36},
}
def mask_box(mask,box,soft=0):
 x,y,w,h=box;m=Image.new('L',mask.size);ImageDraw.Draw(m).rectangle((x,y,x+w-1,y+h-1),fill=255)
 if soft:m=m.filter(ImageFilter.GaussianBlur(soft))
 return Image.fromarray(np.maximum(np.asarray(mask),np.asarray(m)))
def export():
 original=Image.open(ART/'approved-reference.png').convert('RGBA');assert original.size==(853,1844)
 donor=Image.open(ART/'clean-plate-generated.png').convert('RGBA').resize(original.size,Image.Resampling.LANCZOS)
 # Only functional text/character/removed decorations may use the generated repair donor.
 repair=Image.new('L',original.size)
 for box,blur in [([311,437,323,335],10),([325,311,199,45],2),([298,800,254,42],2),
   ([686,994,101,51],2),([346,1117,61,48],2),([733,1117,54,48],2),([310,1214,101,52],2),
   ([687,1214,108,52],2),([283,1313,132,55],2),([687,1313,110,55],2),
   ([281,911,43,48],2),([530,911,49,48],2),([330,1464,197,39],3)]:
  repair=mask_box(repair,box,blur)
 # Empty experience interior has a separate live fill; its original gold outer frame stays exact.
 repair=mask_box(repair,[120,805,613,31],2)
 repaired=Image.composite(donor,original,repair);repaired.save(ART/'reference-repaired.png');repair.save(ART/'repair-mask.png')
 parts={};partsdir=ART/'parts';partsdir.mkdir(exist_ok=True)
 for name,rect in PARTS.items():
  x,y,w,h=rect
  # All static pictograms, labels, dividers and footer are exact source RGBA crops.
  image=(repaired if name in ['panel-body','portrait-background','experience-track'] else original).crop((x,y,x+w,y+h))
  if name=='panel-body':
   a=Image.new('L',(w,h));ImageDraw.Draw(a).rounded_rectangle((0,0,w-1,h-1),radius=31,fill=255)
   # Retain the original opaque painted underlay. Identical source crops above it
   # then have the same paper pixels at their filtered edges, with no matte boxes.
   image.putalpha(a)
  if name=='portrait-background':
   pass  # Opaque original scene remains behind independent XP/identity sprites.
  if name=='header':
   # Exact source pixels, traced silhouette only. No repainted border or stretched title.
   a=Image.new('L',(w,h));draw=ImageDraw.Draw(a)
   contour=[(198,144),(215,161),(238,164),(258,149),(363,145),(386,135),(409,131),(415,118),(428,111),(441,120),(450,134),(478,139),(493,145),(575,145),(600,155),(618,166),(637,143),(641,169),(653,176),(648,201),(635,223),(610,234),(582,239),(261,239),(236,234),(215,224),(201,209),(194,183)]
   draw.polygon([(px-x,py-y) for px,py in contour],fill=255)
   body=Image.new('L',(828,1527));ImageDraw.Draw(body).rounded_rectangle((0,0,827,1526),radius=31,fill=255)
   base=Image.new('L',(w,h));base.paste(body,(13-x,181-y));a=Image.fromarray(np.maximum(np.asarray(a),np.asarray(base)))
   image.putalpha(a)
  image.save(partsdir/(name+'.png'));parts[name]={'referenceRect':rect,'width':w,'height':h,'sourcePixels':name not in ['panel-body','portrait-background','experience-track'],'sha256':sha(partsdir/(name+'.png'))}
 # Row packing makes one normal texture atlas; source components retain their own nodes.
 atlas=Image.new('RGBA',(2048,2048));x=y=4;row=0;frames={}
 for name in sorted(parts,key=lambda n:-parts[n]['height']):
  im=Image.open(partsdir/(name+'.png'));w,h=im.size
  if x+w+4>2048:x=4;y+=row+4;row=0
  assert y+h+4<=2048,'Atlas overflow'
  bleed(atlas,im,x,y);frames[name]={'rect':[x,y,w,h],'referenceRect':PARTS[name]};x+=w+4;row=max(row,h)
 # A gold fill sampled from the approved bar, independent from its dark track and native value.
 fill=original.crop((160,802,292,838));bleed(atlas,fill,1800,1000);frames['experience-fill']={'rect':[1800,1000,132,36]}
 atlas.save(ART/'atlas.png')
 write(ART/'manifest.json',{'revision':REV,'referenceSize':[853,1844],'origin':[426.5,181],'frames':frames,'values':VALUES,'parts':parts,'sourcePixelContract':'Static labels/icons/dividers/footer are original image crops; shell and scene preserve original pixels outside the recorded functional repair mask.'})
 print('Exported source-measured atlas',len(frames),'frames')
def bleed(atlas,im,x,y):
 # Extrude two actual edge texels outside the registered rect. Linear texture
 # filtering must sample the same paper color, rather than transparent black.
 w,h=im.size;atlas.paste(im,(x,y))
 for crop,pos,size in [((0,0,w,1),(x,y-2),(w,2)),((0,h-1,w,h),(x,y+h),(w,2)),((0,0,1,h),(x-2,y),(2,h)),((w-1,0,w,h),(x+w,y),(2,h)),((0,0,1,1),(x-2,y-2),(2,2)),((w-1,0,w,1),(x+w,y-2),(2,2)),((0,h-1,1,h),(x-2,y+h),(2,2)),((w-1,h-1,w,h),(x+w,y+h),(2,2))]:atlas.paste(im.crop(crop).resize(size,Image.Resampling.NEAREST),pos)
def meta(p,template):
 target=Path(str(p)+'.meta')
 if target.exists():return
 d=copy.deepcopy(read(template));old=d['uuid'];ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project/'+REV+'/'+p.relative_to(ROOT).as_posix()));d=json.loads(json.dumps(d).replace(old,ident))
 if p.suffix=='.png':
  w,h=Image.open(p).size
  for s in d['subMetas'].values():
   s['displayName']=p.stem
   if s['importer']=='sprite-frame':s['userData'].update(width=w,height=h,rawWidth=w,rawHeight=h,offsetX=0,offsetY=0,trimX=0,trimY=0,trimType='none',packable=False);s['userData'].pop('vertices',None)
 write(target,d)
def install():
 active=ROOT/'art-source/ui/character-panel-active.json';current=read(active)['revision'];assert current in [REV,'character-panel-installed-20261104'],'Protect a later revision'
 receipts=[]
 for master,runtime in [('atlas.png','assets/resources/art/character-panel-faithful/atlas.png'),('manifest.json','assets/resources/data/character-panel-faithful.json')]:
  src=ART/master;dst=ROOT/runtime
  if dst.exists() and current==REV:
   previous=next(r for r in read(ART/'source.json')['receipts'] if r['runtime']==runtime)
   assert sha(dst)==previous['sha256'],'Refuse to overwrite manually edited installed assets'
  dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst);meta(dst,ROOT/('assets/resources/art/necklace-category-icon.png.meta' if dst.suffix=='.png' else 'assets/resources/data/popup-skin.json.meta'))
  receipts.append({'master':src.relative_to(ROOT).as_posix(),'runtime':runtime,'sha256':sha(src)})
 meta(ROOT/'assets/resources/art/character-panel-faithful',ROOT/'assets/resources/art.meta')
 meta(ROOT/'assets/scripts/CharacterPanelFaithful.ts',ROOT/'assets/scripts/TopHud.ts.meta')
 write(ART/'source.json',{'revision':REV,'approvedReference':'approved-reference.png','receipts':receipts,'generation':{'builtInCalls':1,'separatelyBilledApiCalls':0,'purpose':'Erase-only local repair donor; original source pixels remain outside explicitly recorded repair regions'},'coordinateReference':[853,1844],'dynamic':['native Spine/current outfit and weapon','actual combat values','existing HUD XP percent'],'omitted':['勇者','更换装备','属性来源','基础属性装饰剑','当前生命/血条','design-only example footnote']})
 write(active,{'revision':REV,'source':f'art-source/ui/{REV}/source.json','tool':'tools/character-panel-faithful.py'})
 verify()
def verify():
 manifest=read(ART/'manifest.json');source=Image.open(ART/'approved-reference.png').convert('RGBA');atlas=Image.open(ART/'atlas.png').convert('RGBA')
 for name,d in manifest['parts'].items():
  if d['sourcePixels']:
   x,y,w,h=d['referenceRect'];mode='RGB' if name=='header' else 'RGBA';assert Image.open(ART/'parts'/(name+'.png')).convert(mode).tobytes()==source.crop((x,y,x+w,y+h)).convert(mode).tobytes(),name
  x,y,w,h=manifest['frames'][name]['rect'];assert atlas.crop((x,y,x+w,y+h)).tobytes()==Image.open(ART/'parts'/(name+'.png')).convert('RGBA').tobytes(),name
 for r in read(ART/'source.json')['receipts']:assert sha(ROOT/r['runtime'])==sha(ROOT/r['master'])==r['sha256']
 print('PASS: source-coordinate crops, exact static pixels, packed atlas and installed hashes')
def scope():
 for name in ['Project','Demo']:
  r=ROOT if name=='Project' else ROOT.parent/name;b=read(REPORT/(name.lower()+'-before.json'));a={p.relative_to(r).as_posix():sha(p) for p in (r/'assets').rglob('*') if p.is_file()}
  d={'baseline':len(b),'unchanged':sum(a.get(k)==v for k,v in b.items()),'changed':[k for k,v in b.items() if k in a and a[k]!=v],'added':[k for k in a if k not in b],'deleted':[k for k in b if k not in a]};write(REPORT/(name.lower()+'-scope.json'),d);print(name,json.dumps({k:(len(v) if isinstance(v,list) else v) for k,v in d.items()},ensure_ascii=False))
def compiled():
 for r in read(ART/'source.json')['receipts']:
  p=ROOT/r['runtime']
  if p.suffix=='.png':
   uid=read(Path(str(p)+'.meta'))['uuid'];files=list((ROOT/'build/web-desktop/assets').rglob(uid+'.png'));assert files and all(sha(f)==r['sha256'] for f in files)
 print('PASS: compiled faithful atlas byte-identical to registered runtime/source PNG')
def rebuildcheck():
 before={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
 export();install()
 after={p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
 assert before==after,'Re-export must preserve every installed runtime file byte'
 write(REPORT/'rebuild-validation.json',{'runtimeFiles':len(after),'byteIdentical':True});print('PASS:',len(after),'runtime files unchanged after deterministic export/install')
if __name__=='__main__':
 command=sys.argv[1] if len(sys.argv)>1 else 'verify'
 active=read(ROOT/'art-source/ui/character-panel-active.json')
 if active['revision'] in ['character-eight-attributes-20261104','warrior-formulas-trial-20261104']:
  assert command in ['verify','compiled','scope'],'Do not overwrite the eight-attribute revision'
  import runpy
  runpy.run_path(str(ROOT/'tools/character-attributes.py'))[command]()
 else:globals()[command]()
