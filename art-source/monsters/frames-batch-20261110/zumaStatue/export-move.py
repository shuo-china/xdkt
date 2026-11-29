from PIL import Image,ImageOps,ImageDraw
from pathlib import Path
import json,hashlib
root=Path('E:/game/Project')
src=root/'art-source/monsters/frames-batch-20261110/zumaStatue/move-rebuild-v3.png'
out=root/'reports/monster-frame-migration-20261110/move-rebuilt/zumaStatue'
out.mkdir(parents=True,exist_ok=True)
im=Image.open(src).convert('RGBA'); im.putalpha(im.getchannel('A').point(lambda x:0 if x<8 else x))
frames=[]; boxes=[]
for i in range(6):
 x=[0,512,992][i%3]; y=(i//3)*512
 tile=im.crop((x,y,x+512,y+512)).resize((141,141),Image.Resampling.LANCZOS)
 tile.putalpha(tile.getchannel('A').point(lambda x:0 if x<8 else x))
 frame=Image.new('RGBA',(256,256)); frame.alpha_composite(tile,(41,73))
 frame.save(out/f'move_{i:02}.png'); frames.append(frame); boxes.append(frame.getbbox())
review=Image.new('RGB',(1792,256),(65,65,65)); idle=ImageOps.mirror(Image.open(root/'reports/monster-frame-migration-20261110/staged/zumaStatue/frames/idle_00.png'))
for i,f in enumerate([idle]+frames): review.paste(f,(i*256,0),f)
d=ImageDraw.Draw(review)
for i in range(7): d.line((i*256,200,(i+1)*256-1,200),fill=(0,200,200)); d.text((i*256+8,8),'idle' if i==0 else str(i-1),fill='white')
review.save(out/'phase-review.png')
gif=[]
for f in frames:
 b=Image.new('RGB',(256,256),(65,65,65));b.paste(f,(0,0),f);gif.append(b)
gif[0].save(out/'move-loop.gif',save_all=True,append_images=gif[1:],duration=[170,160,170,170,160,170],loop=0)
meta={'id':'zumaStatue','status':'candidate_pending_playback_review','authoredFacing':'left','cellSize':256,'groundY':200,'nativeScale':2.345020325203252,'source':str(src),'uniformScale':141/512,'uniformPosition':[41,73],'sourceColumnOrigins':[0,512,992],'columnCorrection':'Third sheet column is drawn32px left of exact grid; fixed column origin correction, no per-frame rescaling or grounding.','secondsPerFrame':1/6,'bounds':boxes,'uniqueFrames':len(set(hashlib.sha256(f.tobytes()).hexdigest() for f in frames)),'phaseReview':'0 spread contact;1 right-screen knee passing;2 crossed advancing;3 opposite crossed contact;4 left-screen knee passing;5 open advancing back to0.','limitations':['AI redraw changes face and polearm details slightly versus idle; body volume approximately preserved by common scale.','Sole height varies about2px at canvas scale; no per-frame floor correction.','Requires parent continuous playback and idle/move transition review, not final installed.']}
(out/'candidate.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
print(json.dumps(meta,indent=2))
