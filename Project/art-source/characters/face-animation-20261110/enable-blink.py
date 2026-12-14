from pathlib import Path
import hashlib,json,shutil
R=Path('E:/game/Project');A=R/'art-source/characters/face-animation-20261110'
f=R/'assets/scripts/DemoGame.ts';before=A/'before/DemoGame.ts';assert f.read_bytes()==before.read_bytes(),'Concurrent DemoGame edit'
s=f.read_text(encoding='utf-8');old="function configureHeroAttack(skeleton:sp.Skeleton){";new=old+"\n    // Only the default brown-head rig provides this independent facial track.\n    // Tracks 0/1 remain reserved for locomotion and combat.\n    if(skeleton.findAnimation('face_blink'))skeleton.setAnimation(2,'face_blink',true);"
assert s.count(old)==1;f.write_text(s.replace(old,new),encoding='utf-8')
print('Added default-rig-only independent blink track')
