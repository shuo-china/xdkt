"""Measure principal straight-edge families for sprite-camera QA."""
from pathlib import Path
import cv2,numpy as np,json
from PIL import Image
ROOT=Path(__file__).resolve().parents[1];ART=ROOT/'art-source/maps/town-editor-footprint-centered-20261113'
def inspect(source):
    im=Image.open(source).convert('RGBA');back=Image.new('RGBA',im.size,(205,215,190,255));back.alpha_composite(im)
    rgb=np.array(back.convert('RGB'));edges=cv2.Canny(cv2.cvtColor(rgb,cv2.COLOR_RGB2GRAY),60,140)
    lines=cv2.HoughLinesP(edges,1,np.pi/1800,50,minLineLength=max(40,im.width*.06),maxLineGap=12)
    groups=[[],[]]
    if lines is not None:
        for raw in lines.reshape(-1,4):
            x1,y1,x2,y2=map(int,raw);dx=x2-x1;dy=y2-y1
            if dx==0:continue
            angle=float(np.degrees(np.arctan(dy/dx)));length=float(np.hypot(dx,dy))
            if 20<=angle<=42:groups[0].append([angle,length,[x1,y1,x2,y2]])
            elif -42<=angle<=-20:groups[1].append([angle,length,[x1,y1,x2,y2]])
    modes=[]
    for group in groups:
        if not group:modes.append(None);continue
        bins=np.arange(-45,45,.25);weights=np.array([sum(l*l*np.exp(-.5*((a-b)/.65)**2) for a,l,_ in group) for b in bins]);peak=float(bins[np.argmax(weights)])
        near=[(a,l) for a,l,_ in group if abs(a-peak)<1]
        angle=sum(a*l*l for a,l in near)/sum(l*l for _,l in near);modes.append(angle)
    return {'source':str(source),'anglesDeg':modes,'longestSegments':[sorted(g,key=lambda q:-q[1])[:8] for g in groups]}
if __name__=='__main__':
    keys=['tavern-u','cottage-u','tailor-u','forge-u','gemshop-u','merchant-u','weapon-rack']
    result={k:inspect(ART/'creation'/(k+'.png')) for k in keys if (ART/'creation'/(k+'.png')).exists()}
    (ART/'axes-inspection.json').write_text(json.dumps(result,indent=2),encoding='utf8')
    print(json.dumps({k:r['anglesDeg'] for k,r in result.items()}))
