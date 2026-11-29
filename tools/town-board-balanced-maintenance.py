from pathlib import Path
import shutil
R=Path(__file__).resolve().parents[1];REV='town-noticeboard-balanced-large-20261113';PREV='town-noticeboard-dense-left-20261113';A=R/'art-source/maps'/REV
names=['town-noticeboard-dense.py','town-ranking-board.py','town-road-ponds.py','town-ground-calm.py','town-natural-approved.py','town-terrain-edges.py','town-editor-layout-install.py','town-original-animation.py','town-npc-six-frame-cap.py','town-building-axis-fix.py','town-original-animation-test.cjs','town-portal-center.py','town-bubble-icons.py','town-interactions.py','town-reference-interior.py','return-to-town.py','mengzhong-map.py']
for name in names:
 p=R/'tools'/name;b=A/'before-tools'/name;b.parent.mkdir(parents=True,exist_ok=True)
 if not b.exists():shutil.copyfile(p,b)
 s=p.read_text(encoding='utf-8-sig')
 if name=='town-noticeboard-dense.py':
  for fn in ['verify','compiled']:
   if "town-board-balanced.py'),'"+fn+"'" not in s:s=s.replace('def '+fn+'():\n','def '+fn+'():\n'+" if read(ROOT/ACTIVE).get('revision')=='"+REV+"':\n  import subprocess\n  subprocess.run([sys.executable,str(ROOT/'tools/town-board-balanced.py'),'"+fn+"'],check=True);return\n")
 elif name=='town-original-animation-test.cjs':
  s=s.replace("'"+PREV+"'].includes","'"+PREV+"','"+REV+"'].includes")
  if "m.revision==='"+REV+"'?" not in s:s=s.replace("m.revision==='"+PREV+"'?", "m.revision==='"+REV+"'?'../../outputs/"+REV+"/map.json':m.revision==='"+PREV+"'?")
 else:s=s.replace("=='"+PREV+"':"," in ('"+PREV+"','"+REV+"'):").replace("'"+PREV+"')","'"+PREV+"','"+REV+"')")
 p.write_text(s,encoding='utf8')
base=A/'before-tools/base-town-compiler.py'
if not base.exists():shutil.copyfile(R/'art-source/maps'/PREV/'before-tools/town-ranking-board.py',base)
for old,new in [('town-dense-board-nav.cjs','town-board-balanced-nav.cjs'),('town-dense-board-browser.cjs','town-board-balanced-browser.cjs'),('town-dense-board-portal.cjs','town-board-balanced-portal.cjs'),('town-dense-board-live.cjs','town-board-balanced-live.cjs'),('town-dense-board-preview.py','town-board-balanced-preview.py')]:
 s=(R/'tools'/old).read_text(encoding='utf8').replace(PREV,REV).replace('http://127.0.0.1:9541/','http://127.0.0.1:9542/');(R/'tools'/new).write_text(s,encoding='utf8')
print('Medium-ink enlarged board registered with existing guards')
