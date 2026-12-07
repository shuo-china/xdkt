"""Extract interactive artwork from the two approved body references, in native screenshot pixels."""
from pathlib import Path
import json

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SOURCE = Path(__file__).resolve().parent
PROJECT = SOURCE.parents[2]
MANUAL = Image.open(SOURCE/'manual-reference.png').convert('RGB')
SETTINGS = Image.open(SOURCE/'settings-reference.png').convert('RGB')
images = {}
placements = {}

def rounded(size, radius):
    w,h=size
    hi=Image.new('L',(w*3,h*3))
    ImageDraw.Draw(hi).rounded_rectangle((0,0,w*3-1,h*3-1),radius*3,fill=255)
    return hi.resize(size,Image.Resampling.LANCZOS)

def add(name, im, xy=(0,0)):
    images[name]=im.convert('RGBA')
    placements[name]=list(xy)

def piece(name, sheet, box, radius=0):
    im=sheet.crop(box).convert('RGBA')
    if radius: im.putalpha(rounded(im.size,radius))
    add(name,im,box[:2])
    return im

def text_ink(name, sheet, box):
    # The reference characters use warm dark ink over a light, varying paper.
    rgb=np.array(sheet.crop(box)).astype(float)
    bg=np.percentile(rgb[:,:,0],90,axis=0)[None,:]
    alpha=np.clip((bg-rgb[:,:,0])/(bg-78),0,1)
    alpha[alpha<.10]=0
    im=Image.new('RGBA',(rgb.shape[1],rgb.shape[0]),(80,41,17))
    im.putalpha(Image.fromarray((alpha*255).astype('uint8')))
    add(name,im,box[:2])

def feather(name,sheet,box):
    im=sheet.crop(box).convert('RGBA')
    w,h=im.size
    a=Image.new('L',(w,h))
    ImageDraw.Draw(a).rectangle((4,4,w-5,h-5),fill=255)
    rgb=np.asarray(im)[:,:,:3].astype(float)
    top=np.median(rgb[:4],axis=0)
    bottom=np.median(rgb[-4:],axis=0)
    t=np.linspace(0,1,h)[:,None,None]
    bg=top[None,:,:]*(1-t)+bottom[None,:,:]*t
    difference=np.max(np.abs(rgb-bg),axis=2)
    detail=np.clip((difference-3)/14,0,1)
    matte=np.minimum(np.asarray(a.filter(ImageFilter.GaussianBlur(2))),detail*255)
    im.putalpha(Image.fromarray(matte.astype('uint8')))
    add(name,im,box[:2])

text_ink('manual-title', MANUAL,(311,204,541,269))
text_ink('settings-title',SETTINGS,(300,268,573,325))
piece('status-row',MANUAL,(53,342,804,422),20)
pill=piece('status-off',MANUAL,(363,354,538,407),26)
# Derive the alternate pill from its unlettered edge columns, retaining its vertical shading.
pixels=np.array(pill)
base=np.median(pixels[:,28:38,:3],axis=1)
rgb=np.clip(base[:,None,:]*[.69,.99,.60],0,255)
on=pixels.copy();on[:,:,:3]=rgb.astype('uint8');add('status-on',Image.fromarray(on))
dot=piece('status-dot',MANUAL,(79,368,104,393),12)
dots=np.array(dot);dots[:,:,:3]=(dots[:,:,:3].astype(float)*[.63,.98,.58]).astype('uint8')
add('status-dot-on',Image.fromarray(dots))
piece('switch-row',SETTINGS,(88,413,801,503),21)
switch=piece('switch-on',SETTINGS,(631,426,784,490),31)
off=np.array(switch.transpose(Image.Transpose.FLIP_LEFT_RIGHT))
lum=cv2.cvtColor(off[:,:,:3],cv2.COLOR_RGB2GRAY).astype(float)
track=np.median(lum[:,68:79],axis=1)[:,None]
lum[:,81:126]=track
for i,k in enumerate([1.04,.98,.88]):
    gray=np.clip(lum*k+12,0,255)
    metal=(off[:,:,:3].min(axis=2)>150)&(np.indices(lum.shape)[1]<62)
    off[:,:,i]=np.where(metal,off[:,:,i],gray)
add('switch-off',Image.fromarray(off))
piece('back',SETTINGS,(99,266,183,349),42)

