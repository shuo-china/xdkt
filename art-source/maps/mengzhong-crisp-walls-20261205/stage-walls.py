"""Extract the generated native-resolution Mengzhong sandstone strips and stage a scoped wall patch."""
import hashlib,json,shutil,uuid,sys
from pathlib import Path
from PIL import Image, ImageDraw
import cv2
import numpy as np

ROOT=Path.cwd()
RES=ROOT/'assets/resources'
REV='mengzhong-crisp-walls-20261205'
ART=ROOT/'art-source/maps'/REV
OUT=ROOT.parent/'outputs'/REV
RUNTIME=RES/'maps'/REV
PACKAGE=OUT/'wall-patch.json'
MAP=RES/'data/maps/mengzhong.json'
MAP0=OUT/'walls-baseline.json'

def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def save(p,d): p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def rgba(p): return Image.open(p).convert('RGBA')
def source(rec): return RES/(rec['texture']+'.png')

def extract(im, box):
  # Native atlas rectangles; remove only the independent purple key.
  a=np.asarray(im.crop(box).convert('RGB'),np.float32)
  pink=np.clip((np.minimum(a[:,:,0],a[:,:,2])-a[:,:,1]-12)/150,0,1)
  coverage=1-pink
  rgb=np.clip((a-np.array([255,0,255],np.float32)*pink[:,:,None])/np.maximum(.05,coverage[:,:,None]),0,255)
  out=Image.fromarray(np.uint8(np.dstack([rgb,coverage*255]+[])).copy(),'RGBA')
  return out.crop(out.getbbox())

def tint(im, family):
  # Reuse the warmed grey sandstone palette of the gate plate.
  a=np.array(im)
  lab=cv2.cvtColor(a[:,:,:3].copy(),cv2.COLOR_RGB2LAB).astype(np.float32)
  lab[:,:,0]=lab[:,:,0]*.89+(1 if family=='horizontal' else -2)
  lab[:,:,1]=(lab[:,:,1]-128)*.85+129.5
  lab[:,:,2]=(lab[:,:,2]-128)*(.56 if family=='horizontal' else .49)+128.5
  a[:,:,:3]=cv2.cvtColor(np.rint(np.clip(lab,0,255)).astype(np.uint8),cv2.COLOR_LAB2RGB)
  return Image.fromarray(a,'RGBA')

def update_meta(source_path,target_path,w,h):
  item=read(source_path)
  prev=item['uuid']
  uid=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/'+target_path.name))
  item=json.loads(json.dumps(item).replace(prev,uid))
  ud=item['subMetas']['f9941']['userData']
  ud.update(width=w,height=h,rawWidth=w,rawHeight=h)
  v=ud['vertices']
  v.update(rawPosition=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0],uv=[0,h,w,h,0,0,w,0],minPos=[-w/2,-h/2,0],maxPos=[w/2,h/2,0])
  save(target_path,item)

