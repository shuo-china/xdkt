"""Separate the approved composite into reusable equipment UI textures."""
from pathlib import Path
from xml.etree import ElementTree as ET
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
SOURCE = np.array(Image.open(HERE / 'approved.png').convert('RGB'))


def perimeter(mask):
    contours, _ = cv2.findContours(mask.astype('uint8'), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    outer = max(contours, key=cv2.contourArea)
    return cv2.drawContours(np.zeros_like(mask, dtype='uint8'), [outer], -1, 255, -1)


def frame(box):
    x, y, right, bottom = box
    rgb = SOURCE[y:bottom, x:right].copy()
    dark = (rgb[:, :, 0] < 121) & (rgb[:, :, 1] < 89) & (rgb[:, :, 2] < 82)
    alpha = perimeter(dark)
    d = cv2.distanceTransform(alpha, cv2.DIST_L2, 5)
    margin = rgb.shape[1] * .057
    interior = d > margin
    # Recover the low-frequency painted fill from uncovered face pixels. The rim is original RGB.
    yy, xx = np.indices(d.shape, dtype=float)
    xx /= rgb.shape[1]
    yy /= rgb.shape[0]
    terms = np.stack((np.ones_like(xx), xx, yy, xx*yy, xx*xx, yy*yy), axis=-1)
    sample = interior.copy()
    median = np.median(rgb[interior], axis=0)
    sample &= np.linalg.norm(rgb.astype(float)-median, axis=2) < 55
    for _ in range(4):
        coef = np.linalg.lstsq(terms[sample][::3], rgb[sample][::3], rcond=None)[0]
        background = terms @ coef
        sample = interior & (np.linalg.norm(rgb.astype(float)-background, axis=2) < 15)
    mix = np.clip((d-margin)/2, 0, 1)[:, :, None]
    rgb = np.clip(rgb*(1-mix)+background*mix, 0, 255).astype('uint8')
    cut = Image.fromarray(np.dstack((rgb,alpha)))
    return cut.crop(cut.getbbox()).resize((192,192),Image.Resampling.LANCZOS)


def badge(box):
    x, y, right, bottom = box
    rgb = SOURCE[y:bottom,x:right].copy()
    rr, gg, bb = rgb.astype(float).transpose(2,0,1)
    mask = (rr > bb-2) | (gg > bb+8)
    a = perimeter(mask)
    # Restore the transparent aperture of the lock, retaining the dark cast-metal interior.
    a[(bb-rr > 48) & (bb-gg > 32)] = 0
    cut = Image.fromarray(np.dstack((rgb,a)))
    return cut.crop(cut.getbbox())


blue = frame((330,148,920,742))
purple = frame((275,865,505,1113))
green = frame((511,865,743,1113))
brown = frame((990,865,1222,1113))
def tone(base, hue, sat):
    rgba = np.array(base)
    hsv = cv2.cvtColor(rgba[:,:,:3],cv2.COLOR_RGB2HSV)
    chromatic = hsv[:,:,1] > 45
    hsv[:,:,0][chromatic] = hue
    hsv[:,:,1][chromatic] = np.minimum(hsv[:,:,1][chromatic].astype(float)*sat,255)
    rgba[:,:,:3] = cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB)
    return Image.fromarray(rgba)

sheet = Image.new('RGBA',(600,544))
for i, sprite in enumerate((brown,green,blue,purple,tone(brown,20,1.48),tone(brown,13,.19))):
    sheet.paste(sprite, (2+(i%3)*200,2+(i//3)*200))
for x, box, size in [(2,(388,200,507,326),(112,118)),(125,(374,573,507,684),(126,104)),
                     (262,(617,593,700,677),(76,76))]:
    sprite = badge(box).resize(size,Image.Resampling.LANCZOS)
    sheet.paste(sprite,(x,405))
sheet.save(HERE/'equipment-slot-art.png')

# Use the approved fill silhouettes for the supplied characters. Match remaining
# digits to their cap height, heavy rounded outline, cream face and lower shadow.
font = ImageFont.truetype('C:/Windows/Fonts/ariblk.ttf',112)
def face(ch):
    regions = {'+':(656,224,720,295),'2':(722,213,789,302),'7':(794,213,860,302),'3':(684,890,717,932)}
    if ch in regions:
        x,y,X,Y = regions[ch]
        rgb = SOURCE[y:Y,x:X].astype(float)
        rr,gg,bb = rgb.transpose(2,0,1)
        m = Image.fromarray((np.clip((gg-82)/100,0,1)*(rr>gg)*(rr>bb)*255).astype('uint8'))
    else:
        m = Image.new('L',(160,160))
        ImageDraw.Draw(m).text((10,0),ch,font=font,fill=255)
    m = m.crop(m.getbbox())
    h = 59 if ch=='+' else 80
    return m.resize((round(m.width*h/m.height),h),Image.Resampling.LANCZOS)

atlas=Image.new('RGBA',(512,256))
root=ET.Element('font')
ET.SubElement(root,'info',face='Equipment level',size='104',bold='1',italic='0',unicode='1',padding='0,0,0,0',spacing='0,0')
ET.SubElement(root,'common',lineHeight='104',base='94',scaleW='512',scaleH='256',pages='1',packed='0')
ET.SubElement(ET.SubElement(root,'pages'),'page',id='0',file='equipment-slot-level.png')
chars=ET.SubElement(root,'chars',count='11')
x=y=0
for ch in '+0123456789':
    m = face(ch)
    base = np.zeros((m.height+22,m.width+20),np.uint8)
    base[9:9+m.height,10:10+m.width] = np.array(m)
    edge = cv2.dilate(base,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(18,18)))
    lower = np.zeros_like(edge)
    lower[3:] = edge[:-3]
    glyph = Image.new('RGBA',(base.shape[1],base.shape[0]))
    for layer,color in [(lower,(62,32,9)),(edge,(68,39,13)),(base,(255,247,230))]:
        ink=Image.new('RGBA',glyph.size,color)
        ink.putalpha(Image.fromarray(layer))
        glyph=Image.alpha_composite(glyph,ink)
    if x+glyph.width>atlas.width:
        x,y=0,118
    atlas.paste(glyph,(x,y))
    attrs=dict(id=ord(ch),x=x,y=y,width=glyph.width,height=glyph.height,xoffset=0,
               yoffset=12 if ch=='+' else 0,xadvance=glyph.width-9,page=0,chnl=15)
    ET.SubElement(chars,'char',{k:str(v) for k,v in attrs.items()})
    x+=glyph.width+3
atlas.save(HERE/'equipment-slot-level.png')
ET.indent(root)
ET.ElementTree(root).write(HERE/'equipment-slot-level.fnt',encoding='utf-8',xml_declaration=True)
