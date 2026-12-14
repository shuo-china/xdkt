from pathlib import Path
import shutil
R=Path(__file__).resolve().parents[1];REV='town-ranking-board-20261113';PREV='town-road-soft-ponds-20261113';A=R/'art-source/maps'/REV
names=['town-road-ponds.py','town-ground-calm.py','town-natural-approved.py','town-terrain-edges.py','town-editor-layout-install.py','town-original-animation.py','town-npc-six-frame-cap.py','town-building-axis-fix.py','town-original-animation-test.cjs','town-portal-center.py','town-bubble-icons.py','town-interactions.py','town-reference-interior.py','return-to-town.py','mengzhong-map.py']
for name in names:
 p=R/'tools'/name;b=A/'before-tools'/name;b.parent.mkdir(parents=True,exist_ok=True)
 if not b.exists():shutil.copyfile(p,b)
 s=p.read_text(encoding='utf-8-sig')
 if name=='town-road-ponds.py':
  for fn in ['verify','compiled']:
   if "town-ranking-board.py'),'"+fn+"'" not in s:s=s.replace('def '+fn+'():\n','def '+fn+'():\n'+"    if read(ROOT/ACTIVE).get('revision')=='"+REV+"':\n        import subprocess\n        subprocess.run([sys.executable,str(ROOT/'tools/town-ranking-board.py'),'"+fn+"'],check=True);return\n")
 elif name=='town-original-animation-test.cjs':
  s=s.replace("'"+PREV+"'].includes","'"+PREV+"','"+REV+"'].includes")
  if "m.revision==='"+REV+"'?" not in s:s=s.replace("m.revision==='"+PREV+"'?", "m.revision==='"+REV+"'?'../../outputs/"+REV+"/map.json':m.revision==='"+PREV+"'?")
  s=s.replace("m.scene.props.filter(p=>p.editorId!=='portal')","m.scene.props.filter(p=>p.editorId!=='portal'&&p.editorId!=='noticeboard')")
 else:
  s=s.replace("=='"+PREV+"':"," in ('"+PREV+"','"+REV+"'):")
  s=s.replace("'"+PREV+"')","'"+PREV+"','"+REV+"')")
 p.write_text(s,encoding='utf8')
for old,new in [('town-road-ponds-nav.cjs','town-noticeboard-nav.cjs'),('town-road-ponds-test.cjs','town-noticeboard-portal.cjs'),('town-road-ponds-live.cjs','town-noticeboard-live.cjs'),('town-road-ponds-services.cjs','town-noticeboard-services.cjs'),('town-road-ponds-preview.py','town-noticeboard-preview.py')]:
 s=(R/'tools'/old).read_text(encoding='utf8').replace(PREV,REV).replace('http://127.0.0.1:9528/','http://127.0.0.1:9529/')
 if new=='town-noticeboard-nav.cjs':s=s.replace("const geometry=map.landscape.blockers;","route('noticeboard-front',3385,3800);route('noticeboard-back',3300,3640);const geometry=map.landscape.blockers;")
 (R/'tools'/new).write_text(s,encoding='utf8')
print('Generic noticeboard successor registered with existing town guards and native route checks')
