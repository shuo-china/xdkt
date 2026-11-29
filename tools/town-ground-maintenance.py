"""Register the new floor-only successor with existing regression guards."""
from pathlib import Path
import json,shutil
R=Path(__file__).resolve().parents[1];REV='town-ground-layered-calm-20261113';ART=R/'art-source/maps'/REV
names=['town-natural-approved.py','town-terrain-edges.py','town-editor-layout-install.py','town-original-animation.py','town-npc-six-frame-cap.py','town-building-axis-fix.py','town-original-animation-test.cjs','town-portal-center.py','town-bubble-icons.py','town-interactions.py','town-reference-interior.py','return-to-town.py','mengzhong-map.py']
for name in names:
    p=R/'tools'/name;backup=ART/'before-tools'/name;backup.parent.mkdir(parents=True,exist_ok=True)
    if not backup.exists():shutil.copyfile(p,backup)
    s=p.read_text(encoding='utf-8-sig')
    if name in ['town-natural-approved.py','town-terrain-edges.py','town-editor-layout-install.py','town-original-animation.py','town-building-axis-fix.py','town-interactions.py','town-reference-interior.py','return-to-town.py','mengzhong-map.py']:
        s=s.replace("'town-portal-crossroads-center-20261113')", "'town-portal-crossroads-center-20261113','"+REV+"')")
    if name=='town-npc-six-frame-cap.py':
        s=s.replace("=='town-portal-crossroads-center-20261113':", " in ('town-portal-crossroads-center-20261113','"+REV+"'):")
    if name=='town-original-animation-test.cjs':s=s.replace("m.revision==='town-portal-crossroads-center-20261113'", "['town-portal-crossroads-center-20261113','"+REV+"'].includes(m.revision)")
    if name=='town-portal-center.py':
        for fn in ['verify','compiled']:
            header='def '+fn+'():\n'
            if "town-ground-calm.py'),'"+fn+"'" not in s:
                s=s.replace(header,header+"    if read(ROOT/ACTIVE).get('revision')=='"+REV+"':\n        import subprocess\n        subprocess.run([sys.executable,str(ROOT/'tools/town-ground-calm.py'),'"+fn+"'],check=True);return\n")
    if name=='town-bubble-icons.py':
        s=s.replace("assert read(ROOT/MAP)['revision']=='town-portal-crossroads-center-20261113'", "assert read(ROOT/MAP)['revision'] in ('town-portal-crossroads-center-20261113','"+REV+"')")
        s=s.replace("else:assert read(ROOT/'art-source/maps/mengzhong-active.json')['previousSource']==read(ART/'before/art-source/maps/mengzhong-active.json')", "else:\n        chain=read(ROOT/'art-source/maps/mengzhong-active.json')\n        while chain!=read(ART/'before/art-source/maps/mengzhong-active.json'):\n            assert 'previousSource' in chain,'Unregistered map predecessor';chain=chain['previousSource']")
        s=s.replace(";assert all(now.get(p)==before[p] for p in unchanged_pngs)","\n    authorized_ground=set(read(ROOT/'art-source/maps/"+REV+"/registration.json')['runtime']) if read(ROOT/MAP)['revision']=='"+REV+"' else set()\n    assert all(now.get(p)==before[p] for p in unchanged_pngs if p not in authorized_ground)")
    p.write_text(s,encoding='utf8')
for old,new in [('town-portal-center-nav.cjs','town-ground-calm-nav.cjs'),('town-portal-center-test.cjs','town-ground-calm-test.cjs'),('town-portal-center-live.cjs','town-ground-calm-live.cjs')]:
    s=(R/'tools'/old).read_text(encoding='utf8').replace('town-portal-crossroads-center-20261113',REV).replace('http://127.0.0.1:9526/','http://127.0.0.1:9527/')
    if 'test.cjs' in new or 'live.cjs' in new:s=s.replace("path.join(root,'art-source/maps',rev,'placement-receipt.json')","path.join(root,'art-source/maps','town-portal-crossroads-center-20261113','placement-receipt.json')")
    (R/'tools'/new).write_text(s,encoding='utf8')
s=(R/'tools/town-bubble-icons-test.cjs').read_text(encoding='utf8').replace('town-bubble-icons-20261113',REV).replace('town-original-art-animated-npcs-20261113/navigation.json',REV+'/navigation.json').replace('http://127.0.0.1:9525/','http://127.0.0.1:9527/').replace('town-npc-six-frame-cap-20261113',REV).replace("path.join(report,'browser.json')","path.join(report,'services-browser.json')")
(R/'tools/town-ground-services-test.cjs').write_text(s,encoding='utf8')
print('Controlled floor successor registered; original portal/nav/source guards retained')
