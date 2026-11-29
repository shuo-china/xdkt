from pathlib import Path
from PIL import Image,ImageDraw
import json
O=Path(r'E:\game\outputs\deer-four-actions-20261113');S=O/'staged';S.mkdir(exist_ok=True)
choices={'idle':{'indices':[0,22,30,37,44,54,64,74,84,91,98,106],'times':[round(x/24,6) for x in [0,22,30,37,44,54,64,74,84,91,98,106]],'duration':107/24},'move':{'indices':[10,12,15,17,20,22,25,27,30,32,35,37],'times':[round(i*(29/24)/12,6) for i in range(12)],'duration':29/24},'attack':{'indices':[0,25,31,38,46,53,63,74,83,91,98,106],'times':[0,.08,.16,.24,.32,.40,.47,.55,.62,.69,.75,.79],'duration':.8}}
calibration={'idle':{'earTop':176,'groundY':654,'x':600},'move':{'earTop':174,'groundY':660,'x':600},'attack':{'earTop':180,'groundY':650,'x':600}}
report={'legendStandingFrame':'mon17/000380.png','legendBodyTopY':17,'legendHoofBottomExclusive':65,'legendBodyHeight':48,'textureBodyHeight':96,'textureToWorld':2,'canvas':[200,160],'anchor':[100,144],'actions':{}}
contact=Image.new('RGB',(1200,480),'#45505a')
for row,(a,c) in enumerate(choices.items()):
 cal=calibration[a];factor=96/(cal['groundY']-cal['earTop'])
 for i,ix in enumerate(c['indices']):
  im=Image.open(O/'keyed'/a/f'{ix:03d}.png');b=im.getbbox();cut=im.crop(b).resize((round((b[2]-b[0])*factor),round((b[3]-b[1])*factor)),Image.Resampling.LANCZOS);fr=Image.new('RGBA',(200,160));pos=(round(100+(b[0]-cal['x'])*factor),round(144+(b[1]-cal['groundY'])*factor));assert min(pos)>=0 and pos[0]+cut.width<=200 and pos[1]+cut.height<=160,(a,i,pos);fr.alpha_composite(cut,pos);fr.save(S/f'{a}_{i:02d}.png')
  if i%2==0:contact.paste(fr,((i//2)*200,row*160),fr)
 report['actions'][a]={'scale':factor,'sourceAnchor':[cal['x'],cal['groundY']],'bodyReference':cal,'firstTextureBounds':Image.open(S/f'{a}_00.png').getbbox()}
(O/'choices.json').write_text(json.dumps(choices,indent=2));(S/'video-report.json').write_text(json.dumps(report,indent=2));contact.save(O/'staged-videos-review.png');print(json.dumps(report))

