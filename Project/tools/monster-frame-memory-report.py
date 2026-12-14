"""Compute baseline/current monster texture decode budgets, not measured peak RAM."""
from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parents[1];P=R/'reports/monster-frame-migration-20261110'
read=lambda p:json.loads(p.read_text(encoding='utf-8'))
def pages(skeleton):
    base=R/'assets/resources'/skeleton;out=[]
    for line in Path(str(base)+'Pixels.atlas').read_text(encoding='utf-8').splitlines():
        if not line.strip().endswith('.png'):continue
        f=base.parent/line.strip()
        with Image.open(f) as im:w,h=im.size
        out.append({'path':str(f.relative_to(R)),'width':w,'height':h,'rgbaMiB':w*h*4/1048576,'potConservativeMiB':(1<<(w-1).bit_length())*(1<<(h-1).bit_length())*4/1048576})
    return out
baseline=read(P/'batch-baseline.json')['monsters'];current={m['id']:m for m in read(R/'assets/resources/data/monster-catalog.json')['monsters']}
frozen={m['id']:m['baseline'] for m in read(P/'texture-memory-interim.json')['rows']}
rows=[{'id':m['id'],'baseline':frozen[m['id']],'current':pages(current[m['id']]['skeleton'])} for m in baseline]
report={'rows':rows,'baselineRgbaMiB':sum(t['rgbaMiB'] for x in rows for t in x['baseline']),'currentRgbaMiB':sum(t['rgbaMiB'] for x in rows for t in x['current']),'baselinePotMiB':sum(t['potConservativeMiB'] for x in rows for t in x['baseline']),'currentPotMiB':sum(t['potConservativeMiB'] for x in rows for t in x['current']),'note':'RGBA8 level0 decoded footprint. Excludes duplicate CPU copies, mipmaps, render targets and nonmonster resources. POT is hypothetical conservative allocation, not measured GPU allocation. No phone peak-memory or sustained-play certification.'}
(P/'texture-memory-final.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8');print(json.dumps({k:v for k,v in report.items() if k!='rows'},indent=2))
