"""Losslessly trim atlas-only transparent borders; preserve full-frame source PNGs.
Run ID [--apply]. Dry run writes equivalence and budget proof, never runtime assets.
"""
from pathlib import Path
import importlib.util,json,math,sys,shutil
from PIL import Image
R=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('batch',R/'tools/monster-frame-batch.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def pot(n):return 1<<(n-1).bit_length()
def optimize(mid,apply=False):
    m.guard();v=m.validate(mid,False);s=m.stage(mid);reg=m.read(s/'registration.json');cfg=m.read(s/'config-used.json');name=v['name'];f=s/(name+'Pixels.json');sk=m.read(f)
    if reg.get('atlasOptimization'):return {'id':mid,'alreadyOptimized':True}
    tiles=[];max_error=0
    for e in reg['entries']:
        im=Image.open(s/'frames'/(e['name']+'.png')).convert('RGBA');l,t,r,b=im.getbbox();crop=(max(0,l-2),max(0,t-2),min(im.width,r+2),min(im.height,b+2));tile=im.crop(crop);old=sk['skins'][0]['attachments']['frame'][e['name']];sx=old['width']/im.width;sy=old['height']/im.height
        new=dict(old,x=old.get('x',0)+((crop[0]+crop[2])/2-im.width/2)*sx,y=old.get('y',0)+(im.height/2-(crop[1]+crop[3])/2)*sy,width=tile.width*sx,height=tile.height*sy)
        for u,w in [(crop[0],crop[1]),(crop[2],crop[3])]:
            max_error=max(max_error,abs(old.get('x',0)+(u-im.width/2)*sx-(new['x']+(u-crop[0]-tile.width/2)*sx)),abs(old.get('y',0)+(im.height/2-w)*sy-(new['y']+(tile.height/2-w+crop[1])*sy)))
        restored=Image.new('RGBA',im.size);restored.paste(tile,crop[:2]);m.check(restored.tobytes()==im.tobytes(),'RGBA roundtrip differs: '+e['name'])
        tiles.append({'entry':e,'image':tile,'crop':crop,'attachment':new,'original':old})
    candidates=[]
    for width in [256,512,1024,2048,4096]:
        if any(t['image'].width>width for t in tiles):continue
        x=y=row=0;positions={}
        for tile in sorted(tiles,key=lambda t:(-t['image'].height,-t['image'].width,t['entry']['name'])):
            w,h=tile['image'].size
            if x+w>width:y+=row;x=0;row=0
            positions[tile['entry']['name']]=(x,y);x+=w;row=max(row,h)
        height=pot(y+row)
        if height<=4096:candidates.append((width*height,max(width,height),width,height,positions))
    _,_,width,height,positions=min(candidates,key=lambda c:c[:2]);atlas=Image.new('RGBA',(width,height));lines=['',name+'.png',f'size: {width},{height}','format: RGBA8888','filter: Linear,Linear','repeat: none']
    for tile in tiles:
        e=tile['entry'];n=e['name'];x,y=positions[n];w,h=tile['image'].size;atlas.paste(tile['image'],(x,y));e['fullFrameAttachmentBeforeTrim']=tile['original'];e['atlasTrimCrop']=list(tile['crop']);e['packed']=[x,y,w,h];sk['skins'][0]['attachments']['frame'][n]=tile['attachment'];lines += [n,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1']
    old_size=Image.open(s/(name+'.png')).size;proof={'id':mid,'oldAtlasSize':old_size,'newAtlasSize':[width,height],'oldRgbaMiB':old_size[0]*old_size[1]*4/1048576,'newRgbaMiB':width*height*4/1048576,'exactFullFrameRgbaRoundtrips':len(tiles),'maximumPixelWorldCoordinateError':max_error,'padding':2,'method':'Atlas-only transparent crop; region size and center compensation; no resampling or source frame edits','applied':apply}
    m.check(max_error<1e-9,'World coordinate equivalence failed');m.check(width*height<old_size[0]*old_size[1],'Optimization does not reduce actual pixel allocation')
    m.save(m.P/'atlas-optimization'/f'{mid}-proof.json',proof)
    if not apply:return proof
    backup=m.P/'atlas-optimization-before'/mid
    if backup.exists():backup=m.P/'atlas-optimization-before'/(mid+'-'+m.sha(s/(name+'.png'))[:12])
    m.check(not backup.exists(),'This exact pre-optimization revision already archived; reconcile first');shutil.copytree(s,backup)
    atlas.save(s/(name+'.png'));(s/(name+'Pixels.atlas')).write_text('\n'.join(lines)+'\n',encoding='utf-8');m.save(f,sk);reg['atlasOptimization']=proof;m.save(s/'registration.json',reg)
    timing=s/'timing-alignment.json'
    if timing.exists():receipt=m.read(timing);receipt['skeletonSha256']=m.sha(f);m.save(timing,receipt)
    active=m.read(m.ACTIVE)
    if mid in active['monsters']:
        target=R/'assets/resources'/Path(active['monsters'][mid]['skeleton']).parent
        for suffix in ('.png','Pixels.atlas','Pixels.json'):shutil.copy2(s/(name+suffix),target/(name+suffix))
        active['monsters'][mid]=dict(m.snapshot(mid),stage=str(s));m.save(m.ACTIVE,active);m.guard()
    return proof
if __name__=='__main__':print(json.dumps(optimize(sys.argv[1],'--apply' in sys.argv),indent=2))
