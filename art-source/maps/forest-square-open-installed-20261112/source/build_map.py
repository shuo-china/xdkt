"""Compose a new square forest concept entirely from archived Top Heroes PNGs.

No image-generation services, painted replacement art, runtime changes or
collision/navigation claims. Pillow only resamples/composites existing art.
Run: C:/Python311/python.exe build_map.py
"""
from pathlib import Path
from functools import lru_cache
import collections
import hashlib
import json
import math
import random
import shutil
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent
SIZE = 4096
PPU = 64
WORLD = SIZE / PPU
SEED = 261111140
ASSETS = json.loads((ROOT/'source-assets.json').read_text('utf-8'))['assets']
PONDS = json.loads((ROOT/'source-ponds.json').read_text('utf-8'))['ponds']
used = set()
records = []
rng = random.Random(SEED)

GRASS = ['-691338410500040563', '6995685394254321834']
TREES = ['7656841126903196748', '6192789559739428242']
MOUNTAIN = '346680323266507675'
ROCKS = ['-7424925558520666051','4276478989592065748','3823615902232822313']
BUSHES = ['-4576032545097335053','-2850963881272935560','-6191093403301029618']
DETAILS = ['-5596169086952776170','1889894370351988462','-8997824539986410995','-1267774795086647330']
ROADS = ['9166387656049773829','-6323391917147386323','-1074522531849279388','8308076376518050785']

# Native four-neighbour road graph, using the original isometric cell basis.
# Sprite choices below were checked against actual field_map_2 adjacencies.
ROAD_GRID_PATHS = [
    [(0,0),(0,-9),(5,-9),(5,-22),(9,-22),(9,-39),(18,-39)],
    [(5,-22),(-1,-22),(-1,-32),(3,-32),(3,-40)],
]
# Convert the author's down-screen layout into Unity's up-positive source basis.
ROAD_GRID_PATHS = [[(-b,-a) for a,b in path] for path in ROAD_GRID_PATHS]
def road_world(a,b):
    return (3.0+a-b,44.0-(a+b)*.6)
PATHS = [[road_world(*p) for p in path] for path in ROAD_GRID_PATHS]
ROAD_TILES = {
    'AB':'Tile_Road_3','Aa':'Tile_Road_17','aB':'Tile_Road_18',
    'Bb':'Tile_Road_12','ab':'Tile_Road_4','Ab':'Tile_Road_19',
    'Aab':'Tile_Road_15','AaB':'Tile_Road_13','aBb':'Tile_Road_14',
    'b':'Tile_Road_1_1','a':'Tile_Road_1_2','A':'Tile_Road_2_2','B':'Tile_Road_2_1',
}
GROVES = [
    (26.0,13.8,3.5,3.0), (45.8,10.6,6.2,3.3),
    (9.2,28.0,3.3,4.3), (21.0,22.0,3.0,2.8),
    (54.5,39.8,3.4,4.2), (16.3,55.7,3.2,2.4),
    (37.0,55.6,4.8,2.2), (43.7,44.4,2.8,2.4),
]

def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()

def write(name, obj):
    (ROOT/name).write_text(json.dumps(obj, ensure_ascii=False, indent=2)+'\n', 'utf-8')

@lru_cache(maxsize=None)
def original(key):
    a = ASSETS[key]
    p = Path(a['source'])
    archived = ROOT/'source-sprites'/p.name
    if p.exists():
        assert sha(p) == a['sha256'], f'Original changed: {p}'
    if archived.exists():
        assert sha(archived) == a['sha256'], f'Archived input changed: {archived}'
        p = archived
    return Image.open(p).convert('RGBA')

@lru_cache(maxsize=512)
def sprite(key, scale=1.0):
    im = original(key)
    factor = PPU / ASSETS[key]['ppu'] * scale
    size = tuple(max(1, round(v*factor)) for v in im.size)
    # Premultiplied resampling prevents dark fringes along native alpha edges.
    return im.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')

