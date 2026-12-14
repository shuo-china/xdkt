from pathlib import Path
from PIL import Image
import json
R=Path(__file__).resolve().parent
src=Image.open(R/'parts-generated.png').convert('RGBA')
(R/'parts').mkdir(exist_ok=True)
names=['trunk','head','head-closed','tail','hind-far','fore-far','hind-near','fore-near']
out=[]
for i,n in enumerate(names):
    if i<4:
        xs=[0,540,980,1410,1774]; box=[xs[i],0,xs[i+1],425]
    else:
        j=i-4; xs=[0,440,885,1330,1774];box=[xs[j],465 if j==0 else 450,xs[j+1],887]
    im=src.crop(box);b=im.getchannel('A').point(lambda a:255 if a>32 else 0).getbbox()
    crop=[box[0]+max(0,b[0]-2),box[1]+max(0,b[1]-2),box[0]+min(im.width,b[2]+2),box[1]+min(im.height,b[3]+2)]
    p=src.crop(crop);p.save(R/'parts'/f'{n}.png')
    out.append({'id':n,'file':f'parts/{n}.png','crop':crop,'size':list(p.size),'source':'parts-generated.png'})
    print(n,crop,p.size)
(R/'parts-crops.json').write_text(json.dumps(out,indent=2),encoding='utf-8')
