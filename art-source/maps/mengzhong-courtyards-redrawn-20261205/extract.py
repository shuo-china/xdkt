from pathlib import Path
import copy,hashlib,json,uuid
from PIL import Image,ImageDraw,ImageOps
import numpy as np
ROOT=Path.cwd()
RES=ROOT/'assets/resources'
REV='mengzhong-courtyards-redrawn-20261205'
STAGE=ROOT/'art-source/maps'/REV
OUT=RES/'maps'/REV
OUT.mkdir(exist_ok=True)
def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def uid(name):return str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+name))
BASE=read(STAGE/'baseline.json')
ASSETS=BASE['scene']['assets']
OLD=BASE['scene']['props']
TEMPLATE=read(RES/'maps/mengzhong-courtyard-joins-20261205/court-home-main.png.meta')
DM=read(RES/'maps/mengzhong-courtyard-joins-20261205.meta')
DM['uuid']=uid('directory')
write(OUT.with_suffix('.meta'),DM)
manifest={'art_source':'host_image','source':['yard.png','inn.png','residences.png'],'assets':{},'removeProps':[],'addProps':[]}
def sprite(name,im):
    assert im.mode=='RGBA'
    file=OUT/(name+'.png')
    im.save(file,compress_level=6)
    m=copy.deepcopy(TEMPLATE)
    v=uid(name)
    w,h=im.size
    m['uuid']=v
    m['userData']['redirect']=v+'@6c48a'
    for k,sub in m['subMetas'].items():
        sub['uuid']=v+'@'+sub['id']
        sub['displayName']=name
    m['subMetas']['6c48a']['userData']['imageUuidOrDatabaseUri']=v
    f=m['subMetas']['f9941']['userData']
    f.update(width=w,height=h,rawWidth=w,rawHeight=h,offsetX=0,offsetY=0,trimX=0,trimY=0,imageUuidOrDatabaseUri=v+'@6c48a')
    f['vertices']['rawPosition']=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0]
    f['vertices']['uv']=[0,h,w,h,0,0,w,0]
    for key in ('minPos','maxPos'):
        if key in f['vertices']:f['vertices'][key]=[-w/2,-h/2,0] if key=='minPos' else [w/2,h/2,0]
    write(file.with_suffix('.png.meta'),m)
    manifest['assets'][name]={'texture':f'maps/{REV}/{name}','width':w,'height':h,'sha256':hashlib.sha256(file.read_bytes()).hexdigest()}
def cut(pic):
    im=pic.convert('RGBA'); a=np.asarray(im.getchannel('A'))
    assert int(a.min())==0 and int(a.max())==255,'generated item not true RGBA'
    box=im.getchannel('A').point(lambda v:255 if v>=26 else 0).getbbox()
    assert box
    l,t,r,b=box;p=3
    return im.crop((max(0,l-p),max(0,t-p),min(im.width,r+p),min(im.height,b+p)))
def full(name,im,box,depth,layer='objects',role='courtyard-building',editorId=None):
    l,t,r,b=box
    sprite(name,im)
    placement={'assetId':name,'x':(l+r)/2,'y':b,'width':r-l,'height':b-t,'depth':depth,
               'scale':1,'pivot':[.5,1],'role':role,'rotation':0,'flipX':False,'layer':layer}
    if editorId:placement['editorId']=editorId
    manifest['addProps'].append(placement)
def block(name,im,base,poly,depth,role='courtyard-building',editorId=None):
    W,H=im.size
    pts=[(round(x/1000*W),round(y/1000*H)) for x,y in poly]
    l=min(x for x,y in pts)-1;t=min(y for x,y in pts)-1
    r=max(x for x,y in pts)+2;b=max(y for x,y in pts)+2
    l=max(l,0);t=max(t,0);r=min(r,W);b=min(b,H)
    mask=Image.new('L',(r-l,b-t))
    ImageDraw.Draw(mask).polygon([(x-l,y-t) for x,y in pts],fill=255)
    patch=im.crop((l,t,r,b)).copy()
    patch.putalpha(Image.fromarray(np.minimum(np.asarray(mask),np.asarray(patch.getchannel('A')))))
    X,Y,R,B=base
    full(name,patch,(X+(R-X)*l/W,Y+(B-Y)*t/H,X+(R-X)*r/W,Y+(B-Y)*b/H),depth,role=role,editorId=editorId)
