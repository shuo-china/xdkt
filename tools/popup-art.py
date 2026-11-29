"""Install original imagegen RGBA bytes and record frame-only slicing (no pixel processing)."""
from pathlib import Path
from PIL import Image
import json, hashlib, shutil, uuid
R=Path(__file__).resolve().parents[1]
active=R/'art-source/ui/shared-popup-active.json'
if active.exists() and json.loads(active.read_text(encoding='utf-8')).get('revision') in ('popup-topheroes-remade-20261112','popup-shell-reference-20261112'):
 raise SystemExit('Refusing to overwrite the active fully remade popup theme. Use popup-topheroes-approved.py verify instead.')
S=R/'art-source/ui/backpack-common-popups-20261101'
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2),encoding='utf-8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
originals=[('production-atlas.png','popup-skin','exec-15c2bbc0-a0cf-49cd-91c7-056012fda332.png'),('production-background.png','popup-courtyard','exec-655f2623-65da-4484-ac25-770ccadc1343.png')]
generated=Path('C:/Users/Administrator/.codex/generated_images/01a19739-b7f0-7b62-9cf5-259a244156bc')
receipts=[]
for master,name,original in originals:
 src=S/master
 active_background=R/'art-source/ui/character-mengzhong-backdrop-20261101/source.json'
 if name=='popup-courtyard' and active_background.exists():
  current=json.loads(active_background.read_text(encoding='utf-8'))
  src=R/current['master'];original=current['original']
  assert sha(src)==current['sha256'],'Active character backdrop changed'
 if not src.exists():shutil.copyfile(generated/original,src)
 dst=R/f'assets/resources/art/{name}.png';shutil.copyfile(src,dst)
 w,h=Image.open(src).size
 meta=Path(str(dst)+'.meta')
 if not meta.exists():
  uid=str(uuid.uuid4());m=json.loads((R/'assets/resources/art/top-hud.png.meta').read_text())
  old=m['uuid'];m=json.loads(json.dumps(m).replace(old,uid).replace('top-hud',name))
  u=m['subMetas']['f9941']['userData'];u.update(width=w,height=h,rawWidth=w,rawHeight=h);u.pop('vertices',None)
  dump(meta,m)
 receipts.append(dict(master=src.relative_to(R).as_posix(),runtime=dst.relative_to(R).as_posix(),original=str(generated/original),sha256=sha(dst),size=[w,h],alpha='Original bytes, no RGB or alpha modification'))
im=Image.open(S/'production-atlas.png');a=im.getchannel('A')
xs=[0,286,568,840,1122];ys=[0,315,600,888,1132,1402]
names=['panel','brown','green','blue','purple','gold','empty','tab','tabSelected','action','close','lock','weapon','outfit','bracelet','ring','selection','on','off','badge']
frames={}
for i,name in enumerate(names):
 c,r=i%4,i//4;x,y,x2,y2=xs[c],ys[r],xs[c+1],ys[r+1]
 box=a.crop((x,y,x2,y2)).point(lambda n:255 if n>=32 else 0).getbbox()
 assert box,name
 l,t,rr,b=box;l=max(x,x+l-3);t=max(y,y+t-3);rr=min(x2,x+rr+3);b=min(y2,y+b+3)
 frames[name]={'rect':[l,t,rr-l,b-t]}
 if name=='panel':frames[name]['insets']=[42,42,42,42]
 elif name in ['tab','tabSelected','action']:frames[name]['insets']=[32,32,22,22]
 elif name=='badge':frames[name]['insets']=[22,22,12,12]
 print(name,frames[name])
manifest=R/'assets/resources/data/popup-skin.json';dump(manifest,{'version':'backpack-common-popups-20261101','size':list(im.size),'frames':frames})
meta=Path(str(manifest)+'.meta')
if not meta.exists():dump(meta,{'ver':'2.0.1','importer':'json','imported':True,'uuid':str(uuid.uuid4()),'files':['.json'],'subMetas':{},'userData':{}})
for name in ['ProjectUIState','PopupSkin','EquipmentViews','PopupManager']:
 meta=R/f'assets/scripts/{name}.ts.meta'
 if not meta.exists():dump(meta,{'ver':'4.0.24','importer':'typescript','imported':True,'uuid':str(uuid.uuid4()),'files':[],'subMetas':{},'userData':{}})
reference=R/'art-source/ui/equipment-layout-topheroes-20261101/equipment-layout-concept-v5.png'
dump(S/'source.json',{'version':'backpack-common-popups-20261101','reference':reference.relative_to(R).as_posix(),'referenceSha256':sha(reference),'generator':'built-in imagegen','generationCount':2,'prompts':[{'path':p.relative_to(R).as_posix(),'sha256':sha(p)} for p in sorted(S.glob('production-*-prompt.txt'))],'receipts':receipts,'frames':frames,'manifestSha256':sha(manifest),'notes':'Original PNG alpha preserved. Frame crop rectangles only; panel/button slicing does not rewrite the PNG. Actual character, equipment, top HUD and bottom navigation reused.'})
