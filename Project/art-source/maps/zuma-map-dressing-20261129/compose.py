"""Author the dressing layer in world coordinates. Run from any directory."""
from collections import Counter, defaultdict
from pathlib import Path
import hashlib
import json
import math
import random

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.spatial import cKDTree


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
RES = PROJECT / 'assets/resources'
OUTPUT = PROJECT.parent / 'outputs' / HERE.name
PARENT = HERE.parent / 'zuma-natural-design-installed-20261115'
PPU = 64
HALF = 128


def read(path):
    return json.loads(path.read_bytes())


def write(path, value):
    path.write_bytes((json.dumps(value, indent=2, ensure_ascii=False) + '\n').encode())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pixel(x, y):
    return (x + HALF) * PPU, (HALF - y) * PPU


def grid(x, y):
    return int((HALF - y) * 4), int((x + HALF) * 4)


def line_distance(x, y, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)


# Paired stops follow the shoulders of the old pilgrimage routes. Each tuple gives
# the centre, the direction in which debris/vegetation tails off, and the motif.
STOPS = [
    (-27.7, -29.8, 32, 'fallen-gate'), (-18.6, -37.8, -22, 'violets'),
    (-31.2, -44.7, 18, 'deadfall'), (-16.8, -22.8, 62, 'scree'),
    (-43.2, -40.4, 42, 'shade'), (-48.1, -59.0, -27, 'waystone'),
    (-56.4, -50.3, 60, 'violets'), (-70.8, -63.4, 38, 'scree'),
    (-85.4, -73.0, -20, 'waystone'), (-80.2, -82.5, 34, 'procession'),
    (-88.6, -86.8, 12, 'shade'), (-72.4, -92.6, -34, 'fallen-gate'),
    (-88.7, -101.0, -15, 'deadfall'), (-65.1, -87.8, 32, 'procession'),
    (-67.4, -18.3, -16, 'scree'), (-55.8, -19.5, 27, 'shade'),
    (-42.6, -26.9, 10, 'dry-herbs'), (-31.0, -13.4, -22, 'deadfall'),
    (-11.8, -12.9, 45, 'waystone'), (-2.6, -2.1, -24, 'scree'),
    (8.9, -.9, 22, 'fallen-gate'), (9.1, 11.0, 68, 'violets'),
    (23.6, 6.1, -28, 'deadfall'), (32.8, -5.6, 8, 'shade'),
    (-83.7, 20.9, -8, 'bank'), (-77.9, 13.4, 22, 'shade'),
    (-60.8, 23.8, -26, 'violets'), (-66.7, 16.2, -32, 'scree'),
    (-27.2, 48.6, 66, 'bank'), (-13.9, 61.4, 27, 'shade'),
    (-20.4, 73.3, 36, 'deadfall'), (-10.3, 36.5, -14, 'scree'),
    (1.2, 23.9, 60, 'dry-herbs'), (18.9, 38.3, 32, 'waystone'),
    (34.6, 45.7, 28, 'procession'), (46.7, 52.6, 38, 'fallen-gate'),
    (53.0, 56.9, -12, 'procession'), (65.2, 63.2, 50, 'violets'),
    (72.8, 54.0, 18, 'waystone'), (45.8, 74.0, -44, 'shade'),
    (63.0, 79.9, -15, 'procession'), (54.7, 20.8, 62, 'deadfall'),
    (61.1, -2.3, 35, 'bank'), (52.1, -8.4, 60, 'shade'),
    (38.1, -22.7, -25, 'scree'), (49.4, -31.3, 24, 'violets'),
    (59.4, -46.8, -27, 'deadfall'), (74.4, -59.1, 18, 'bank'),
    (88.2, -83.7, 20, 'bank'), (56.7, -78.2, 8, 'scree'),
    (37.5, -83.9, -37, 'dry-herbs'), (20.1, -89.4, 4, 'deadfall'),
    (27.1, -96.5, -12, 'violets'), (-4.8, -100.3, -23, 'scree'),
    (-88, -97, 32, 'votive'), (-80,-64,-18,'collapsed-tablets'),
    (-8.3, -45, 18, 'fallen-gate'), (1,-68,48,'votive'),
    (-103, -42, 34, 'collapsed-tablets'), (-119,-80,-28,'waystone'),
    (-37, -80, -15, 'old-bones'), (-16, -106, 36, 'collapsed-tablets'),
    (16, -110, 12, 'waystone'), (60,-105,-38,'old-bones'),
    (96,-102, 38, 'fallen-gate'), (106,-53,-22,'collapsed-tablets'),
    (88,-32, 10, 'old-bones'), (78,4,-28,'waystone'),
    (105,33, -24, 'fallen-gate'), (83,79,10,'collapsed-tablets'),
    (50,91,-45,'votive'), (20,110,22,'waystone'), (-10,94,-30,'collapsed-tablets'),
    (-5,53, 40,'fallen-gate'), (24,24,-33,'collapsed-tablets'),
    (23,-43,22,'old-bones'), (-47,-5,-20,'votive'), (-100,6,14,'waystone'),
]

