"""Compare actual rendered before/after silhouettes at the same 390px viewport."""
from pathlib import Path
import json
import numpy as np
from PIL import Image
R=Path(__file__).resolve().parents[1];P=R/'reports/monster-texture-four-pixels-20261105'
rows=[]
for m in json.loads((R/'assets/resources/data/monster-catalog.json').read_text('utf8'))['monsters']:
 if not m.get('skeleton'):continue
 images=[];masks=[]
 for phase in ['before','after']:
  im=np.asarray(Image.open(P/phase/f"chrome-390-{m['id']}-actual-size.png").convert('RGB'))[145:640,24:366].astype(float);images.append(im);masks.append(np.max(np.abs(im-np.array([24,39,34])),axis=2)>12)
 union=masks[0]|masks[1];iou=float((masks[0]&masks[1]).sum()/union.sum());boxes=[]
 for mask in masks:
  y,x=np.where(mask);boxes.append([int(x.min()),int(y.min()),int(x.max()),int(y.max())])
 delta=max(abs(a-b) for a,b in zip(*boxes));error=float(np.abs(images[0]-images[1])[union].mean());rows.append({'id':m['id'],'silhouetteIoU':iou,'bboxBefore':boxes[0],'bboxAfter':boxes[1],'maximumBoundaryChangeCSSPixels':delta,'meanColorChannelError':error})
 assert delta<=2,(m['id'],delta)
 assert iou>.8,(m['id'],iou)
 assert error<30,(m['id'],error)
result={'passed':True,'viewport':[390,844],'pose':'idle at 0, original display size, same geometry and UVs','rows':rows,'minimumSilhouetteIoU':min(x['silhouetteIoU'] for x in rows),'maximumBoundaryChangeCSSPixels':max(x['maximumBoundaryChangeCSSPixels'] for x in rows),'maximumMeanColorChannelError':max(x['meanColorChannelError'] for x in rows)}
(P/'quality.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n','utf8');print({k:v for k,v in result.items() if k!='rows'})
