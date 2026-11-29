"""Exact source RGBA crops; no recolor, resizing, alpha replacement, or painted pixels."""
from pathlib import Path
import hashlib,json
from PIL import Image,ImageDraw

root=Path(__file__).resolve().parent
source=root/'atlas-original.png'
im=Image.open(source).convert('RGBA')
# Rectangles include four source pixels around the alpha>8 connected-component bounds.
rects={
    'title': [276,8,984,306],
    'maxHealth': [87,376,206,179],
    'attack': [378,361,196,192],
    'defense': [678,354,180,200],
    'criticalChance': [950,372,188,179],
    'criticalDamage': [1214,358,197,190],
    'attackSpeed': [80,643,188,175],
    'moveSpeed': [335,640,215,175],
    'character': [644,561,245,305],
    'divider': [964,705,519,24],
    'experienceTrack': [27,901,747,98],
    'experienceFill': [803,916,699,69],
}
parts=root/'parts';parts.mkdir(exist_ok=True)
rows={}
for key,(x,y,w,h) in rects.items():
    crop=im.crop((x,y,x+w,y+h));path=parts/(key+'.png');crop.save(path)
    a=crop.getchannel('A');hist=a.histogram()
    rows[key]={
        'rect':[x,y,w,h], 'path':'parts/'+key+'.png', 'width':w,'height':h,
        'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
        'alphaRange':list(a.getextrema()),'transparentPixels':hist[0],
        'sourcePixelsPreserved':list(crop.getdata())==list(im.crop((x,y,x+w,y+h)).getdata()),
    }
manifest={
    'revision':'character-panel-installed-20261104',
    'source':'atlas-original.png','sourceSize':list(im.size),
    'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),
    'prompt':'atlas-prompt.txt','reference':'approved-reference.png',
    'generation':{'mode':'built-in image_gen','calls':1,'separatelyBilledApiCalls':0,'transparentBackground':True},
    'derivation':'Unscaled exact RGBA rectangles only; source RGB and alpha untouched.',
    'frames':rows,
    'insets':{'experienceTrack':[58,58,28,28],'experienceFill':[42,42,20,20]},
    'constraints':['Title blank for native text','No decorative swords around basic-attributes heading','Attack icon sword only','No baked labels or sample values'],
}
(root/'atlas-registration.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
# Inspection-only contact sheet. Runtime crops retain original alpha.
sheet=Image.new('RGBA',(1200,1000),(251,232,193,255));d=ImageDraw.Draw(sheet)
for index,(key,data) in enumerate(rows.items()):
    x=(index%3)*400;y=(index//3)*250
    asset=Image.open(root/data['path']);asset.thumbnail((360,190),Image.Resampling.LANCZOS)
    sheet.alpha_composite(asset,(x+(400-asset.width)//2,y+30+(190-asset.height)//2))
    d.text((x+12,y+8),key,fill=(91,57,31,255))
sheet.convert('RGB').save(root/'parts-contact-sheet.png')
print(json.dumps({'sourceSize':im.size,'parts':len(rows),'allSourcePixelsPreserved':all(x['sourcePixelsPreserved'] for x in rows.values()),'registration':str(root/'atlas-registration.json')},ensure_ascii=False))
