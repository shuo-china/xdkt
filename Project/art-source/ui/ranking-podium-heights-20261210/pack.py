from pathlib import Path
import math
from PIL import Image

here=Path(__file__).resolve().parent
target=here.parents[2]/'assets/resources/art/mengzhong-approved-service-icons-20261205/ranking.png'
raw=Image.open(here/'podium-master.png').convert('RGBA')
alpha=raw.getchannel('A')
art=raw.crop(alpha.point(lambda v: 255 if v>=16 else 0).getbbox())
ratio=art.width/art.height
print('Original visible aspect',round(ratio,3),art.size)
if not .82 <= ratio <= 1.20:
    raise ValueError('Regenerate the podium with a near-square silhouette')
art=art.resize((144,144),Image.Resampling.LANCZOS)
frame=Image.new('RGBA',(160,160))
frame.alpha_composite(art,(8,8))
mask=frame.getchannel('A').point(lambda v:255 if v>86 else 0)
left,top,right,bottom=mask.getbbox()
cx=(left+right)/2
cy=(top+bottom)/2
radius=max(math.hypot(x+.5-cx,y+.5-cy) for y in range(top,bottom) for x in range(left,right) if mask.getpixel((x,y)))
print('Bounds',mask.getbbox(),'registration',cx/160,cy/160,round(radius/160,5))
frame.save(target,optimize=True)
