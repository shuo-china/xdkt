"""Read-only alpha candidate audit and black/cyan visual proof sheets."""
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np,json
root=Path(__file__).resolve().parents[1]/'reports/monster-frame-migration-20261110';out=root/'edge-qa';out.mkdir(exist_ok=True);records=[]
for stage in sorted((root/'staged').iterdir()):
 if not (stage/'registration.json').exists():continue
 reg=json.loads((stage/'registration.json').read_text());files=sorted((stage/'frames').glob('*.png'));worst=[];total=0;full=Image.new('RGB',(1200,((len(files)*2+9)//10)*160),'#252a30');draw=ImageDraw.Draw(full)
 for i,f in enumerate(files):
  im=Image.open(f).convert('RGBA');a=np.array(im);alpha=a[:,:,3];edge=(alpha>8)&((np.roll(alpha,1,0)<=8)|(np.roll(alpha,-1,0)<=8)|(np.roll(alpha,1,1)<=8)|(np.roll(alpha,-1,1)<=8));rgb=a[:,:,:3].astype(int);white=(rgb.min(2)>220)&((rgb.max(2)-rgb.min(2))<20);count=int((edge&white&(alpha<240)).sum());total+=count;worst.append((count,f.name))
  for b,bg in enumerate(['#101010','#087c9d']):
   idx=i*2+b;x=idx%10*120;y=idx//10*160;draw.rectangle((x,y,x+119,y+159),fill=bg);thumb=im.crop(im.getbbox());thumb.thumbnail((112,130));full.paste(thumb,(x+(120-thumb.width)//2,y+5),thumb);draw.text((x+2,y+140),f.stem,fill='white')
 full.save(out/(stage.name+'-all-frames.png'));worst.sort(reverse=True);records.append({'id':stage.name,'frames':len(worst),'whiteSemiEdgeCandidatePixels':total,'topCandidates':worst[:3],'visualSheet':stage.name+'-all-frames.png','note':'Candidate only; white fur/teeth may be legitimate. Visual check and game blending check required.'})
(out/'scan.json').write_text(json.dumps(records,indent=2),encoding='utf-8');print(json.dumps({'monsters':len(records),'frames':sum(x['frames'] for x in records),'candidatePixels':sum(x['whiteSemiEdgeCandidatePixels'] for x in records)},indent=2))
