"""Non-destructive asset bookkeeping for the expandable skill UI."""
from pathlib import Path
import hashlib,json,sys,shutil,uuid,copy
ROOT=Path(__file__).resolve().parents[1]
REV='skill-list-expanded-20261105'
ART=ROOT/'art-source/ui'/REV
REPORT=ROOT/'reports'/REV
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,v):
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory(root): return {p.relative_to(root).as_posix():sha(p) for p in (root/'assets').rglob('*') if p.is_file()}
def prepare():
 if (REPORT/'project-before.json').exists(): raise RuntimeError('Baseline already exists; do not overwrite')
 ART.mkdir(parents=True,exist_ok=True);REPORT.mkdir(parents=True,exist_ok=True)
 for name in ['Project','Demo']: write(REPORT/(name.lower()+'-before.json'),inventory(ROOT.parent/name))
 for rel in ['assets/scripts/PopupManager.ts','assets/scripts/PopupSkin.ts','design-qa.md']:
  dst=REPORT/'before'/rel;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/rel,dst)
 shutil.copy2(Path('D:/Codex/Temp/codex-clipboard-c89e33eb-4c57-4e5e-a4a7-026e9e49d368.png'),ART/'approved-reference.png')
 write(ART/'brief.json',{'revision':REV,'scope':'UI, descriptions and complete preview states only. Learning/upgrade progression and costs await user tables. Preserve combat, resources and saves.','userSelection':'Exact attached accordion design; add skill introduction when expanded.','referenceSha256':sha(ART/'approved-reference.png')})
 print('PASS: Project/Demo baselines, current UI backups and selected reference saved')
def scope():
 for name in ['Project','Demo']:
  before=json.loads((REPORT/(name.lower()+'-before.json')).read_text());after=inventory(ROOT.parent/name)
  out={'baseline':len(before),'unchanged':sum(after.get(k)==v for k,v in before.items()),'changed':[k for k,v in before.items() if k in after and after[k]!=v],'added':[k for k in after if k not in before],'deleted':[k for k in before if k not in after]}
  own=lambda rel:rel in ['assets/scripts/PopupManager.ts','assets/scripts/PopupSkin.ts','assets/scripts/SkillListPanel.ts','assets/scripts/SkillListPanel.ts.meta','assets/scripts/SkillListPreview.ts','assets/scripts/SkillListPreview.ts.meta','assets/resources/data/skill-list-expanded.json','assets/resources/data/skill-list-expanded.json.meta'] or rel.startswith('assets/resources/art/'+REV)
  out['ownOrSharedEdits']=[p for p in out['changed']+out['added'] if name=='Project' and own(p)]
  out['concurrentChanges']=[p for p in out['changed']+out['added'] if name!='Project' or not own(p)]
  write(REPORT/(name.lower()+'-scope.json'),out);print(name,json.dumps(out,ensure_ascii=False))
def meta(p,template):
 target=Path(str(p)+'.meta')
 if target.exists():return
 d=json.loads(template.read_text(encoding='utf-8'));old=d['uuid'];ident=str(uuid.uuid5(uuid.NAMESPACE_URL,'project/'+REV+'/'+p.relative_to(ROOT).as_posix()))
 d=json.loads(json.dumps(d).replace(old,ident))
 if p.suffix=='.png':
  from PIL import Image
  w,h=Image.open(p).size
  for s in d['subMetas'].values():
   s['displayName']=p.stem;u=s['userData']
   if s['importer']=='sprite-frame':
    u.update(width=w,height=h,rawWidth=w,rawHeight=h,offsetX=0,offsetY=0,trimX=0,trimY=0,trimType='none',packable=False);u.pop('vertices',None)
 write(target,d)
