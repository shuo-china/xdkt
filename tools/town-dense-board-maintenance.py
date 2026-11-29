from pathlib import Path
import shutil
R=Path(__file__).resolve().parents[1];REV='town-noticeboard-dense-left-20261113';PREV='town-ranking-board-20261113';A=R/'art-source/maps'/REV
names=['town-ranking-board.py','town-road-ponds.py','town-ground-calm.py','town-natural-approved.py','town-terrain-edges.py','town-editor-layout-install.py','town-original-animation.py','town-npc-six-frame-cap.py','town-building-axis-fix.py','town-original-animation-test.cjs','town-portal-center.py','town-bubble-icons.py','town-interactions.py','town-reference-interior.py','return-to-town.py','mengzhong-map.py']
for name in names:
 p=R/'tools'/name;b=A/'before-tools'/name;b.parent.mkdir(parents=True,exist_ok=True)
 if not b.exists():shutil.copyfile(p,b)
 s=p.read_text(encoding='utf-8-sig')
 if name=='town-ranking-board.py':
  for fn in ['verify','compiled']:
   if "town-noticeboard-dense.py'),'"+fn+"'" not in s:s=s.replace('def '+fn+'():\n','def '+fn+'():\n'+"    if read(ROOT/ACTIVE).get('revision')=='"+REV+"':\n        import subprocess\n        subprocess.run([sys.executable,str(ROOT/'tools/town-noticeboard-dense.py'),'"+fn+"'],check=True);return\n")
 elif name=='town-original-animation-test.cjs':
  s=s.replace("'"+PREV+"'].includes","'"+PREV+"','"+REV+"'].includes")
  if "m.revision==='"+REV+"'?" not in s:s=s.replace("m.revision==='"+PREV+"'?", "m.revision==='"+REV+"'?'../../outputs/"+REV+"/map.json':m.revision==='"+PREV+"'?")
 else:
  s=s.replace("=='"+PREV+"':"," in ('"+PREV+"','"+REV+"'):").replace("'"+PREV+"')","'"+PREV+"','"+REV+"')")
 p.write_text(s,encoding='utf8')
for old,new in [('town-noticeboard-nav.cjs','town-dense-board-nav.cjs'),('town-noticeboard-browser.cjs','town-dense-board-browser.cjs'),('town-noticeboard-portal.cjs','town-dense-board-portal.cjs'),('town-noticeboard-live.cjs','town-dense-board-live.cjs'),('town-noticeboard-preview.py','town-dense-board-preview.py')]:
 s=(R/'tools'/old).read_text(encoding='utf8').replace(PREV,REV).replace('http://127.0.0.1:9529/','http://127.0.0.1:9541/')
 if new=='town-dense-board-nav.cjs':s=s.replace("route('noticeboard-front',3385,3800);route('noticeboard-back',3300,3640);","route('noticeboard-front',2925,3800);route('noticeboard-back',2820,3640);route('noticeboard-old-spot',3300,3800);")
 if new=='town-dense-board-browser.cjs':s=s.replace('g.battle.hero.x=5.25','g.battle.hero.x=-2.75').replace('-(3301.5-3072)*s','-(2842.5-3072)*s')
 (R/'tools'/new).write_text(s,encoding='utf8')
print('Dense board successor routed through current source guards')
