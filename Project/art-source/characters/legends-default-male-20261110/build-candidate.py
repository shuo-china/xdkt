"""Package generated RGBA parts into an isolated existing-rig candidate.
Only lossless atlas extraction, uniform sizing, alpha/PMA encoding and rig binding.
No painting or image generation is performed by this script.
"""
from pathlib import Path
import sys,json,copy,hashlib,math
from PIL import Image,ImageChops
ROOT=Path('E:/game/Project'); A=Path(__file__).resolve().parent
sys.path.insert(0,'E:/game/Demo/tools')
from character_mesh import mesh_bytes
from export_character_parts import read_atlas
old=A/'before/assets/resources/spine/outfits/cloth-male-r2-20261028'
out=A/'candidate';out.mkdir(exist_ok=True)
atlas=(old/'human.atlas').read_text(); entries=read_atlas(atlas)
im=Image.open(old/'human.png').convert('RGBA')
changes=[]
def region(n):
 e=entries[n];x,y=e['xy'];w,h=e['size'];rot=e.get('rotate') in ('true',True)
 return e,(x,y,h if rot else w,w if rot else h),rot
def install(n,file=None,shoe_only=False):
 e,(x,y,w,h),rot=region(n); dst=Image.new('RGBA',(h,w) if rot else (w,h))
 if file:
  source=Image.open(A/'parts'/file).convert('RGBA'); alpha=source.getchannel('A').point(lambda v:0 if v<=16 else v);source.putalpha(alpha);box=alpha.getbbox();assert box,file;source=source.crop(box)
  if shoe_only:source=source.crop((0,round(source.height*.74),source.width,source.height))
  if file=='hand-grip.png':
   source=source.crop((0,round(source.height*.45),source.width,source.height)).rotate(30,Image.Resampling.BICUBIC,expand=True)
   source=source.crop(source.getchannel('A').getbbox())
  # Fit into the actual existing visible bounds to keep joint centers stable.
  orig=im.crop((x,y,x+w,y+h));orig=orig.transpose(Image.Transpose.ROTATE_270) if rot else orig
  bounds=orig.getchannel('A').getbbox() or (0,0,*dst.size)
  if n=='archer11':bounds=(1,1,dst.width-1,dst.height-1)
  bw,bh=bounds[2]-bounds[0],bounds[3]-bounds[1];scale=min(bw/source.width,bh/source.height)
  source=source.resize((max(1,round(source.width*scale)),max(1,round(source.height*scale))),Image.Resampling.LANCZOS)
  dst.alpha_composite(source,(bounds[0]+(bw-source.width)//2,bounds[1]+(bh-source.height)//2))
  r,g,b,a=dst.split();dst=Image.merge('RGBA',(ImageChops.multiply(r,a),ImageChops.multiply(g,a),ImageChops.multiply(b,a),a))
 if rot:dst=dst.transpose(Image.Transpose.ROTATE_90)
 im.paste(dst,(x,y));changes.append({'region':n,'part':file})

# Combined approved head: all old facial/hair fragments are hidden only in this outfit.
for n in ['archer1','archer2','archer4','archer5','archer5_1','archer5_2','archer5_3','archer5_4','archer6','archer7','archer8','archer8_1','archer8_2','archer8_3','archer8_4','archer9','zui2','zui3','archer10','archer12','archer12_1','archer13','archer15','archer23','archer23_1']:
 if n in entries:install(n)
install('archer11','head.png');install('archer18','torso.png')
install('archer16','hand-grip.png');install('zuojiao','leg-far.png',True)
for n,f in [('archer17','arm-near.png'),('archer22','arm-far.png'),('archer16','hand-far.png'),('archer21','hand-grip.png'),('archer19','leg-near.png'),('archer20','leg-far.png')]:
 if (A/'parts'/f).exists():install(n,f)
im.save(out/'human.png');(out/'human.atlas').write_text(atlas)
j=json.loads((A/'binary-rig.json').read_text());m=next(m for m in j['meshes'] if m['name']=='archer11' and m['slot']==0);new=copy.deepcopy(m)
b=next(b for b in j['bones'] if b['index']==11);det=b['a']*b['d']-b['b']*b['c'];vv=[];bb=[]
for u,v in zip(m['regionUVs'][::2],m['regionUVs'][1::2]):
 x=-105+200*u;y=112+(200*126/158)*(1-v);dx=x-b['worldX'];dy=y-b['worldY'];lx=(b['d']*dx-b['b']*dy)/det;ly=(-b['c']*dx+b['a']*dy)/det
 bb += [2,11,11];vv += [lx,ly,1,lx,ly,0]
new['bones']=bb;new['vertices']=vv
raw=(old/'human.skel').read_bytes();sig=mesh_bytes(m);assert raw.count(sig)==1,'Head mesh signature mismatch'
after=raw.replace(sig,mesh_bytes(new))
# Expand the full crossover tunic around its neck anchor, preserving all influences.
for torso in [m for m in j['meshes'] if m['slot']==9 and m['bones']]:
 edited=copy.deepcopy(torso);bi=vi=0
 while bi<len(torso['bones']):
  count=torso['bones'][bi];bi+=1
  for _ in range(count):
   bone=j['bones'][torso['bones'][bi]];bi+=1;x,y,w=torso['vertices'][vi:vi+3]
   wx=bone['a']*x+bone['b']*y+bone['worldX'];wy=bone['c']*x+bone['d']*y+bone['worldY'];wx*=1.5;wy=128+(wy-128)*1.2
   dx,dy=wx-bone['worldX'],wy-bone['worldY'];det=bone['a']*bone['d']-bone['b']*bone['c']
   edited['vertices'][vi:vi+2]=[(bone['d']*dx-bone['b']*dy)/det,(-bone['c']*dx+bone['a']*dy)/det];vi+=3
  
 signature=mesh_bytes(torso);assert after.count(signature)==1,torso['name'];after=after.replace(signature,mesh_bytes(edited))
(out/'human.skel').write_bytes(after)
assert raw[j['animationOffset']:]==after[j['animationOffset']:],'Animation payload changed'
result={'status':'candidate-only','changes':changes,'animationsByteIdentical':True,'headBindingBone':'archer13','limitations':['Combined head does not retain separate eye blinking/mouth swaps.','Upper arms retained if generated replacements unavailable.','Not installed; visual movement and attack review required.'],'receipts':[{'file':n,'sha256':hashlib.sha256((out/n).read_bytes()).hexdigest()} for n in ['human.png','human.atlas','human.skel']]}
(A/'candidate-registration.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
