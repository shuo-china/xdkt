from pathlib import Path
from hashlib import sha256
import sys,re
base=Path(__file__).resolve().parents[1]/'assets'
core=base/'scripts/core'
f=core/'ProtocolV2.ts'
s=f.read_text(encoding='utf8')
h=sha256()
for p in sorted([*core.glob('*.ts'),*(base/'resources/data').rglob('*.json')]):
    raw=p.read_text(encoding='utf-8-sig')
    if p==f:raw=re.sub(r"RULESET='[^']+'","RULESET=''",raw)
    h.update(p.relative_to(base).as_posix().encode()+b'\0'+raw.encode())
digest=h.hexdigest()[:16]
new=re.sub(r"RULESET='[^']+'","RULESET='"+digest+"'",s)
if '--write' in sys.argv: f.write_text(new,encoding='utf8',newline='\n')
elif s!=new: raise SystemExit('Update shared rules fingerprint before packaging')
print(digest)
