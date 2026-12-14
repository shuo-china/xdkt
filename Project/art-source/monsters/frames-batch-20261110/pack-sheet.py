import json,sys
from pathlib import Path
from PIL import Image
mid,appr=sys.argv[1:3]
p=Path(__file__).parent/mid
im=Image.open(p/'generated.png')
rows={'idle':[(0,c) for c in range(4)],'move':[(1,c) for c in range(6)],'attack':[(2,c) for c in range(6)],'hurt':[(0,4),(0,5)],'die':[(3,c) for c in range(6)]+[(4,c) for c in range(4)]}
bottoms=[int(x) for x in sys.argv[3].split(',')]
cfg={'id':mid,'name':mid[0].upper()+mid[1:]+'Frames','revision':'frames-batch-20261110','cellSize':420,'groundY':300,'columns':8,'alphaFloor':8,'rejectEdgeTouch':True,'referenceEvidence':{'appearance':appr,'viewed':'original five-action contact sheet','timing':'template only, not certified official','attackContactIndex':4},'actions':{}}
for a,coords in rows.items():
 fs=[]
 for r,c in coords:
  box=[round(c*im.width/6),round(r*im.height/5),round((c+1)*im.width/6),round((r+1)*im.height/5)]
  fs.append({'file':'generated.png','crop':box,'position':[65,300-bottoms[r]]})
 cfg['actions'][a]={'expectedCount':len(fs),'secondsPerFrame':{'idle':.2,'move':.16,'attack':.1,'hurt':.1,'die':.14}[a],'frames':fs}
(p/'config.json').write_text(json.dumps(cfg,indent=2))

