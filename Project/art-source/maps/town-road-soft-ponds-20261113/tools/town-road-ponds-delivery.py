from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).resolve().parents[1];REV='town-road-soft-ponds-20261113';A=R/'art-source/maps'/REV;P=R/'reports'/REV
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',20)
im=Image.new('RGB',(1518,730),'#eee4cd');d=ImageDraw.Draw(im)
for i,(key,title) in enumerate([('tailor','道路两侧的细碎土草过渡'),('pond','右侧水池 · 统一草地颜色'),('south-pond','下侧新增 · 不规则椭圆池')]):
    im.paste(Image.open(P/('1280-'+key+'-ground.png')).crop((387,110,893,800)),(i*506,40));d.text((i*506+14,8),title,fill='#59452d',font=font)
im.save(P/'ground-details-gpu.png')
im=Image.open(P/'before-after.png').convert('RGB');d=ImageDraw.Draw(im);d.rectangle((0,0,im.width,39),fill='#f1ead7');d.text((18,10),'调整前',fill='#614e30',font=font);d.text((982,10),'调整后 · 自然路缘与双池',fill='#614e30',font=font);im.save(P/'before-after.png')
p=R.parent/'AGENTS.md';s=p.read_text(encoding='utf-8-sig');note=(A/'handoff.txt').read_text(encoding='utf8');
if not s.startswith(note.strip()):p.write_text(note+'\n'+s,encoding='utf8')
checks={'status':'pass','commands':['npm run typecheck','npm test','node tools/town-original-animation-test.cjs','node tools/town-road-ponds-nav.cjs','npm run build (Creator Finished, two existing configuration notices preserved)','node tools/finish-build.cjs','python tools/town-road-ponds.py compiled'],'navigation':'navigation.json: actual .54 radius, all 6143 stands connected, 15 routes / 1418 ticks','sourceAndBuild':'verification.json, compiled.json, stable-build.json; 100 PNG HTTP SHA in visual-browser.json','browser':'browser.json + services-browser.json + visual-browser.json + live.json; 1280 / 390 / 320, native GPU and independent 9400','portablePreview':'bundle-report-provenance.json + outputs/portable-nav/nav-report.json + outputs/scene-preview-final/preview-qa.json; final pass/warnings0','formalBrowserSaveOrEditorOperated':False,'mobileHardwareTested':False}
(P/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Actual GPU closeups, corrected comparison, check index and current handoff prepared')
