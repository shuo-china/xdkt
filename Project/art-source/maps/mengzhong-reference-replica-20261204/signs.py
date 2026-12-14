"""Check marker artwork against the four painted signs in the original coordinate system."""
import cv2
import numpy as np
from PIL import Image
from calibration import *

def verify():
    signs={
        "smith":[(337,683),(348,677),(361,682),(369,690),(367,704),(358,711),(340,710),(332,704),(330,690)],
        "weapons":[(327,473),(338,468),(350,472),(359,480),(357,493),(348,501),(330,500),(321,493),(319,480)],
        "jeweller":[(901,473),(913,468),(924,474),(931,481),(931,495),(922,502),(904,501),(896,495),(893,482)],
        "tailor":[(896,683),(909,677),(922,681),(929,689),(928,703),(920,710),(901,710),(893,705),(890,690)]
    }
    unit=4
    bubble=Image.open(RES/"maps/mengzhong-original-art/ui-bubble.png").convert("RGBA")
    w,h=round(76*.88/2*unit),round(89*.88/2*unit)
    opaque=np.asarray(bubble.resize((w,h),Image.Resampling.LANCZOS).getchannel("A"))>=64
    results=[]
    for name,service,npc,key,ed,house,(x,y),(cx,cy),height in PEOPLE:
        assert abs(x-cx)>=39 and ((x-cx)**2+(y-cy)**2)**.5<75,name
        rec=dict(service=service,feet=[x,y],customer=[cx,cy],sidewaysClearance=abs(x-cx))
        if name in signs:
            # Use the visible badge background child, measured in the original source pixel system.
            top=round((y-height-(51+(89*.88-89)/2)/2)*unit-h/2);left=round(x*unit-w/2)
            hull=(np.int32(signs[name])*unit-[left,top]).astype(np.int32)
            mask=np.zeros((h,w),np.uint8);cv2.fillPoly(mask,[hull],1)
            overlap=np.count_nonzero((mask>0)&opaque)/unit**2
            assert overlap==0,(name,overlap)
            rec.update(signOverlapPixels=overlap)
        results.append(rec)
    save(OUT/"review/doorway-clearance.json",results)
    print("Four signs clear of the visible badge; seven customer positions offset from the serving actor.")

if __name__=="__main__":verify()