def point_dist(p, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    t = max(0, min(1, ((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)))
    return math.hypot(p[0]-a[0]-t*dx, p[1]-a[1]-t*dy)

def pathdist(x,y):
    return min(point_dist((x,y),a,b) for ps in PATHS for a,b in zip(ps,ps[1:]))

def paste(canvas, key, x, y, *, scale=1.0, anchor='center', role='ground', record=True, mask=None):
    im = sprite(key, scale)
    # Standing art's visible native foot is at 94% of its authored rectangle.
    ay = .94 if anchor == 'foot' else .5
    px = round(x*PPU-im.width*.5)
    py = round(y*PPU-im.height*ay)
    canvas.alpha_composite(im, (px,py))
    if mask is not None:
        mask.paste(Image.fromarray((np.asarray(im.getchannel('A'))>32).astype('uint8')*255), (px,py), im.getchannel('A'))
    used.add(key)
    if record:
        records.append({'asset': key, 'name': ASSETS[key]['name'], 'world': [round(x,5),round(y,5)],
                        'uniform_scale': scale, 'anchor': [.5,ay], 'pixel_rect': [px,py,im.width,im.height], 'role': role})

def ground_layer():
    # Background colour is sampled from original grass, not an invented texture.
    sample = original(GRASS[0]).getpixel((100,60))
    ground = Image.new('RGBA',(SIZE,SIZE), sample)
    ground_alpha = Image.new('RGBA',(SIZE,SIZE))
    n = math.ceil(WORLD*1.4)+4
    count = 0
    for a in range(-n,n+1):
        for b in range(-n,n+1):
            x, y = a-b, (a+b)*.6
            if not (-1.1 < x < WORLD+1.1 and -.7 < y < WORLD+.7):
                continue
            key = GRASS[(a*73856093 ^ b*19349663) % 7 == 0]
            paste(ground,key,x,y,record=False)
            paste(ground_alpha,key,x,y,record=False)
            count += 1
    return ground, ground_alpha, count

def build_ponds(ground):
    water = Image.new('RGBA',(SIZE,SIZE))
    pond_info = []
    for index, pond in enumerate(PONDS):
        cells = pond['cells']
        cx = (min(c['x'] for c in cells)+max(c['x'] for c in cells))/2
        cy = (min(c['y'] for c in cells)+max(c['y'] for c in cells))/2
        tx,ty = pond['target_world']
        before = len(records)
        for c in sorted(cells,key=lambda c:(c['order'],-c['y'])):
            assert abs(c['sx']-c['sy']) < 1e-6
            paste(water,c['asset'],tx+c['x']-cx,ty-(c['y']-cy),scale=c['sx'],role=f'pond-{index+1}')
        pond_info.append({'source_cell_count':pond['unique_cell_count'],'target_world':[tx,ty],
                          'placed_sprites':len(records)-before,'source_cells_preserved':True})
    ground.alpha_composite(water)
    ar = np.asarray(water)
    watermask = (ar[:,:,3]>80)&(ar[:,:,2]>ar[:,:,1]*.96)&(ar[:,:,1]>ar[:,:,0]*1.15)
    return watermask, pond_info

def roads(ground, watermask):
    layer=Image.new('RGBA',(SIZE,SIZE))
    cells=set()
    byname={a['name']:k for k,a in ASSETS.items()}
    for path in ROAD_GRID_PATHS:
        for a,b in zip(path,path[1:]):
            assert a[0]==b[0] or a[1]==b[1]
            n=abs(a[0]-b[0])+abs(a[1]-b[1])
            for i in range(n+1):
                cells.add((round(a[0]+(b[0]-a[0])*i/n),round(a[1]+(b[1]-a[1])*i/n)))
    for a,b in sorted(cells,key=lambda p:(-sum(p),p[0])):
        signature=''.join(k for k,da,db in [('A',1,0),('a',-1,0),('B',0,1),('b',0,-1)] if (a+da,b+db) in cells)
        name=ROAD_TILES[signature]
        x,y=road_world(a,b)
        assert not watermask[round(y*PPU),round(x*PPU)]
        paste(layer,byname[name],x,y,role='native-connected-dirt-path')
    ground.alpha_composite(layer)
    return layer

def main():
    ground, ground_alpha, count = ground_layer()
    watermask, pond_info = build_ponds(ground)
    road_layer=roads(ground,watermask)
    # Water distance is for visual placement clearance only, not game collision.
    distance_water = ndimage.distance_transform_edt(~watermask)/PPU
    props = []
    treepoints = []
    counts = collections.Counter()

    def wetclear(x,y,d=.6):
        ix,iy = round(x*PPU),round(y*PPU)
        return 0<=ix<SIZE and 0<=iy<SIZE and distance_water[iy,ix]>=d

    def add(key,x,y,role,scale=1.0,standing=True):
        if role in ['perimeter-tree','interior-grove-tree','boundary-rock','scattered-rock','forest-understory']:
            im=sprite(key,scale)
            left,right=x-im.width/PPU/2,x+im.width/PPU/2
            top,bottom=y-im.height/PPU*.94,y+im.height/PPU*.06
            if left<40 and right>24 and top<40 and bottom>25:
                return False
        props.append({'asset':key,'x':x,'y':y,'role':role,'scale':scale,'standing':standing})
        counts[role]+=1
        return True

    def put_tree(x,y,role):
        if not (1.5<x<62.5 and 4.1<y<63.7): return False
        if not wetclear(x,y,1.0) or pathdist(x,y)<1.7: return False
        if 23<x<40 and 23<y<41: return False
        if any(((x-a)/1.45)**2+((y-b)/1.20)**2<1 for a,b in treepoints):return False
        if not add(rng.choice(TREES),x,y,role):return False
        treepoints.append((x,y))
        return True

    # Dense but irregular perimeter: full square ground remains beneath it.
    for _ in range(6500):
        x,y = rng.uniform(1.7,62.3),rng.uniform(4.2,63.5)
        border = min(x,64-x,(y-2.0)*1.12,64-y)
        limit = 5.0+1.0*math.sin(x*.38)+.6*math.sin(y*.51)
        if border<limit and rng.random()<.80:
            put_tree(x,y,'perimeter-tree')
    for cx,cy,rx,ry in GROVES:
        for _ in range(170):
            x,y=rng.uniform(cx-rx,cx+rx),rng.uniform(cy-ry,cy+ry)
            if ((x-cx)/rx)**2+((y-cy)/ry)**2 < .92+.12*math.sin(x*2):
                put_tree(x,y,'interior-grove-tree')

    # Source rock spires accent corners and short edges; avoid a uniform wall.
    rockgroups=[(2.3,6.4,5),(60.7,7.4,6),(2.1,60.5,5),(60.3,61.3,5),
                (31.3,4.0,5),(61.0,23.0,4),(2.4,21.0,4),(25.0,62.5,5)]
    for cx,cy,n in rockgroups:
        for _ in range(n):
            x,y=cx+rng.uniform(-1.4,1.4),cy+rng.uniform(-.8,.8)
            if 1.2<x<62.8 and 3.5<y<63.6 and wetclear(x,y,.8) and pathdist(x,y)>2.1:
                add(MOUNTAIN,x,y,'boundary-rock')

    # Understory clusters grow at forest margins, leaving central sightlines open.
    for _ in range(580):
        x,y=rng.uniform(1.0,63),rng.uniform(3,63)
        near=min((math.hypot(x-a,y-b) for a,b in treepoints),default=100)
        if near<2.1 and wetclear(x,y,.5) and pathdist(x,y)>1.0:
            add(rng.choice(BUSHES),x,y,'forest-understory')

    for _ in range(165):
        x,y=rng.uniform(2,62),rng.uniform(3,63)
        if wetclear(x,y,.9) and pathdist(x,y)>1.0 and not (24<x<40 and 25<y<41):
            if rng.random()<.42 or min(math.hypot(x-a,y-b) for a,b in treepoints)<2.5:
                add(rng.choice(ROCKS),x,y,'scattered-rock')

    # Use native low-detail sprites at their original PPU, with irregular spacing.
    for _ in range(1150):
        x,y=rng.uniform(.8,63.2),rng.uniform(.8,63.2)
        if not wetclear(x,y,.2) or pathdist(x,y)<.65: continue
        if 24<x<40 and 25<y<41 and rng.random()<.69:continue
        key=rng.choices(DETAILS,weights=[5,2,2,1])[0]
        add(key,x,y,'ground-detail',standing=False)
    for _ in range(70):
        x,y=rng.uniform(2,62),rng.uniform(3,63)
        if wetclear(x,y,.4) and pathdist(x,y)>.7:
            add('-897604964225572461',x,y,'small-flowers',standing=False)

    # A few stumps/logs provide landmarks without buildings or monsters.
    landmarks=[('3131867428767800267',18.8,21.5),('4754861027911373545',40.6,45.2),
               ('-810282468986463853',10.9,25.1),('3131867428767800267',48.0,12.2),
               ('4754861027911373545',20.3,54.7),('3823615902232822313',25.7,15.6)]
    for key,x,y in landmarks:
        if wetclear(x,y,.3):add(key,x,y,'woodland-landmark')

    # Existing water-surface details are placed only inside the coherent ponds.
    ys,xs=np.where(watermask)
    ripple_points=[]
    for _ in range(100):
        if len(ripple_points)>=7:break
        i=rng.randrange(len(xs));x,y=xs[i]/PPU,ys[i]/PPU
        depth=ndimage.minimum_filter(watermask[max(0,ys[i]-35):ys[i]+36,max(0,xs[i]-50):xs[i]+51],size=3).all()
        if depth and all(math.hypot(x-a,y-b)>1.8 for a,b in ripple_points):
            add(rng.choice(['4790658669568710664','-8046974838904893108','3165447529810810240','3165447529810810240']),x,y,'water-ripples',standing=False)
            ripple_points.append((x,y))
    for pond in PONDS:
        cx,cy=pond['target_world']
        for ox,oy,key in [(-1.5,.4,'9175028627830972931'),(1.4,-.7,'6024711483487234597')]:
            x,y=cx+ox,cy+oy
            if watermask[round(y*PPU),round(x*PPU)]:add(key,x,y,'pond-leaves',standing=False)

    # Flat details are below all standing props. Trees/rocks sort by native foot.
    propmask=Image.new('L',(SIZE,SIZE))
    for p in sorted(props,key=lambda p:(int(p['standing']),p['y'],p['x'])):
        paste(ground,p['asset'],p['x'],p['y'],scale=p['scale'],anchor='foot' if p['standing'] else 'center',
              role=p['role'],mask=propmask if p['role'] in ['perimeter-tree','interior-grove-tree','boundary-rock','scattered-rock','forest-understory'] else None)

    ground.convert('RGB').save(ROOT/'forest-square-open-4096.png',compress_level=7)
    preview=ground.convert('RGB').resize((1600,1600),Image.Resampling.LANCZOS)
    preview.save(ROOT/'forest-square-open-preview.jpg',quality=95,subsampling=0)
    # Detail crops are true 1:1 source-resolution cuts of the assembled image.
    for name,box in [('center',(1536,1536,2560,2560)),('northwest-pond',(256,448,1536,1472)),
                     ('southeast-pond',(2560,2624,3840,3648)),('forest',(2688,256,3712,1280))]:
        ground.crop(box).convert('RGB').save(ROOT/f'detail-{name}.jpg',quality=95,subsampling=0)

    source_dir=ROOT/'source-sprites'
    source_dir.mkdir(exist_ok=True)
    inputs=[]
    for key in sorted(used):
        a=ASSETS[key];target=source_dir/Path(a['source']).name
        if Path(a['source']).exists():
            shutil.copyfile(a['source'],target)
        assert sha(target)==a['sha256']
        inputs.append({'id':key,**a,'archived_copy':str(target.relative_to(ROOT))})
    write('used-assets.json',{'art_source':'existing','image_generation_calls':0,'assets':inputs})
    write('composition.json',{'art_source':'existing','seed':SEED,'image_size':[SIZE,SIZE],
          'logical_extent':[WORLD,WORLD],'pixels_per_world_unit':PPU,'origin':'top-left',
          'ground_tiles':count,'paths_world':PATHS,'groves_world':GROVES,'ponds':pond_info,'placements':records})

    # Visual coverage diagnostics, intentionally not advertised as navigation.
    cover=np.asarray(propmask)>64
    openness=float((~cover&~watermask).mean())
    y1,y2,x1,x2=[round(v*PPU) for v in (25,40,24,40)]
    central=cover[y1:y2,x1:x2]
    water_labels,pond_count=ndimage.label(ndimage.binary_closing(watermask,iterations=2))
    component_sizes=np.bincount(water_labels.ravel())[1:]
    pond_components=int((component_sizes>1000).sum())
    road_mask=np.asarray(road_layer.getchannel('A'))>96
    road_labels,_=ndimage.label(road_mask,structure=np.ones((3,3)))
    road_sizes=np.bincount(road_labels.ravel())[1:]
    road_components=int((road_sizes>100).sum())
    corners=[np.asarray(ground_alpha.getchannel('A'))[y:y+128,x:x+128].max()>0
             for x,y in [(0,0),(SIZE-128,0),(0,SIZE-128),(SIZE-128,SIZE-128)]]
    checks=[
        {'id':'square-image','status':'PASS','value':list(ground.size),'expected':[4096,4096]},
        {'id':'water-area','status':'PASS' if watermask.mean()<.06 else 'FAIL','value':float(watermask.mean()),'threshold':.06},
        {'id':'two-small-ponds','status':'PASS' if pond_components==2 else 'FAIL','value':pond_components,'expected':2},
        {'id':'central-water','status':'PASS' if not watermask[y1:y2,x1:x2].any() else 'FAIL','value':int(watermask[y1:y2,x1:x2].sum()),'expected':0},
        {'id':'central-standing-cover','status':'PASS' if not central.any() else 'FAIL','value':int(central.sum()),'expected':0},
        {'id':'opaque-output','status':'PASS','value':'RGB PNG, continuous original-grass base'},
        {'id':'corners-have-ground','status':'PASS' if all(corners) else 'FAIL','value':list(map(bool,corners))},
        {'id':'no-uncovered-ground-pixels','status':'PASS' if np.asarray(ground_alpha.getchannel('A')).min()>0 else 'FAIL','value':int((np.asarray(ground_alpha.getchannel('A'))==0).sum()),'expected':0},
        {'id':'native-road-raster-connected','status':'PASS' if road_components==1 else 'FAIL','value':road_components,'expected':1},
        {'id':'original-sprite-integrity','status':'PASS','value':len(inputs),'expected':'all originals and archived copies SHA256 match'},
    ]
    write('quality.json',{'status':'PASS' if all(c['status']=='PASS' for c in checks) else 'FAIL',
          'checks':checks,'visual_open_ground_fraction':openness,'object_counts':dict(counts),
          'scope':'Static visual concept only; no collision, navigation or runtime validation.',
          'outputs':{n:{'sha256':sha(ROOT/n),'bytes':(ROOT/n).stat().st_size} for n in ['forest-square-open-4096.png','forest-square-open-preview.jpg']}})
    print(json.dumps({'size':ground.size,'used_sprites':len(inputs),'ground_tiles':count,'props':dict(counts),
                      'water_fraction':float(watermask.mean()),'visual_open_fraction':openness,'checks':checks}))
    assert all(c['status']=='PASS' for c in checks), 'See quality.json'

if __name__=='__main__':
    main()