def warp_gate(im,src,required):
    # Two unconstrained linear stretches across the front threshold keep
    # entrance x aligned; no crop, alpha synth or change to map coordinates.
    w,h=im.size
    a=int(src*w); b=int(required*w)
    z=Image.new('RGBA',im.size)
    z.paste(im.crop((0,0,a,h)).resize((b,h),Image.Resampling.LANCZOS),(0,0))
    z.paste(im.crop((a,0,w,h)).resize((w-b,h),Image.Resampling.LANCZOS),(b,0))
    return z
def fit_res(assetId,im):
    sprite(assetId,im)
def preview():
    scene=BASE['scene']
    replacements=manifest['addProps']
    excludes=set(manifest['removeProps'])
    def render(rect,new):
        out=Image.new('RGBA',(rect[2]-rect[0],rect[3]-rect[1]),'#676f45')
        def put(a,x,y,w,h,flip):
            if x+w<rect[0] or x>rect[2] or y+h<rect[1] or y>rect[3]:return
            im=Image.open(RES/(a+'.png')).convert('RGBA')
            if flip:im=ImageOps.mirror(im)
            im=im.resize((round(w),round(h)),Image.Resampling.LANCZOS)
            out.alpha_composite(im,(round(x-rect[0]),round(y-rect[1])))
        for c in scene['floorChunks']:put(c['texture'],c['x'],c['y'],c['width'],c['height'],False)
        placements=([p for p in OLD if p['assetId'] not in excludes]+replacements) if new else OLD
        for p in sorted(placements,key=lambda p:(p.get('layer')!='rear',p.get('depth',p['y']))):
            a=p['assetId']; info=manifest['assets'].get(a) if new else None
            if info is None:info=ASSETS.get(a)
            if info:put(info['texture'],p['x']-p['width']*p['pivot'][0],p['y']-p['height']*p['pivot'][1],p['width'],p['height'],p.get('flipX',False))
        return out
    for name,rect in [('nw',(3400,3290,4450,4140)),('ne',(5130,3330,6080,4075)),('se',(5120,5420,6150,6200))]:
        a=render(rect,False);b=render(rect,True)
        panel=Image.new('RGB',(a.width*2,a.height))
        panel.paste(a,(0,0));panel.paste(b,(a.width,0)); panel.thumbnail((1700,820))
        panel.save(STAGE/(name+'-before-after.jpg'),quality=94)


def warp_y(im,src,required):
    return warp_gate(im.transpose(Image.Transpose.TRANSPOSE),src,required).transpose(Image.Transpose.TRANSPOSE)
