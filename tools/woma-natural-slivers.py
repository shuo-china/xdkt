from pathlib import Path
import json,sys
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];A=R/'art-source/maps/woma-forest-natural-integration-20261114';Q=R/'reports/woma-forest-natural-integration-20261114'
folder=Path(sys.argv[1]);folder=folder if folder.is_absolute() else R/folder
read=lambda p:json.loads(p.read_text('utf8'))
write=lambda p,d:p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n','utf8')
nav=read(folder/'nav-grid.json');grid=read(A/'collision-grid.json');rows=[list(row) for row in grid['passable']];fixed=[]
for r,row in enumerate(nav['moves']):
 for c,move in enumerate(row):
  if move!='#' and nav['reachable'][r][c]=='0' and rows[r][c]=='1':rows[r][c]='0';fixed.append([r,c])
p=A/'collision-sliver-fixes.json';prior=read(p) if p.exists() else {'cells':[],'passes':[]};prior['cells']=list(map(list,sorted(set(map(tuple,prior['cells']+fixed)))));prior['passes'].append({'source':folder.as_posix(),'closedCells':len(fixed)})
write(p,prior);grid['passable']=[''.join(row) for row in rows];write(A/'collision-grid.json',grid)
Image.fromarray(np.array([[0 if c=='1' else 255 for c in row] for row in rows],dtype='uint8')).save(A/'collision-materials.png')
print(json.dumps({'closed':len(fixed),'total':len(prior['cells'])}))
