"""Pack the generated deer into real raster-frame clips; no skeletal motion is synthesized."""
from pathlib import Path
import json, shutil, hashlib, uuid, math
from PIL import Image
import numpy as np

R=Path(r'E:\game\Project')
W=Path(r'E:\mir-mobile\AI-Workspace\deer-frame-animation-20261109')
REV='deer-frame-animation-20261109'
A=R/'art-source/monsters'/REV
P=R/'reports'/REV
OUT=R/'assets/resources/spine/deer-frames'
def save(p,j): p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for p in (A,P,OUT):p.mkdir(parents=True,exist_ok=True)
# Capture only target files; never restore unrelated snapshots.
before=A/'before';before.mkdir(exist_ok=True)
for rel in ['assets/resources/data/monster-catalog.json','assets/resources/data/monster-pixels.json']:
 target=before/Path(rel).name
 if not target.exists():shutil.copy2(R/rel,target)
for name in ['generated-sheet.png','generated-death.png','prompt-01.txt','prompt-02.txt']:
 shutil.copy2(W/name,A/name)
main=Image.open(W/'generated-sheet.png').convert('RGBA')
death=Image.open(W/'generated-death.png').convert('RGBA')
def cell(im,c,r,cols,rows):
 x0=round(im.width*c/cols);x1=round(im.width*(c+1)/cols)
 y0=round(im.height*r/rows);y1=round(im.height*(r+1)/rows)
 a=np.array(im.crop((x0,y0,x1,y1)))
 # Generated transparent pixels contain nearly invisible red RGB noise (alpha 1..6).
 # A documented export alpha floor removes only <=8/255 coverage; RGB artwork is not repainted.
 a[a[:,:,3]<=8]=0
 out=Image.fromarray(a,'RGBA');box=out.getbbox()
 if box is None:raise ValueError('Empty frame')
 if box[0]==0 or box[1]==0 or box[2]==out.width or box[3]==out.height:
  print('EDGE',c,r,box,out.size)
 return out.crop(box),[x0,y0,x1,y1],list(box)
