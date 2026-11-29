"""Assemble the approved reserved hub from independent imagegen assets.
Edit layout.json, then assemble; no image-generation or old-map overwrite on rebuild.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import json, hashlib, uuid, math, sys

ROOT=Path(__file__).resolve().parents[1]
REV='mengzhong-reserved-20261103'
ART=ROOT/'art-source/maps'/REV
RUN=ROOT/'assets/resources/maps/mengzhong'
REPORT=ROOT/'reports'/REV
W,H,PPU=116,96,50
SW,SH=W*PPU,H*PPU
def read(p): return json.loads(Path(p).read_text(encoding='utf-8'))
def write(p,d):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def pix(x,y): return ((x+W/2)*PPU,(H/2-y)*PPU)
def meta(p):
    out=Path(str(p)+'.meta')
    if p.suffix=='.png':
        d=read(ROOT/'assets/resources/art/shadow.png.meta')
        ident=read(out)['uuid'] if out.exists() else str(uuid.uuid5(uuid.NAMESPACE_URL,'project-mengzhong/'+p.relative_to(ROOT).as_posix()))
        d=json.loads(json.dumps(d).replace(d['uuid'],ident)); w,h=Image.open(p).size
        for s in d['subMetas'].values():
            s['displayName']=p.stem
            if s['importer']=='sprite-frame':
                u=s['userData'];u.update(trimX=0,trimY=0,offsetX=0,offsetY=0,width=w,height=h,rawWidth=w,rawHeight=h,trimType='none',packable=False)
                u['vertices']={'rawPosition':[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],'indexes':[0,1,2,2,1,3],'uv':[0,h,w,h,0,0,w,0],'nuv':[0,0,1,0,0,1,1,1],'minPos':[-w/2,-h/2,0],'maxPos':[w/2,h/2,0]}
        write(out,d)
    elif not out.exists():
        importer='json' if p.suffix=='.json' else 'typescript' if p.suffix=='.ts' else 'directory'
        write(out,{'ver':{'json':'1.0.0','typescript':'4.0.24','directory':'1.2.0'}[importer],'importer':importer,'imported':True,'uuid':str(uuid.uuid5(uuid.NAMESPACE_URL,'project-mengzhong/'+p.relative_to(ROOT).as_posix())),'files':['.json'] if importer=='json' else [],'subMetas':{},'userData':{}})

def init():
    p=ART/'layout.json'
    if p.exists():return
    courts=[(-32,25),(-43,2),(-32,-22),(32,25),(43,2),(32,-22)]
    shops=[(-20,2),(-16,17),(0,21),(16,17),(20,2)]
    slots=[]
    for i,(x,y) in enumerate(courts):
        for j,dx in enumerate([-3.4,3.4]):
            slots.append({'id':f'portal-{i*2+j+1:02}','kind':'portal','name':f'传送台 {i*2+j+1:02}','x':x+dx,'y':y-3.4,'enabled':False,'targetMap':None,'serviceId':None})
    for i,(x,y) in enumerate(shops):
        slots.append({'id':f'npc-{i+1:02}','kind':'npc','name':f'服务位置 {i+1:02}','x':x,'y':y-4.2,'enabled':False,'targetMap':None,'serviceId':None})
    for i,(x,y) in enumerate([(-23,-29),(-13,-32),(13,-32),(23,-29)]):
        slots.append({'id':f'extension-{i+1:02}','kind':'extension','name':f'扩展空地 {i+1:02}','x':x,'y':y,'enabled':False,'targetMap':None,'serviceId':None})
    write(p,{'id':'mengzhong','name':'盟重省','revision':REV,'width':W,'height':H,'heroSpawn':{'x':0,'y':-22},'courts':courts,'shops':shops,'slots':slots,
             'notes':'预留配置，enabled=false 的位置仅显示尚未开放；目标地图与服务处理器尚未绑定。位置以世界单位计，修改后运行 assemble 并构建。'})

def pack():
    RUN.mkdir(parents=True,exist_ok=True); (ART/'parts').mkdir(exist_ok=True)
    specs=[('arch','structures',(0,0,512,500)),('shop','structures',(512,0,1024,500)),('stall','structures',(1024,0,1536,500)),
           ('hall','structures',(0,510,512,1024)),('crystal','structures',(512,510,1024,1024)),('gate','structures',(1024,510,1536,1024))]
    for i,key in enumerate(['wall-up','wall-down','tower','palm','rocks','crates','well','pad','bush']):
        specs.append((key,'props',(i%3*512,i//3*1024//3,(i%3+1)*512,(i//3+1)*1024//3)))
    assets={}
    for key,sheet,box in specs:
        im=Image.open(ART/'generated'/f'{sheet}.png').convert('RGBA').crop(box)
        # Alpha bbox only. Preserve generated RGBA bytes inside each crop, no recolouring.
        bbox=im.getbbox(); im=im.crop(bbox); p=RUN/f'{key}.png';im.save(p);meta(p);im.save(ART/'parts'/f'{key}.png')
        assets[key]={'texture':'maps/mengzhong/'+key,'width':im.width,'height':im.height,'sha256':sha(p),'sourceSheet':sheet,'sourceRect':box,'alphaCrop':bbox}
    # The front arch is split using original pixels, so actors cross under it with correct side occlusion.
    for key in ['gate']:
        im=Image.open(RUN/f'{key}.png');cut=im.width//2
        for suffix,l,r in [('left',0,cut),('right',cut,im.width)]:
            p=RUN/f'{key}-{suffix}.png';im.crop((l,0,r,im.height)).save(p);meta(p)
            assets[f'{key}-{suffix}']={'texture':'maps/mengzhong/'+p.stem,'width':r-l,'height':im.height,'sha256':sha(p),'parent':key,'pixelRect':[l,0,r,im.height]}
    write(ART/'asset-registry.json',assets)
    return assets

def assemble():
    if json.loads((ROOT/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8')).get('revision') in ('town-natural-approved-20261112','town-native-terrain-edges-20261112','town-reference-interior-20261112','town-editor-layout-installed-20261113','town-original-art-animated-npcs-20261113','town-npc-six-frame-cap-20261113','town-portal-crossroads-center-20261113','town-ground-layered-calm-20261113','town-road-soft-ponds-20261113','town-ranking-board-20261113','town-noticeboard-dense-left-20261113','town-noticeboard-balanced-large-20261113'):
        raise RuntimeError('Current approved town is protected; use tools/town-natural-approved.py verify.')
    if not any(m['id']=='mengzhong' for m in read(ROOT/'assets/resources/data/map-catalog.json')['maps']):
        raise RuntimeError('Mengzhong retired from Project. Its sources are historical; do not reinstall it.')
    init(); cfg=read(ART/'layout.json'); assets=pack(); props=[]; blockers=[]
    images={k:Image.open(RUN/(k+'.png')).convert('RGBA') for k in assets}
    terrain=Image.open(ART/'generated/terrain.png').convert('RGBA');mid=terrain.width//2
    sand=terrain.crop((0,0,mid,terrain.height)).resize((512,512),Image.Resampling.LANCZOS)
    stone=terrain.crop((mid,0,terrain.width,terrain.height)).resize((420,420),Image.Resampling.LANCZOS)
    floor=Image.new('RGBA',(SW,SH));paved=floor.copy()
    for im,tile in [(floor,sand),(paved,stone)]:
        for y in range(0,SH,tile.height):
            for x in range(0,SW,tile.width): im.paste(tile,(x,y))
    mask=Image.new('L',(SW,SH));md=ImageDraw.Draw(mask)
    def ellipse(x,y,rx,ry,fill=255):
        px,py=pix(x,y);md.ellipse((px-rx*PPU,py-ry*PPU,px+rx*PPU,py+ry*PPU),fill=fill)
    def road(points,width):md.line([pix(*p) for p in points],fill=255,width=round(width*PPU),joint='curve')
    ellipse(0,-1,17,11)
    ring=[(37*math.cos(i*math.tau/120),23*math.sin(i*math.tau/120)-1) for i in range(121)]
    road(ring,4.8);road([(0,-42),(0,-7)],8);road([(0,8),(0,34)],6)
    for x,y in cfg['courts']:
        ellipse(x,y-2,9.3,6.6);road([(x,y-3),(x*.65,(y-1)*.65),(0,-1)],4.6)
    for x,y in cfg['shops']: ellipse(x,y-2,6.2,4);road([(x,y-4),(x*.6,(y-4)*.6),(0,-1)],4.5)
    for slot in cfg['slots']:
        if slot['kind']=='extension': ellipse(slot['x'],slot['y'],4.2,2.8);road([(slot['x'],slot['y']),(slot['x']*.9,-23)],3)
    mask=mask.filter(ImageFilter.GaussianBlur(5));floor=Image.composite(paved,floor,mask)
    def add(key,x,y,width,pivot=(.5,1),layer='objects',depth=None,collision=None):
        a=assets[key];scale=width*PPU/a['width'];px,py=pix(x,y)
        props.append({'assetId':key,'x':px,'y':py,'scale':scale,'pivot':list(pivot),'rotation':0,'layer':layer,'depth':pix(x,y if depth is None else depth)[1]})
        if collision: blockers.append([x,y,*collision])
    for x,y in cfg['courts']:
        add('arch',x,y+1.8,12,collision=(5.2,1.5))
    for s in cfg['slots']:
        if s['kind']=='portal': add('pad',s['x'],s['y'],4.8,pivot=(.5,.5),layer='rear')
    for x,y in cfg['shops']: add('shop',x,y,10.8,collision=(4.4,2.4))
    add('hall',0,31,16,collision=(6.2,3));add('crystal',0,1,9,collision=(3,1.8))
    for x,y in [(-21,-19),(21,-19)]:add('shop',x,y,8,collision=(3.3,1.8))
    for x,y in [(-27,12),(27,12),(-26,-10),(26,-10),(-10,-16),(10,-16)]:
        add('shop',x,y,7.5,collision=(3,1.7));add('bush',x-3.4,y-.5,2.4)
    for x,y in [(-27,30),(27,30),(-13,29),(13,29)]:add('stall',x,y,4.7,collision=(1.8,1))
    for x,y in [(-10,-24),(10,-24),(-9,28),(9,28)]:add('stall',x,y,5,collision=(2,1.1))
    add('well',24,-12,3,collision=(1.1,.8))
    # Diagonal wall sections follow the same two projections as their sprites.
    for side in [-1,1]:
        for i in range(5):
            x=side*(23+i*5.8);y=34-i*2.9
            add('wall-down' if side==1 else 'wall-up',x,y+3,8.6,collision=(3,.9))
            add('wall-up' if side==1 else 'wall-down',x,-38+i*.5,8.6,collision=(3,.9))
        for i in range(10):
            add('wall-up' if i%2==0 else 'wall-down',side*51,20-i*4.5,7,collision=(2,1))
        for y in [-25,-11,3,17]: add('tower',side*51,y,4.5,collision=(1.7,1))
        for x in [5,11,17]:
            add('wall-up' if side==1 else 'wall-down',side*x,-39+abs(x)*.05,8.2,collision=(2,.8))
            if x>9:add('wall-down' if side==1 else 'wall-up',side*x,37,6.5,collision=(2,.8))
    # Original gate pieces remain independent drawables; doorway is walkable.
    for key,anchor,x in [('gate-left',(1,1),0),('gate-right',(0,1),0)]:
        add(key,x,-39,assets[key]['width']/assets['gate']['width']*15,pivot=anchor,depth=-39)
    blockers.extend([[-5.4,-39,2.3,1.2],[5.4,-39,2.3,1.2]])
    decor=[(-25,10),(25,10),(-29,-12),(29,-12),(-9,14),(9,14),(-40,15),(40,15),(-39,-13),(39,-13),(-16,-33),(16,-33),(-7,33),(7,33)]
    for i,(x,y) in enumerate(decor):
        add('palm',x,y,4.5,collision=(.6,.5));add('bush',x+1.8,y-1,2.6)
    for x,y in [(-52,32),(52,32),(-49,-29),(49,-29),(-26,42),(26,42),(-53,20),(53,-20)]:
        add('rocks',x,y,7);add('bush',x+3,y-1,3)
    for x,y in [(-26,-18),(26,-18),(-10,26),(10,26),(-14,-25),(14,-25)]:add('crates',x,y,2.6,collision=(1,.7))
    # Flower beds keep reserve forecourts clear of blocking props.
    for i in range(18):
        a=i*math.tau/18; x,y=18.3*math.cos(a),12.4*math.sin(a)-1
        if abs(x)<4 or any(abs(x-s['x'])<4 and abs(y-s['y'])<3 for s in cfg['slots']):continue
        add('bush',x,y,2.4)
    def walkable(x,y):
        if (x/53)**4+(y/40)**4>1:return False
        for bx,by,rx,ry in blockers:
            if abs(x-bx)<rx and by<y<by+ry*2:return False
        return True
    cells=[]
    for row in range(H*2):
        cells.append(''.join('1' if walkable(-W/2+(col+.5)/2,H/2-(row+.5)/2) else '0' for col in range(W*2)))
    chunks=[]
    for y in range(0,SH,800):
        for x in range(0,SW,800):
            im=floor.crop((x,y,min(x+800,SW),min(y+800,SH)));p=RUN/f'floor-{x//800}-{y//800}.png';im.save(p);meta(p)
            chunks.append({'texture':'maps/mengzhong/'+p.stem,'x':x,'y':y,'width':im.width,'height':im.height,'sha256':sha(p)})
    scene={'sourceWidth':SW,'sourceHeight':SH,'displayScale':(1280/26)/PPU,'background':[228,185,115],'floorChunks':chunks,'props':props,'assets':assets,'sourceMapId':'mengzhong','registrySha256':sha(ART/'asset-registry.json')}
    data={'id':'mengzhong','name':cfg['name'],'revision':REV,'width':W,'height':H,'heroSpawn':cfg['heroSpawn'],'seed':20261103,'wolfSpawns':[],'obstacles':[],
          'collisionGrid':{'columns':W*2,'rows':H*2,'cellWidth':.5,'cellHeight':.5,'originX':-W/2,'originY':H/2,'passable':cells},'scene':scene,'reservedSlots':cfg['slots']}
    p=ROOT/'assets/resources/data/map-mengzhong.json';write(p,data);meta(p)
    for p in [ROOT/'assets/resources/maps',RUN]:meta(p)
    preview=floor.copy()
    for p in sorted(props,key=lambda p:(0 if p['layer']=='rear' else 1,p['depth'])):
        im=images[p['assetId']];im=im.resize((round(im.width*p['scale']),round(im.height*p['scale'])),Image.Resampling.LANCZOS)
        preview.alpha_composite(im,(round(p['x']-im.width*p['pivot'][0]),round(p['y']-im.height*p['pivot'][1])))
    preview.thumbnail((1740,1440));preview.save(ART/'assembled-overview.png')
    write(ART/'source.json',{'revision':REV,'tool':'built-in image_gen','productionCalls':3,'approvedConceptSha256':sha(ART/'approved-concept.png'),'generated':{k:sha(ART/'generated'/f'{k}.png') for k in ['structures','props','terrain']},'layout':'layout.json','map':'assets/resources/data/map-mengzhong.json','parts':len(assets),'placements':len(props),'floorChunks':len(chunks),'policy':'Independent RGBA crops; no flattening of buildings into walkable terrain. Stable reserve IDs, no active destinations or economy.'})
    write(ROOT/'art-source/maps/mengzhong-active.json',{'revision':REV,'source':f'art-source/maps/{REV}/source.json','layout':f'art-source/maps/{REV}/layout.json','runtime':'assets/resources/data/map-mengzhong.json'})
    print('Assembled:',len(props),'props;',len(chunks),'floor chunks;',len(cfg['slots']),'reserved positions')


# The current accepted town supersedes historical runtime installers.

# Latest road floor artwork extends and preserves the accepted greenery scene.
if __name__ == '__main__':
    import sys as _road_sys, subprocess as _road_sub, json as _road_json
    from pathlib import Path as _RoadPath
    _road_root = _RoadPath(__file__).resolve().parents[1]
    _road_active = _road_json.loads((_road_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _road_active.get('revision') == 'town-road-ground-dressing-20261115':
        _road_cmd = _road_sys.argv[1] if len(_road_sys.argv)>1 else 'verify'
        if _road_cmd in ('verify','compiled','http_verify','scope','installed'):
            _road_cmd = 'verify' if _road_cmd in ('scope','installed') else _road_cmd
            _road_sys.exit(_road_sub.call([_road_sys.executable,'-X','utf8',str(_road_root/'tools/town-road-dressing.py'),_road_cmd]))
        raise SystemExit('Historical town writing disabled: preserve town-road-ground-dressing-20261115; use current source workflow.')

if __name__ == '__main__':
    import sys as _town_sys, subprocess as _town_sub
    from pathlib import Path as _TownPath
    import json as _town_json
    _town_root = _TownPath(__file__).resolve().parents[1]
    _town_active = _town_json.loads((_town_root/'art-source/maps/mengzhong-active.json').read_text(encoding='utf-8-sig'))
    if _town_active.get('revision') == 'town-greenery-decoration-20261115':
        _town_cmd = _town_sys.argv[1] if len(_town_sys.argv)>1 else 'verify'
        if _town_cmd in ('verify','compiled','http_verify','scope','installed'):
            _town_cmd = 'verify' if _town_cmd in ('scope','installed') else _town_cmd
            _town_sys.exit(_town_sub.call([_town_sys.executable,'-X','utf8',str(_town_root/'tools/town-decoration.py'),_town_cmd]))
        raise SystemExit('Historical town writing is disabled: preserve town-greenery-decoration-20261115; use the current authoring workflow.')

if __name__=='__main__':
    if len(sys.argv)>1 and sys.argv[1]=='meta':
        for arg in sys.argv[2:]:meta(ROOT/arg)
    else:assemble()
