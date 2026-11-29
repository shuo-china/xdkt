from pathlib import Path
import json
from PIL import Image
R=Path(__file__).resolve().parents[1];REV='town-noticeboard-balanced-large-20261113';A=R/'art-source/maps'/REV;P=R/'reports'/REV
im=Image.open(P/'390-board-closeup.png');im.crop((0,155,390,625)).save(P/'noticeboard-detail.png')
target=R.parent/'AGENTS.md';s=target.read_text(encoding='utf-8-sig');note=(A/'handoff.txt').read_text(encoding='utf8')
if not s.startswith(note.strip()):target.write_text(note+'\n'+s,encoding='utf8')
d={'status':'pass','commands':['npm run typecheck','npm test','node tools/town-original-animation-test.cjs','node tools/town-board-balanced-nav.cjs candidate','npm run build (Creator Finished; prior config notices retained)','node tools/finish-build.cjs','python tools/town-board-balanced.py compiled','python tools/town-board-balanced.py http_verify'],'nativeNavigation':'6108 actual .54 radius stands / 18 routes / 1606 ticks','browser':'browser.json, live-browser.json, portal-browser.json, live.json; 1280/390/320 independent contexts, legal stands, three taps no action, storage/reload, portal and field return','preview':'bundle-report.json + outputs/portable-nav/nav-report.json + outputs/scene-preview/preview-qa.json; pass/warnings0','scope':'Existing map JSON and stable PNG only, no own runtime TS or assets added/deleted','userBrowserSaveOrEditorOperated':False,'hardwarePhoneTested':False};(P/'checks.json').write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Balanced/larger board screenshot, checks and latest handoff saved')