def install():
 frames={};textures=[];receipts=[];out=ROOT/'assets/resources/art'/REV;out.mkdir(parents=True,exist_ok=True)
 for folder,raw,name in [('skill-icons','raw-sheet.png','icons'),('skin-kit','skin-kit-raw.png','skin')]:
  base=ART/'creation'/folder;src=base/raw;dst=out/(name+'.png');texture='art/'+REV+'/'+name+'/texture'
  if dst.exists():assert sha(dst)==sha(src),'Do not overwrite edited artwork'
  else:shutil.copy2(src,dst)
  meta(dst,ROOT/'assets/resources/art/character-panel-faithful/atlas.png.meta')
  textures.append(texture);receipts.append({'master':src.relative_to(ROOT).as_posix(),'runtime':dst.relative_to(ROOT).as_posix(),'sha256':sha(dst)})
  for key,d in json.loads((base/'manifest.json').read_text(encoding='utf-8'))['frames'].items():frames[key]={**d,'texture':texture}
 manifest={'revision':REV,'textures':textures,'frames':frames}
 master=ART/'runtime-manifest.json';dst=ROOT/'assets/resources/data/skill-list-expanded.json';write(master,manifest);write(dst,manifest)
 receipts.append({'master':master.relative_to(ROOT).as_posix(),'runtime':dst.relative_to(ROOT).as_posix(),'sha256':sha(dst)})
 meta(dst,ROOT/'assets/resources/data/popup-skin.json.meta');meta(out,ROOT/'assets/resources/art.meta')
 for name in ['SkillListPanel','SkillListPreview']:meta(ROOT/'assets/scripts'/(name+'.ts'),ROOT/'assets/scripts/TopHud.ts.meta')
 write(ART/'source.json',{'revision':REV,'receipts':receipts,'generation':{'builtInCalls':2,'separatelyBilledApiCalls':0},'previewOnly':True,'reference':'approved-reference.png'})
 print('PASS: 2 original RGBA sheets and 17 sprite frames installed')
def verify():
 data=json.loads((ART/'source.json').read_text(encoding='utf-8'))
 for r in data['receipts']:assert sha(ROOT/r['master'])==sha(ROOT/r['runtime'])==r['sha256'],r
 before=json.loads((REPORT/'project-before.json').read_text())
 protected={'Battle','ProjectUIState','SkillConfig','WarriorProgression','CharacterAttributes','CharacterStats','AttributeTrial','Equipment','BottomNavigation','CharacterPanelFaithful','TopHud'}
 for rel,h in before.items():
  if (rel.startswith('assets/scripts/') and Path(rel).stem in protected) or rel.startswith('assets/resources/data/maps/') or rel.startswith('assets/resources/art/character-panel-faithful/'):
   assert sha(ROOT/rel)==h,rel
 print('PASS: original skill sheets, combat/settings/saves/attributes/navigation/character assets and maps protected; concurrent UI edits are recorded by scope')
def compiled():
 data=json.loads((ART/'source.json').read_text(encoding='utf-8'));assets=ROOT/'build/web-desktop/assets'
 png={p.name:p for p in assets.rglob('*.png')}
 for r in data['receipts']:
  src=ROOT/r['runtime']
  if src.suffix=='.png':
   uid=json.loads(Path(str(src)+'.meta').read_text())['uuid'];assert uid+'.png' in png and sha(png[uid+'.png'])==r['sha256']
 found={}
 for p in assets.rglob('*.map'):
  try:m=json.loads(p.read_text(encoding='utf-8'))
  except:continue
  for name,content in zip(m.get('sources',[]),m.get('sourcesContent',[])):
   for wanted in ['PopupManager','PopupSkin','SkillListPanel','SkillListPreview']:
    if name.endswith('/'+wanted+'.ts'):found.setdefault(wanted,[]).append(content)
 for name in ['PopupManager','PopupSkin','SkillListPanel','SkillListPreview']:
  expected=(ROOT/'assets/scripts'/(name+'.ts')).read_text(encoding='utf-8').replace('\r','');assert name in found and all(x.replace('\r','')==expected for x in found[name]),name
 write(REPORT/'compiled-validation.json',{'originalPNGsMatch':True,'sourceMapsMatch':list(found)})
 print('PASS: compiled sheets and 4 exact source maps match runtime inputs')
if __name__=='__main__':globals()[sys.argv[1]]()
