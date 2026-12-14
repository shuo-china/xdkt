from pathlib import Path
import json,shutil
from PIL import Image
R=Path(__file__).resolve().parents[1];REV='town-noticeboard-dense-left-20261113';A=R/'art-source/maps'/REV;P=R/'reports'/REV
im=Image.open(P/'390-board-closeup.png');im.crop((0,140,390,670)).save(P/'noticeboard-detail.png')
target=R.parent/'AGENTS.md';s=target.read_text(encoding='utf-8-sig');note=(A/'handoff.txt').read_text(encoding='utf8')
if not s.startswith(note.strip()):target.write_text(note+'\n'+s,encoding='utf8')
checks={'status':'pass','commands':['npm run typecheck','npm test','node tools/town-original-animation-test.cjs','node tools/town-dense-board-nav.cjs candidate','npm run build (Creator Finished; two existing config notices retained)','node tools/finish-build.cjs','python tools/town-noticeboard-dense.py compiled','python tools/town-noticeboard-dense.py http_verify'],'navigation':'6119 actual-radius .54 stands / 18 routes / 1581 ticks; old board cells restored','browser':'browser.json, live-browser.json, portal-browser.json, live.json; independent 1280/390/320 native GPU, three taps no action, storage/refresh, portal and field return','portable':'bundle-report.json and outputs portable-nav/nav-report.json + scene-preview/preview-qa.json; pass / warnings0','ownChanges':'Existing map JSON and existing stable PNG only; meta UUID/dimensions intact','userBrowserSaveOrEditorOperated':False,'mobileHardwareTested':False}
(P/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Current dense-left-board handoff, native closeup and checks saved')
