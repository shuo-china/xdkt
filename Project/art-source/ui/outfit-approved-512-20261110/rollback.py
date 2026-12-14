from pathlib import Path
import json,hashlib,shutil
S=Path(__file__).resolve().parent
R=S.parents[2]
expected=json.loads((S/'installed-sha256.json').read_text(encoding='utf-8'))
for rel,digest in expected.items():
 assert hashlib.sha256((R/rel).read_bytes()).hexdigest()==digest, 'Changed after installation; do not overwrite: '+rel
for rel in expected:
 shutil.copy2(S/'before'/rel,R/rel)
print('Restored backed-up PNGs, catalog, registration and guard. Run resource verification and rebuild to refresh preview.')
