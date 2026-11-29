"""Install approved six-frame move replacement, retaining every other pose and animation timeline."""
from pathlib import Path
import importlib.util,json,hashlib,math,shutil,sys,argparse
from PIL import Image,ImageOps
R=Path(__file__).resolve().parents[1];spec=importlib.util.spec_from_file_location('batch',R/'tools/monster-frame-batch.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
ap=argparse.ArgumentParser();ap.add_argument('id');ap.add_argument('candidate');ap.add_argument('--apply',action='store_true');args=ap.parse_args();mid=args.id;src=Path(args.candidate);src=src if src.is_absolute() else m.P/src
m.guard();v=m.validate(mid,False);s=m.stage(mid);cfg=m.read(s/'config-used.json');reg=m.read(s/'registration.json');candidate=m.read(src/'candidate.json');name=v['name'];f=s/(name+'Pixels.json');sk=m.read(f);animations_before=json.dumps(sk['animations'],sort_keys=True);size=cfg['cellSize'];scale=reg['nativeScale'];ground=cfg['groundY']
m.check(candidate['cellSize']==size,'Canvas differs');m.check(abs(candidate.get('nativeScale',scale)-scale)<1e-9,'Native scale differs');m.check(candidate['groundY']==ground,'Ground differs');m.check(len(sk['animations']['move']['slots']['frame']['attachment'])==7,'Unexpected move count')
runtime=cfg.get('runtimeFacing',cfg.get('authoredFacing'));mirror=candidate['authoredFacing']!=runtime;frames={};proof=[];old_hashes={}
for e in reg['entries']:
 n=e['name'];old=Image.open(s/'frames'/(n+'.png')).convert('RGBA');old_hashes[n]=hashlib.sha256(old.tobytes()).hexdigest();im=old
 if n.startswith('move_'):
  source=src/'frames'/(n+'.png');source=source if source.exists() else src/(n+'.png');im=Image.open(source).convert('RGBA');m.check(im.size==(size,size),'Wrong frame canvas');im=ImageOps.mirror(im) if mirror else im
 m.check(im.getbbox() is not None,'Empty frame '+n);b=im.getbbox();m.check(b[0]>0 and b[1]>0 and b[2]<size and b[3]<size,'Edge-clipped '+n);frames[n]=im;proof.append({'frame':n,'beforeRgbaSha256':old_hashes[n],'afterRgbaSha256':hashlib.sha256(im.tobytes()).hexdigest(),'replaced':n.startswith('move_')})
m.check(len({hashlib.sha256(x.tobytes()).hexdigest() for x in frames.values()})==len(frames),'Duplicate frames');m.check(all(x['beforeRgbaSha256']==x['afterRgbaSha256'] for x in proof if not x['replaced']),'Nonmove changed')
receipt={'id':mid,'source':str(src),'candidate':candidate,'mirrorApplied':mirror,'runtimeFacing':runtime,'unchangedNonmoveFrames':len(frames)-6,'nativeScale':scale,'groundY':ground,'animationTimelinesUnchanged':True,'frames':proof,'status':'approved improvement; remaining minor artwork drift documented; not pixel-identical gait'}
if not args.apply:print(json.dumps(receipt,indent=2));sys.exit(0)
backup=m.P/'move-replacement-before'/mid;m.check(not backup.exists(),'Existing replacement backup; reconcile revision first');shutil.copytree(s,backup)
cols=cfg.get('columns',8);atlas=Image.new('RGBA',(cols*size,math.ceil(len(frames)/cols)*size));lines=['',name+'.png',f'size: {atlas.width},{atlas.height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
for i,e in enumerate(reg['entries']):
 n=e['name'];im=frames[n];x=i%cols*size;y=i//cols*size;atlas.paste(im,(x,y));im.save(s/'frames'/(n+'.png'))
 if 'fullFrameAttachmentBeforeTrim' in e:sk['skins'][0]['attachments']['frame'][n]=e.pop('fullFrameAttachmentBeforeTrim')
 e.pop('atlasTrimCrop',None);e['packed']=[x,y,size,size];e['alphaBounds']=list(im.getbbox());e['rgbaSha256']=hashlib.sha256(im.tobytes()).hexdigest();lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {size}, {size}',f'  orig: {size}, {size}','  offset: 0, 0','  index: -1']
m.check(json.dumps(sk['animations'],sort_keys=True)==animations_before,'Timeline changed');reg.pop('atlasOptimization',None);union=[min(e['alphaBounds'][0] for e in reg['entries']),min(e['alphaBounds'][1] for e in reg['entries']),max(e['alphaBounds'][2] for e in reg['entries']),max(e['alphaBounds'][3] for e in reg['entries'])];reg['suggestedPreviewBounds']=[(union[0]-size/2)*scale,(ground-union[3])*scale,(union[2]-size/2)*scale,(ground-union[1])*scale];reg['moveReplacement']=receipt
atlas.save(s/(name+'.png'));(s/(name+'Pixels.atlas')).write_text('\n'.join(lines)+'\n',encoding='utf-8');m.save(f,sk);m.save(s/'registration.json',reg);m.save(s/'move-replacement.json',receipt);timing=m.read(s/'timing-alignment.json');timing['skeletonSha256']=m.sha(f);m.save(s/'timing-alignment.json',timing)
active=m.read(m.ACTIVE);target=R/'assets/resources'/Path(active['monsters'][mid]['skeleton']).parent
for suffix in ('.png','Pixels.atlas','Pixels.json'):shutil.copy2(s/(name+suffix),target/(name+suffix))
p=R/'assets/resources/data/monster-pixels.json';j=m.read(p);j['monsters'][mid]['previewBounds']=reg['suggestedPreviewBounds'];m.save(p,j);active['monsters'][mid]=dict(m.snapshot(mid),stage=str(s));m.save(m.ACTIVE,active);m.guard();print(json.dumps({'id':mid,'replacedMoveFrames':6,'nonmovePixelsUnchanged':len(frames)-6,'timelinesUnchanged':True,'mirrorApplied':mirror,'backup':str(backup)}))
