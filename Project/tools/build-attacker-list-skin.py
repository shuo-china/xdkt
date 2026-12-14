import json
import math
import os
import sys
import uuid
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ART_DIR = os.path.join(ROOT, 'assets', 'resources', 'art', 'attacker-list')
os.makedirs(ART_DIR, exist_ok=True)
OUT_PNG = os.path.join(ART_DIR, 'skin.png')
OUT_META = OUT_PNG + '.meta'

ATLAS_W, ATLAS_H = 512, 576

def lerp(a, b, t):
    return int(round(a + (b - a) * t))

def lerp_rgb(c0, c1, t):
    return (lerp(c0[0], c1[0], t), lerp(c0[1], c1[1], t), lerp(c0[2], c1[2], t))

atlas = Image.new('RGBA', (ATLAS_W, ATLAS_H))

def remove_reference_level(src, ox, oy):
    # Retouch only the bright sample numbers so the live level can sit on the
    # supplied red backing. The original reflection and engraved rims stay intact.
    left, top = round(ox)-78, round(oy)-30
    backing = src.crop((left,top,left+157,top+62))
    mask = Image.new('L',backing.size)
    for j in range(62):
        for i in range(157):
            x,y=left+i,top+j
            r,g,b=backing.getpixel((i,j))
            if math.hypot(x-ox,y-oy)<80 and g>65 and b>31:
                mask.putpixel((i,j),255)
    mask = mask.filter(ImageFilter.MaxFilter(9))
    paint = backing.copy()
    for i in range(157):
        j=0
        while j<62:
            if not mask.getpixel((i,j)):
                j+=1
                continue
            a=j
            while j<62 and mask.getpixel((i,j)): j+=1
            hi=src.getpixel((left+i,top+a-1))
            lo=src.getpixel((left+i,top+j))
            for k in range(a,j):
                paint.putpixel((i,k),lerp_rgb(hi,lo,(k-a+1)/(j-a+1)))
    return (left,top,Image.composite(paint,backing,mask.filter(ImageFilter.GaussianBlur(1))))


def trim_middle_x(im, cut_w, mid_x, blend=16):
    # Remove cut_w pixels from the flat horizontal center with a short cross-fade
    # so endcaps, orb, and action icons keep their exact original pixels and aspect ratio.
    w, h = im.size
    out = Image.new('RGBA', (w - cut_w, h))
    src = im.load()
    dst = out.load()
    half_b = blend // 2
    seam = mid_x - cut_w // 2
    for y in range(h):
        for x in range(w - cut_w):
            if x < seam - half_b:
                dst[x, y] = src[x, y]
            elif x >= seam + half_b:
                dst[x, y] = src[x + cut_w, y]
            else:
                t = (x - (seam - half_b) + 0.5) / blend
                c0 = src[x, y]
                c1 = src[x + cut_w, y]
                dst[x, y] = tuple(lerp(c0[k], c1[k], t) for k in range(4))
    return out


def direct_reference_plate(ref, focus):
    # Preserve the supplied shell, metal rings and action glyph as pixels. Only
    # the name, example bar and sample level are excluded for the live layers.
    src = ref.convert('RGB')
    if focus:
        box, width, height = (44,43,881,294),426,144
        left,right,top,bottom = 65.,859.,60.,276.
        ox,oy = 177.5,172.
        erase = (287,95,678,239)
    else:
        box, width, height = (65,311,868,531),408,126
        left,right,top,bottom = 76.,856.,319.,524.
        ox,oy = 179.5,422.
        erase = (287,342,678,489)
    im = Image.new('RGBA',(box[2]-box[0],box[3]-box[1]))
    px = im.load()
    yc,rad = (top+bottom)/2.,(bottom-top)/2.
    x0,x1 = left+rad,right-rad
    xa,ya,xb,yb = erase
    gx,gy,glass = remove_reference_level(src,ox,oy)
    for y in range(box[1],box[3]):
        a = tuple(sorted(src.getpixel((x,y))[k] for x in (280,282,284))[1] for k in range(3))
        b = tuple(sorted(src.getpixel((x,y))[k] for x in (677,681,685))[1] for k in range(3))
        for x in range(box[0],box[2]):
            dist = math.hypot(x-min(max(x,x0),x1),y-yc)-rad
            raw = src.getpixel((x,y))
            if dist > .7:
                if focus and dist < 29:
                    # Distance mask removes the green scenery but keeps the
                    # surrounding warm bloom at its original strength.
                    g = max(0.,min(.8,(raw[0]-65)/190))*min(1.,(29-dist)/8, (x-box[0])/8, (box[2]-1-x)/8, (y-box[1])/8, (box[3]-1-y)/8)
                    px[x-box[0],y-box[1]] = (255,216,82,round(g*255))
                continue
            pix = raw
            if xa <= x < xb and ya <= y < yb:
                patch = lerp_rgb(a,b,(x-xa)/(xb-xa))
                fade = min(1.,(x-xa+1)/5.,(xb-x)/5.,(y-ya+1)/4.,(yb-y)/4.)
                pix = lerp_rgb(raw,patch,fade)
            if gx <= x < gx+glass.width and gy <= y < gy+glass.height:
                pix = glass.getpixel((x-gx,y-gy))
            alpha = round(255 * max(0.,min(1.,(.7-dist)/1.7)))
            if focus: alpha=max(alpha,round(255*max(0.,min(.7,(raw[0]-65)/190))))
            px[x-box[0],y-box[1]] = (*pix,alpha)
    mid_x = (xa + xb) // 2 - box[0]
    im = trim_middle_x(im, 75, mid_x)
    return im.resize((width,height),Image.Resampling.LANCZOS)

