"""Extract and register independent perimeter sprites from a single generated art atlas."""
import json,hashlib,sys,uuid,shutil
from pathlib import Path
import cv2,numpy as np
from PIL import Image

ROOT=Path.cwd()
RES=ROOT/'assets/resources'
REV='mengzhong-perimeter-redraw-20261205'
ART=ROOT/'art-source/maps'/REV
OUT=ROOT.parent/'outputs'/REV
RUN=RES/'maps'/REV
MAP0=OUT/'baseline-map.json'
sys.path.insert(0,str(ROOT/'art-source/maps/mengzhong-crisp-walls-20261205'))
from importlib import import_module
prior=import_module('stage-walls')

def load(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,d): p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def source(a): return RES/(a['texture']+'.png')

def identify(src):
    # Derive true alpha by the high-chroma magenta key; retain antialiasing.
    im=np.array(src.convert('RGB'),np.float32)
    h,w=im.shape[:2]
    bgcolor=np.median(np.concatenate([im[:8,:,:].reshape(-1,3),im[-8:,:,:].reshape(-1,3),im[:,:8,:].reshape(-1,3),im[:,-8:,:].reshape(-1,3)]),axis=0)
    mag=np.minimum(im[:,:,0],im[:,:,2])-im[:,:,1]
    clear=np.clip((mag-8)/(max(80,min(bgcolor[0],bgcolor[2])-bgcolor[1])-12),0,1)
    coverage=1-clear
    rgb=np.clip((im-bgcolor*clear[:,:,None])/np.maximum(.05,coverage[:,:,None]),0,255)
    opacity=np.uint8(np.rint(255*coverage))
    _,labels,stats,centers=cv2.connectedComponentsWithStats(np.uint8(opacity>72))
    cats={}
    rejects=[]
    for i,(x,y,ww,hh,size) in enumerate(stats[1:],1):
        if size<1200: continue
        cx,cy=centers[i]
        if ww>3.25*hh:
            role='horizontal'
        elif hh>2.7*ww:
            role='vertical'
        elif cx<w*.55:
            role='gate'
        else:
            role='tower'
        rejects.append((role,int(size),(int(x),int(y),int(ww),int(hh))))
        if role not in cats or size>cats[role][1]:
            cats[role]=(i,size,(x,y,ww,hh))
    if set(cats)!=set(['gate','tower','horizontal','vertical']):
        print('atlas candidates:',rejects)
        raise ValueError('Not all necessary atlas components were recognized')
    result={}
    details={}
    for role,(i,size,bb) in cats.items():
        x,y,ww,hh=bb
        x0,y0,x1,y1=max(0,x-2),max(0,y-2),min(w,x+ww+2),min(h,y+hh+2)
        cc=(labels[y0:y1,x0:x1]==i).astype(np.uint8)
        region=cv2.dilate(cc,np.ones((5,5),np.uint8))
        a=opacity[y0:y1,x0:x1]*region
        q=rgb[y0:y1,x0:x1].copy()
        # Small shared color adjustment, no spatial filter or artificial sharpening.
        lab=cv2.cvtColor(q.astype(np.uint8),cv2.COLOR_RGB2LAB).astype(np.float32)
        lab[:,:,2]=(lab[:,:,2]-128)*.79+128 if role in ('horizontal','vertical') else lab[:,:,2]
        q=cv2.cvtColor(np.uint8(np.rint(np.clip(lab,0,255))),cv2.COLOR_LAB2RGB)
        imout=Image.fromarray(np.dstack([q,a]),'RGBA')
        result[role]=imout.crop(imout.getbbox())
        details[role]=[int(k) for k in (x,y,ww,hh)]
    return result,details,rejects

