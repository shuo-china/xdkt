from PIL import Image,ImageOps,ImageDraw
from pathlib import Path
import json,sys,hashlib
r=Path('E:/game/Project');id=sys.argv[1];mirror=sys.argv[2]=='mirror';version=sys.argv[3] if len(sys.argv)>3 else 'v2'
stage=r/'reports/monster-frame-migration-20261110/staged'/id
o=r/'reports/monster-frame-migration-20261110/move-rebuilt-locked'/id;o.mkdir(parents=True,exist_ok=True)
s=r/'art-source/monsters/frames-batch-20261110'/id/f'move-locked-{version}.png';im=Image.open(s);print('alpha',im.getchannel('A').getextrema());im.putalpha(im.getchannel('A').point(lambda x:0 if x<8 else x));fs=[]
cfg=json.loads((stage/'config-used.json').read_text());reg=json.loads((stage/'registration.json').read_text());ground=cfg['groundY'];size=cfg['cellSize']
for i in range(6):
 x=i%3*512;y=i//3*512;f=im.crop((x,y,x+512,y+512)).resize((size,size),Image.Resampling.LANCZOS);f.putalpha(f.getchannel('A').point(lambda x:0 if x<8 else x));f.save(o/f'move_{i:02}.png');fs.append(f)
idle=Image.open(stage/'frames/idle_00.png');idle=ImageOps.mirror(idle) if mirror else idle
review=Image.new('RGB',(size*7,size),(65,65,65));d=ImageDraw.Draw(review)
for i,f in enumerate([idle]+fs):review.paste(f,(i*size,0),f);d.text((i*size+8,8),'idle' if i==0 else str(i-1),fill='white');d.line((i*size,ground,i*size+size-1,ground),fill=(0,200,200))
review.save(o/'phase-review.png');gif=[]
for f in fs:
 b=Image.new('RGB',(size,size),(65,65,65));b.paste(f,(0,0),f);gif.append(b)
gif[0].save(o/'move-loop.gif',save_all=True,append_images=gif[1:],duration=[170,160,170,170,160,170],loop=0)
meta={'id':id,'status':'candidate_pending_playback_review','source':str(s),'authoredFacing':'left','cellSize':size,'groundY':ground,'nativeScale':reg['nativeScale'],'uniformScale':size/512,'uniformPosition':[0,0],'secondsPerFrame':1/6,'bounds':[f.getbbox() for f in fs],'uniqueFrames':len(set(hashlib.sha256(f.tobytes()).hexdigest() for f in fs)),'method':'Built-in imagegen localized legs-only edit of six old idle copies. Technical uniform resize only.','limitations':['Imagegen still redraws small upper-body details despite invariant prompt, compare idle transition.','Full gait phase and continuous playback require review before installation.']};(o/'candidate.json').write_text(json.dumps(meta,indent=2));print(meta)