def direct_reference_track(ref, empty):
    # The final close-up is the approved bar, not the earlier sampled geometry.
    # Retain its outline and original red pixels, dropping only the yellow plate.
    src=ref.convert("RGB")
    x0,y0,x1,y1=32,30,505,86
    tile=Image.new("RGBA",(x1-x0,y1-y0))
    for y in range(y0,y1):
        for x in range(x0,x1):
            dist=math.hypot(x-min(max(x,59.0),478.0),y-57.3)-25.7
            opacity=max(0.,min(1.,(.85-dist)/2.0))
            if opacity == 0: continue
            c=src.getpixel((x,y))
            if opacity < .99:
                bg=lerp_rgb(src.getpixel((x,28)),src.getpixel((x,88)),(y-y0)/(y1-y0))
                c=tuple(round(max(0.,min(255.,b+(v-b)/opacity))) for v,b in zip(c,bg))
            if empty and dist < -4.0:
                r,g,b=c
                ink=lerp_rgb((68,28,11),(83,38,18),max(0.,min(1.,(g-25)/100)))
                strength=max(0.,min(1.,(r-85)/63))*min(1.,max(0.,(-dist-4.0)/3.))
                c=lerp_rgb(c,ink,strength)
            tile.putpixel((x-x0,y-y0),(*c,round(opacity*255)))
    tile = trim_middle_x(tile, 95, tile.width // 2)
    return tile.resize((189,28),Image.Resampling.LANCZOS)

source = sys.argv[1] if len(sys.argv)>1 else os.path.join(ROOT,'art-source','ui','attacker-list-approved-20261209.png')
with Image.open(source) as ref:
    assert ref.size == (955,1287), ref.size
    atlas.paste(direct_reference_plate(ref,False),(8,8))
    atlas.paste(direct_reference_plate(ref,True),(8,142))
bar_source = os.path.join(ROOT,'art-source','ui','attacker-list-health-approved-20261209.png')
with Image.open(bar_source) as bar_ref:
    assert bar_ref.size == (526,116), bar_ref.size
    atlas.paste(direct_reference_track(bar_ref,True),(144,436))
    atlas.paste(direct_reference_track(bar_ref,False),(144,470))

atlas.save(OUT_PNG)

# Generate deterministic Cocos Creator 3.8.8 .meta file if not already present
if os.path.exists(OUT_META):
    with open(OUT_META, 'r', encoding='utf-8') as f:
        existing = json.load(f)
    base_uuid = existing['uuid']
else:
    base_uuid = str(uuid.uuid5(uuid.NAMESPACE_URL, 'project://assets/resources/art/attacker-list/skin.png'))

hw, hh = ATLAS_W / 2.0, ATLAS_H / 2.0
meta = {
    'ver': '1.0.27',
    'importer': 'image',
    'imported': True,
    'uuid': base_uuid,
    'files': ['.json', '.png'],
    'subMetas': {
        '6c48a': {
            'importer': 'texture',
            'uuid': f'{base_uuid}@6c48a',
            'displayName': 'skin',
            'id': '6c48a',
            'name': 'texture',
            'userData': {
                'wrapModeS': 'clamp-to-edge',
                'wrapModeT': 'clamp-to-edge',
                'imageUuidOrDatabaseUri': base_uuid,
                'isUuid': True,
                'visible': False,
                'minfilter': 'linear',
                'magfilter': 'linear',
                'mipfilter': 'none',
                'anisotropy': 0,
            },
            'ver': '1.0.22',
            'imported': True,
            'files': ['.json'],
            'subMetas': {},
        },
        'f9941': {
            'importer': 'sprite-frame',
            'uuid': f'{base_uuid}@f9941',
            'displayName': 'skin',
            'id': 'f9941',
            'name': 'spriteFrame',
            'userData': {
                'trimThreshold': 1,
                'rotated': False,
                'offsetX': 0,
                'offsetY': 0,
                'trimX': 0,
                'trimY': 0,
                'width': ATLAS_W,
                'height': ATLAS_H,
                'rawWidth': ATLAS_W,
                'rawHeight': ATLAS_H,
                'borderTop': 0,
                'borderBottom': 0,
                'borderLeft': 0,
                'borderRight': 0,
                'packable': False,
                'pixelsToUnit': 100,
                'pivotX': 0.5,
                'pivotY': 0.5,
                'meshType': 0,
                'isUuid': True,
                'imageUuidOrDatabaseUri': f'{base_uuid}@6c48a',
                'atlasUuid': '',
                'trimType': 'none',
                'vertices': {
                    'rawPosition': [-hw, -hh, 0, hw, -hh, 0, -hw, hh, 0, hw, hh, 0],
                    'indexes': [0, 1, 2, 2, 1, 3],
                    'uv': [0, ATLAS_H, ATLAS_W, ATLAS_H, 0, 0, ATLAS_W, 0],
                    'nuv': [0, 0, 1, 0, 0, 1, 1, 1],
                    'minPos': {'x': -hw, 'y': -hh, 'z': 0},
                    'maxPos': {'x': hw, 'y': hh, 'z': 0},
                },
                'isFlipUVY': False,
            },
            'ver': '1.0.12',
            'imported': True,
            'files': ['.json'],
            'subMetas': {},
        },
    },
    'userData': {
        'type': 'sprite-frame',
        'fixAlphaTransparencyArtifacts': False,
        'hasAlpha': True,
        'redirect': f'{base_uuid}@6c48a',
    },
}

with open(OUT_META, 'w', encoding='utf-8') as f:
    json.dump(meta, f, indent=2)
    f.write('\n')

print('Generated:', OUT_PNG, f'({ATLAS_W}x{ATLAS_H})', 'uuid:', base_uuid)
