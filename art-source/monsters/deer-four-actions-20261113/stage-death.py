from PIL import Image,ImageDraw
from pathlib import Path
import numpy as np,cv2,json
O=Path(r'E:\game\outputs\deer-four-actions-20261113');S=O/'staged';im=Image.open(r'E:\game\outputs\deer-death-generated-20261113\deer-death-sheet.png').convert('RGBA')
factor=96/315;anchorX=193;rowGround=[407,384];contact=Image.new('RGB',(800,320),'#45505a');report=[]
for i in range(8):
 cell=im.crop((round(i%4*im.width/4),round(i//4*im.height/2),round((i%4+1)*im.width/4),round((i//4+1)*im.height/2)))
 arr=np.array(cell);hard=(arr[:,:,3]>32).astype('uint8');n,l,stats,c=cv2.connectedComponentsWithStats(hard,8);largest=1+np.argmax(stats[1:,cv2.CC_STAT_AREA]);mask=cv2.dilate((l==largest).astype('uint8'),np.ones((3,3),np.uint8));arr[:,:,3]*=mask;arr[:,:,3][arr[:,:,3]<16]=0;cell=Image.fromarray(arr);b=cell.getbbox();cut=cell.crop(b).resize((round((b[2]-b[0])*factor),round((b[3]-b[1])*factor)),Image.Resampling.LANCZOS)
 fr=Image.new('RGBA',(200,160));pos=(round(100+(b[0]-anchorX)*factor),round(144+(b[1]-rowGround[i//4])*factor));assert min(pos)>=0 and pos[0]+cut.width<=200 and pos[1]+cut.height<=160,(i,pos,cut.size);fr.alpha_composite(cut,pos)
 if i==0:fr=Image.open(S/'idle_00.png').copy()
 fr.save(S/f'die_{i:02d}.png');contact.paste(fr,((i%4)*200,(i//4)*160),fr);report.append({'index':i,'sourceBounds':b,'textureBounds':fr.getbbox(),'scale':factor,'rowGround':rowGround[i//4],'entryReusesIdle':i==0})
contact.save(O/'staged-death-review.png');(S/'death-report.json').write_text(json.dumps({'sameScaleAllGeneratedFrames':factor,'referenceBodyPixels':315,'targetBodyPixels':96,'sourceFrame0BodyEarTop':92,'sourceFrame0GroundY':407,'sourceAnchorX':193,'perRowGround':rowGround,'frames':report},indent=2));print(json.dumps(report))

