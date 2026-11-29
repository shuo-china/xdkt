from pathlib import Path
p=Path('E:/game/Project/art-source/characters/face-animation-20261110/build-layers.py');s=p.read_text(encoding='utf-8-sig');needle="atlas=atlas.replace('size: 1684,192','size: 1684,384');"
insert="""if '--front-head' in sys.argv:
 e=entries['archer11'];x,y=e['xy'];w,h=e['size'];rot=e.get('rotate') in ('true',True);w,h=(h,w) if rot else (w,h);tile=im.crop((x,y,x+w,y+h));tile=tile.transpose(Image.Transpose.ROTATE_270) if rot else tile;im.paste(Image.new('RGBA',(w,h)),(x,y));im.paste(tile,(800,196))
 block='archer10\\n  rotate: false\\n  xy: 800, 196\\n  size: 158, 126\\n  orig: 158, 126\\n  offset: 0, 0\\n  index: -1\\n'
 atlas,n=re.subn(r'(?m)^archer10\\n(?:  [^\\n]*\\n)*',lambda _:block,atlas);assert n==1
 bind(next(m for m in j['meshes'] if m['slot']==15 and m['name']=='archer10'))
"""
assert needle in s;s=s.replace(needle,insert+needle);p.write_text(s)
