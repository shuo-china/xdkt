from pathlib import Path
p=Path('E:/game/Project/art-source/characters/face-animation-20261110/build-layers.py');s=p.read_text(encoding='utf-8-sig').replace("raw=(old/'human.skel').read_bytes()","raw=(old/'human.skel').read_bytes();replacements={}")
s=s.replace("new['bones']=bb;new['vertices']=vv;sig=mesh_bytes(m);assert raw.count(sig)==1,(m['slot'],m['name']);raw=raw.replace(sig,mesh_bytes(new))","new['bones']=bb;new['vertices']=vv;sig=mesh_bytes(m);replacement=mesh_bytes(new)\n if sig in replacements:assert replacements[sig]==replacement\n else:\n  assert raw.count(sig)>0,(m['slot'],m['name']);raw=raw.replace(sig,replacement);replacements[sig]=replacement")
p.write_text(s,encoding='utf-8')