mx=[(55,296),(313,548),(565,802)]
my=[(457,537),(556,635)]
sx=[(92,433),(455,796)]
sy=[(657,757),(777,879),(899,1001)]
for i in range(6):
    x1,x2=mx[i%3]; y1,y2=my[i//3]
    piece('manual-tier-'+str(i),MANUAL,(x1,y1,x2,y2),18)
    x1,x2=sx[i%2]; y1,y2=sy[i//2]
    piece('auto-tier-'+str(i),SETTINGS,(x1,y1,x2,y2),18)

empty=piece('empty',SETTINGS,(129,798,184,853),12)
checked=piece('checked',SETTINGS,(129,679,184,734),12)
half=np.array(checked)
# Keep the original gold box and use a level dash for partial batch selection.
body=np.array(checked)
for y in range(12,42):
    half[y,11:44]=body[y,10]
half[25:31,14:41]=[255,232,140,255];half[24:26,14:41]=[255,248,205,255]
add('partial',Image.fromarray(half))

feather('reward-heading',MANUAL,(98,1133,753,1205))
feather('tier-heading',SETTINGS,(110,557,777,631))
feather('protection',SETTINGS,(90,1043,796,1143))
piece('clear',MANUAL,(665,1048,800,1105),28)
piece('recycle-button',MANUAL,(200,1329,654,1431),17)
piece('save-button',SETTINGS,(235,1193,652,1292),17)

# A clean native slot with the generated weapon and its enhancement number removed.
slot=MANUAL.crop((205,684,346,825))
pixels=np.array(slot)
mask=np.zeros(pixels.shape[:2],np.uint8)
cv2.line(mask,(20,118),(116,17),255,12)
cv2.rectangle(mask,(78,15),(120,49),255,-1)
def interior_field(rgb, samples):
    # Fit the light falloff to unobstructed pixels; masked artwork never enters the fit.
    h,w=rgb.shape[:2]
    y,x=np.mgrid[-1:1:complex(h),-1:1:complex(w)]
    basis=np.stack((np.ones_like(x),x,y,x*y,x*x,y*y),axis=-1)
    fit=np.linalg.lstsq(basis[samples],rgb[samples].astype(float),rcond=None)[0]
    return np.uint8(np.clip(basis@fit,0,255))
y,x=np.indices(mask.shape)
clear=(x>=17)&(x<=122)&(y>=17)&(y<=122)&(cv2.dilate(mask,np.ones((9,9),np.uint8))==0)
field=interior_field(pixels,clear)
repaired=pixels.copy()
repair=Image.fromarray(mask).filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.GaussianBlur(1.2))
a=np.asarray(repair)[:,:,None]/255
repaired=np.round(field*a+repaired*(1-a)).astype('uint8')
inner=np.array(rounded((117,116),13))
palettes={'brown':None,'green':(43,134,63),'blue':(37,107,180),'purple':(125,68,165),'gold':(183,127,43)}
for tier, shade in palettes.items():
    raw=repaired.copy()
    if shade:
        area=raw[12:128,12:129].astype(float)
        gray=area.mean(axis=2)
        recolored=np.clip(np.array(shade)+(gray-np.median(gray))[:,:,None]*.85,0,255)
        a=(inner/255)[:,:,None]
        raw[12:128,12:129]=np.round(recolored*a+area*(1-a)).astype('uint8')
    im=Image.fromarray(raw).convert('RGBA')
    im.putalpha(rounded(im.size,22))
    add('slot-'+tier,im)

# Currency art stays linked to the equipped game's current icon family; only the purple socket is extracted.
socket=np.array(MANUAL.crop((247,1223,325,1298)))
mask=np.zeros(socket.shape[:2],np.uint8)
cv2.fillConvexPoly(mask,np.array([[8,28],[19,12],[55,12],[70,29],[42,63],[32,63]]),255)
y,x=np.indices(mask.shape)
s=socket.astype(float)
clear=(x>8)&(x<68)&(y>8)&(y<66)&(s[:,:,0]>s[:,:,1]+50)&(s[:,:,2]>s[:,:,0]+55)
field=interior_field(socket,clear)
inside=np.array(rounded((65,62),8))/255
part=socket[6:68,6:71];part[:]=np.round(field[6:68,6:71]*inside[:,:,None]+part*(1-inside[:,:,None])).astype('uint8')
im=Image.fromarray(socket).convert('RGBA')
im.putalpha(rounded(im.size,12));add('currency-frame',im)
add('selection',Image.open(SOURCE/'selected-cell.png'))

# Fixed pixel coordinates and a gutter for linear filtering on the texture page.
size=1536
atlas=Image.new('RGBA',(size,size))
x=y=3;row=0
frames={}
for name,im in sorted(images.items(),key=lambda it:-it[1].height):
    w,h=im.size
    if x+w+3>size: x=3;y+=row+5;row=0
    assert y+h+3<=size,(name,y,h)
    atlas.paste(im,(x,y))
    frames[name]=[x,y,w,h,*placements[name]]
    x+=w+5;row=max(row,h)
atlas=atlas.crop((0,0,size,y+row+3))
atlas.save(SOURCE/'controls.png')
(SOURCE/'frames.json').write_text(json.dumps(frames,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

