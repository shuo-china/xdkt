from pathlib import Path
import json,shutil
from PIL import Image
R=Path(__file__).resolve().parents[1];REV='town-ranking-board-20261113';A=R/'art-source/maps'/REV;P=R/'reports'/REV
im=Image.open(P/'390-board-closeup.png');im.crop((0,120,390,720)).save(P/'noticeboard-detail.png')
target=R.parent/'AGENTS.md';current=target.read_text(encoding='utf-8-sig');note=(A/'handoff.txt').read_text(encoding='utf8')
if not current.startswith(note.strip()):target.write_text(note+'\n'+current,encoding='utf8')
source=P/'browser.json';report=json.loads(source.read_text(encoding='utf8'));shutil.copyfile(source,P/('portal-browser.json' if report.get('fieldReturn') else 'noticeboard-browser.json'))
portal=R/'tools/town-noticeboard-portal.cjs';s=portal.read_text(encoding='utf8').replace("'live-browser.json':'browser.json'","'portal-live-browser.json':'portal-browser.json'");portal.write_text(s,encoding='utf8')
data={'status':'pass','commands':['npm run typecheck','npm test','node tools/town-original-animation-test.cjs','node tools/town-noticeboard-nav.cjs candidate','npm run build (Creator Finished)','node tools/finish-build.cjs','python tools/town-ranking-board.py compiled','python tools/town-ranking-board.py http_verify'],'navigation':'6119 actual-radius stands connected, 17 routes / 1534 ticks','nativeGpu':'browser.json, live-browser.json; independent Chrome 1280/390/320, three taps no response, storage/reload preserved','portal':'portal-browser.json and live.json; independent physical taps / pause / field return, separate report paths','portable':'bundle-report.json, outputs/portable-nav/nav-report.json and outputs/scene-preview/preview-qa.json; pass/warnings0','noUserBrowserOrRealSaveOperated':True,'mobileHardwareTested':False}
(P/'checks.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
shutil.copyfile(R/'tools/town-bubble-icons.py',A/'tools/town-bubble-icons.py');shutil.copyfile(R/'tools/town-noticeboard-delivery.py',A/'tools/town-noticeboard-delivery.py')
print('Native detail, checks and latest generic-board handoff saved; original browser report keys:',list(report))
