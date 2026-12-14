from pathlib import Path
import json,hashlib,shutil
from PIL import Image
import numpy as np
R=Path(__file__).resolve().parents[1];A=R/'art-source/maps/zuma-individual-hd-tiles-20261113';Q=R/'reports/zuma-individual-hd-tiles-20261113'
read=lambda p:json.loads(p.read_text('utf8'))
write=lambda p,d:p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
nav=read(Q/'nav-final/nav-grid.json');grid=read(A/'collision-grid.json');rows=[list(row) for row in grid['passable']];cells=[]
for r,row in enumerate(nav['moves']):
 for c,move in enumerate(row):
  if move!='#' and nav['reachable'][r][c]=='0':
   assert rows[r][c]=='1';rows[r][c]='0';cells.append([r,c])
assert len(cells)==136,len(cells)
history=Q/'qa-history';history.mkdir(exist_ok=True)
shutil.copy2(Q/'native-navigation.json',history/'native-navigation-initial.json')
shutil.copy2(A/'collision-grid.json',history/'collision-grid-before-sliver-close.json')
grid['passable']=[''.join(row) for row in rows];write(A/'collision-grid.json',grid)
Image.fromarray(np.array([[0 if c=='1' else 255 for c in row] for row in grid['passable']],dtype='uint8')).save(A/'collision-materials.png')
p=R/'assets/resources/data/maps/woma-forest-temple.json';m=read(p);m['collisionGrid']=grid;write(p,m)
receipt={'reason':'Close all 136 unreachable or immobile samples between outer trees/rocks and pond bank props (the standard report groups 38 cells into 10 pockets); no route, target, hero point or visible art changed.','cells':cells,'cellWorldSize':144/627,'initialNativeIsolatedPositions':1}
write(A/'collision-closed-slivers.json',receipt)
reg=read(A/'registration.json');reg['navigationRefinement']=receipt;write(A/'registration.json',reg)
print(json.dumps({'closedCells':len(cells),'runtimeMap':'womaForestTemple'}))
