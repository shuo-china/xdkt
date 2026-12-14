"""Merge reviewed whole-image frame offsets without replacing timing/identity/facing."""
from pathlib import Path
import importlib.util,json,hashlib,math,shutil,sys
from PIL import Image
R=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('batch',R/'tools/monster-frame-batch.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
mid=sys.argv[1];record=Path(sys.argv[2]);m.guard();v=m.validate(mid,False);s=m.stage(mid);cfg=m.read(s/'config-used.json');reg=m.read(s/'registration.json');report=m.read(record);offsets={};expected={};expected_hashes={}
if 'groundAudit' in report:
    audit=report['groundAudit']
    for e in audit['corrections']:
        n=f"{e['action']}_{e['frame']:02d}";offsets[n]=e['deltaY'];expected[n]=audit['originalBottoms'][e['action']][e['frame']]
elif 'rows' in report:
    for e in report['rows']:
        offsets[e['frame']]=e.get('shiftPixels',e.get('deltaY'))
        if 'alphaBottomBefore' in e:expected[e['frame']]=e['alphaBottomBefore']
        if 'trimmedRgbaSha256' in e:expected_hashes[e['frame']]=e['trimmedRgbaSha256']
else:raise ValueError('Unsupported reviewed offset report')
backup=m.P/'action-anchor-before'/mid;m.check(not backup.exists(),'Already corrected; reconcile rather than double-applying');frames={};proof=[]
for e in reg['entries']:
    n=e['name'];im=Image.open(s/'frames'/(n+'.png')).convert('RGBA');dy=offsets.get(n,0);m.check(isinstance(dy,int),'Offset must be integral pixels')
    if n in expected:m.check(im.getbbox()[3]==expected[n],n+': current frame differs from reviewed source')
    if n in expected_hashes:m.check(hashlib.sha256(im.crop(im.getbbox()).tobytes()).hexdigest()==expected_hashes[n],n+': source pixels differ from reviewed source')
    moved=Image.new('RGBA',im.size);moved.paste(im,(0,dy));old=im.crop(im.getbbox());new=moved.crop(moved.getbbox());m.check(old.size==new.size and old.tobytes()==new.tobytes(),n+': offset would clip/change artwork')
    frames[n]=moved;proof.append({'frame':n,'deltaY':dy,'trimmedRgbaUnchanged':True,'beforeBounds':im.getbbox(),'afterBounds':moved.getbbox()})
shutil.copytree(s,backup);name=v['name'];f=s/(name+'Pixels.json');sk=m.read(f);size=cfg['cellSize'];cols=cfg.get('columns',8);atlas=Image.new('RGBA',(cols*size,math.ceil(len(frames)/cols)*size));lines=['',name+'.png',f'size: {atlas.width},{atlas.height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for i,e in enumerate(reg['entries']):
    n=e['name'];im=frames[n];x=i%cols*size;y=i//cols*size;atlas.paste(im,(x,y));im.save(s/'frames'/(n+'.png'))
    if 'fullFrameAttachmentBeforeTrim' in e:sk['skins'][0]['attachments']['frame'][n]=e.pop('fullFrameAttachmentBeforeTrim')
    e.pop('atlasTrimCrop',None);e['packed']=[x,y,size,size];e['alphaBounds']=list(im.getbbox());e['rgbaSha256']=hashlib.sha256(im.tobytes()).hexdigest()
    lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {size}, {size}',f'  orig: {size}, {size}','  offset: 0, 0','  index: -1']
reg.pop('atlasOptimization',None);union=[min(e['alphaBounds'][0] for e in reg['entries']),min(e['alphaBounds'][1] for e in reg['entries']),max(e['alphaBounds'][2] for e in reg['entries']),max(e['alphaBounds'][3] for e in reg['entries'])];scale=reg['nativeScale'];ground=cfg['groundY'];reg['suggestedPreviewBounds']=[(union[0]-size/2)*scale,(ground-union[3])*scale,(union[2]-size/2)*scale,(ground-union[1])*scale];reg['actionAnchorCorrection']={'source':str(record),'proof':proof,'method':'Reviewed action/landed-pose translation only; exact trimmed pixels preserved; no scale/timing/facing change'}
atlas.save(s/(name+'.png'));(s/(name+'Pixels.atlas')).write_text('\n'.join(lines)+'\n',encoding='utf-8');m.save(f,sk);m.save(s/'registration.json',reg);m.save(s/'action-anchor-correction.json',reg['actionAnchorCorrection'])
timing=m.read(s/'timing-alignment.json');timing['skeletonSha256']=m.sha(f);m.save(s/'timing-alignment.json',timing)
active=m.read(m.ACTIVE)
if mid in active['monsters']:
    target=R/'assets/resources'/Path(active['monsters'][mid]['skeleton']).parent
    for suffix in ('.png','Pixels.atlas','Pixels.json'):shutil.copy2(s/(name+suffix),target/(name+suffix))
    p=R/'assets/resources/data/monster-pixels.json';j=m.read(p);j['monsters'][mid]['previewBounds']=reg['suggestedPreviewBounds'];m.save(p,j);active['monsters'][mid]=dict(m.snapshot(mid),stage=str(s));m.save(m.ACTIVE,active);m.guard()
print(json.dumps({'id':mid,'translatedFrames':sum(x['deltaY']!=0 for x in proof),'allFramesExactTrimmedRgba':True,'timingAndIdentityPreserved':True}))
