from pathlib import Path
from PIL import Image,ImageDraw
import json
O=Path(r'E:\game\outputs\black-jaw-four-actions-20261113');S=O/'staged';S.mkdir(exist_ok=True)
choices={'idle':{'indices':[0,10,19,29,38,48,58,67,77,87,96,106],'times':[round(i*4.458333/12,6) for i in range(12)],'duration':4.458333},'move':{'indices':[19,20,22,24,26,28,30,32,34,35,36,37],'times':[round(i*1.2/12,6) for i in range(12)],'duration':1.2},'attack':{'indices':[0,12,22,30,37,43,49,57,66,78,92,106],'times':[0,.08,.16,.24,.30,.35,.4,.48,.56,.64,.72,.79],'duration':.8}}
factor=62/190;sheet=Image.new('RGB',(1536,576),'#555555')
for row,(a,c) in enumerate(choices.items()):
 for i,ix in enumerate(c['indices']):
  im=Image.open(O/'keyed'/a/f'{ix:03d}.png');b=im.getbbox();cut=im.crop(b).resize((round((b[2]-b[0])*factor),round((b[3]-b[1])*factor)),Image.Resampling.LANCZOS);fr=Image.new('RGBA',(256,192));pos=(round(110+(b[0]-620)*factor),round(170+(b[1]-555)*factor));assert min(pos)>=0 and pos[0]+cut.width<=256 and pos[1]+cut.height<=192,(a,i,pos);fr.alpha_composite(cut,pos);fr.save(S/f'{a}_{i:02d}.png')
  if i%2==0:sheet.paste(fr,(i//2*256,row*192),fr)
(O/'choices.json').write_text(json.dumps(choices,indent=2));(S/'calibration.json').write_text(json.dumps({'legend':'mon12/002900.png','legendBodyY':[19,50],'bodyHeightLegend':31,'bodyHeightTexture':62,'sourceBodyY':[260,450],'sourceAnchor':[620,555],'factor':factor,'canvas':[256,192],'anchor':[110,170],'textureToWorld':2,'sameScaleAllFrames':True},indent=2));sheet.save(O/'staged-review.png')


