"""Re-export the approved Scorpion Snake poses at Red Boar's idle height."""
import copy
import importlib.util
import json
import shutil
from PIL import Image
import numpy as np

from pathlib import Path
root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('scorpion_frames', root/'tools/scorpion-snake-four-actions-imagegen.py')
h = importlib.util.module_from_spec(spec)
spec.loader.exec_module(h)
read, save, sha, check = h.read, h.save, h.sha, h.check
mid = 'scorpionSnake'
revision = 'scorpion-snake-red-boar-height-20261128'
source = root/'art-source/monsters'/revision
prior = h.SOURCE
legacy = root/'art-source/monsters/scorpion-snake-single-attack-20261113'
rel_png = h.REL+h.NAME+'.png'
rel_atlas = h.REL+h.NAME+'Pixels.atlas'
rel_sk = h.REL+h.NAME+'Pixels.json'
rel_data = 'assets/resources/data/monster-pixels.json'
rel_active = h.ACTIVE.relative_to(root).as_posix()
paths = [rel_png,rel_atlas,rel_sk,rel_data,rel_active,'resource-manifest.json']
before_hashes = {p:sha(root/p) for p in paths}
check(not source.exists(), 'Already staged or installed; do not overwrite')
art = read(prior/'registration.json')
single = read(legacy/'registration.json')
for p in [rel_png,rel_atlas,rel_sk]:
    check(before_hashes[p]==single['runtimeSha256'][p], f'Approved art changed: {p}')
sk = read(root/rel_sk)
before = copy.deepcopy(sk)
attachments = sk['skins'][0]['attachments']['frame']
data = read(root/rel_data)
old = data['monsters'][mid]
target = data['monsters']['redBoar']['height']
check(old==single['metrics'] and target==304, 'Revalidate current art and target')
ratio = target/old['height']
h.CELL = (800, 560)
h.ANCHOR = (400, 470)
frames = {}
proof = {}

def put(name, rgba, scale, pivot, ground=False):
    frame = h.place(rgba, scale, pivot, ground)
    box = frame.getbbox()
    cut = frame.crop(box)
    a = attachments[name]
    # Keep the same phase-specific horizontal centre and ground height, relative to root.
    foot = (a['y']-a['height']/2)*ratio
    a.update(x=a['x']*ratio, y=foot+cut.height/2, width=cut.width,height=cut.height)
    frames[name] = cut
    proof[name] = dict(width=cut.width,height=cut.height,foot=foot)

for action in ('idle','move','attack'):
    e = art['evidence'][action]
    video = (prior/'creation'/f'{action}-source.mp4') if action!='attack' else Path(single['sourceVideo'])
    expected = e['sourceSha256'] if action!='attack' else single['sourceVideoSha256']
    check(sha(video)==expected, f'Wrong source video: {video}')
    info = h.video_info(video)
    picks = [row['sourceFrame'] for row in e['selected']] if action!='attack' else single['sourceFrameIndices']
    factor = e['fixedSourceScale']*ratio
    for i,index in enumerate(picks):
        im, qa = h.video_pose(video,index,info)
        check(not qa['backgroundConflictsWithOrangeArmor'] and qa['backgroundBorderDeviation']<=8, 'Unexpected matte')
        if action=='idle' and i==0:
            # Align the reference pose to the red boar's exact alpha-trimmed height.
            for _ in range(12):
                b=h.place(im,factor,e['fixedSourceRoot']).getbbox()
                if b[3]-b[1]==target: break
                factor *= target/(b[3]-b[1])
            check(b[3]-b[1]==target, 'Unable to align idle height exactly')
        put(f'{action}_{i:02d}',im,factor,e['fixedSourceRoot'])

