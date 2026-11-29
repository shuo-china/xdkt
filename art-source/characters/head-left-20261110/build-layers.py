from pathlib import Path
import json,sys,copy,hashlib,re
from PIL import Image,ImageChops
R=Path('E:/game/Project');A=Path(__file__).resolve().parent;P=A.parent/'legends-default-male-20261110';H=A.parent/'head-only-20261110'
sys.path.insert(0,'E:/game/Demo/tools')
from character_mesh import mesh_bytes
from export_character_parts import read_atlas
out=A/'candidate';out.mkdir(exist_ok=True)
old=P/'before/assets/resources/spine/outfits/cloth-male-r2-20261028'
atlas=(old/'human.atlas').read_text();entries=read_atlas(atlas)
im=Image.new('RGBA',(1684,384));im.paste(Image.open(H/'candidate/human.png'),(0,0))
original=Image.open(P/'parts/head.png').convert('RGBA');alpha=original.getchannel('A').point(lambda v:0 if v<=16 else v);bbox=alpha.getbbox();scale=min(156/(bbox[2]-bbox[0]),124/(bbox[3]-bbox[1]));rw=round((bbox[2]-bbox[0])*scale);rh=round((bbox[3]-bbox[1])*scale);ox=1+(156-rw)//2;oy=1+(124-rh)//2
# Match the original head's actual resized pixel transform exactly.
def point(x,y):return (-113+200*(ox+(x-bbox[0])*rw/(bbox[2]-bbox[0]))/158,125+(200*126/158)*(1-(oy+(y-bbox[1])*rh/(bbox[3]-bbox[1]))/126))
j=json.loads((P/'binary-rig.json').read_text());bone=next(b for b in j['bones'] if b['index']==11);det=bone['a']*bone['d']-bone['b']*bone['c']
raw=(old/'human.skel').read_bytes();replacements={}
def bind(m,rect=None):
 global raw
 new=copy.deepcopy(m);bb=[];vv=[]
 for u,v in zip(m['regionUVs'][::2],m['regionUVs'][1::2]):
  x,y=point(rect[0]+u*(rect[2]-rect[0]),rect[1]+v*(rect[3]-rect[1])) if rect else (-113+200*u,125+(200*126/158)*(1-v))
  dx=x-bone['worldX'];dy=y-bone['worldY'];lx=(bone['d']*dx-bone['b']*dy)/det;ly=(-bone['c']*dx+bone['a']*dy)/det;bb += [2,11,11];vv += [lx,ly,1,lx,ly,0]
 new['bones']=bb;new['vertices']=vv;sig=mesh_bytes(m);replacement=mesh_bytes(new)
 if sig in replacements:assert replacements[sig]==replacement
 else:
  assert raw.count(sig)>0,(m['slot'],m['name']);raw=raw.replace(sig,replacement);replacements[sig]=replacement
bind(next(m for m in j['meshes'] if m['slot']==0))
closed=Image.open(A.parent/'face-animation-20261110/parts/eyes-closed.png').convert('RGBA');opened=original if '--eyes-only' in sys.argv else Image.open(A.parent/'face-animation-20261110/parts/mouth-open.png').convert('RGBA');assert closed.size==original.size==opened.size
# Remove baked facial features only in these local rectangles, keeping the rest of the approved head untouched.
clean=original if ('--eyes-only' in sys.argv or '--no-clean' in sys.argv) else Image.open(A.parent/'face-animation-20261110/parts/face-clean.png').convert('RGBA');assert clean.size==original.size
headBase=original.copy()
for rect in [(563,785,813,950),(899,785,1018,948),(793,982,910,1063)]:headBase.paste(clean.crop(rect),(rect[0],rect[1]))
headBase.putalpha(alpha);headBase=headBase.crop(bbox).resize((rw,rh),Image.Resampling.LANCZOS)
canvas=Image.new('RGBA',(158,126));canvas.alpha_composite(headBase,(ox,oy));r,g,b,a=canvas.split();canvas=Image.merge('RGBA',(ImageChops.multiply(r,a),ImageChops.multiply(g,a),ImageChops.multiply(b,a),a))
e=entries['archer11'];canvas=canvas.transpose(Image.Transpose.ROTATE_90) if e.get('rotate') in ('true',True) else canvas;im.paste(canvas,tuple(e['xy']))
cursor=2;changes=[]
def patch(name,slot,rect,img):
 global cursor,atlas
 # 1 source pixel to 0.12 atlas pixel, matching head atlas sampling density.
 w=max(2,round((rect[2]-rect[0])*rw/(bbox[2]-bbox[0])));h=max(2,round((rect[3]-rect[1])*rh/(bbox[3]-bbox[1])))
 piece=img.crop(rect).resize((w,h),Image.Resampling.LANCZOS);r,g,b,a=piece.split();piece=Image.merge('RGBA',(ImageChops.multiply(r,a),ImageChops.multiply(g,a),ImageChops.multiply(b,a),a));im.paste(piece,(cursor,196))
 block=f'{name}\n  rotate: false\n  xy: {cursor}, 196\n  size: {w}, {h}\n  orig: {w}, {h}\n  offset: 0, 0\n  index: -1\n'
 atlas,n=re.subn(r'(?m)^'+re.escape(name)+r'\n(?:  [^\n]*\n)*',block,atlas);assert n==1,name
 bind(next(m for m in j['meshes'] if m['slot']==slot and m['name']==name),rect);changes.append({'name':name,'slot':slot,'sourceRect':rect,'size':[w,h]});cursor+=w+4
for prefix,slot,rect in [('archer5',20,(563,785,813,950)),('archer8',17,(899,785,1018,948))]:
 for suffix in ['', '_1','_2','_3','_4']:patch(prefix+suffix,slot,rect,original if suffix in ('','_1') else closed)
for name,img in [('archer9',original),('zui2',opened),('zui3',opened)]:patch(name,16,(793,982,910,1063),img)
if True: # Head face must render above the original collar, with eye/mouth slots above it.
 e=entries['archer11'];x,y=e['xy'];w,h=e['size'];rot=e.get('rotate') in ('true',True);w,h=(h,w) if rot else (w,h);tile=im.crop((x,y,x+w,y+h));tile=tile.transpose(Image.Transpose.ROTATE_270) if rot else tile;im.paste(Image.new('RGBA',(w,h)),(x,y));im.paste(tile,(800,196))
 block='archer10\n  rotate: false\n  xy: 800, 196\n  size: 158, 126\n  orig: 158, 126\n  offset: 0, 0\n  index: -1\n'
 atlas,n=re.subn(r'(?m)^archer10\n(?:  [^\n]*\n)*',lambda _:block,atlas);assert n==1
 bind(next(m for m in j['meshes'] if m['slot']==15 and m['name']=='archer10'))
atlas=atlas.replace('size: 1684,192','size: 1684,384');im.save(out/'human.png');(out/'human.atlas').write_text(atlas)
(out/'human.skel').write_bytes(raw)
(A/'layer-registration.json').write_text(json.dumps({'headLoweredBy':8,'layers':changes,'independentEyeSlots':[17,20],'independentMouthSlot':16,'bodyAtlasRectUnchanged':[0,0,1684,192]},indent=2))
print('Built lowered head with independent eyes and mouth slots. Next append face_blink clip.')