# Original kit sizes, with the other maps' existing textures and ground anchors.
BORROWED = {
    'broken-column': ('woma-forest-temple', 'pillar-broken', 1.28),
    'old-paving': ('woma-forest-temple', 'paving-patch', 4.45),
    'fine-gravel': ('centipede-cave', 'gravel-fine', 1.64),
    'split-stump': ('demon-dragon-wasteland', 'stump', 3.15),
    'cracked-earth': ('demon-dragon-wasteland', 'cracked', 3.55),
    'bone-chips': ('demon-dragon-wasteland', 'bone-stones', 1.72),
}
EXTRA_ZUMA = ('flowers', 'leaf-clump', 'pillar-short')
# These project-owned pieces use the older Zuma carved-stone kit. Its sprites
# have transparent margins; the contact pivots below refer to the full canvas.
CARVED = {
    'mottled-lichen': ('plague-n2070246506156221888',4.74,.54),
    'broadleaves': ('plague-n6630006412661226184',4.74,.58),
    'fallen-leaves': ('plague-8011154707375769064',3.55,.55),
    'heather': ('plague-1399156723027637412',3.12,.89),
    'split-slab': ('plague-3038490101213207212',6.35,.52),
    'engraved-slab': ('plague-n5429619351852800985',3.05,.61),
    'horn-remains': ('plague-n6335630797892706799',3.80,.61),
    'loose-bones': ('plague-6972893168120586220',4.45,.54),
    'rune-chips': ('plague-n3969933155191264809',4.66,.54),
    'worn-chips': ('plague-n4625291541520370864',4.6,.53),
    'windthrow': ('plague-n8133144165194353614',4.74,.74),
    'carved-fragment': ('plague-ruin-hint-fragment',4.74,.66),
    'old-ribs': ('plague-n3319341292468473658',5.75,.62),
    'votive-candles': ('plague-3822148459063614802',3.10,.81),
    'straw-grass': ('plague-n3438645838106182220',3.45,.67),
    'webbed-relic': ('plague-n7023671380333852406',2.5,.91),
    'carved-wall-up': ('plague-n3714426221944569073',3.6,.83),
    'carved-wall-down': ('plague-3897644451005450712',3.55,.82),
    'fallen-tablets': ('plague-5924624731677575173',4.15,.75),
    'carved-stele': ('plague-ruin-hint-stele',4.74,.80)
}
FLATS = {'old-paving','cracked-earth','fine-gravel','bone-chips','moss','mottled-lichen',
         'broadleaves','split-slab','rune-chips','worn-chips'}
REEDS = ('reeds-teal', 'fern', 'leaf-clump', 'broadleaves')
HERBS = ('fern', 'shrub-purple-1', 'leaf-clump', 'mottled-lichen', 'broadleaves')
UPRIGHT = {'windthrow':(.25,.09), 'old-ribs':(.19,.10), 'webbed-relic':(.33,.16),
           'carved-wall-up':(.34,.18), 'carved-wall-down':(.34,.18),
           'fallen-tablets':(.30,.15), 'carved-stele':(.14,.095), 'carved-fragment':(.18,.11)}


