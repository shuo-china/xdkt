from assemble import *
from functools import lru_cache
from scipy.spatial import cKDTree
m=read(art/'candidate.json')
sc=m['scene']
@lru_cache(180)
def sprite(tex):
    return Image.open(local(tex)).convert('RGBA')
@lru_cache(220)
def bitmap(tex,w,h):
    return sprite(tex).resize((w,h),Image.Resampling.LANCZOS)
def render(x=0,y=0,w=360,h=216,ppu=10,mode='full'):
    ratio=ppu/64
    x0=(x+180-w/2)*64
    y0=(108-y-h/2)*64
    sx,sy=round(w*ppu),round(h*ppu)
    canvas=Image.new('RGBA',(sx,sy),(0,0,0,0))
    def show(a,left,top,ww,hh):
        xx=round((left-x0)*ratio);yy=round((top-y0)*ratio)
        dw=round((left+ww-x0)*ratio)-xx;dh=round((top+hh-y0)*ratio)-yy
        if xx>=sx or yy>=sy or xx+dw<=0 or yy+dh<=0 or min(dw,dh)<=0:return
        img=bitmap(a['texture'],dw,dh)
        canvas.alpha_composite(img,(xx,yy))
    for c in sc['floorChunks']:
        if mode=='mini' and c['texture'].endswith('/shelf'):continue
        show(c,c['x'],c['y'],c['width'],c['height'])
    if mode=='mini':
        # Fade the inactive peaks on the HUD so the entire ring reads at 100px.
        bed=bitmap('maps/'+rev+'/shelf',round(24*ppu),round(24*ppu))
        lower=Image.new('RGBA',canvas.size,(36,28,34,255))
        for j in range(0,sy,bed.height):
            for i in range(0,sx,bed.width):lower.paste(bed,(i,j))
        lower=Image.blend(lower,Image.new('RGBA',canvas.size,(35,29,35,255)),.72)
        lower.alpha_composite(canvas);canvas=lower
    for p in sorted(sc['props'],key=lambda p:(p['layer']!='rear',p['depth'])):
        if mode=='mini' and p['role']=='beyond-rim':continue
        if mode=='ground' and p['layer']!='rear' and not p['role'] in ('beyond-rim','rock-cliff','rock-lip','rim-chips'):continue
        a=sc['assets'][p['assetId']];ww=a['width']*p['scale'];hh=a['height']*p['scale']
        show(a,p['x']-ww*p['pivot'][0],p['y']-hh*p['pivot'][1],ww,hh)
    assert canvas.getchannel('A').getextrema()==(255,255)
    return canvas.convert('RGB')
def preview():
    for name,x,y in [('west',-147,26),('camp',-128,-6),('inside',-65,-49),('south',-28,-84),('spur',32,30),('north',-73,81),('east',149,28),('cross',53,-10)]:
        render(x,y,19,24,32).save(out/('layout-'+name+'.jpg'),quality=94)
    render(ppu=6,mode='mini').resize((1024,614),Image.Resampling.LANCZOS).save(art/'minimap.png')
    render(ppu=6).save(out/'overview.jpg',quality=92)
    print('ready')
def bundle():
    folder=out/'walk'
    folder.mkdir(exist_ok=True)
    ppu=8
    render(ppu=ppu,mode='ground').save(folder/'map.png')
    Image.fromarray((~grid).astype('uint8')*255).save(folder/'solid.png')
    props={};objects=[]
    for i,p in enumerate(sc['props']):
        if p['role'] in ('beyond-rim','rock-cliff','rock-lip','rim-chips') or p['layer']=='rear':continue
        key=p['assetId'];a=sc['assets'][key]
        if key not in props:
            dst=folder/(key+'.png')
            w,h=round(a['width']/4),round(a['height']/4)
            bitmap(a['texture'],w,h).save(dst)
            props[key]=dict(image=dst.name,sha256=sha(dst),anchor_px=[w/2,h/2],solid=False,occupant_policy='y_sort')
        objects.append(dict(id='object'+str(i),prop=key,x=p['x']/8,y=p['y']/8,scale=p['scale']/2,
                           anchor_px=props[key]['anchor_px'],sortY=p['depth']/8,layer='props',solid=False,occlusion='tall',occupant_policy='y_sort'))
    _,ok,_=parts(grid)
    def at(x,y):return [(x+180)*ppu,(108-y)*ppu]
    pts=np.column_stack([X[ok],Y[ok]])
    kd=cKDTree(pts)
    anchors={l['name']:[l['world']['x'],l['world']['y']] for l in read(art/'landmarks.json')}
    anchors.update({'west-bay':[-160.25,17.75],'west-link':[-153,20.75],'north-spur':[47.25,46.25],'old-island':[40,40.5],'passage':[31.25,30.25],'west-clearing':[-127.75,-8.25],'south-corner':[-25,-90],'east-camp':[64.5,13.5]})
    world={}
    for key,(x,y) in anchors.items():
        _,i=kd.query((x,y))
        world[key]=pts[i].tolist()
    save(out/'targets.json',world)
    save(out/'extra-views.json',{k:v for k,v in world.items() if '-' in k or k=='passage'})
    b=dict(schema='generate2dmap.map_bundle.v2',id=rev,name='火龙峡谷',world=dict(width=360*ppu,height=216*ppu,unit='px'),tile_size=4,
        layers=[dict(name='terrain',kind='image',image='map.png',sha256=sha(folder/'map.png')),dict(name='props',kind='objects')],
        props=props,objects=objects,collision=dict(actorRadius=.54*ppu,ySquash=1),
        material_map=dict(image='solid.png',sha256=sha(folder/'solid.png'),materials={'ground':{'class':'decor','index':0},'solid':{'class':'solid','index':255}}),
        spawns=[dict(id='hero',x=(180+m['heroSpawn']['x'])*ppu,y=(108-m['heroSpawn']['y'])*ppu)],
        anchors={k:dict(point=at(*p),slots=[at(*p)])for k,p in world.items()},portals=[],interactions=[],art_source='host_image')
    save(folder/'map-bundle.json',b)
    print('targets',len(world))
if __name__=='__main__':
    for cmd in sys.argv[1:]:{'preview':preview,'bundle':bundle}[cmd]()
