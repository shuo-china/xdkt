from pathlib import Path
from PIL import Image
import json,re
root=Path('E:/game');out=root/'outputs/gongsha-eight-20261116';old=Image.open(out/'before-gongsha-frames.png').convert('RGBA');sheet=Image.open(out/'corrected-keyed.png').convert('RGBA');w,h=sheet.size
raw=(out/'before-GongshaRegistration.ts').read_text(encoding='utf-8');segs=json.loads(re.search(r'GONGSHA_SEGMENTS = (.*) as const;',raw).group(1));idx=[0,1,1,2,3,4,5,5];expanded=[[row[i] for i in idx] for row in segs]
atlas=Image.new('RGBA',(4096,4096))
for f,j in enumerate(idx):
 for d in range(8):atlas.paste(old.crop((d*512,j*512,(d+1)*512,(j+1)*512)),(d*512,f*512))
 x0=round(f%4*w/4);x1=round((f%4+1)*w/4);y0=round(f//4*h/2);y1=round((f//4+1)*h/2);p=sheet.crop((x0,y0,x1,y1));bbox=p.getchannel('A').point(lambda v:255 if v>12 else 0).getbbox();assert bbox;p=p.crop(bbox)
 target=old.crop((1024,j*512,1536,(j+1)*512));targetbox=target.getchannel('A').getbbox();assert targetbox
 x,y,x2,y2=targetbox;p=p.resize((x2-x,y2-y),Image.Resampling.LANCZOS);cell=Image.new('RGBA',(512,512));cell.alpha_composite(p,(x,y));atlas.paste(cell,(1024,f*512));atlas.paste(cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(3072,f*512))
atlas.save(out/'corrected-atlas.png');(out/'corrected-registration.ts').write_text(re.sub(r'GONGSHA_SEGMENTS = .* as const;', 'GONGSHA_SEGMENTS = '+json.dumps(expanded,separators=(',',':'))+' as const;',raw),encoding='utf-8')
