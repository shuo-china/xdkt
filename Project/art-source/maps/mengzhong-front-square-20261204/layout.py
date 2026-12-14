"""Assemble the same layered props, foot planes and colliders used by the shipping game."""
from copy import deepcopy
import hashlib
import json
import math
import random

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

from town import (HERE, OLD, REV, PPU, EXTENT, RES, TEXTURES, WORLD, WALL, RING,
                  PLAZA, STREET, SHOPS, YARDS, PATHS, LANTERNS, SPAWN, source,
                  game, distance_segment, load, save, sha)


class Town:
    def __init__(self, old, terrain):
        self.old = old
        self.terrain = terrain
        self.props, self.assets, self.blocks, self.entities = [], {}, [], []
        self.goals, self.doors = {}, {}

    def material(self,key):
        if key not in self.assets:
            path = TEXTURES/(key+".png")
            if path.exists():
                with Image.open(path) as img:
                    w,h=img.size
                self.assets[key]=dict(texture=f"maps/{REV}/{key}",width=w,height=h,sha256=sha(path))
            else:
                self.assets[key]=deepcopy(self.old["scene"]["assets"][key])
        return self.assets[key]

    def put(self,key,x,v,w,role,*,h=None,depth=None,layer="objects",editor=None,flip=False,pivot=(.5,1)):
        mat=self.material(key)
        h = w*mat["height"]/mat["width"] if h is None else h
        sx,sy=source(x,v)
        d=source(0,v if depth is None else depth)[1]
        prop=dict(assetId=key,x=sx,y=sy,scale=w*PPU/mat["width"],width=w*PPU,height=h*PPU,
                  pivot=list(pivot),rotation=0,layer=layer,depth=d,role=role,flipX=flip)
        if editor:
            prop["editorId"]=editor
        self.props.append(prop)
        return prop

    def entity(self,key,label,kind,x,v):
        sx,sy=source(x,v)
        self.entities.append(dict(id=key,label=label,kind=kind,x=sx,y=sy,col=round(x),row=round(v),
                                  scale=1,flip=False,hidden=False,rotation=0,facingAxis="south"))

    def polygon(self,key,points):
        self.blocks.append(dict(id=key,kind="polygon",points=[source(x,v) for x,v in points]))

    def rect(self,key,l,t,r,b):
        self.polygon(key,[(l,t),(r,t),(r,b),(l,b)])

    def circle(self,key,x,v,r):
        self.blocks.append(dict(id=key,kind="circle",center=source(x,v),radius=r*PPU))

    def shopfronts(self):
        old_people={p["editorId"]:p for p in self.old["scene"]["props"] if p["role"]=="npc"}
        for shop in SHOPS:
            x,v,w=shop.x,shop.v,shop.width
            self.put(shop.asset,x,v,w,"building",depth=v-.45,editor=shop.editor)
            self.entity(shop.editor,shop.label,"building",x,v)
            self.rect(shop.editor,x-w*.435,v-2.70,x+w*.435,v-.81)
            person=deepcopy(old_people[shop.npc])
            dx = w*shop.counter
            px,pv=x+dx,v+.22
            person["x"],person["y"]=source(px,pv)
            person.update(depth=source(px,pv)[1],flipX=dx>0)
            self.props.append(person)
            self.material(person["assetId"])
            self.entity(shop.npc,shop.label+"门前","npc",px,pv)
            self.doors[shop.npc]=dict(shop=shop.editor,asset=shop.asset,service=shop.service,
                                      step=source(px,v-.08),feet=source(px,pv))
            self.goals[shop.service]=game(x,v+1.45)
            self.goals[shop.service+"-threshold"]=game(px,pv)

    def span(self,key,start,end,cross,vertical,step,thickness,role,depth_offset=0):
        count=max(1,math.ceil((end-start)/step))
        length=(end-start)/count
        for i in range(count):
            mid=start+(i+.5)*length
            if vertical:
                self.put(key,cross,mid,thickness,role,h=length+.048,pivot=(.5,.5),depth=mid+depth_offset)
            else:
                self.put(key,mid,cross,length+.048,role,h=thickness,depth=cross+depth_offset)

    def ramparts(self):
        for sign in (-1,1):
            for start,end in ((-WALL,-2.68),(2.68,WALL)):
                self.span("horizontal-wall",start,end,sign*WALL,False,6.0,1.67,"city-wall")
            for start,end in ((-WALL,-1.6),(1.6,WALL)):
                self.span("vertical-wall",start,end,sign*WALL,True,5.4,1.16,"city-wall")
            self.put("front-gate",0,sign*WALL+.26,6.4,"gate",depth=sign*WALL+.28,
                     editor="north-gate" if sign<0 else "south-gate")
            self.put("side-gate",sign*WALL,1.70,3.28,"gate",depth=1.73,flip=sign>0,
                     editor="west-gate" if sign<0 else "east-gate")
            for other in (-1,1):
                self.put("corner-tower",sign*WALL,other*WALL+.20,3.0,"city-wall",depth=other*WALL+.23)
            # The doors are closed. All four remain accessible from the interior.
            self.rect("end-gate-"+str(sign),-2.7,sign*WALL-1.35,2.7,sign*WALL+.05)
            self.rect("side-gate-"+str(sign),sign*WALL-1.20,-1.2,sign*WALL+1.20,1.54)
        for name,x,v in (("north",0,-WALL+2.5),("south",0,WALL-2.7),
                         ("west",-WALL+2.7,0),("east",WALL-2.7,0)):
            self.goals["gate-"+name]=game(x,v)

    def courtyards(self):
        for yard,l,t,r,b,gate in YARDS:
            opening=1.7
            for start,end,v,suffix in ((l,r,t,"back"),(l,gate-opening,b,"left"),(gate+opening,r,b,"right")):
                self.span("yard-wall-h",start,end,v,False,3.3,.79,"yard-wall")
                self.rect(yard+"-"+suffix,start,v-.28,end,v+.02)
            for x,side in ((l,"west"),(r,"east")):
                self.span("yard-wall-v",t,b,x,True,2.6,.36,"yard-wall")
                self.rect(yard+"-"+side,x-.19,t,x+.19,b)
            self.put("yard-gate",gate,b+.02,3.8,"yard-gate",depth=b+.03,editor=yard)
            self.entity(yard,yard,"courtyard",gate,b)
            self.goals[yard+"-entry"]=game(gate,b+.65)
        # Tailor each courtyard to its use and leave a clear route from its arch to the service.
        furniture = (("side-kitchen",-23.20,-17.78,3.62,1.45),
                     ("flowering-plum",-9.10,-19.20,3.84,.38),
                     ("tea-table",-11.18,-17.22,2.05,.79),
                     ("bamboo-pots",-23.55,-26.60,1.50,.41),
                     ("ruby-worktable",22.74,-17.40,2.84,1.02),
                     ("supply-cart",10.38,-17.72,2.57,.87),
                     ("bamboo-pots",24.21,-23.32,1.73,.46),
                     ("side-kitchen",10.95,26.65,4.10,1.45),
                     ("bamboo-pots",23.83,25.75,1.60,.43),
                     ("flowering-plum",24.09,21.05,2.30,.28))
        for i,(key,x,v,w,radius) in enumerate(furniture):
            self.put(key,x,v,w,"courtyard-detail",depth=v-.12)
            if key in ("side-kitchen","ruby-worktable","tea-table","supply-cart"):
                self.rect("courtyard-furniture-"+str(i),x-radius,v-.76,x+radius,v-.12)
            else:
                self.circle("yard-plant-"+str(i),x,v-.15,radius)
        for i,(x,v) in enumerate(((-9.4,-18.6),(-10,-18.15),(-23.7,-20.2),(-22.9,-20.3),
                                  (24.8,-17.4),(24.4,-16.9),(9.1,23.9),(9.7,24.0),(23.8,27.1))):
            key=("flowers-white","flowers-pink","flowers-yellow")[i%3]
            self.put(key,x,v,.60,"flowers")

    def landmarks(self):
        previous=next(p for p in self.old["scene"]["props"] if p["editorId"]=="portal")
        center=self.old["portalPlacementOverride"]["roadCenterSource"]
        p=deepcopy(previous)
        p["x"]+=EXTENT/2-center[0]
        p["y"]+=EXTENT/2-center[1]
        p["depth"]=EXTENT/2
        self.material(p["assetId"])
        self.props.append(p)
        self.entity("portal","盘龙广场传送石","landmark",0,0)
        self.rect("portal",-1.04,-.54,1.04,.61)
        self.goals["portal"]=game(0,2.40)
        for i,(x,v) in enumerate(LANTERNS):
            self.put("stone-lantern",x,v,.63,"decoration")
            self.circle("lantern-"+str(i),x,v-.16,.22)
        self.put("town-noticeboard",21.85,14.55,2.45,"decoration",editor="noticeboard")
        self.entity("noticeboard","告示牌","landmark",21.85,14.55)
        self.rect("noticeboard",20.91,14.15,22.79,14.54)
        self.goals["noticeboard"]=game(21.8,15.60)
        for name,spec in self.terrain["ponds"].items():
            x,v,w,h=[spec[k] for k in ("x","v","width","height")]
            self.put(name,x,v,w,"water",h=h,pivot=(.5,.5),layer="rear",depth=-200)
            self.polygon(name,spec["outline"])
            self.goals[name+"-shore"]=game(x,v+h/2+.65)
        a=self.terrain["ponds"]["pond-main"]
        water=np.float32(a["outline"])
        # Put the fishing line's painted tip inside the water and the heels on the dry bank.
        ax=av=None
        for along in np.linspace(a["v"]+.5,a["v"]+a["height"]*.35,36):
            for xx in np.linspace(a["x"]-a["width"]*.47,a["x"]-1,140):
                feet=cv2.pointPolygonTest(water,(float(xx),float(along)),True)
                line=cv2.pointPolygonTest(water,(float(xx+79/64),float(along-7/64)),True)
                if feet<-.20 and line>.42:
                    ax,av=float(xx),float(along)
                    break
            if ax is not None:
                break
        assert ax is not None, "No dry angling station next to deep enough water"
        sites={"ambient-angler":(ax,av),"ambient-hens":(-22.6,15.0),
               "ambient-supplies":(-21.2,10.8),"ambient-neighbours":(23.5,15.15)}
        for old in self.old["scene"]["props"]:
            if old["role"]!="ambience":
                continue
            key=old["assetId"]
            x,v=sites[key]
            p=deepcopy(old)
            p["x"],p["y"]=source(x,v)
            p["depth"]=p["y"]
            self.props.append(p)
            self.material(key)
            self.goals[key]=game(x-.9 if key=="ambient-angler" else x,v+1.0)

    def plants(self):
        rng=random.Random(42042)
        centers=[(-27.1,-25),(-5,-23),(28,-22),(5.9,-26),(-24.8,-8.6),(24.9,-7.9),
                 (-28.2,7.9),(26.6,6.5),(-6.3,16.5),(5.5,22.3),(-26.5,25.7),
                 (-14.6,28.5),(-23.8,17),(24.8,26.5),(-7.0,-9),(7.2,-8.9),
                 (-28.7,-16),(28.2,19),(-25.8,3.9),(7.5,4.9)]
        occupied=[]
        def available(x,v,rad):
            if max(abs(x),abs(v))>32.1 or min(abs(x),abs(v))<STREET+rad+.44:
                return False
            if abs(max(abs(x),abs(v))-RING)<rad+.6 or max(abs(x),abs(v))<PLAZA+rad+.6:
                return False
            if 7.75-rad<abs(x)<20.65+rad and -9.15-rad<v<12+rad:
                return False
            if any(abs(x-s.x)<s.width*.58+rad and s.v-7.0-rad<v<s.v+2.1+rad for s in SHOPS):
                return False
            if any(abs(x-lx)<rad+.95 and abs(v-lv)<rad+1.9 for lx,lv in LANTERNS):
                return False
            if any(distance_segment(x,v,a,b)<rad+.83 for p in PATHS for a,b in zip(p,p[1:])):
                return False
            for _,l,t,r,b,_ in YARDS:
                if l-rad-.4 < x < r+rad+.4 and t-rad-.4 < v < b+rad+.4:
                    return False
            if any(cv2.pointPolygonTest(np.float32(a["outline"]),(x,v),True)>-rad-.35 for a in self.terrain["ponds"].values()):
                return False
            for p in self.props:
                if p["role"] in ("ambience","decoration") and math.dist(source(x,v),(p["x"],p["depth"]))<(rad+1.1)*PPU:
                    return False
            return all(math.hypot(x-u,v-q)>rad+rr for u,q,rr in occupied)
        for i,old in enumerate(p for p in self.old["scene"]["props"] if p["role"] in ("tree","flowers","boulder")):
            role,key=old["role"],old["assetId"]
            rad={"tree":.83,"boulder":.45,"flowers":.19}[role]
            for attempt in range(520):
                cx,cv=centers[(i+attempt//10)%len(centers)]
                x,v=cx+rng.uniform(-3.0,3.0),cv+rng.uniform(-2.4,2.4)
                if available(x,v,rad):
                    break
            else:
                raise RuntimeError("No garden site for "+key)
            occupied.append((x,v,rad))
            p=deepcopy(old)
            dx,dy=source(x,v)
            foot=p["depth"]-p["y"]
            p.update(x=dx,y=dy-foot,depth=dy)
            self.props.append(p)
            self.material(key)
            if role!="flowers":
                self.circle(f"plant-{i}",x,v,.37 if role=="tree" else .40)
        # The reference has foliage visible beyond all four walls.
        for i in range(68):
            edge=36.7+rng.uniform(0,5)
            along=rng.uniform(-39,39)
            if abs(along)<4.5:
                continue
            x,v=((along,-edge),(edge,along),(along,edge),(-edge,along))[i%4]
            key=rng.choice(("tree-round","tree-tall","rocks","flowers-white","flowers-yellow"))
            w=rng.uniform(2.5,3.1) if key.startswith("tree") else rng.uniform(.65,1.10)
            self.put(key,x,v,w,"outside-garden")

    def collision(self):
        grid=deepcopy(self.old["collisionGrid"])
        n=grid["columns"]
        cell=EXTENT/n
        pos=(np.arange(n)+.5)*cell
        gx,gy=np.meshgrid(pos,pos)
        left,top=source(-WALL+.60,-WALL+.17)
        right,bottom=source(WALL-.60,WALL-.80)
        walk=(gx>left)&(gx<right)&(gy>top)&(gy<bottom)
        for b in self.blocks:
            if b["kind"]=="circle":
                x,y=b["center"]
                walk[np.hypot(gx-x,gy-y)<=b["radius"]+cell*.23]=False
            else:
                poly=np.float32(b["points"])
                sample=np.argwhere((gx>poly[:,0].min()-cell*.46)&(gx<poly[:,0].max()+cell*.46)&
                                   (gy>poly[:,1].min()-cell*.46)&(gy<poly[:,1].max()+cell*.46))
                for r,c in sample:
                    if cv2.pointPolygonTest(poly,(gx[r,c],gy[r,c]),True)>=-cell*.44:
                        walk[r,c]=False
        # Seal tiny isolated standable centres inside combinations of authored footings.
        radius=.54*PPU
        ry,rx=np.mgrid[-2:3,-2:3]
        kernel=np.hypot(np.maximum(abs(rx)-.5,0)*cell,np.maximum(abs(ry)-.5,0)*cell)<radius
        spawn=source(SPAWN["x"],-SPAWN["y"])
        removed=0
        for _ in range(8):
            legal=ndimage.binary_erosion(walk,kernel)
            labels,_=ndimage.label(legal)
            group=labels[int(spawn[1]/cell),int(spawn[0]/cell)]
            assert group>0
            stray=legal & (labels!=group)
            if not stray.any():
                break
            if stray.sum()>=45:
                rr,cc=np.where(stray)
                raise ValueError(f"Disconnected district ({len(rr)} positions), row {rr.min()}..{rr.max()}, column {cc.min()}..{cc.max()}")
            removed+=int(stray.sum())
            walk[stray]=False
        grid["passable"]=["".join("1" if k else "0" for k in row) for row in walk]
        return grid,removed

    def assemble(self):
        self.ramparts()
        self.courtyards()
        self.shopfronts()
        self.landmarks()
        self.plants()
        grid,removed=self.collision()
        data=deepcopy(self.old)
        assert data["width"]==data["height"]==WORLD
        data["heroSpawn"]=SPAWN
        data["collisionGrid"]=grid
        data["landscape"]=dict(treeCount=sum(p["role"]=="tree" for p in self.props),blockers=self.blocks,
                              geometry="Screen-aligned source pixels; all plant and building depths are feet",
                              friendlyServiceNpcsBlockMovement=False,editorRevision=REV,pondRevision=REV)
        scene=data["scene"]
        scene.update(props=self.props,assets=self.assets,floorChunks=self.terrain["floorChunks"],terrainSourceRevision=REV)
        scene["registrySha256"]=hashlib.sha256(json.dumps([self.props,scene["floorChunks"],self.assets],sort_keys=True).encode()).hexdigest()
        plan=dict(previousSource=self.old["approvedLayout"]["source"],previousSha256=self.old["approvedLayout"]["sha256"],
                  world=[WORLD,WORLD],sourceAxes=[[PPU,0],[0,PPU]],center=source(0,0),streetWidth=STREET*2,
                  squareSide=PLAZA*2,wallAxes=[-WALL,WALL],doors=self.doors,goals=self.goals,entities=self.entities,
                  courtyardFronts=[dict(id=i,gate=game(g,b)) for i,_,_,_,b,g in YARDS],sealedStandCells=removed)
        save(HERE/"layout.json",plan)
        data["revision"]=REV
        data["frontSquareRevision"]=REV
        data["approvedLayout"]=dict(source=(HERE/"layout.json").relative_to(HERE.parents[2]).as_posix(),
            sha256=sha(HERE/"layout.json"),entities=self.entities,positionsFrozen=True,
            replacesPreviouslyFrozenLayout=self.old["approvedLayout"]["source"])
        data["portalPlacementOverride"].update(revision=REV,roadCenterSource=source(0,0),originalApprovedLayoutKept=False)
        data["ponds"]={"revision":REV,**{name:dict(placement=[*source(a["x"]-a["width"]/2,a["v"]-a["height"]/2),
                          a["width"]*PPU,a["height"]*PPU],waterBlockerId=name) for name,a in self.terrain["ponds"].items()}}
        save(HERE/"installed-map.json",data)
        print(len(self.props),"placements;",len(self.blocks),"blockers;",len(self.goals),"destinations")


if __name__=="__main__":
    Town(load(OLD/"installed-map.json"),load(HERE/"terrain.json")).assemble()
