from pathlib import Path
p=Path('E:/game/Project/art-source/characters/face-animation-20261110/build-layers.py')
s=p.read_text();needle="cursor=2;changes=[]"
insert="""# Remove baked facial features only in these local rectangles, keeping the rest of the approved head untouched.
clean=Image.open(A/'parts/face-clean.png').convert('RGBA');assert clean.size==original.size
headBase=original.copy()
for rect in [(563,785,813,950),(899,785,1018,948),(793,982,910,1063)]:headBase.paste(clean.crop(rect),(rect[0],rect[1]))
headBase.putalpha(alpha);headBase=headBase.crop(bbox).resize((rw,rh),Image.Resampling.LANCZOS)
canvas=Image.new('RGBA',(158,126));canvas.alpha_composite(headBase,(ox,oy));r,g,b,a=canvas.split();canvas=Image.merge('RGBA',(ImageChops.multiply(r,a),ImageChops.multiply(g,a),ImageChops.multiply(b,a),a))
e=entries['archer11'];canvas=canvas.transpose(Image.Transpose.ROTATE_90) if e.get('rotate') in ('true',True) else canvas;im.paste(canvas,tuple(e['xy']))
cursor=2;changes=[]"""
assert needle in s;s=s.replace(needle,insert);p.write_text(s,encoding='utf-8')