def trim_repeat(vertical):
    # Match two same-phase rows away from both end caps.
    a=np.asarray(vertical).astype(np.float32)
    h,w=a.shape[:2]
    width=81
    a[:,:,:3]*=a[:,:,3:4]/255
    a=a/255
    margin=max(15,h//13)
    q=max(5,round(h*.012))
    target=int(h*.66)
    best=None
    for start in range(margin,min(round(h*.3),margin+50)):
        end_min=start+max(70,round(h*.50))
        end_max=min(h-margin-q,start+round(h*.82))
        for end in range(end_min,end_max):
            d=a[start-q:start+q]-a[end-q:end+q]
            score=float(np.mean(d*d))+.0004*abs(end-start-target)/target
            if best is None or score<best[0]:best=(score,start,end)
    if best is None:best=(1,margin,h-margin)
    _,start,end=best
    return vertical.crop((0,start,w,end)).resize((width,end-start),Image.Resampling.LANCZOS),[int(start),int(end)]

def main():
    RUN.mkdir(parents=True,exist_ok=True)
    if not MAP0.exists():shutil.copy2(RES/'data/maps/mengzhong.json',MAP0)
    atlas=ART/'perimeter-atlas-original.png'
    if not atlas.exists():shutil.copy2(OUT/'perimeter-atlas.png',atlas)
    pack,boxes,rejects=identify(Image.open(atlas))
    # Gate atlas includes illustrative wall tails; remove them along the masonry
    # buttress silhouette so the independent runtime walls alone supply crenels.
    ga=np.array(pack['gate'])
    hh,ww=ga.shape[:2]
    yy,xx=np.mgrid[:hh,:ww]
    fy=yy/(hh-1)
    left=np.interp(fy,[0,.53,.54,.57,.645,.8,1],[0,0,.147,.151,.155,.132,.103])
    right=np.interp(fy,[0,.53,.54,.57,.645,.8,1],[1,1,.852,.851,.846,.871,.897])
    clip=np.clip((xx-left*ww)/1.6,0,1)*np.clip((right*ww-xx)/1.6,0,1)
    ga[:,:,3]=np.uint8(np.rint(ga[:,:,3]*clip))
    gate=Image.fromarray(ga,'RGBA')
    pack['gate']=gate.crop(gate.getbbox())
    scene=load(MAP0)['scene']
    baseline=scene['assets']
    props={p['assetId']:p for p in scene['props'] if p['role'] in ('city-wall','gate')}
    dir_meta=load(RUN.parent/'mengzhong-crisp-walls-20261205.meta')
    dir_meta['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/directory'))
    save(RUN.with_suffix('.meta'),dir_meta)
    changes={}; patches={}
    def stage(key,item):
        p=RUN/(key+'.png')
        item.save(p,compress_level=5)
        prior.REV=REV
        prior.update_meta(source(baseline[key]).with_suffix('.png.meta'),p.with_suffix('.png.meta'),item.width,item.height)
        changes[key]={'texture':'maps/'+REV+'/'+key,'width':item.width,'height':item.height,'sha256':sha(p)}

    for k,p in props.items():
        old=baseline[k]
        if p['role']=='gate':
            a=pack['gate']
        elif k.startswith('tower'):
            a=pack['tower']
            if k.endswith('e'):a=a.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        elif k.startswith(('north-wall','south-wall')):
            a=pack['horizontal']
            if k.endswith('west'):a=a.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        else:
            continue
        stage(k,a.resize((old['width'],old['height']),Image.Resampling.LANCZOS))
    vertical_atlas=ART/'vertical-atlas-original.png'
    if not vertical_atlas.exists():shutil.copy2(OUT/'vertical-atlas.png',vertical_atlas)
    v_img=Image.open(vertical_atlas)
    vert=prior.extract(v_img,(int(v_img.width*.32),0,int(v_img.width*.68),v_img.height))
    vert=vert.resize((81,round(81*vert.height/vert.width)),Image.Resampling.LANCZOS)
    band,loop=trim_repeat(vert)
    for side in ('east','west'):
        route=sorted((p for k,p in props.items() if k.startswith(side+'-wall-')),key=lambda p:p['y'])
        y0=min(p['y']-p['height'] for p in route)
        y1=max(p['y'] for p in route)
        length=round((y1-y0)/1.04)
        continuous=Image.new('RGBA',(band.width,length))
        strip=band if side=='west' else band.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        for y in range(0,length,strip.height):continuous.paste(strip,(0,y))
        for p in route:
            key=p['assetId'];old=baseline[key]
            top=round((p['y']-p['height']-y0)/1.04)
            assert top+old['height']<=length+1
            stage(key,continuous.crop((0,top,continuous.width,top+old['height'])))
    assert changes.keys()==props.keys()
    for k,a in changes.items():
        assert (a['width'],a['height'])==(baseline[k]['width'],baseline[k]['height']),k
        asset=Image.open(source(a))
        assert asset.mode=='RGBA' and asset.getchannel('A').getbbox(),k
    pack_path=OUT/'perimeter-patch.json'
    save(pack_path,{'revision':REV,'art_source':'host_image','sourceArt':atlas.relative_to(ROOT).as_posix(),'sourceSHA256':sha(atlas),'verticalSourceArt':vertical_atlas.relative_to(ROOT).as_posix(),'verticalSHA256':sha(vertical_atlas),'assets':changes,'propPatches':patches,'extraction':boxes,'verticalPeriod':loop,'candidates':rejects})
    prior.preview(OUT/'perimeter-before-after.jpg',scene,changes,patches,scene['floorChunks'])
    print(pack_path)
if __name__=='__main__':main()

