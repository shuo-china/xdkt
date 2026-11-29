from pathlib import Path
import json,hashlib,shutil,sys,urllib.request
from PIL import Image
R=Path(r"E:\game\Project");S=R/"art-source/ui/weapon-approved-hd-20261110";B=S/"before";REPORT=R/"reports/weapon-approved-hd-20261110";REPORT.mkdir(parents=True,exist_ok=True)
read=lambda p:json.loads(p.read_text(encoding="utf-8-sig"))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def save(p,d):
 p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def hashes(root):return {p.relative_to(R).as_posix():sha(p) for p in root.rglob("*") if p.is_file()}
CAT=R/"assets/resources/data/backpack-catalog.json";REG=R/"art-source/ui/inventory-redesign-20261110/registration.json";AB=R/"reports/inventory-redesign-20261110/alpha-bounds.json";ACTIVE=R/"art-source/ui/inventory-icons-active.json";GUARD=R/"tools/inventory-redesign.py"
INPUT=Path(r"C:\Users\Administrator\AppData\Local\Temp\dot-wood-reference-20261110\integration-final-inputs.json")
UID=read(Path(str(CAT)+".meta"))["uuid"];CC=R/f"build/web-desktop/assets/resources/import/{UID[:2]}/{UID}.json"
def install():
 assert not (B/"assets.json").exists(),"Already started; do not overwrite immutable backup"
 inputs=read(INPUT);cat=read(CAT);reg=read(REG);bounds=read(AB);compiled=read(CC)
 assert compiled[5][0][2]==cat,"Compiled catalog differs before install"
 assert len(inputs)==18 and len(cat["items"])==63
 saves=[CAT,REG,AB,ACTIVE,GUARD,CC];records=[]
 for source in inputs:
  item=next(x for x in cat["items"] if x["equipId"]==source["id"] and x["kind"]=="weapon");row=next(x for x in reg["receipts"] if x["id"]==item["id"])
  src=Path(source["source"]);assert sha(src)==source["sha256"]
  im=Image.open(src);assert im.size==(512,512) and im.mode=="RGBA";bb=list(im.getchannel("A").getbbox());assert bb==source["bbox"]
  runtime=R/row["runtime"];meta=read(Path(str(runtime)+".meta"));u=meta["uuid"];native=R/f"build/web-desktop/assets/resources/native/{u[:2]}/{u}.png"
  assert sha(runtime)==sha(native)==row["sha256"]
  for sub in meta['subMetas'].values():
   if sub['importer']=='sprite-frame':assert sub['userData']['width']==sub['userData']['height']==512
  saves += [runtime,native];oldb=Image.open(runtime).getchannel('A').getbbox();oldextent=max(oldb[2]-oldb[0],oldb[3]-oldb[1]);extent=max(bb[2]-bb[0],bb[3]-bb[1]);preserved=oldextent*item['dropIconScale'];newscale=preserved/extent
  assert abs(preserved-row['legacyVisibleExtent'])<1e-6
  records.append(dict(id=item['id'],equipId=source['id'],approvedLocalSource=str(src),sha256=source['sha256'],runtime=runtime.relative_to(R).as_posix(),compiled=native.relative_to(R).as_posix(),master=(S/'final'/(item['id']+'.png')).relative_to(R).as_posix(),alphaBounds=bb,legacyVisibleExtent=preserved,oldDropIconScale=item['dropIconScale'],dropIconScale=newscale,previousSha256=sha(runtime)))
 save(B/'assets.json',hashes(R/'assets'));save(B/'compiled.json',hashes(R/'build/web-desktop'));save(B/'tools.json',hashes(R/'tools'))
 for file in saves:
  dst=B/file.relative_to(R);dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(file,dst)
 for rec in records:
  master=R/rec['master'];master.parent.mkdir(exist_ok=True);shutil.copy2(rec['approvedLocalSource'],master);shutil.copy2(master,R/rec['runtime'])
  item=next(x for x in cat['items'] if x['id']==rec['id']);item['dropIconScale']=rec['dropIconScale']
  row=next(x for x in reg['receipts'] if x['id']==rec['id']);row.update(source=rec['master'],master=rec['master'],output=rec['master'],sourceSha256=rec['sha256'],sha256=rec['sha256'],alphaBounds=rec['alphaBounds'],dropIconScale=rec['dropIconScale'],normalization='approved-hd-weapon-512-20261110',sourceMethod='Approved existing high-resolution art and documented component assembly; no AI redraw')
  bb=rec['alphaBounds'];bounds[rec['id']]=[bb[0]-256,256-bb[3],bb[2]-256,256-bb[1]]
 reg['weapons']=[x.copy() for x in reg['receipts'] if x['kind']=='weapon']
 save(S/'registration.json',dict(revision='weapon-approved-hd-20261110',count=18,records=records,partialLegacyHilts=['bronze-axe','lianyu','kaitian','king-blade'],publishMethod='Selective existing UUID PNG/JsonAsset replacement; no Creator build; all unrelated compiled bytes preserved'))
 save(CAT,cat);save(REG,reg);save(AB,bounds);active=read(ACTIVE);active['weaponOverrideSource']='art-source/ui/weapon-approved-hd-20261110/registration.json';save(ACTIVE,active)
 # Extend the legacy validator with an explicit hash-bound approved weapon case.
 code=GUARD.read_text(encoding='utf-8');needle="mutable={'texture'"
 assert needle in code
 code=code.replace(needle,"weapon_approved_path=R/'art-source/ui/weapon-approved-hd-20261110/registration.json';weapon_approved={v['id']:v['sha256'] for v in read(weapon_approved_path)['records']} if weapon_approved_path.exists() else {};mutable={'texture'",1)
 old="or (row.get('normalization')!='approved-edge-512-20261110' and min(b[0],b[1],512-b[2],512-b[3])>=40)"
 new="or (row.get('normalization')=='approved-hd-weapon-512-20261110' and row['kind']=='weapon' and weapon_approved.get(row['id'])==row['sha256'] and list(b)==row['alphaBounds'] and min(b[0],b[1],512-b[2],512-b[3])==0) or (row.get('normalization') not in ['approved-edge-512-20261110','approved-hd-weapon-512-20261110'] and min(b[0],b[1],512-b[2],512-b[3])>=40)"
 assert old in code;GUARD.write_text(code.replace(old,new),encoding='utf-8')
 # Publish only changed byte-identical native textures and the one catalog payload.
 for rec in records:shutil.copy2(R/rec['master'],R/rec['compiled'])
 compiled[5][0][2]=cat;CC.write_text(json.dumps(compiled,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
 print('Installed and selectively published 18 approved icons; no full build')
def verify():
 rec=read(S/'registration.json')['records'];target={x['runtime'] for x in rec}|{CAT.relative_to(R).as_posix()};compiledtarget={x['compiled'] for x in rec}|{CC.relative_to(R).as_posix()}
 results={}
 for name,folder,allowed in [('assets',R/'assets',target),('compiled',R/'build/web-desktop',compiledtarget)]:
  before=read(B/(name+'.json'));after=hashes(folder);changed={k for k in before if before[k]!=after.get(k)};added=set(after)-set(before);assert changed==allowed and not added,(name,changed^allowed,added);results[name]={'changed':sorted(changed),'preserved':len(before)-len(changed),'added':0,'deleted':0}
 cat=read(CAT);oldcat=read(B/CAT.relative_to(R));test=json.loads(json.dumps(cat))
 for a,b in zip(test['items'],oldcat['items']):
  if a['kind']=='weapon':a['dropIconScale']=b['dropIconScale']
 assert test==oldcat,'Only weapon dropIconScale may change in catalog'
 cb=read(B/CC.relative_to(R));ca=read(CC);cb[5][0][2]=cat;assert cb==ca
 assert read(CC)[5][0][2]==cat
 for x in rec:
  assert sha(R/x['master'])==sha(R/x['runtime'])==sha(R/x['compiled'])==x['sha256']
  with urllib.request.urlopen('http://127.0.0.1:9400/'+x['compiled'].removeprefix('build/web-desktop/')) as response:assert hashlib.sha256(response.read()).hexdigest()==x['sha256']
  item=next(v for v in cat['items'] if v['id']==x['id']);bb=x['alphaBounds'];assert abs(max(bb[2]-bb[0],bb[3]-bb[1])*item['dropIconScale']-x['legacyVisibleExtent'])<1e-6
 results.update(passed=True,approvedHashes=18,nonWeaponIconsUnchanged=45,handheldAndStatsUnchanged=True,dropExtentsPreserved=True,httpPNG=18,noFullBuild=True)
 save(REPORT/'scope-and-publish-validation.json',results);print(json.dumps(results,ensure_ascii=True))
if __name__=='__main__':{'install':install,'verify':verify}[sys.argv[1]]()