base,_,_=cell(main,0,0,6,5)
d0,_,_=cell(death,0,0,5,2)
death_scale=base.height/d0.height
actions={'idle':[(main,c,0,6,5,1) for c in [0,1,2,5]],
'move':[(main,c,1,6,5,1) for c in range(6)],
'attack':[(main,c,2,6,5,1) for c in range(6)],
'hurt':[(main,c,3,6,5,1) for c in [1,2]],
'die':[(death,i%5,i//5,5,2,death_scale) for i in range(10)]}
timing={'idle':.3,'move':.16,'attack':1/9,'hurt':.12,'die':.105}
# Existing Cocos attack timescale is 5/6; raster frame 3 begins at 0.4 real seconds.
atlas=Image.new('RGBA',(2048,1024))
entries=[];attachments={};animations={};atlas_text=['','DeerFrames.png','size: 2048,1024','format: RGBA8888','filter: Linear,Linear','repeat: none']
native_scale=237.85/base.height
for action,specs in actions.items():
 frames=[]
 for index,(im,c,r,cols,rows,scale) in enumerate(specs):
  cut,source_cell,bbox=cell(im,c,r,cols,rows)
  if scale!=1:cut=cut.resize((round(cut.width*scale),round(cut.height*scale)),Image.Resampling.LANCZOS)
  if cut.width>248 or cut.height>240:raise ValueError((action,index,'Sprite does not fit',cut.size))
  frame=Image.new('RGBA',(256,256));xy=((256-cut.width)//2,240-cut.height);frame.alpha_composite(cut,xy)
  n=len(entries);name=f'{action}_{index:02d}';x=(n%8)*256;y=(n//8)*256
  atlas.alpha_composite(frame,(x,y))
  # A single fixed root + single region slot. Animation swaps whole raster images.
  attachments[name]={'type':'region','path':name,'x':0,'y':112*native_scale,'width':256*native_scale,'height':256*native_scale}
  atlas_text += [name,'  rotate: false',f'  xy: {x}, {y}','  size: 256, 256','  orig: 256, 256','  offset: 0, 0','  index: -1']
  frames.append({'time':round(index*timing[action],6),'name':name})
  fp=P/'frames'/f'{name}.png';fp.parent.mkdir(exist_ok=True);frame.save(fp)
  entries.append({'name':name,'action':action,'index':index,'source':'generated-sheet.png' if im is main else 'generated-death.png','sourceCell':source_cell,'sourceAlphaBounds':bbox,'uniformScale':scale,'packed':[x,y,256,256],'alphaBounds':frame.getbbox(),'sha256':sha(fp)})
 frames.append({'time':round(len(specs)*timing[action],6),'name':frames[0]['name'] if action in ['idle','move'] else frames[-1]['name']})
 animations[action]={'slots':{'frame':{'attachment':frames}}}
atlas.save(OUT/'DeerFrames.png')
(OUT/'DeerFramesPixels.atlas').write_text('\n'.join(atlas_text)+'\n',encoding='utf-8')
save(OUT/'DeerFramesPixels.json',{'skeleton':{'spine':'3.8.99','fps':30,'width':256*native_scale,'height':256*native_scale},
'bones':[{'name':'root'}],'slots':[{'name':'frame','bone':'root','attachment':'idle_00'}],
'skins':[{'name':'default','attachments':{'frame':attachments}}],'animations':animations})
ns=uuid.UUID('c9b474ba-2159-4ca1-abd7-5b272a8ecbb1')
def uid(s):return str(uuid.uuid5(ns,s))
png_uuid=uid('png');atlas_uuid=uid('atlas')
meta=json.loads((R/'assets/resources/spine/chicken/Chicken.png.meta').read_text())
old=meta['uuid'];meta=json.loads(json.dumps(meta).replace(old,png_uuid).replace('Chicken','DeerFrames'))
meta['subMetas']['6c48a']['userData']['wrapModeS']='clamp-to-edge';meta['subMetas']['6c48a']['userData']['wrapModeT']='clamp-to-edge'
save(OUT/'DeerFrames.png.meta',meta)
save(OUT/'DeerFramesPixels.atlas.meta',{'ver':'1.0.0','importer':'*','imported':True,'uuid':atlas_uuid,'files':['.atlas','.json'],'subMetas':{},'userData':{}})
save(OUT/'DeerFramesPixels.json.meta',{'ver':'1.2.7','importer':'spine-data','imported':True,'uuid':uid('json'),'files':['.json'],'subMetas':{},'userData':{'atlasUuid':atlas_uuid}})
save(Path(str(OUT)+'.meta'),{'ver':'1.2.0','importer':'directory','imported':True,'uuid':uid('folder'),'files':[],'subMetas':{},'userData':{}})
catalog=R/'assets/resources/data/monster-catalog.json';j=json.loads(catalog.read_text());next(x for x in j['monsters'] if x['id']=='deer')['skeleton']='spine/deer-frames/DeerFrames';save(catalog,j)
pixels=R/'assets/resources/data/monster-pixels.json';j=json.loads(pixels.read_text());j['monsters']['deer']['previewBounds']=[-128*native_scale,-16*native_scale,128*native_scale,240*native_scale];save(pixels,j)
registration={'revision':REV,'renderer':'whole-image region frame swap, one fixed root and one fixed slot; no bone/mesh deformation','actions':{k:{'frames':len(v),'seconds':round(len(v)*timing[k],6)} for k,v in actions.items()},'sourceEvidence':{'localDeerIndex':r'E:\game\传奇图鉴\07_怪物\怪物形象\appr-161\动作索引.json','actualDeerCache':r'E:\game\传奇图鉴\07_怪物\原始图像\mon17\frames','referenceDynamicCounts':{'idle':4,'move':6,'attack':6,'hurt':2,'die':10},'limitation':'Index uses MA11 reference template; actual cached deer images inspected. Timing is authored for current Project, not official Mir timing.'},'directions':'two existing project facings by horizontal mirror, not eight unique Mir directions','corpse':'die holds last raster; current Project fade/rebirth behavior unchanged; no new harvested-skeleton gameplay','alphaFloor':8,'nativeScale':native_scale,'firstIdleVisibleHeight':237.85,'imagegen':{'successfulCalls':2,'failedCalls':1,'failedReason':'Windows absolute image path rejected by image tool before generation; conversation-image retry succeeded','prompts':['prompt-01.txt','prompt-02.txt']},'entries':entries,'runtimeFiles':{str(p.relative_to(R)).replace('\\','/'):sha(p) for p in OUT.iterdir() if p.is_file()},'quality':'Prototype: AI raster frames can have inter-frame silhouette, spot and antler drift. No claim of production hand-drawn consistency.'}
save(A/'registration.json',registration)
save(R/'art-source/monsters/deer-frame-active.json',{'source':str(A.relative_to(R)).replace('\\','/'),'registration':str((A/'registration.json').relative_to(R)).replace('\\','/'),'previousSkeleton':'spine/deer/Deer','currentSkeleton':'spine/deer-frames/DeerFrames'})
save(P/'asset-validation.json',{'passed':True,'counts':{k:len(v) for k,v in actions.items()},'frames':len(entries),'uniqueFrameHashes':len({e['sha256'] for e in entries}),'atlasSize':atlas.size,'baseHeight':base.height,'deathUniformScale':death_scale})
print(json.dumps({'frames':len(entries),'nativeScale':native_scale,'baseSize':base.size,'deathScale':death_scale,'atlas':str(OUT/'DeerFrames.png')},ensure_ascii=False))