class Dressing:
    def __init__(self, base):
        self.base = base
        self.rng = random.Random(291163)
        scene = base['scene']
        self.assets = scene['assets'].copy()
        kit = read(PARENT / 'native-size-table.json')
        self.width = {k: v['worldWidth'] for k, v in kit.items()}
        self.pivot = {p['assetId']: p['pivot'] for p in scene['props']}
        for key in EXTRA_ZUMA:
            tex = 'maps/zuma-open-sanctuary-installed-20261113/' + key
            path = RES / (tex + '.png')
            with Image.open(path) as im:
                self.assets[key] = dict(texture=tex, width=im.width, height=im.height, sha256=sha(path))
            self.pivot[key] = [.5, .92]
        for key, (source, original, width) in BORROWED.items():
            other = read(RES / 'data/maps' / (source + '.json'))['scene']
            self.assets[key] = other['assets'][original]
            self.width[key] = width
            self.pivot[key] = next(p['pivot'] for p in other['props'] if p['assetId'] == original)
        older = read(RES / 'data/maps/plague-land.json')['scene']['assets']
        for key,(original,width,pivot_y) in CARVED.items():
            self.assets[key] = older[original]
            self.width[key] = width
            self.pivot[key] = [.5,pivot_y]
        self.base_grid = np.array([list(row.encode()) for row in base['collisionGrid']['passable']]) == ord('0')
        self.blocked = self.base_grid
        self.clearance = distance_transform_edt(~self.base_grid) * .25
        with Image.open(PARENT / 'water-mask.png') as im:
            water = np.asarray(im.resize((1024, 1024), Image.Resampling.NEAREST)) > 127
        self.shore = distance_transform_edt(~water) * .25
        self.water_depth = distance_transform_edt(water) * .25
        parent_layout = read(PARENT / 'placements.json')
        self.routes = [[(x / 1254 * 256 - 128, 128 - y / 1254 * 256) for x, y in route]
                       for route in parent_layout['wideRoutesReference']]
        self.segments = [(a,b) for route in self.routes for a,b in zip(route, route[1:])]
        landmarks = [z['world'] for z in read(PARENT / 'registration.json')['landmarks']]
        spawns = [p for k, v in base.items() if k.endswith('Spawns') for p in v]
        self.protected = [(p['x'],p['y']) for p in [base['heroSpawn'], *spawns, *landmarks]]
        self.originals = cKDTree([(p['x'] / PPU - HALF, HALF - p['y'] / PPU) for p in scene['props']])
        self.centres = []
        self.used = defaultdict(list)
        self.props, self.feet, self.groups = [], [], []

    def can_place(self, x, y, radius, clearance, solid):
        if max(abs(x), abs(y)) > 122.8:
            return False
        row, col = grid(x, y)
        if self.clearance[row,col] < clearance or self.originals.query((x,y))[0] < .44:
            return False
        if solid:
            if any(math.hypot(x-a, y-b) < 3.0 + radius for a,b in self.protected):
                return False
            if any(line_distance(x, y, a, b) < 3.45 + radius for a,b in self.segments):
                return False
            if any(math.hypot(x-a, y-b) < r for a,b,r in [(55.8,65.4,8.0), (-83.5,-92.4,5.5)]):
                return False
        cx, cy = math.floor(x / 6), math.floor(y / 6)
        for i in range(cx-1,cx+2):
            for j in range(cy-1,cy+2):
                for a,b,r,other_solid in self.used[(i,j)]:
                    gap = 2.3 + radius + r if solid and other_solid else .48 + min(r, radius)
                    if math.hypot(x-a, y-b) < gap:
                        return False
        return True

    def add(self, key, x, y, factor=1):
        w = self.width[key] * factor
        kind = 'decor'
        foot = None
        if key.startswith(('pine-', 'dead-')) or key == 'split-stump':
            kind, foot = 'tree', ((.15 if key=='split-stump' else .115)*w, .09*w)
        elif key.startswith('rock-') or key in ('native-rock-small','native-rock-medium'):
            kind, foot = 'rock', (.35*w, .21*w)
        elif key in ('broken-column','pillar-short','native-pillar'):
            kind, foot = 'column', (.32*w, .20*w)
        elif key.startswith('wall-'):
            kind, foot = 'wall', (.37*w, .20*w)
        elif key in UPRIGHT:
            kind = 'deadwood' if key=='windthrow' else 'remains' if key=='old-ribs' else 'ruin'
            foot = tuple(v*w for v in UPRIGHT[key])
        elif key in ('heather','votive-candles','straw-grass'):
            kind = 'undergrowth'
        elif key == 'old-paving':
            kind = 'paving'
        radius = max(foot) if foot else .12
        clearance = 2.35 + radius if foot else max(.42, w*.31 if key in FLATS else .55)
        if not self.can_place(x, y, radius, clearance, bool(foot)):
            return False
        a = self.assets[key]
        sx, sy = pixel(x,y)
        pivot = self.pivot[key]
        pid = 'dressing-%04d' % len(self.props)
        self.props.append(dict(instanceId=pid, assetId=key, x=round(sx,2), y=round(sy,2),
                               scale=round(w*PPU/a['width'],7), pivot=pivot, rotation=0,
                               layer='objects' if foot or kind=='undergrowth' else 'rear',
                               depth=round(sy - (16384 if key in ('old-paving','cracked-earth','mottled-lichen','broadleaves') else 0),2),
                               role=kind))
        self.used[(math.floor(x / 6), math.floor(y / 6))].append((x,y,radius,bool(foot)))
        if foot:
            rx, ry = foot
            self.feet.append(dict(id=pid, x=round(x,4), y=round(y,4), rx=round(rx,4), ry=round(ry,4)))
        return True

    def group(self, x, y, degrees, motif, origin):
        r = self.rng
        theta = math.radians(degrees)
        ux, uy = math.cos(theta), math.sin(theta)
        start = len(self.props)
        ruins = ('fallen-gate','waystone','procession','votive','collapsed-tablets')
        if motif in (*ruins,'deadfall','shade','old-bones','scree') and motif!='procession':
            # Move the whole pocket to the nearest usable shoulder, so a protected
            # path or spawn cannot silently remove the focal prop and leave its floor behind.
            offsets = [(0,0)] + [(d*math.cos(theta+k*math.pi/4),d*math.sin(theta+k*math.pi/4))
                                  for d in (1.8,3.5,5.1) for k in (2,-2,0,4,1,-1,3,-3)]
            for dx,dy in offsets:
                if self.can_place(x+dx,y+dy,1.2,3.65,True):
                    x,y = x+dx,y+dy
                    break

        def at(keys, along=0, across=0, size=1):
            key = keys if isinstance(keys,str) else r.choice(keys)
            for _ in range(5):
                a, b = along+r.uniform(-.42,.42), across+r.uniform(-.4,.4)
                if self.add(key, x+a*ux-b*uy, y+a*uy+b*ux, size*r.uniform(.90,1.07)):
                    return True
            return False

        def strand(keys, count, length, width):
            for i in range(count):
                a = length * ((i + r.uniform(.05,.95)) / count - .40)
                at(keys,a,r.uniform(-width,width),r.uniform(.83,1.10))

        if motif in ruins:
            if motif=='fallen-gate':
                at(('carved-wall-up','carved-wall-down','wall-down'))
                at(('pillar-short','broken-column','carved-fragment'),3.5,.8)
            elif motif=='waystone':
                at(('carved-stele','broken-column','pillar-short'))
            elif motif=='votive':
                at('webbed-relic')
                at('votive-candles',1.8,-1)
            elif motif=='collapsed-tablets':
                at('fallen-tablets')
            if motif=='procession':
                at(('old-paving','split-slab'),-.6,-1.3,.83)
            else:
                at(('split-slab','mottled-lichen','cracked-earth'),-.5,-1.6)
            strand(('rune-chips','fine-gravel','mottled-lichen','worn-chips'),r.randint(3,5),7.6,1.35)
            at(('heather','broadleaves','straw-grass'),-1.6,1.2)
        elif motif == 'shade':
            at(('pine-1','pine-2','dead-1'))
            at(('native-rock-medium','rock-3','heather'),2.7,-.8)
            at(('mottled-lichen','broadleaves'),-.9,-.8)
            strand(('fern','leaf-clump','fungi-1','moss','broadleaves'),r.randint(4,7),6.8,1.45)
        elif motif in ('deadfall','old-bones'):
            at('old-ribs' if motif=='old-bones' else ('split-stump','windthrow','windthrow','dead-2','dead-3','dead-4'))
            at(('cracked-earth','mottled-lichen'),1.1,-1.1)
            strand(('bone-chips','fine-gravel','straw-grass','worn-chips'),r.randint(3,5),6.2,1.35)
        elif motif == 'scree':
            at(('rock-1','rock-2','rock-3','rock-4','native-rock-medium','carved-fragment'))
            if r.random()<.40:
                at('native-rock-small',2.8,-.7)
            strand(('fine-gravel','mottled-lichen','rune-chips','fern'),r.randint(3,6),6.9,1.1)
        elif motif == 'bank':
            strand(REEDS,r.randint(3,6),6.6,1.1)
            at(('mottled-lichen','broadleaves'),-2.1,-.9)
            at(('heather','leaf-clump','straw-grass'),1.1,.3)
            if r.random()<.62:
                at(('flowers','shrub-purple-1'),1.5,1.5)
        elif motif == 'violets':
            at(('heather','heather','leaf-clump'),-1.1,.6)
            at('broadleaves',-.4,-.3)
            strand(('shrub-purple-1','fungi-1','flowers','moss'),r.randint(3,6),5.4,1.1)
        elif motif == 'dry-herbs':
            at('cracked-earth',-.7,.5)
            strand(('bone-chips','fine-gravel','straw-grass','mottled-lichen'),r.randint(2,5),5.9,1.1)
        elif motif == 'understory':
            strand(HERBS,r.randint(3,6),5.6,1.4)
            at(('heather','fungi-1','straw-grass'),1.8,.6)
        else:
            raise ValueError(motif)
        if len(self.props)>start:
            self.centres.append((x,y))
            self.groups.append(dict(motif=motif, origin=origin, x=round(x,2), y=round(y,2),
                                    start=start, count=len(self.props)-start))

    def habitat(self, x, y):
        r = self.rng
        row,col = grid(x,y)
        if self.shore[row,col] < 8.5:
            return r.choice(('bank','bank','understory','violets','scree'))
        if min(math.hypot(x-a,y-b) for a,b in [(55.8,65.4),(-83.5,-92.4)]) < 19:
            return r.choice(('procession','scree','violets','dry-herbs'))
        if self.clearance[row,col] < 6:
            return r.choice(('scree','violets','understory','shade'))
        # Wet northern slopes and the drier south have different silhouettes.
        if y > 24 or (x < -45 and y > -26):
            return r.choice(('understory','violets','shade','scree','understory','shade','dry-herbs'))
        if (x > 17 and y < -20) or y < -64:
            return r.choice(('deadfall','dry-herbs','scree','dry-herbs','understory','violets'))
        return r.choice(('scree','understory','shade','violets','deadfall','dry-herbs','violets'))

    def compose(self):
        r = self.rng
        for x,y,angle,motif in STOPS:
            self.group(x,y,angle,motif,'authored')
        # Sample only dry, previously under-dressed ground. Minimum distances vary
        # between pockets, so the empty areas and tails do not form a regular grid.
        for _ in range(8500):
            x,y = r.uniform(-121.7,121.7), r.uniform(-121.7,121.7)
            row,col = grid(x,y)
            if self.clearance[row,col]<1.1 or self.originals.query((x,y))[0]<2.0:
                continue
            gap = r.uniform(8.9,15.7)
            if any((x-a)**2+(y-b)**2 < gap*gap for a,b in self.centres):
                continue
            self.group(x,y,r.uniform(-180,180),self.habitat(x,y),'habitat')
        # In longer clearings a few low details carry the eye from one pocket to
        # the next. These never become tall obstacles or continuous paved paths.
        for _ in range(6200):
            x,y = r.uniform(-122,122), r.uniform(-122,122)
            row,col = grid(x,y)
            if self.clearance[row,col]<.95 or self.originals.query((x,y))[0]<2.3:
                continue
            gap = r.uniform(5.0,9.0)
            if any((x-a)**2+(y-b)**2 < gap*gap for a,b in self.centres):
                continue
            start = len(self.props)
            if self.shore[row,col]<5:
                key = r.choice(REEDS)
            elif y < -35 or x > 35:
                key = r.choice(('cracked-earth','fine-gravel','straw-grass','worn-chips','shrub-purple-1'))
            else:
                key = r.choice(('leaf-clump','fern','fine-gravel','broadleaves','mottled-lichen','shrub-purple-1'))
            if self.add(key,x,y,r.uniform(.79,1.03)):
                if r.random()<.35:
                    self.add(r.choice(('fine-gravel','moss')),x+r.uniform(.8,1.7),y+r.uniform(-.8,.8))
                self.centres.append((x,y))
                self.groups.append(dict(motif='low-accent',origin='interstitial',x=round(x,2),y=round(y,2),
                                        start=start,count=len(self.props)-start))

    def seat_on_existing_ground(self):
        """Place hard silhouettes on existing rock bases. Walkable area fixes both
        the number and the seeded positions of field monsters in this project."""
        scene = self.base['scene']
        def coords(p):
            return p['x']/PPU-HALF, HALF-p['y']/PPU
        rocks = cKDTree([coords(p) for p in scene['props'] if p['role']=='rock'])
        tall = cKDTree([coords(p) for p in scene['props'] if p['role'] not in ('rock','decor')])
        rows,cols = np.where(self.base_grid & (self.water_depth<1.15))
        xy = np.stack(((cols+.5)*.25-HALF,HALF-(rows+.5)*.25),axis=1)
        supported = (rocks.query(xy)[0]<1.4) & (tall.query(xy)[0]>2.7) & (np.abs(xy).max(axis=1)<122)
        seats = cKDTree(xy[supported])
        by_id = {p['instanceId']:p for p in self.props}
        placed = []
        substitutions = Counter()

        def find_seat(key,x,y,rx,ry,reach):
            indices = seats.query_ball_point((x,y),reach)
            water_ok = key in ('carved-wall-up','carved-wall-down','fallen-tablets','windthrow','carved-fragment')
            def score(i):
                px,py = seats.data[i]
                return math.hypot(px-x,py-y) + 12*self.water_depth[grid(px,py)]
            indices.sort(key=score)
            for i in indices:
                px,py = map(float,seats.data[i])
                if any(math.hypot(px-a['x'],py-a['y'])<3+rx+a['rx'] for a in placed):
                    continue
                if any(math.hypot(px-a,py-b)<3+rx for a,b in self.protected):
                    continue
                if any(line_distance(px,py,a,b)<3.45+rx for a,b in self.segments):
                    continue
                row,col = grid(px,py)
                if self.water_depth[row,col] > (.75 if water_ok else 0):
                    continue
                hx,hy = math.ceil(rx*4)+1,math.ceil(ry*4)+1
                rr,cc = np.mgrid[row-hy:row+hy+1,col-hx:col+hx+1]
                dx = np.maximum(0,np.abs((cc+.5)*.25-HALF-px)-.125)
                dy = np.maximum(0,np.abs(HALF-(rr+.5)*.25-py)-.125)
                contact = (dx/rx)**2+(dy/ry)**2 < 1
                if self.base_grid[rr,cc][contact].all():
                    return px,py
            return None

        # On the rocky banks the larger carvings have an existing ledge to sit
        # on. The narrow trail markers use the small outcrops in the interior.
        sites = [
            ('native-pillar',-17,-38), ('broken-column',-9,-37), ('carved-stele',8,-28),
            ('pillar-short',-63,-1), ('carved-stele',-77,3), ('broken-column',-7,22),
            ('carved-stele',16,-66), ('pillar-short',-7,-76), ('native-pillar',17,101),
            ('carved-wall-up',-83,30), ('fallen-tablets',-57,53), ('windthrow',-32,83),
            ('webbed-relic',-101,90), ('fallen-tablets',70,18), ('carved-wall-down',76,-12),
            ('windthrow',96,-23), ('fallen-tablets',82,-65), ('carved-fragment',87,-78),
        ]
        for key,x,y in sites:
            width = self.width[key]
            special = (.25,.09) if key=='windthrow' else (.32,.20)
            rx,ry = (v*width for v in UPRIGHT.get(key,special))
            seat = find_seat(key,x,y,rx,ry,14)
            if not seat:
                continue
            px,py = seat
            start = len(self.props)
            pid = 'dressing-%04d' % start
            sx,sy = pixel(px,py)
            role = 'column' if key.endswith('pillar') or key in ('pillar-short','broken-column') else 'deadwood' if key=='windthrow' else 'ruin'
            self.props.append(dict(instanceId=pid,assetId=key,x=sx,y=sy,
                                   scale=round(width*PPU/self.assets[key]['width'],7),pivot=self.pivot[key],
                                   rotation=0,layer='objects',depth=sy,role=role))
            placed.append(dict(id=pid,x=px,y=py,rx=round(rx,4),ry=round(ry,4)))
            near_water = self.shore[grid(px,py)] < 3
            fringe = ('reeds-teal','broadleaves','fern','heather') if near_water else ('rune-chips','fine-gravel','mottled-lichen')
            for _ in range(36):
                if len(self.props)-start >= 6:
                    break
                a = self.rng.uniform(0,2*math.pi)
                dist = self.rng.uniform(1.25,4.1)
                self.add(self.rng.choice(fringe),px+math.cos(a)*dist,py+math.sin(a)*dist)
            self.groups.append(dict(origin='authored',motif='shore-remnant' if near_water else 'outcrop-marker',
                                    x=px,y=py,start=start,count=len(self.props)-start))

        for f in self.feet:
            prop = by_id[f['id']]
            x,y,rx,ry = (f[k] for k in ('x','y','rx','ry'))
            key = prop['assetId']
            monument = prop['role'] in ('column','ruin','wall')
            seat = find_seat(key,x,y,rx,ry,16 if monument else 8.5)
            if seat:
                px,py = seat
                prop['x'],prop['y'] = pixel(px,py)
                prop['depth'] = prop['y']
                placed.append({**f,'x':px,'y':py})
            else:
                if key in ('old-ribs','dead-3','dead-4'):
                    options = ('horn-remains','loose-bones','straw-grass')
                elif key=='windthrow' or prop['role'] in ('tree','deadwood'):
                    options = ('heather','heather','fallen-leaves','straw-grass')
                elif monument:
                    options = ('engraved-slab','split-slab','votive-candles')
                else:
                    options = ('rune-chips','worn-chips','broadleaves','straw-grass')
                low = self.rng.choice(options)
                stands = low in ('heather','straw-grass','votive-candles')
                prop.update(assetId=low,scale=round(self.width[low]*PPU/self.assets[low]['width'],7),
                            pivot=self.pivot[low],layer='objects' if stands else 'rear',
                            role='undergrowth' if stands else 'paving' if low=='engraved-slab' else 'decor')
                substitutions[low]+=1
        self.feet = placed
        print('Hard props on existing rock bases:',len(placed),'walkable substitutions:',dict(substitutions))

        # A mature heather has a strong silhouette. Give its close neighbours a
        # lower profile so shoreline pockets have a distinct back and front.
        leaders = []
        for p in self.props:
            if p['assetId']!='heather':
                continue
            x,y = coords(p)
            if any(math.hypot(x-a,y-b)<2.85 for a,b in leaders):
                key = self.rng.choice(('fern','fungi-1','broadleaves'))
                p.update(assetId=key,scale=round(self.width[key]*PPU/self.assets[key]['width'],7),
                         pivot=self.pivot[key],layer='rear',role='decor')
            else:
                leaders.append((x,y))


