from pathlib import Path
import json,hashlib,shutil
R=Path('E:/game/Project');A=Path(__file__).resolve().parent;active=R/'art-source/characters/default-appearance-active.json';reg=json.loads((A/'registration.json').read_text(encoding='utf-8'));target=R/'assets/resources/spine/outfits/cloth-male-r2-20261028/human.skel'
assert json.loads(active.read_text())['source']=='art-source/characters/head-left-20261110/registration.json','A later revision is active'
assert hashlib.sha256(target.read_bytes()).hexdigest()==next(x['sha256'] for x in reg['receipts'] if x['runtime'].endswith('.skel')),'Current rig changed'
shutil.copyfile(A/'before/human.skel',target);shutil.copyfile(A/'before/active.json',active);print('Previous head position restored. Run npm run build.')
