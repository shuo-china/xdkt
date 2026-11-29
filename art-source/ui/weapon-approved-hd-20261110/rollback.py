from pathlib import Path
import json,hashlib,shutil
R=Path(r"E:\game\Project");S=R/"art-source/ui/weapon-approved-hd-20261110";B=S/"before"
read=lambda p:json.loads(p.read_text(encoding="utf-8-sig"));sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
expected=read(S/"installed-file-hashes.json")
for rel,h in expected.items():
 assert sha(R/rel)==h,"File changed since installation; reconcile before rollback: "+rel
for rel in expected:
 original=B/rel
 if original.exists():shutil.copy2(original,R/rel)
print("Restored exactly backed-up target files; unrelated source/compiled files were not touched")
