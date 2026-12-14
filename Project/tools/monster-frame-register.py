"""Refresh immutable receipts after an authorized frame-resource revision."""
from pathlib import Path
import importlib.util,shutil
R=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('batch',R/'tools/monster-frame-batch.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);m.guard();j=m.read(m.ACTIVE)
for mid,entry in j['monsters'].items():entry.update(m.snapshot(mid))
j['dataReceipts']=[]
for rel in ['assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json']:
    f=R/rel;h=m.sha(f);master=R/'art-source/monsters/frame-runtime-masters'/h/f.name
    if not master.exists():master.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(f,master)
    m.check(m.sha(master)==h,'Immutable data master differs');j['dataReceipts'].append({'runtime':rel,'master':str(master.relative_to(R)).replace('\\','/'),'sha256':h})
m.save(m.ACTIVE,j);m.guard();print('Registered immutable frame and metadata receipts for',len(j['monsters']),'monsters')
