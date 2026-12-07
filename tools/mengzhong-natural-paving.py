"""Bake soft road/grass joins into existing Mengzhong terrain tiles, without editing geometry."""
import hashlib,json,sys,uuid
from pathlib import Path
import cv2,numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
RES=ROOT/'assets/resources'
MAP=RES/'data/maps/mengzhong.json'
REV='mengzhong-natural-paving-20261205'
OUT=ROOT.parent/'outputs'/REV
ART=ROOT/'art-source/maps/mengzhong-unified-town-20261205'
sys.path.insert(0,str(ART))
from rebuild import materials,pavement,shadow,segments

def read(p):return json.loads(p.read_text(encoding='utf-8-sig'))
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def image(texture):return np.asarray(Image.open(RES/(texture+'.png')).convert('RGB'))
def smooth(v):
    v=np.clip(v,0,1)
    return v*v*(3-2*v)

def transport_meta(src,dst):
    item=read(src); old=item['uuid']; new=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+dst.name))
    content=json.loads(json.dumps(item).replace(old,new))
    write(dst,content)

def main():
    cv2.setNumThreads(3)
    OUT.mkdir(parents=True,exist_ok=True)
    baseline=read(MAP)
    assert baseline.get('portalArtRevision')=='mengzhong-floating-azure-portal-20261205'
    scene=baseline['scene']
    if not (OUT/'baseline-map.json').exists(): (OUT/'baseline-map.json').write_bytes(MAP.read_bytes())
    baseline=read(OUT/'baseline-map.json')
    scene=baseline['scene']
    floor=scene['floorChunks']
    # The pale course sat across two slightly mismatched masks in the previous bake.
    # Round the actual road footprint directly, aligned in the source registration grid.
    native=3
    n=1254
    base=np.zeros((n*native,n*native),np.uint8)
    for l,t,r,b in [(80,578,1172,652),(596,0,657,1254),(452,441,801,804)]:
        cv2.rectangle(base,(l*native,t*native),(r*native,b*native),255,-1)
    # Remove square protrusions and fillet concave corners (corners of the lawn).
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(59,59))
    base=cv2.morphologyEx(cv2.morphologyEx(base,cv2.MORPH_OPEN,k),cv2.MORPH_CLOSE,k)
    df=(cv2.distanceTransform(base,cv2.DIST_L2,5)-cv2.distanceTransform(255-base,cv2.DIST_L2,5))/native
    original=np.zeros_like(base)
    for l,t,r,b in [(80,578,1172,652),(596,0,657,1254),(452,441,801,804)]:
        cv2.rectangle(original,(l*native,t*native),(r*native,b*native),255,-1)
    df0=(cv2.distanceTransform(original,cv2.DIST_L2,5)-cv2.distanceTransform(255-original,cv2.DIST_L2,5))/native
    grass,brick,earth,_=materials()
    _,apron_mask=pavement()
    runtime=RES/'maps'/REV
    runtime.mkdir(exist_ok=True)
    folder=read(ART/'directory.meta');folder['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/directory'))
    write(runtime.with_suffix('.meta'),folder)
    updates={}
    walls={}
    for name in ('west-wall-4','east-wall-4'):
        src=scene['assets'][name]['texture']
        p=RES/(src+'.png')
        original_wall=np.array(Image.open(p).convert('RGBA'))
        wall=original_wall.copy()
        trim=73
        target=wall.shape[0]-trim
        # Choose the closest clean masonry course to bridge the original strip
        # without resizing the sprite or touching the wall's world placement.
        candidates=range(target-248,target-105)
        profile=lambda a:a.astype(np.float32)
        best=min(candidates,key=lambda top: np.mean((profile(wall[top-10:top+2])-profile(wall[target-10:target+2]))**2))
        clean=wall[best:best+trim].copy()
        source=wall[target:].copy()
        clean[:6]=np.rint(clean[:6]*np.linspace(0,1,6)[:,None,None]+source[:6]*(1-np.linspace(0,1,6))[:,None,None]).astype(np.uint8)
        wall[target:]=clean
        output=runtime/(name+'.png')
        Image.fromarray(wall).save(output,compress_level=4)
        transport_meta(p.with_suffix('.png.meta'),output.with_suffix('.png.meta'))
        walls[name]={'texture':f'maps/{REV}/{name}','sha256':sha(output)}
    for tile in floor:
        col=round(tile['x']/tile['width']);row=round(tile['y']/tile['height'])
        if not (2<=row<=5 and 2<=col<=5):continue
        tc=tile['texture']
        old=image(tc)
        yh,xw=old.shape[:2]
        X=np.arange(xw)[None,:]+col*xw
        Y=np.arange(yh)[:,None]+row*yh
        x=((X*scene['sourceWidth']/8192-scene['sourceWidth']/2)/3.12+627).astype(np.float32)
        y=((Y*scene['sourceHeight']/8192-scene['sourceHeight']/2)/3.12+616).astype(np.float32)
        mx,my=[np.ascontiguousarray(v) for v in np.broadcast_arrays(x,y)]
        # Fade out in the middle of the existing stone/grass to keep every unrelated detail.
        d0=cv2.remap(df0,mx*native,my*native,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=100)
        d=cv2.remap(df,mx*native,my*native,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=100)
        weight=smooth((16-np.minimum(abs(d0),abs(d)))/5.5)
        # Prevent thin-lip alteration outside town, and under registered gates.
        weight*=smooth((my-120)/20)*smooth((1085-my)/20)
        end=np.maximum(-my,my-1254)
        tip=smooth((end+26)/10)*smooth((44-end)/10)*smooth((55-abs(mx-626.5))/15)
        side=np.minimum(mx-80,1172-mx)
        side_tip=smooth((61-side)/22)*smooth((side+20)/10)*smooth((45-abs(my-615))/8)
        if not (weight.any() or tip.any() or side_tip.any()):continue
        nudge=.72*np.sin(mx*.55+my*.26)+.43*np.sin(mx*1.23-my*.67)+.26*np.sin(mx*2.2+my*1.1)
        d-=nudge
        a=smooth((d+1.3)/2.8)
        lawn=grass[Y%grass.shape[0],X%grass.shape[1]].astype(np.float32)
        lawn*=1+(.025*np.cos(mx*.014+my*.003)+.023*np.sin(mx*.019-my*.011))[...,None]
        lawn*=1-shadow(x,y)[...,None]
        stone=brick[Y%brick.shape[0],X%brick.shape[1]].astype(np.float32)
        # Gravel/dirt hugs the paver edge, thinner and less regular than the former pale curb.
        bank=smooth((d+5+np.sin(mx*.17+my*.1)*1.2)/5)*smooth((3-d)/4)
        packed=earth[Y%earth.shape[0],X%earth.shape[1]].astype(np.float32)
        earth_mix=bank*.42
        # Continue the existing threshold soil only where a real apron meets the road.
        # Outside the narrow old trim keep the actual, more recent hand-painted texture.
        dy,dx=np.gradient(d)
        magnitude=np.maximum(.001,np.hypot(dx,dy))
        reach=np.maximum(0,17+d)/magnitude
        XX,YY=np.meshgrid(np.arange(xw,dtype=np.float32),np.arange(yh,dtype=np.float32))
        xm=(XX-reach*dx).astype(np.float32); ym=(YY-reach*dy).astype(np.float32)
        # Project threshold hue from intact pixels outside the removed curb.
        sample=cv2.remap(old,xm,ym,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        apr=smooth((sample[...,0]-sample[...,1]+3)/27)
        apr0=cv2.remap(apron_mask,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)/255
        valid=(xm>=0)&(xm<xw-1)&(ym>=0)&(ym<yh-1)
        earth_mix=np.maximum(earth_mix,np.where(valid,apr,apr0*.90))
        packed=packed*.55+cv2.GaussianBlur(sample,(0,0),1.3)*.45
        outside=lawn*(1-earth_mix[...,None])+packed*earth_mix[...,None]
        # Gentle settled edge rather than a continuous bright rim or thick dark outline.
        stone*=1-(np.exp(-(d-1.6)**2/10)*.088)[...,None]
        new=outside*(1-a[...,None])+stone*a[...,None]
        combined=old*(1-weight[...,None])+new*weight[...,None]
        # End the outside lanes as rounded worn paths, not rectangular slabs in grass.
        # A little exposed earth extends beyond the worn last row of stone.
        center=626.5+1.8*np.sin((end+22)*.10)
        varying=abs(mx-center)+.55*np.sin(my*1.9+mx*.14)
        width=30.5-8*smooth((end+23)/30)-22*smooth((end-6)/29)
        gate_earth=smooth((width-varying+1)/8)*smooth((36-end)/16)*.72
        worn=smooth((width-varying+1)/3)*smooth((6-end+.9*np.sin(mx*.7))/17)
        gate_floor=lawn*(1-gate_earth[...,None])+earth[Y%earth.shape[0],X%earth.shape[1]]*gate_earth[...,None]
        gate_floor=gate_floor*(1-worn[...,None])+stone*worn[...,None]
        combined=combined*(1-tip[...,None])+gate_floor*tip[...,None]
        # Closed side walls have no doors. Wear the last stones into the earth
        # ring path so the paved branch visibly terminates before the masonry.
        track_width=np.abs(my-615)+.8*np.sin(my*.3+mx*.5)
        loosen=smooth((side-21+(14-abs(my-615)*.32))/17)*smooth((37.7-track_width)/2.3)
        tread=smooth((41-track_width)/8)*smooth((side+15)/20)
        side_earth=lawn*(1-tread[...,None]*.76)+earth[Y%earth.shape[0],X%earth.shape[1]]*(tread[...,None]*.76)
        side_floor=side_earth*(1-loosen[...,None])+stone*loosen[...,None]
        combined=combined*(1-side_tip[...,None])+side_floor*side_tip[...,None]
        color=np.uint8(np.clip(np.rint(combined),0,255))
        points=int(np.any(color!=old,axis=2).sum())
        if points==0:continue
        name=f'floor-{col}-{row}'
        output=runtime/(name+'.png')
        Image.fromarray(color).save(output,compress_level=4)
        transport_meta(RES/(tc+'.png.meta'),output.with_suffix('.png.meta'))
        updates[tc]={'texture':f'maps/{REV}/{name}','sha256':sha(output),'changedTexels':points}
        if (col,row) in [(3,3),(4,3),(3,4),(4,4),(2,3),(5,4)]:
            a_preview=Image.fromarray(old).resize((512,512))
            b_preview=Image.fromarray(color).resize((512,512))
            pair=Image.new('RGB',(1024,512));pair.paste(a_preview,(0,0));pair.paste(b_preview,(512,0))
            pair.save(OUT/(name+'-before-after.jpg'),quality=93)
    latest=read(MAP)
    by_revised={dst['texture']:dst for dst in updates.values()}
    assert all(any(c['texture'] in (key, dst['texture']) for c in latest['scene']['floorChunks']) for key,dst in updates.items())
    scene=latest['scene']
    for tile in scene['floorChunks']:
       dst=updates.get(tile['texture']) or by_revised.get(tile['texture'])
       if dst:
           tile.update(texture=dst['texture'],sha256=dst['sha256'])
    for name,asset in walls.items():scene['assets'][name].update(asset)
    scene['terrainSourceRevision']=REV
    scene['registrySha256']=hashlib.sha256(json.dumps([scene['props'],scene['floorChunks'],scene['assets']],sort_keys=True).encode()).hexdigest()
    latest.update(revision=REV,groundArtRevision=REV,plazaEdgingRevision=REV)
    staged=MAP.with_suffix('.json.natural-paving-writing')
    write(staged,latest)
    staged.replace(MAP)
    holder=read(OUT/'baseline-map.json')
    for a,b in zip(holder['scene']['floorChunks'],scene['floorChunks'],strict=True):
      assert all(a[k]==b[k] for k in ('x','y','width','height'))
    for field in ['props','displayScale']:assert scene[field]==holder['scene'][field],field
    assert {k for k in scene['assets'] if scene['assets'][k]!=holder['scene']['assets'][k]}==set(walls)
    for name in walls:
      for field in ('width','height'):assert scene['assets'][name][field]==holder['scene']['assets'][name][field]
    for field in ['landscape','collisionGrid','heroSpawn','portalArtRevision']:assert latest[field]==holder[field],field
    write(OUT/'patch-scope.json',updates)
    print(f'{len(updates)} native chunks, {sum(r["changedTexels"] for r in updates.values())} adjusted texels; collision and portal untouched')
if __name__=='__main__':main()



