"""Allow only registered road/water successor through existing town guards."""
from pathlib import Path
import shutil
R=Path(__file__).resolve().parents[1];REV='town-road-soft-ponds-20261113';PREV='town-ground-layered-calm-20261113';A=R/'art-source/maps'/REV
names=['town-ground-calm.py','town-natural-approved.py','town-terrain-edges.py','town-editor-layout-install.py','town-original-animation.py','town-npc-six-frame-cap.py','town-building-axis-fix.py','town-original-animation-test.cjs','town-portal-center.py','town-bubble-icons.py','town-interactions.py','town-reference-interior.py','return-to-town.py','mengzhong-map.py']
for name in names:
    p=R/'tools'/name;b=A/'before-tools'/name;b.parent.mkdir(parents=True,exist_ok=True)
    if not b.exists():shutil.copyfile(p,b)
    s=p.read_text(encoding='utf-8-sig')
    if name=='town-ground-calm.py':
        for fn in ['verify','compiled']:
            line='def '+fn+'():\n'
            if "town-road-ponds.py'),'"+fn+"'" not in s:s=s.replace(line,line+"    if read(ROOT/ACTIVE).get('revision')=='"+REV+"':\n        import subprocess\n        subprocess.run([sys.executable,str(ROOT/'tools/town-road-ponds.py'),'"+fn+"'],check=True);return\n")
    elif name=='town-original-animation-test.cjs':
        s=s.replace("'"+PREV+"'].includes", "'"+PREV+"','"+REV+"'].includes")
        s=s.replace("'../../outputs/town-portal-crossroads-center-20261113/map.json'", "m.revision==='"+REV+"'?'../../outputs/"+REV+"/map.json':'../../outputs/town-portal-crossroads-center-20261113/map.json'") if "m.revision==='"+REV+"'?" not in s else s
    elif name=='town-portal-center.py':
        s=s.replace("=='"+PREV+"':", " in ('"+PREV+"','"+REV+"'):")
    else:s=s.replace("'"+PREV+"')","'"+PREV+"','"+REV+"')")
    if name=='town-bubble-icons.py':
        old="authorized_ground=set(read(ROOT/'art-source/maps/"+PREV+"/registration.json')['runtime']) if read(ROOT/MAP)['revision']=='"+PREV+"' else set()"
        new="authorized_ground=set(read(ROOT/'art-source/maps/"+PREV+"/registration.json')['runtime']) if read(ROOT/MAP)['revision'] in ('"+PREV+"','"+REV+"') else set()\n    if read(ROOT/MAP)['revision']=='"+REV+"':authorized_ground.update(read(ROOT/'art-source/maps/"+REV+"/registration.json')['runtime'])"
        s=s.replace(old,new)
    p.write_text(s,encoding='utf8')
for old,new in [('town-ground-calm-nav.cjs','town-road-ponds-nav.cjs'),('town-ground-calm-test.cjs','town-road-ponds-test.cjs'),('town-ground-calm-live.cjs','town-road-ponds-live.cjs'),('town-ground-services-test.cjs','town-road-ponds-services.cjs'),('town-ground-visual-test.cjs','town-road-ponds-visual.cjs'),('town-ground-preview.py','town-road-ponds-preview.py')]:
    s=(R/'tools'/old).read_text(encoding='utf8').replace(PREV,REV).replace('http://127.0.0.1:9527/','http://127.0.0.1:9528/')
    if new=='town-road-ponds-nav.cjs':s=s.replace("route('pond',4490,3625);","route('pond',4490,3625);for(const[n,x,y]of[['north',3072,4210],['east',3440,4380],['west',2700,4380],['south',3072,4550]])route('south-pond-'+n,x,y);")
    if new=='town-road-ponds-visual.cjs':s=s.replace("['smith',3195,2800]","['smith',3195,2800],['south-pond',3072,4380]");s=s.replace("closeups:['grove','pond','tailor','smith']","closeups:['grove','pond','tailor','smith','south-pond']")
    (R/'tools'/new).write_text(s,encoding='utf8')
print('Historical guards, native route tests and review tools now accept only the registered road/water successor')
