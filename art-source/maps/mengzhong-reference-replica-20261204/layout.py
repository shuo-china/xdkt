"""Build engine placements and body collision from the actual wall feet, steps, counters, and waterline."""
from copy import deepcopy
import hashlib
import cv2
import numpy as np
from scipy import ndimage
from PIL import Image
from calibration import *
from silhouettes import TREES

def footprint():
    table=[]
    def poly(k,pts):
        table.append(dict(id=k,kind="polygon",points=pts))
    def rect(k,x,y,r,b):
        poly(k,[(x,y),(r,y),(r,b),(x,b)])
    def disc(k,x,y,r):
        table.append(dict(id=k,kind="circle",center=[x,y],radius=r))
    # The gate leaves in the supplied drawing are shut. All four streets reach the inner gate approach.
    rect("north-gate",559,87,695,129);rect("south-gate",549,1107,707,1147)
    rect("west-gate",43,558,109,657);rect("east-gate",1147,558,1210,658)
    # Feet, never overhanging eaves. Steps stay walkable.
    rect("weapon-shop",261,516,421,549);rect("gemshop-building",843,512,981,547)
    rect("smith-building",230,719,431,757);rect("tailor-building",820,724,1017,755)
    rect("cottage-west",285,240,474,274);rect("vip-wing",198,325,321,350)
    rect("cottage-east",850,267,999,301);rect("workshop-wing",752,249,812,274)
    rect("merchant-building",757,883,1032,919);rect("south-residence",750,991,886,1029)
    # Two distinct entrance openings; 42 and 48 reference pixels at the threshold.
    rect("vip-side-west",195,269,204,385);rect("vip-side-east",515,263,523,390)
    rect("vip-back-west",200,258,282,269);rect("vip-back-east",472,253,522,264)
    rect("vip-front-west",195,375,348,394);rect("vip-front-east",391,375,523,394)
    rect("workshop-west-wall",742,255,751,365);rect("workshop-east-wall",1003,289,1011,368)
    rect("workshop-front-west",743,370,813,376);rect("workshop-front-east",862,370,1010,376)
    rect("vip-tea-table",410,334,446,345)
    rect("workshop-stall",797,291,816,303)
    rect("workshop-kilns",959,316,994,337)
    rect("workshop-table-left",832,334,851,340);rect("workshop-table-right",905,336,924,343)
    disc("courtyard-blossom",467,335,4);disc("vip-potted-pine",332,312,5)
    for i,x in enumerate([948,1024]):
        disc("laundry-post-"+str(i),x,1032,4)
    for name,cx,top,width,foot in TREES:
        disc(name,cx,foot-4,max(3,round(width*.072)))
    for n,x,y in [("nw",574,444),("ne",682,444),("sw",574,820),("se",682,820)]:
        disc("lamp-"+n,x,y-4,7)
    for name,x,y,w,h in [("west-pond-rock",242,915,15,6),("east-pond-rock",476,1010,14,5)]:
        poly(name,[(x-w,y),(x-w/2,y-h),(x+w*.75,y-h),(x+w,y+h),(x-w*.75,y+h)])
    clean=np.array(Image.open(DESIGN).convert("RGB"))
    hsv=cv2.cvtColor(clean[863:1038,205:546],cv2.COLOR_RGB2HSV)
    water=np.uint8((hsv[:,:,0]>40)&(hsv[:,:,0]<107)&(hsv[:,:,1]>34))*255
    water=cv2.morphologyEx(water,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
    outline=max(cv2.findContours(water,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0],key=cv2.contourArea)
    points=(cv2.approxPolyDP(outline,2.8,True).reshape(-1,2)+[205,863]).tolist()
    assert len(points)>14
    poly("pond-main", points)
    return table

def collision(blocks):
    n=500
    step=EXTENT/n
    cell=WORLD/n
    ax=(np.arange(n)+.5)*step
    xx,yy=np.meshgrid((ax-EXTENT/2)/SCALE+CENTER[0],(ax-EXTENT/2)/SCALE+CENTER[1])
    polys=[(79,102),(1172,102),(1186,1110),(68,1110)]
    used=np.zeros((n,n),np.uint8)
    # OpenCV subpixel fill measures physical footprints at each engine cell centre.
    def icoords(pts):
        return np.rint((np.array([source(*p) for p in pts])/step-.5)*256).astype(np.int32)
    cv2.fillPoly(used,[icoords(polys)],1,shift=8)
    for b in blocks:
        if b["kind"]=="polygon":
            cv2.fillPoly(used,[icoords(b["points"])],0,shift=8)
        else:
            x,y=b["center"]
            used[(xx-x)**2+(yy-y)**2 <= (b["radius"]+.23*step/SCALE)**2]=0
    # Label cell centers against the same circle/square rule as Battle.canOccupy.
    ry,rx=np.mgrid[-4:5,-4:5]
    kernel=np.hypot(np.maximum(abs(rx)-.5,0)*cell,np.maximum(abs(ry)-.5,0)*cell)<.54
    # The portable navigator samples the circle at eight compass points. Its sparse
    # test can see a pinhole next to a single-cell trunk that the full circle rejects.
    sampled=np.zeros_like(kernel)
    sampled[4,4]=True
    for theta in np.arange(8)*np.pi/4:
        dr,dc=np.rint(.54/cell*np.array([np.sin(theta),np.cos(theta)])).astype(int)
        sampled[4+dr,4+dc]=True
    sealed=0
    for _ in range(10):
        stray=np.zeros_like(used,dtype=bool)
        for footprint_test in (kernel,sampled):
            legal=ndimage.binary_erosion(used,footprint_test)
            roots,_=ndimage.label(legal)
            component=roots[n//2,n//2]
            assert component>0
            stray|=legal&(roots!=component)
        if not stray.any():break
        assert stray.sum()<80, f"Disconnected district {stray.sum()}"
        sealed+=int(stray.sum());used[stray]=0
    grid=dict(columns=n,rows=n,originX=-WORLD/2,originY=WORLD/2,cellWidth=cell,cellHeight=cell,
        passable=["".join("1" if v else "0" for v in row) for row in used])
    return grid,sealed

def prop(key,role,at,width,height,depth,scale,editor=None):
    x,y=source(*at)
    d=source(0,depth)[1]
    p=dict(assetId=key,x=x,y=y,width=round(width,6),height=round(height,6),depth=d,scale=scale,
        pivot=[.5,1],role=role,rotation=0,flipX=False,layer="objects")
    if editor:
        p["editorId"]=editor
    return p

def assemble():
    old=read(OLD/"installed-map.json")
    art=read(HERE/"cast.json")
    props=[];entities=[];doors={}
    def entity(key,role,at):
        x,y=source(*at)
        entities.append(dict(id=key,kind=role,x=x,y=y,hidden=False,rotation=0,facingAxis="south"))
    for rec in read(HERE/"layers.json"):
        p=TEXTURES/(rec["key"]+".png")
        l,t,w,h=rec["box"]
        key=rec["key"];ed=rec["editor"]
        art[key]=dict(texture=f"maps/{REV}/{key}",width=w*2,height=h*2,sha256=sha(p))
        at=(l+w/2,t+h)
        props.append(prop(key,rec["role"],at,w*SCALE,h*SCALE,rec["depth"],SCALE/2,ed))
        if ed:entity(ed,rec["role"],at)
    goals={}
    for name,service,npc,key,ed,house,foot,approach,height in PEOPLE:
        a=art[key]
        scan=Image.open(TEXTURES/(key+".png")).getbbox()
        width=(scan[2]-scan[0])*a["animation"]["pixelScale"]
        props.append(prop(key,"npc",foot,width,height*SCALE,foot[1],a["animation"]["pixelScale"],npc))
        entity(npc,"npc",foot)
        doors[npc]=dict(shop=ed,asset=house,service=service,feet=source(*foot),referenceFoot=foot,
            customerApproach=world(*approach))
        goals[service]=world(*approach)
        goals[service+"-threshold"]=world(*foot)
    cardinal={"north":(627,157),"south":(627,1073),"west":(133,616),"east":(1121,616)}
    for name,pt in cardinal.items():goals["gate-"+name]=world(*pt)
    for name,pt in {"portal":CENTER,"square-north":(627,455),"square-south":(627,791),
        "square-west":(460,616),"square-east":(792,616),"vip-yard-entry":(370,404),
        "vip-yard-interior":(372,309),"bloodstone-yard-entry":(838,391),"bloodstone-yard-interior":(837,315),
        "pond-west-bank":(206,955),"pond-east-bank":(553,953),"pond-south-bank":(376,1048),
        "residence-path":(928,987)}.items():goals[name]=world(*pt)
    blocks=footprint()
    grid,sealed=collision(blocks)
    converted=[]
    for b in blocks:
        converted.append(dict(id=b["id"],kind=b["kind"],**(
            {"points":[source(*p) for p in b["points"]]} if b["kind"]=="polygon" else
            {"center":source(*b["center"]),"radius":b["radius"]*SCALE})))
    layout=dict(revision=REV,referenceSha256=sha(DESIGN),referenceSize=[1254,1254],centerReference=CENTER,
        logicalPixelsPerReferencePixel=SCALE,world=[WORLD,WORLD],gates=cardinal,
        goals=goals,doors=doors,entities=entities,sealedStandCells=sealed)
    save(HERE/"layout.json",layout)
    data=deepcopy(old)
    for k in ("portalPlacementOverride","portalPlacementRevision","frontSquareRevision"):
        data.pop(k,None)
    data.update(revision=REV,referenceReplicaRevision=REV,heroSpawn=SPAWN,collisionGrid=grid,
        plazaTravel=dict(center={"x":0,"y":0},radius=RADIUS),npcAnimationRevision=REV,
        approvedLayout=dict(source=(HERE/"layout.json").relative_to(PROJECT).as_posix(),sha256=sha(HERE/"layout.json"),
            entities=entities,positionsFrozen=True,replacesPreviouslyFrozenLayout=old["approvedLayout"]["source"]),
        landscape=dict(blockers=converted,treeCount=sum(p["role"]=="tree" for p in props),
            friendlyServiceNpcsBlockMovement=False,editorRevision=REV,pondRevision=REV),
        ponds=dict(revision=REV,main={"waterBlockerId":"pond-main","referenceOutline":blocks[-1]["points"]}))
    scene=data["scene"]
    scene.update(props=props,assets=art,floorChunks=read(HERE/"floor-tiles.json"),terrainSourceRevision=REV)
    scene["registrySha256"]=hashlib.sha256(json.dumps([props,scene["floorChunks"],art],sort_keys=True).encode()).hexdigest()
    save(HERE/"installed-map.json",data)
    print(len(props),"placements,",len(blocks),"authored blockers,",len(goals),"route destinations")

if __name__=="__main__":
    assemble()
