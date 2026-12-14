import json
from pathlib import Path
p=Path('art-source/maps/town-original-art-animated-npcs-20261113/creation/host-outputs.json')
a=json.loads(p.read_text(encoding='utf8'))
new=[{"key":"smith-raise","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-eccc31b6-479e-40da-a0be-818084718806.png"},{"key":"smith-strike","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-773f1489-5bce-4b43-b827-bb64d9909c90.png"},{"key":"smith-recover","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-28f6ad5f-3f18-4425-92a8-166365ebc5b0.png"},{"key":"smith-blink","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-3a2e695c-c38d-4184-a385-905c7842f9ef.png"},{"key":"weapons-inspect","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-f747f497-2441-423d-9cca-cfdf0fa64749.png"},{"key":"weapons-show","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-e53e4e25-93c7-4f61-b922-d6e4f1758742.png"},{"key":"weapons-blink","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-0ace5d3e-cbd1-4df1-88ec-9e24984eeca3.png"},{"key":"membership-breathe","path":"D:\\Codex\\Home\\generated_images\\01a1d036-1dc7-7730-904e-1d4e39af70d1\\exec-bc728472-83cd-4bb4-9409-947368c363e3.png"}]
by={r['key']:r for r in a}
for r in new:
 if r['key'] in by:assert by[r['key']]==r
 by[r['key']]=r
p.write_text(json.dumps(list(by.values()),ensure_ascii=False,indent=2)+'\n',encoding='utf8')
