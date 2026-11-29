"""Change only raster move key times to one complete cycle per second."""
from pathlib import Path
import importlib.util,json,hashlib,copy,sys,shutil
R=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('batch',R/'tools/monster-frame-batch.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.guard();ids=sys.argv[1:] or [x['id'] for x in m.catalog()['monsters'] if x.get('skeleton')];rows=[]
for mid in ids:
    path=R/'assets/resources'/m.resource(mid);f=Path(str(path)+'Pixels.json')
    if not f.exists():rows.append({'id':mid,'pending':'Legacy binary skeleton; await raster replacement'});continue
    sk=m.read(f);keys=sk.get('animations',{}).get('move',{}).get('slots',{}).get('frame',{}).get('attachment')
    if not keys:rows.append({'id':mid,'pending':'Not a whole-raster move clip'});continue
    before=m.P/'move-cadence-before'/mid;receipt=m.P/'move-cadence'/f'{mid}.json'
    if receipt.exists() and all(abs(k['time']-i/(len(keys)-1))<1e-6 for i,k in enumerate(keys)):
        rows.append({'id':mid,'alreadyOneSecond':True});continue
    m.check(not before.exists(),'Prior cadence correction differs; reconcile '+mid);before.mkdir(parents=True);shutil.copy2(f,before/f.name);original=copy.deepcopy(sk);old_keys=copy.deepcopy(keys);n=len(keys)-1
    for i,k in enumerate(keys):k['time']=round(i/n,6)
    a=copy.deepcopy(original);b=copy.deepcopy(sk);a['animations'].pop('move');b['animations'].pop('move');m.check(a==b,'Nonmove data changed')
    for old,new in zip(old_keys,keys):m.check({k:v for k,v in old.items() if k!='time'}=={k:v for k,v in new.items() if k!='time'},'Frame sequence changed')
    m.save(f,sk);report={'id':mid,'beforeKeys':old_keys,'afterKeys':keys,'beforeSeconds':old_keys[-1]['time'],'afterSeconds':1,'frameCount':n,'nonMoveDataUnchanged':True,'frameNamesAndOrderUnchanged':True,'physicalSpeedAndCombatCodeUnchanged':True,'limitations':'Equal cycle timing is not gait-quality approval; real support/left-right phase and seam review remain required'};m.save(receipt,report)
    s=m.stage(mid)
    if s.exists():
        m.save(s/f.name,sk);m.save(s/'move-cadence.json',report)
        if (s/'timing-alignment.json').exists():j=m.read(s/'timing-alignment.json');j['skeletonSha256']=m.sha(f);j['moveCadenceRevision']=str(receipt);m.save(s/'timing-alignment.json',j)
    active=m.read(m.ACTIVE);active['monsters'][mid]=dict(m.snapshot(mid),stage=str(s) if s.exists() else None,moveCadence=str(receipt));m.save(m.ACTIVE,active);rows.append({'id':mid,'before':old_keys[-1]['time'],'after':1,'frames':n})
m.guard();m.save(m.P/'move-cadence-summary.json',rows);print(json.dumps(rows,ensure_ascii=False,indent=2))