def main():
    OUTPUT.mkdir(exist_ok=True)
    m = read(HERE / 'before/woma-temple.json')
    d = Dressing(m)
    d.compose()
    d.seat_on_existing_ground()
    layer = dict(art_source='existing', parent=PARENT.name, coordinates='world, east x / north y',
                 groups=d.groups, props=d.props, solidBases=d.feet)
    write(HERE / 'dressing.json',layer)
    scene = m['scene']
    scene['props'] += d.props
    used = {p['assetId'] for p in scene['props']}
    scene['assets'] = {k:a for k,a in d.assets.items() if k in used}
    scene['sourceMapId'] = m['revision'] = m['decorationRevision'] = HERE.name
    scene['registrySha256'] = sha(HERE / 'dressing.json')
    write(OUTPUT / 'candidate.json',m)
    Image.fromarray(d.blocked.astype('uint8')*255).save(OUTPUT / 'collision-materials.png')
    pockets = sum(g['origin']!='interstitial' for g in d.groups)
    print('Pockets:',pockets,'low accents:',len(d.groups)-pockets,'new props:',len(d.props),
          'props on existing bases:',len(d.feet),'blocked cells added:',int((d.blocked & ~d.base_grid).sum()))
    print(Counter(p['assetId'] for p in d.props))


if __name__ == '__main__':
    main()
