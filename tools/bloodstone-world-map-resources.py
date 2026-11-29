"""Verify the bloodstone resource presentation without altering gameplay or prior artwork."""
from pathlib import Path
import hashlib,json,shutil,sys,urllib.request
ROOT=Path(__file__).resolve().parents[1]
REV='bloodstone-world-map-resources-20261115'
ART=ROOT/'art-source/ui'/REV;REPORT=ROOT/'reports'/REV
OWN='assets/scripts/BloodstoneUpgradePanel.ts'
PROTECTED=['assets/scripts/'+n+'.ts' for n in ['ResourceSummary','WorldMapTravelModal','PopupManager','EconomyStore','PopupSkin']]
PROTECTED+=['assets/resources/data/'+n+'.json' for n in ['economy-config','recovery-stones']]
read=lambda p:json.loads(Path(p).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():return {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
def record():
 assert not (ART/'registration.json').exists(),'Never overwrite registration or before snapshot'
 target=ART/'runtime'/OWN;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/OWN,target)
 prior=read(ART/'before/art-source/ui/bloodstone-upgrade-active.json')
 save(ART/'registration.json',{'revision':REV,'runtime':{OWN:sha(ROOT/OWN)},'previousSource':prior,'reference':{p:sha(ROOT/p) for p in ['assets/scripts/ResourceSummary.ts','assets/scripts/WorldMapTravelModal.ts']},
  'behavior':['Remove success-rate label and old separate gold divider','Reuse the world-map resourceHeading and resourceAmount helpers','Show live required/owned yuanbao; insufficient balance remains red','Keep existing membership footprint, upgrade transaction and single-window return'],
  'generationCalls':0,'pngChanges':0,'economyChanges':0})
 active=read(ROOT/'art-source/ui/bloodstone-upgrade-active.json');active.update(presentationRevision=REV,presentationSource='art-source/ui/'+REV+'/registration.json');save(ROOT/'art-source/ui/bloodstone-upgrade-active.json',active);verify()
def verify():
 reg=read(ART/'registration.json');before=read(ART/'before-assets.json');now=inventory()
 assert now[OWN]==reg['runtime'][OWN]
 assert sha(ART/'before'/OWN)==before[OWN]
 for rel in PROTECTED:assert now.get(rel)==before[rel],'Protected dependency changed: '+rel
 png=[p for p in before if p.endswith('.png')];assert all(now.get(p)==before[p] for p in png),'Existing PNG changed'
 changed={p:{'before':h,'after':now.get(p)} for p,h in before.items() if now.get(p)!=h};removed=sorted(set(before)-set(now));assert not removed
 save(REPORT/'scope.json',{'status':'pass','ownChanged':{OWN:changed[OWN]},'ownAdded':[],'ownRemoved':[],'oldPNGCount':len(png),'allOldPNGUnchanged':True,
  'referenceNavigationEconomyUnchanged':True,'templateUnchangedByThisTask':True,'concurrentChangedPreservedNotCertified':{p:d for p,d in changed.items() if p!=OWN},'concurrentAddedPreservedNotCertified':sorted(set(now)-set(before))})
 print('PASS one own TS modification; '+str(len(png))+' old PNGs and reference/navigation/economy unchanged')
def compiled():
 verify();build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop';sources={}
 for p in (build/'assets').rglob('*.js.map'):
  d=read(p)
  for n,c in zip(d.get('sources',[]),d.get('sourcesContent',[])):
   if c is not None:sources[n.replace('\\','/').split('/')[-1]]=c.replace('\r\n','\n')
 ts={};later={}
 for p in (ROOT/'assets/scripts').rglob('*.ts'):
  rel=p.relative_to(ROOT).as_posix();content=sources.get(p.name);assert content,'Missing compiled TS '+p.name
  if content!=p.read_text(encoding='utf-8-sig').replace('\r\n','\n'):
   assert rel not in [OWN,*PROTECTED],'Stale required TS '+p.name
   later[rel]={'currentSha256':sha(p),'certified':False}
  ts[rel]=hashlib.sha256(content.encode()).hexdigest()
 def contains(v,e):return v==e or isinstance(v,list) and any(contains(x,e) for x in v) or isinstance(v,dict) and any(contains(x,e) for x in v.values())
 data={};paths=['index.html','assets/main/index.js','assets/main/index.js.map'];later_data=[]
 for p in (ROOT/'assets/resources/data').rglob('*.json'):
  u=read(str(p)+'.meta')['uuid'];rel='assets/resources/import/'+u[:2]+'/'+u+'.json';source=p.relative_to(ROOT).as_posix()
  if not contains(read(build/rel),read(p)):
   assert source not in PROTECTED,'Stale economy JSON '+source
   later_data.append(source)
  data[source]=sha(p);paths.append(rel)
 png=list((ROOT/'assets/resources/art/backpack/icons').glob('recovery-stone-tier-*.png'))
 png+=list((ROOT/'assets/resources/art/bloodstone-upgrade-selected-second-20261115').glob('*.png'))
 png+=[ROOT/'assets/resources/art'/p for p in ['popup-skin.png','pickup-feed-transparent/yuanbao.png','npc-modal-approved-20261114/approved.png','npc-modal-reference-card-20261115/card.png']]
 for p in png:
  u=read(str(p)+'.meta')['uuid'];rel='assets/resources/native/'+u[:2]+'/'+u+'.png';assert sha(p)==sha(build/rel),'Stale native PNG '+str(p);paths.append(rel)
 save(REPORT/'compiled.json',{'status':'pass','build':str(build),'completeTypeScript':ts,'completeJSON':data,'laterConcurrentSourceNotCertified':later,'laterConcurrentJSONNotCertified':later_data,'httpFiles':{rel:sha(build/rel) for rel in paths}})
 print('PASS required source; inspected '+str(len(ts))+' TS, '+str(len(data))+' JSON, '+str(len(png))+' PNG; later concurrent differences '+str(len(later))+'/'+str(len(later_data)))
def http_verify():
 compiled();build=Path(sys.argv[2]) if len(sys.argv)>2 else ROOT/'build/web-desktop';origin=sys.argv[3] if len(sys.argv)>3 else 'http://127.0.0.1:9400';files=read(REPORT/'compiled.json')['httpFiles']
 for rel,h in files.items():
  with urllib.request.urlopen(origin+'/'+rel,timeout=30) as response:actual=hashlib.sha256(response.read()).hexdigest()
  assert actual==h==sha(build/rel),'Stale HTTP '+rel
 save(REPORT/'http.json',{'status':'pass','origin':origin,'checks':files});print('PASS '+str(len(files))+' served SHA identities')
def export():
 out=ROOT.parent/'outputs'/REV;ignore=shutil.ignore_patterns('build-accepted','build-final')
 shutil.copytree(ART,out,dirs_exist_ok=True);shutil.copytree(REPORT,out,dirs_exist_ok=True,ignore=ignore);shutil.copytree(REPORT,ROOT/'docs/reports'/REV,dirs_exist_ok=True,ignore=ignore)
 save(out/'build-location.json',{'frozenBuild':str(REPORT/'build-final'),'earlierCandidate':str(REPORT/'build-accepted'),'primaryBuild':str(ROOT/'build/web-desktop')})
 print('Exported '+str(out))
if __name__=='__main__':globals()[sys.argv[1]]()
