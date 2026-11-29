"""Compare the published game artwork and the native-size GPU capture with the supplied PNG."""
from pathlib import Path
from PIL import Image, ImageChops
import hashlib,json

R=Path(__file__).resolve().parents[1]
V='popup-shell-reference-20261112'
S=R/'art-source/ui'/V
P=R/'reports'/V
art=R/'assets/resources/art/popup-shell-reference.png'
read=lambda p:json.loads(p.read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
uid=read(Path(str(art)+'.meta'))['uuid']
compiled=R/'build/web-desktop/assets/resources/native'/uid[:2]/(uid+'.png')
assert sha(S/'reference.png')==sha(art)==sha(compiled)=='aa00e723dc42acfb0e43c497f6a554087dbc09383d5fd7f11bd82a908a42bbf5'
ref=Image.open(art).convert('RGB');actual=Image.open(P/'1207-shell.png').convert('RGB')
assert ref.size==actual.size==(1207,1303)
assert ImageChops.difference(ref,actual).getbbox() is None
report=read(P/'browser.json')
assert {r['width'] for r in report}=={1207,390,320} and all(not r['issues'] for r in report)
sources=read(R/'build/web-desktop/assets/main/index.js.map')
for name in ['PopupManager.ts','ReferencePopup.ts']:
    content=[s for n,s in zip(sources['sources'],sources['sourcesContent']) if n.endswith('/'+name)]
    assert len(content)==1 and content[0].replace('\r\n','\n')==(R/'assets/scripts'/name).read_text(encoding='utf-8-sig')
result={'sourceSha256':sha(art),'compiledSha256':sha(compiled),'size':ref.size,'comparedPixels':ref.width*ref.height,
        'differentRgbPixels':0,'comparison':'actual native-size shell render with live content hidden for this capture only',
        'testedViewports':[[r['width'],r['height']] for r in report],'livePages':5}
(P/'verification.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(json.dumps(result))