def main():
    pics={name:Image.open(STAGE/(name+'.png')).convert('RGBA') for name in ('yard','inn','residences')}
    sheet=pics['residences']
    # Find an all-transparent band, not an assumed evenly divided atlas.
    col=np.asarray(sheet.getchannel('A')).max(axis=0)
    candidates=np.where((col<30)&(np.arange(len(col))>=len(col)*.53)&(np.arange(len(col))<len(col)*.73))[0]
    assert len(candidates),'Never slice through the subject'
    sep=int(np.median(candidates))
    large=cut(sheet.crop((0,0,sep,sheet.height)))
    small=cut(sheet.crop((sep,0,sheet.width,sheet.height)))
    # The big manor stairs must stay above the existing floor doorstep.
    fit_res('subject-merchant-building',warp_gate(large,.436,.288))
    fit_res('south-residence',small)
    yard=cut(pics['yard'])
    yard=warp_gate(yard,.527,.5539)
    inn=cut(pics['inn'])
    inn=warp_y(warp_gate(inn,.331,.366),.819,.783)
    yw=(3449.632,3388.22,4364.288,4054.98)
    iw=(5222.606,3400.8,5995.6,4017.96)
    manifest['removeProps']=[p['assetId'] for p in OLD if p['assetId'].startswith(('court-home-','court-inn-'))]
    # Place a discrete backing panel inside the upper house's doorway. The
    # lower yard entrance intentionally stays open for the player's feet.
    iW,iH=small.size
    door=small.crop((int(iW*.39),int(iH*.52),int(iW*.62),int(iH*.865)))
    bx,by,br,bb=yw
    full('new-yard-rear-door-inset',door,(bx+448,by+180,bx+537,by+279),3378,'rear','yard-ground')
    yw0,yh0=yard.size
    arch_treads=yard.crop((int(yw0*.462),int(yh0*.544),int(yw0*.629),int(yh0*.689)))
    full('new-yard-arch-passage',arch_treads,(3870.5,3914.0,4025.5,4029.0),3379,'rear','yard-ground')
    full('new-yard-plate',yard,yw,4006,'rear','yard-ground')
    block('new-yard-main-roof-and-steps',yard,yw,[(42,0),(966,0),(966,286),(919,298),(897,471),(609,471),(607,526),(395,526),(394,470),(117,470),(118,291),(43,286)],3738.98)
    block('new-yard-west-wing',yard,yw,[(0,495),(351,495),(360,506),(366,670),(340,687),(332,821),(3,821)],3908.04)
    block('new-yard-eastern-plum',yard,yw,[(682,441),(929,396),(969,453),(974,558),(961,595),(902,611),(906,686),(867,719),(824,732),(808,722),(820,673),(827,626),(706,602),(654,594),(650,541)],3881,'tree')
    block('new-yard-tea-table',yard,yw,[(706,614),(773,602),(788,629),(797,674),(781,694),(710,690),(693,669)],3872,'courtyard-detail')
    block('new-yard-front-west',yard,yw,[(0,800),(413,800),(427,933),(0,949)],3998.1,'yard-wall')
    block('new-yard-front-east',yard,yw,[(631,800),(1000,800),(1000,949),(621,949)],4001.26,'yard-wall')
    # The bottom edge on this block stops above the stairs so a player in
    # front of the threshold is never obscured by the rear-layer paving.
    block('new-yard-open-arch',yard,yw,[(421,672),(680,672),(684,770),(654,802),(654,943),(606,943),(606,794),(487,794),(487,943),(425,943)],4009.16,'yard-gate','vip-yard')
    full('new-inn-plate',inn,iw,3982.44,'rear','yard-ground')
    block('new-inn-main-architecture',inn,iw,[(0,0),(1000,0),(1000,281),(949,370),(949,597),(899,624),(772,640),(310,640),(310,676),(177,676),(113,681),(59,652),(48,740),(16,746),(16,501),(0,496)],3804.84)
    block('new-inn-west-table',inn,iw,[(155,665),(341,665),(347,788),(157,788)],3885,'courtyard-detail')
    block('new-inn-east-table',inn,iw,[(524,665),(708,665),(725,788),(517,788)],3899.56,'courtyard-detail')
    block('new-inn-barrel-stack',inn,iw,[(781,536),(925,538),(938,692),(796,700)],3890.68,'courtyard-detail')
    block('new-inn-rail-west',inn,iw,[(0,821),(291,821),(310,949),(0,975)],3979.48,'yard-wall')
    block('new-inn-rail-east',inn,iw,[(422,821),(1000,821),(1000,975),(412,975)],3979.48,'yard-wall')
    write(STAGE/'manifest.json',manifest);preview()
    print('staged',len(manifest['assets']),'textures; replaced',len(manifest['removeProps']),'compound placements')
if __name__=='__main__':main()