def preview(output,scene,patched,patchprops,terrain):
  # Render only the wall join neighborhoods, preserving the scene's pivot and depth.
  boxes=[(2948,2982,3335,3350),(6215,2970,6630,3335),(4480,2925,5100,3335),
     (6280,6090,6660,6570),(4440,6160,5165,6610),(2940,6080,3350,6560),(2960,4365,3160,4680),(6420,4370,6650,4685)]
  canvas=Image.new('RGB',(1500,995),(29,31,28))
  draw=ImageDraw.Draw(canvas)
  assets=scene['assets']
  props=[p for p in scene['props'] if p['role'] in ('gate','city-wall')]
  for i,box in enumerate(boxes):
    x0,y0,x1,y1=box
    ww,hh=x1-x0,y1-y0
    for n in (0,1):
      base=Image.new('RGBA',(ww,hh),(112,120,68,255))
      for c in terrain:
        xx,yy,w,h=[c[k] for k in ('x','y','width','height')]
        if max(xx,x0)<min(xx+w,x1) and max(yy,y0)<min(yy+h,y1):
          p=RES/(c['texture']+'.png')
          base.alpha_composite(rgba(p),(int(xx-x0),int(yy-y0)))
      pp=[p|patchprops.get(p['assetId'],{}) if n else p for p in props]
      for p in sorted(pp,key=lambda p:p['depth']):
        x=round(p['x']-p['width']/2)
        y=round(p['y']-p['height'])
        w,h=round(p['width']),round(p['height'])
        if max(x0,x)<min(x+w,x1) and max(y0,y)<min(y+h,y1):
          a=patched.get(p['assetId'],assets[p['assetId']]) if n else assets[p['assetId']]
          base.alpha_composite(rgba(source(a)).resize((w,h),Image.Resampling.LANCZOS),(x-x0,y-y0))
      base.thumbnail((181,440),Image.Resampling.LANCZOS)
      sx=(i%4)*375+n*183;sy=20+(i//4)*480
      canvas.paste(base,(sx,sy+22))
      draw.text((sx,sy),str(i+1)+(' AFTER' if n else ' BEFORE'),fill='white')
  canvas.save(output,quality=94)

def main():
  RUNTIME.mkdir(parents=True,exist_ok=True)
  ART.mkdir(parents=True,exist_ok=True)
  if not MAP0.exists(): shutil.copy2(MAP,MAP0)
  src=ART/'wall-atlas-original.png'
  if not src.exists(): shutil.copy2(OUT/'wall-atlas.png',src)
  atlas=Image.open(src)
  horiz=tint(extract(atlas,(40,30,1494,194)),'horizontal')
  vertical=tint(extract(atlas,(714,197,818,1022)),'vertical')
  m=read(MAP0)
  scene=m['scene']
  baseline_props={p['assetId']:p for p in scene['props']}
  baseline=scene['assets']
  meta=read(RES/'maps/mengzhong-unified-town-20261205.meta')
  meta['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,REV+'/directory'))
  save(RUNTIME.with_suffix('.meta'),meta)
  changes,props={},{}

  def stage(name,im):
    dest=RUNTIME/(name+'.png')
    original=source(baseline[name])
    im.save(dest,compress_level=4)
    update_meta(original.with_suffix('.png.meta'),dest.with_suffix('.png.meta'),im.width,im.height)
    changes[name]={'texture':'maps/'+REV+'/'+name,'width':im.width,'height':im.height,'sha256':sha(dest)}

  for side in ('north','south'):
    for direction in ('east','west'):
      k=f'{side}-wall-{direction}'
      old=baseline[k]
      a=horiz if direction=='east' else horiz.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
      stage(k,a.resize((old['width'],old['height']),Image.Resampling.LANCZOS))
  # Crop a cadence-matched run from the atlas center, excluding the caps and
  # ghosts at the rendered atlas ends. The repeated run has consistent edges.
  # New continuous length gets split into the same five depth bands.
  unit=vertical.crop((0,123,vertical.width,707))
  unit=unit.resize((81,unit.height),Image.Resampling.LANCZOS)
  y0=3195.04
  y1=6325.36
  total=round((y1-y0)/1.04)
  for side,x,tower_order in [('west',3051.36,3208.4),('east',6533.28,3211.4)]:
    block=unit if side=='east' else unit.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    fill=Image.new('RGBA',(81,total))
    for top in range(0,total,block.height): fill.paste(block,(0,top))
    boundaries=[0]+[round((baseline_props[f'{side}-wall-{i}']['depth']-y0)/1.04) for i in range(4)]+[total]
    for i in range(5):
      start,end=boundaries[i:i+2]
      if i<4: end+=1
      name=f'{side}-wall-{i}'
      part=fill.crop((0,start,81,end))
      stage(name,part)
      props[name]={'x':x,'y':round(y0+end*1.04,4),'width':84.24,'height':round((end-start)*1.04,4)}
      if not i: props[name]['depth']=tower_order
  replace={k:{'from':baseline[k]['texture'],'asset':a} for k,a in changes.items()}
  save(PACKAGE,{'revision':REV,'art_source':'host_image','sourceArt':str(src.relative_to(ROOT)).replace('\\','/'),'sourceSHA256':sha(src),'assets':changes,'propPatches':props,'replacementMap':replace})
  preview(OUT/'wall-before-after.jpg',scene,changes,props,scene['floorChunks'])
  print(PACKAGE)

if __name__=='__main__': main()

