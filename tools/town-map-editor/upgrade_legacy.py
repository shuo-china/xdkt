"""Point old launch scripts at the reusable editor; preserve layouts and old code."""
from pathlib import Path
import hashlib,json,shutil
R=Path(__file__).resolve().parent;GAME=R.parents[1]
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
records=[]
for name,port in [('town-layout-editor-20261112',18764),('town-road-aligned-units-20261112',18765)]:
    old=GAME.parent/'outputs'/name;target=old/'server.py';backup=R/'legacy-backups'/name/'server.py'
    assert not backup.exists(),'Legacy upgrade is one time; do not overwrite backup'
    backup.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(target,backup)
    layouts={p.name:sha(p) for p in (old/'layouts').glob('*.json')}
    body=f'''"""Compatibility entry point for the strict whole-tile town editor."""
from pathlib import Path
import runpy,sys
if '--port' not in sys.argv:sys.argv.extend(['--port','{port}'])
runpy.run_path(str(Path(__file__).resolve().parents[2]/'Project/tools/town-map-editor/server.py'),run_name='__main__')
'''
    target.write_text(body,encoding='utf8')
    assert layouts=={p.name:sha(p) for p in (old/'layouts').glob('*.json')}
    records.append({'entry':str(target),'port':port,'beforeSha256':sha(backup),'afterSha256':sha(target),'oldLayoutsPreserved':layouts})
(R/'qa/legacy-entry-upgrade.json').write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Updated both old server entry points; all old layout files retained.')
