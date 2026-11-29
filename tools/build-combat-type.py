from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFont
from xml.etree import ElementTree as ET


root = Path(__file__).resolve().parents[1]
art = root / 'assets/resources/art'
target = art / 'combat-type'
target.mkdir(exist_ok=True)
font = ImageFont.truetype(str(art / 'pickup-original/font.ttf'), 86)
letters = '0123456789MIS'
atlas = Image.new('RGBA', (512, 256))
document = ET.Element('font')
ET.SubElement(document, 'info', face='Project Combat', size='96', bold='0', italic='0', unicode='1', padding='0,0,0,0', spacing='0,0')
ET.SubElement(document, 'common', lineHeight='96', base='80', scaleW='512', scaleH='256', pages='1', packed='0')
ET.SubElement(ET.SubElement(document, 'pages'), 'page', id='0', file='combat-type.png')
chars = ET.SubElement(document, 'chars', count=str(len(letters)))
cursor_x = cursor_y = shelf = 0
for letter in letters:
    is_miss = letter in 'MIS'
    mask = Image.new('L', (128, 112))
    ImageDraw.Draw(mask).text((10, 87), letter, font=font, fill=255, stroke_width=2 if is_miss else 0, anchor='ls')
    border = Image.new('L', mask.size)
    ImageDraw.Draw(border).text((10, 87), letter, font=font, fill=255, stroke_width=6 if is_miss else 3, stroke_fill=255, anchor='ls')
    if is_miss:
        # Slant each letter from the same baseline, with a level wordmark.
        slant = (1, .17, -87*.17, 0, 1, 0)
        mask = mask.transform(mask.size, Image.Transform.AFFINE, slant, Image.Resampling.BICUBIC)
        border = border.transform(border.size, Image.Transform.AFFINE, slant, Image.Resampling.BICUBIC)
    extrusion = ImageChops.offset(border, 1, 4)
    glyph = Image.new('RGBA', mask.size)
    shadow_color, border_color = ('#4a281b', '#312229') if is_miss else ('#51312d', '#493339')
    for color, shape in [(shadow_color, extrusion), (border_color, border)]:
        layer = Image.new('RGBA', mask.size, color)
        layer.putalpha(shape)
        glyph.alpha_composite(layer)
    face = Image.new('RGBA', mask.size)
    brush = ImageDraw.Draw(face)
    shade_start = 64 if is_miss else 39
    for height in range(mask.height):
        fraction = min(1, max(0, (height - shade_start) / 48))
        brush.line((0,height,127,height), fill=(255, round(252-20*fraction), round(249-29*fraction),255))
    face.putalpha(mask)
    glyph.alpha_composite(face)
    bounds = glyph.getbbox()
    glyph = glyph.crop(bounds)
    glyph = glyph.resize((round(glyph.width * (.80 if is_miss else .92)), glyph.height), Image.Resampling.LANCZOS)
    if cursor_x + glyph.width + 2 > atlas.width:
        cursor_x = 0
        cursor_y += shelf + 4
        shelf = 0
    if cursor_y + glyph.height > atlas.height:
        raise ValueError('Glyph atlas overflow')
    atlas.paste(glyph, (cursor_x, cursor_y))
    tracking = -3 if is_miss else 1
    ET.SubElement(chars, 'char', id=str(ord(letter)), x=str(cursor_x), y=str(cursor_y), width=str(glyph.width), height=str(glyph.height),
                  xoffset='0', yoffset=str(bounds[1]-7), xadvance=str(glyph.width + tracking), page='0', chnl='15')
    shelf = max(shelf, glyph.height)
    cursor_x += glyph.width + 4
ET.indent(document)
ET.ElementTree(document).write(target/'combat-type.fnt', encoding='utf-8', xml_declaration=True)
atlas.save(target/'combat-type.png')