e=art['evidence']['die']
death=prior/'creation/death-generated-original.png'
check(sha(death)==e['sourceSha256'], 'Wrong death source')
sheet=Image.open(death).convert('RGBA')
cw,ch=sheet.width//4,sheet.height//3
for i in range(12):
    im=sheet.crop((i%4*cw,i//4*ch,(i%4+1)*cw,(i//4+1)*ch))
    a=np.array(im)
    a[:,:,3]=h.components(a[:,:,3],20,ownership_gap=8)
    a[a[:,:,3]==0]=0
    im=Image.fromarray(a)
    put(f'die_{i:02d}',im,e['fixedSourceScale']*ratio,(cw/2,im.getbbox()[3]),True)

check(set(frames)==set(attachments) and len(frames)==44, 'Incomplete frames')
check(sk['animations']==before['animations'] and sk['bones']==before['bones'], 'Changes outside art geometry')
check(frames['idle_00'].height==target, 'Idle height did not match red boar')
sk['skeleton'].update(width=h.CELL[0],height=h.CELL[1])
atlas=Image.new('RGBA',(2048,4096))
lines=['',h.NAME+'.png','size: pending','format: RGBA8888','filter: Linear,Linear','repeat: none']
x=y=2
row=0
for name in sorted(frames,key=lambda k:(-frames[k].height,-frames[k].width,k)):
    cut=frames[name]
    if x+cut.width+2>atlas.width: x,y,row=2,y+row+4,0
    check(y+cut.height+2<=atlas.height,'Atlas page overflow')
    atlas.paste(cut,(x,y))
    lines.extend([name,'  rotate: false',f'  xy: {x}, {y}',f'  size: {cut.width}, {cut.height}',f'  orig: {cut.width}, {cut.height}','  offset: 0, 0','  index: -1'])
    x+=cut.width+4
    row=max(row,cut.height)

page_height = (y+row+5)//4*4
atlas = atlas.crop((0,0,atlas.width,page_height))
lines[2] = f'size: {atlas.width},{atlas.height}'

metrics=dict(height=target,width=frames['idle_00'].width,shadowX=old['shadowX']*ratio,shadowWidth=old['shadowWidth']*ratio,
    previewBounds=[
        min(a['x']-a['width']/2 for a in attachments.values())-16,
        min(a['y']-a['height']/2 for a in attachments.values())-16,
        max(a['x']+a['width']/2 for a in attachments.values())+16,
        max(a['y']+a['height']/2 for a in attachments.values())+16])
data['monsters'][mid]=metrics
for p in paths:
    dest=source/'before'/p
    dest.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(root/p,dest)
stage=source/'staged'
stage.mkdir()
atlas.save(stage/Path(rel_png).name,optimize=True)
(stage/Path(rel_atlas).name).write_text('\n'.join(lines)+'\n',encoding='utf-8')
save(stage/Path(rel_sk).name,sk)
save(stage/Path(rel_data).name,data)
active=read(root/rel_active)
receipt=active['monsters'][mid]
old_receipt=copy.deepcopy(receipt)
manifest=read(root/'resource-manifest.json')
for p in [rel_png,rel_atlas,rel_sk,rel_data]:
    temp=stage/Path(p).name
    digest=sha(temp)
    snap=source/'runtime-snapshot'/p
    snap.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(temp,snap)
    if p in [rel_png,rel_atlas,rel_sk]:
        master=root/'art-source/monsters/frame-runtime-masters'/digest/temp.name
        if not master.exists():
            master.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(temp,master)
        check(sha(master)==digest,'Immutable master mismatch')
        receipt['files'][p]=digest
        receipt['masters'][p]=master.relative_to(root).as_posix()
    for row_entry in manifest['resources']:
        if row_entry['path']==p:
            row_entry['previousApprovedReceipt']=copy.deepcopy(row_entry)
            row_entry.update(sha256=digest,source=str(snap),sourceSha256=digest)
receipt.update(metrics=metrics,stage=str(stage),previousApprovedReceipt=old_receipt,
               heightRevision=revision,heightSource=(source/'registration.json').relative_to(root).as_posix())
save(stage/Path(rel_active).name,active)
save(stage/'resource-manifest.json',manifest)
check(all(sha(root/p)==digest for p,digest in before_hashes.items()), 'Sources changed during staging; do not overwrite')
for p in paths: shutil.copyfile(stage/Path(p).name,root/p)
result=dict(revision=revision,artSource='existing high-resolution approved poses',counts=single['counts'],
            heightBefore=old['height'],heightAfter=target,redBoarHeight=target,ratio=ratio,metrics=metrics,
            animationTimelineUnchanged=True,frames=proof,beforeSha256=before_hashes,runtimeSha256={p:sha(root/p) for p in paths})
save(source/'registration.json',result)
print(json.dumps({k:result[k] for k in ['revision','counts','heightBefore','heightAfter','redBoarHeight','ratio','metrics']}))

