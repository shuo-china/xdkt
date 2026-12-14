"""Non-destructive, edge-preserving cleanup of the approved world-map texture only."""
from pathlib import Path
import cv2, numpy as np, hashlib, json, shutil
ROOT=Path(__file__).resolve().parents[1]
source=ROOT/'assets/resources/art/world-map-approved-main-20261114/reference.png'
backup=ROOT/'art-source/world-map-clean-20261114/reference-before.png'
backup.parent.mkdir(parents=True,exist_ok=True)
if not backup.exists():shutil.copy2(source,backup)
image=cv2.imread(str(backup),cv2.IMREAD_UNCHANGED)
rgb=image[:,:,:3] if image.ndim==3 else image
filtered=cv2.fastNlMeansDenoisingColored(rgb,None,6,7,7,21)
filtered=cv2.bilateralFilter(filtered,5,24,2)
clean=cv2.addWeighted(filtered,.85,rgb,.15,0)
# The source has a baked badge beneath the live title component. Remove only that
# sky patch so moving the live title cannot reveal a duplicate. Reconstruct sky
# from the same row's unobstructed left/right colors, feathered into its neighbors.
x0,x1,y0,y1=155,690,122,298
patch=np.empty_like(clean)
patch[:]=clean
for y in range(y0,y1):
    left=np.median(clean[y,140:151],axis=0);right=np.median(clean[y,699:710],axis=0)
    t=np.linspace(0,1,x1-x0)[:,None]
    patch[y,x0:x1]=np.clip(left*(1-t)+right*t,0,255).astype(np.uint8)
mask=np.zeros(rgb.shape[:2],np.float32);mask[y0+7:y1-7,x0+7:x1-7]=1
mask=cv2.GaussianBlur(mask,(15,15),3)[:,:,None]
clean=np.clip(clean*(1-mask)+patch*mask,0,255).astype(np.uint8)
# Preserve alpha, dimensions and unused footer artwork exactly.
clean[1750:]=rgb[1750:]
if image.shape[2]==4:clean=np.dstack((clean,image[:,:,3]))
cv2.imwrite(str(source),clean)
report={'source':str(source),'backup':str(backup),'dimensions':[image.shape[1],image.shape[0]],
 'before_sha256':hashlib.sha256(backup.read_bytes()).hexdigest(),'after_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
 'method':'NLM h=6 hColor=7, bilateral sigmaColor=24 sigmaSpace=2, 85% filtered blend',
 'geometry':'unchanged','alpha':'unchanged','title_sky_patch':[x0,y0,x1,y1]}
(ROOT/'reports/world-map-clean-20261114/processing.json').write_text(json.dumps(report,indent=2),encoding='utf8')
print(json.dumps(report,indent=2))
