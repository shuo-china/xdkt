"""Assemble the new original town atlas as native terrain and depth-sorted scenery."""

from pathlib import Path
import hashlib
import json
import math
import sys

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
OUT = PROJECT.parent / "outputs" / HERE.name
RES = PROJECT / "assets" / "resources"
REVISION = HERE.name
PREVIOUS = HERE.parent / "mengzhong-plaza-stone-edging-20261205"
TEXTURES = HERE / "textures"
RESOLUTION = 3
SIZE = 1254
CELL = 1024
SCALE = 3.12
CENTER = (627,616)

sys.path.insert(0,str(HERE.parent/"mengzhong-sandstone-replica-20261205"))
from assemble import matte_slice, point_mask, register  # noqa: E402
from registration import architecture  # noqa: E402
sys.path.insert(0,str(PREVIOUS))
from edging import paint_course, segments  # noqa: E402


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write(path,data):
    ending = path.with_suffix(path.suffix+".writing")
    ending.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    ending.replace(path)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rgb(path):
    with Image.open(path) as image:
        return np.asarray(image.convert("RGB"))


def as_texture(image,key):
    dest=TEXTURES/(key+".png")
    image.save(dest,compress_level=4)
    return {"texture":f"maps/{REVISION}/{key}", "width":image.width,"height":image.height,"sha256":sha(dest)}


def fixed_crop(image,shape,holes=(),margin=4,exclude=()):
    box,alpha=point_mask(image["low"],shape,holes,margin)
    l,t,r,b=box
    for contour in exclude:
        cv2.fillPoly(alpha,[np.int32(contour)-[l,t]],0)
    x,y,w,h=cv2.boundingRect(alpha)
    if w<3 or h<3:
        raise ValueError(f"Empty art cutout {box}")
    x0,y0=max(0,x-1),max(0,y-1)
    x1,y1=min(r-l,x+w+1),min(b-t,y+h+1)
    l,t,r,b=l+x0,t+y0,l+x1,t+y1
    alpha=alpha[y0:y1,x0:x1]
    fresh=image["high"][t*RESOLUTION:b*RESOLUTION,l*RESOLUTION:r*RESOLUTION]
    enlarged=cv2.resize(alpha,(fresh.shape[1],fresh.shape[0]),interpolation=cv2.INTER_LINEAR)
    result=Image.fromarray(fresh).convert("RGBA")
    result.putalpha(Image.fromarray(enlarged))
    rect=result.getbbox()
    return result.crop(rect)


def points(data):
    values=list(map(int,data.split()))
    return list(zip(values[::2],values[1::2]))


# Foreground mattes measured on the *new* art master. World placement remains on the
# original registered base boxes, so none of this artwork moves a collision or service.
ARCHITECTURE = {
    "weapon-storefront": "193 548 194 484 203 470 217 457 227 451 217 444 219 436 240 432 245 418 253 417 264 426 330 426 346 414 353 417 350 427 363 435 385 435 390 447 381 452 401 461 402 474 406 481 412 490 414 541 397 548 370 550 357 555 322 554 317 561 280 561 274 554 221 552 207 545",
    "gemshop-building": "836 527 844 492 855 481 866 481 868 475 858 474 864 462 878 452 876 445 884 435 901 431 908 417 915 415 929 426 976 426 994 414 1002 417 1001 432 1015 438 1032 439 1035 451 1028 455 1043 464 1049 475 1038 480 1056 493 1056 545 1039 553 975 552 961 558 911 558 906 551 868 549 852 543 841 543",
    "subject-smith-building": "183 786 187 741 180 731 191 722 211 705 221 698 222 674 228 668 246 669 252 681 266 665 266 651 275 647 284 654 353 654 367 646 372 656 384 667 400 667 402 675 393 680 414 697 414 705 407 712 427 720 432 731 433 776 409 786 391 782 387 773 349 772 345 782 334 790 330 798 286 798 286 790 254 792 215 793 200 786",
    "tailor-building": "825 779 828 724 839 713 835 706 844 696 855 684 862 675 879 674 886 662 885 650 893 645 908 655 964 653 978 647 986 652 989 668 1001 673 1020 673 1025 685 1018 689 1033 699 1035 706 1026 711 1036 719 1049 716 1059 730 1069 737 1069 754 1064 757 1068 788 1036 794 988 794 982 801 939 800 934 792 865 794 863 787 841 786",
    "north-gate": "544 135 548 105 551 82 559 59 574 56 564 51 569 45 579 37 583 28 585 18 594 15 601 23 648 23 659 15 666 17 670 34 688 39 694 48 691 64 708 65 717 132 691 140 689 145 560 146 559 138",
    "south-gate": "536 1173 547 1125 547 1112 564 1100 562 1090 572 1083 583 1078 591 1062 601 1059 609 1065 649 1065 661 1057 667 1065 668 1077 683 1085 695 1094 692 1100 706 1104 722 1179 692 1181 691 1191 560 1191 560 1180",
    "cottage-west": "267 223 271 211 279 201 279 190 293 186 298 174 300 165 307 166 318 174 410 173 422 166 429 169 427 181 438 189 451 191 448 202 454 213 460 221 453 227 449 261 430 267 397 270 387 278 341 282 337 274 286 276 279 264 280 227",
    "cottage-east": "787 275 793 260 788 248 806 242 831 232 842 228 832 218 841 203 847 200 858 198 868 188 873 177 881 175 887 181 943 180 958 174 965 184 965 194 979 198 986 200 983 214 991 221 998 230 986 237 993 241 1006 250 1015 265 1012 276 1006 291 1004 321 990 325 939 324 923 320 856 315 820 316 810 307 803 311 795 304",
    "vip-wing": "192 327 199 307 191 303 198 288 207 282 211 270 219 259 225 259 232 269 294 269 303 258 312 264 316 280 330 291 341 310 327 316 331 343 201 343 202 327",
    "subject-merchant-building": "739 934 744 905 751 894 748 885 758 881 766 864 777 857 778 843 788 834 798 841 884 839 896 831 905 835 905 851 919 860 932 870 928 883 940 880 988 879 1004 870 1016 871 1021 883 1030 891 1041 897 1042 913 1034 919 1039 946 1041 958 1012 957 1011 949 932 949 905 952 870 956 817 958 814 950 751 948",
    "south-residence": "745 1039 748 1015 741 1005 754 991 760 976 770 962 778 959 786 966 865 967 877 959 885 961 884 974 891 984 907 998 910 1009 899 1012 900 1048 884 1058 760 1059 749 1055",
    "workshop-wing": "761 259 768 245 764 234 775 225 779 215 791 203 799 194 805 201 813 212 828 219 830 231 824 240 834 251 829 260 828 279 771 280",
    "pond-main": "218 944 225 923 240 915 244 897 259 876 279 869 288 888 288 906 327 912 360 899 386 890 411 894 428 907 449 915 467 936 482 950 489 978 485 1000 473 1020 454 1032 426 1040 389 1036 354 1035 300 1036 263 1023 242 1010 227 989",
    "laundry-line": "935 1002 944 993 943 984 951 982 955 989 1015 989 1022 982 1029 985 1030 991 1041 996 1042 1005 1032 1008 1030 1052 1019 1054 1019 1014 1014 1014 1012 1032 972 1033 958 1026 955 1013 952 1054 942 1053 943 1010",
    "outdoor-anvil": "347 768 383 768 397 773 394 783 389 786 390 803 383 811 357 811 351 805 353 794 357 787 345 779",
    "tower-nw": "38 126 41 93 42 72 38 69 38 57 45 49 53 45 60 33 64 22 70 28 76 37 90 42 95 39 97 48 94 59 100 64 96 71 96 99 94 130 41 134",
    "tower-sw": "31 1179 36 1143 38 1118 35 1110 39 1100 45 1095 51 1088 61 1074 64 1057 70 1067 76 1079 89 1088 95 1084 99 1094 94 1102 98 1106 92 1118 92 1143 97 1178",
    "vip-side-west": "199 282 200 246 204 242 214 243 216 251 232 253 247 254 263 251 267 257 260 264 241 266 226 266 217 273 210 281",
}


def register_plates():
    low=rgb(HERE/"design.png")
    high=cv2.resize(low,(SIZE*RESOLUTION,SIZE*RESOLUTION),interpolation=cv2.INTER_CUBIC)
    plan=read(HERE/"references"/"crop-plan.json")
    report={}
    for label,crops in plan.items():
        art=rgb(HERE/"originals"/(label+".png"))
        report[label]=[]
        for i,box in enumerate(crops):
            l,t,r,b=box
            native=matte_slice(art,i)
            fit,score,affine=register(low[t:b,l:r],native,box)
            area=high[t*RESOLUTION:b*RESOLUTION,l*RESOLUTION:r*RESOLUTION]
            blur1=cv2.GaussianBlur(fit,(0,0),11).astype(np.float32)
            blur2=cv2.GaussianBlur(area,(0,0),11).astype(np.float32)
            compensated=np.clip(fit+np.clip(blur2-blur1,-22,22)*.35,0,255)
            yy,xx=np.mgrid[:fit.shape[0],:fit.shape[1]]
            edge=np.minimum.reduce((yy,xx,fit.shape[0]-1-yy,fit.shape[1]-1-xx))
            opacity=(np.clip(edge/18,0,1)*.93)[...,None]
            area[:]=np.rint(compensated*opacity+area*(1-opacity)).astype(np.uint8)
            report[label].append({"box":box,"sourceSize":native.shape[:2][::-1],"registration":score,"affine":affine})
    write(HERE/"plate-registration.json",report)
    return {"low":cv2.resize(high,(SIZE,SIZE),interpolation=cv2.INTER_AREA),"high":high}


def prop_sprites(new,stage):
    placements={p["assetId"]:p for p in stage["props"] if p["role"]!="npc"}
    assets=stage["assets"]
    legacy={p.key:p for p in architecture()}
    scatter=rgb(HERE/"originals"/"scatter.png")
    foliage=[]
    for i in range(4):
        crop=np.array_split(np.array_split(scatter,2,axis=0)[i//2],2,axis=1)[i%2]
        c=crop.astype(np.int16)
        key=(c[:,:,0]>=105)&(c[:,:,2]>=92)&(np.minimum(c[:,:,0],c[:,:,2])-c[:,:,1]>=38)
        background=cv2.morphologyEx(np.uint8(key),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
        alpha=(1-background)*255
        nr,labels,st,_=cv2.connectedComponentsWithStats(alpha)
        for k in range(1,nr):
            if st[k,cv2.CC_STAT_AREA] < 28: alpha[labels==k]=0
        rgba=Image.fromarray(crop).convert("RGBA")
        rgba.putalpha(Image.fromarray(alpha))
        foliage.append(rgba.crop(rgba.getbbox()))

    for key,p in placements.items():
        if key=="plaza-dragon-inlay":
            continue
        if key in ARCHITECTURE:
            cutouts=()
            if key=="subject-smith-building":
                cutouts=(points("344 770 350 765 385 764 395 768 397 775 392 782 388 784 388 798 394 805 392 812 352 814 349 805 352 795 353 788 349 782"),)
            item=fixed_crop(new,points(ARCHITECTURE[key]),margin=5,exclude=cutouts)
        elif key in ("tower-ne","tower-se"):
            pattern="tower-nw" if key.endswith("ne") else "tower-sw"
            item=fixed_crop(new,points(ARCHITECTURE[pattern]),margin=4).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        elif p["role"]=="tree" and key!="courtyard-blossom":
            index=1 if p["width"]/SCALE<43 else 0
            item=foliage[index]
            if len(key)%2: item=item.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        elif p["role"]=="city-wall":
            w,h=round(p["width"]*RESOLUTION/SCALE),round(p["height"]*RESOLUTION/SCALE)
            x=round((p["x"]-stage["sourceWidth"]/2)/SCALE+CENTER[0]-w/RESOLUTION/2)
            y=round((p["y"]-stage["sourceHeight"]/2)/SCALE+CENTER[1]-h/RESOLUTION)
            left,top=x*RESOLUTION,y*RESOLUTION
            panel=new["high"][top:top+h,left:left+w].copy()
            # Matte only off-wall green. Keep stone of the actual north/south and east/west walls.
            hsv=cv2.cvtColor(panel,cv2.COLOR_RGB2HSV)
            alpha=np.uint8(~((hsv[:,:,0]>26)&(hsv[:,:,1]>58)))*255
            alpha=cv2.morphologyEx(alpha,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
            item=Image.fromarray(panel).convert("RGBA")
            item.putalpha(Image.fromarray(alpha))
        else:
            former=legacy[key]
            item=fixed_crop(new,former.points,former.holes,margin=4)
        role=p["role"]
        # Retain all original texture footprints and anchor depth even when the newly
        # painted sprite came from a different source crop or source resolution.
        width=round(p["width"]*RESOLUTION/SCALE)
        height=round(p["height"]*RESOLUTION/SCALE)
        item=item.resize((width,height),Image.Resampling.LANCZOS)
        assets[key]=as_texture(item,key)
    for i,label in ((0,"field-tree"),(1,"field-shrub"),(2,"field-rock"),(3,"field-tuft")):
        assets[label]=as_texture(foliage[i],label)
    stepping=fixed_crop(new,points("355 286 361 280 374 279 383 282 385 288 379 292 365 292 357 291"),margin=2)
    assets["courtyard-stepping-stone"]=as_texture(stepping,"courtyard-stepping-stone")
    return foliage


def silhouette_scatter(stage):
    # Flat ground detail is a separate sprite family and does not alter obstacles.
    dirt_marks=[(146,193),(164,416),(132,718),(142,818),(214,866),(190,1018),(513,873),(486,922),
        (532,822),(745,213),(1068,268),(1046,310),(1093,455),(1109,727),(734,866),(1113,909),(1008,1059),
        (291,52),(836,37),(862,1180),(1102,1208),(154,1198),(386,1198)]
    rock_marks=[(123,164),(143,218),(205,1232),(46,404),(44,1006),(479,112),(1077,265),
        (1135,354),(1117,700),(1141,877),(755,1001),(278,1185),(900,70),(365,22)]
    shrubs=[(140,894),(153,360),(442,341),(1122,435),(1110,806),(485,1045),(244,893),(1095,96),(883,1215)]
    perimeter=[(143,42),(483,47),(764,50),(963,48),(1090,39),
               (24,202),(23,332),(26,851),(1224,222),(1235,422),(1232,836),
               (166,1243),(473,1248),(781,1238),(1022,1236),(1190,1242)]
    paving=[(363,351),(361,340),(361,328),(367,316),(371,305),(372,294),(367,282),
            (909,1046),(914,1036),(921,1025),(927,1015),(935,1003),(947,988),(958,975),(970,962)]
    center=stage["sourceWidth"]/2
    for name,marks,width,height in (("field-tuft",dirt_marks,18,7),("field-rock",rock_marks,22,13),
                                   ("field-shrub",shrubs,19,13),("courtyard-stepping-stone",paving,18,8),
                                   ("field-tree",perimeter,51,48)):
        for i,(rx,ry) in enumerate(marks):
            m=(.80,1,.87,1.09)[i%4]
            x=round(center+(rx-627)*SCALE,5)
            y=round(center+(ry-616)*SCALE,5)
            stage["props"].append({"assetId":name,"x":x,"y":y,"width":round(width*SCALE*m,5),
                "height":round(height*SCALE*m,5),"scale":SCALE/RESOLUTION,"pivot":[.5,1],
                "depth":y,"role":"ground-detail","rotation":0,"flipX":i%3==1,"layer":"rear"})


def materials():
    kit=rgb(HERE/"originals"/"terrain.png")
    mid=kit.shape[0]//2
    grass=cv2.resize(kit[7:mid-8,7:mid-8],(512,512),interpolation=cv2.INTER_AREA)
    grass=np.concatenate((grass,grass[:,::-1]),axis=1)
    grass=np.concatenate((grass,grass[::-1]),axis=0)
    slate=cv2.resize(kit[:mid,mid:],(334,312),interpolation=cv2.INTER_AREA)
    clay=cv2.resize(kit[mid+4:-4,7:mid-7],(386,386),interpolation=cv2.INTER_AREA)
    clay=np.concatenate((clay,clay[:,::-1]),axis=1)
    clay=np.concatenate((clay,clay[::-1]),axis=0)
    pale=kit[mid+1:mid+76,mid+1:kit.shape[1]-2].copy()
    # The narrow ring and plaza edging come from the same stone family.
    strip=cv2.resize(pale,(360,76),interpolation=cv2.INTER_AREA)
    turned=cv2.resize(pale,(160,76),interpolation=cv2.INTER_AREA)
    return grass,slate,clay,([strip,strip[:,::-1]],[turned,turned[:,::-1]])


def pavement():
    grass=np.zeros((SIZE,SIZE),np.uint8)
    shop=grass.copy()
    main=grass.copy()
    for x,y,r,b in ((80,578,1172,652),(596,126,657,1254),(596,0,656,130),(452,441,801,804),
                    (767,270,1009,357)):
        cv2.rectangle(main,(x,y),(r,b),255,-1)
    # Quiet, wider earth forecourts meet the inset stone course; thresholds use stone.
    for l,t,r,b in ((181,421,464,579),(790,421,1067,579),(181,651,464,818),(790,651,1067,818)):
        for a,c in (((l+10,t),(r-10,b)),((l,t+10),(r,b-10))):
            cv2.rectangle(shop,a,c,255,-1)
        for x,y in ((l+10,t+10),(r-10,t+10),(l+10,b-10),(r-10,b-10)):
            cv2.circle(shop,(x,y),10,255,-1)
    loop=[]
    for x,y,a in ((1110,170,-90),(1110,1045,0),(140,1045,90),(140,172,180)):
        for rad in np.linspace(math.radians(a),math.radians(a+90),8):
            loop.append((round(x+32*math.cos(rad)),round(y+32*math.sin(rad))))
    cv2.polylines(shop,[np.int32(loop)],True,215,10,cv2.LINE_AA)
    for a,b,thick in (((361,362),(361,428),17),((852,350),(852,430),19),((829,1050),(829,1075),25),
                      ((557,141),(596,159),13),((657,159),(692,141),13),
                      ((553,1075),(596,1059),13),((657,1059),(697,1075),13)):
        cv2.line(shop,a,b,255,thick,cv2.LINE_AA)
    for route in ([(361,363),(361,333),(370,308),(370,277)],[(904,1050),(923,1021),(949,985),(976,950)]):
        cv2.polylines(shop,[np.int32(route)],False,155,18,cv2.LINE_AA)
    for x,y,r,b in ((463,404,590,438),(663,404,792,438),(463,807,590,837),(663,807,791,837)):
        cv2.rectangle(shop,(x,y),(r,b),0,-1)
    for footprint in (
        [(207,517),(370,517),(380,539),(367,547),(323,549),(282,552),(209,544)],
        [(867,515),(1026,515),(1032,536),(1023,547),(954,548),(915,552),(866,542)],
        [(203,757),(398,758),(407,776),(395,786),(343,785),(329,792),(292,790),(212,782)],
        [(855,756),(1044,758),(1056,778),(1045,785),(989,785),(977,792),(925,792),(866,785)],
        [(824,350),(875,350),(875,367),(824,368)],
        [(804,934),(874,934),(875,953),(804,952)],
        [(805,1037),(853,1037),(854,1055),(804,1056)],
    ):
        cv2.fillPoly(main,[np.int32(footprint)],255)
    return (cv2.GaussianBlur(main,(5,5),.8),cv2.GaussianBlur(shop,(9,9),1.45))


FOOTINGS=[(293,533,162),(947,532,172),(299,770,194),(951,771,193),
          (363,265,166),(267,335,120),(912,292,155),(886,350,223),
          (889,935,249),(826,1037,133),(627,125,127),(627,1174,145)]


def shadow(x,y):
    opacity=np.zeros(np.broadcast_shapes(x.shape,y.shape),np.float32)
    for cx,cy,w in FOOTINGS:
        if x.min()>cx+w/2+22 or x.max()<cx-w/2-22 or y.min()>cy+30 or y.max()<cy-15:
            continue
        dx=np.maximum(abs(x-cx-4)-w*.41,0)
        dy=y-cy-4
        foot=np.exp(-(dx/9)**2-(dy/6.4)**2)*.17
        ambient=np.exp(-(dx/15)**2-(dy/12)**2)*.095
        opacity=np.maximum(opacity,foot+ambient)
    return opacity


def surface(stage):
    grass,stone,earth,edge=materials()
    np_x,np_y=np.meshgrid(np.arange(CELL),np.arange(CELL))
    data=pavement()
    roads=segments()
    extent=stage["sourceWidth"]
    shared="floor-meadow"
    as_texture(Image.fromarray(grass),shared)
    touched=set()
    for tile in stage["floorChunks"]:
        col=round(tile["x"]/tile["width"])
        row=round(tile["y"]/tile["height"])
        # The active painting lies inside columns and rows 2 through 5. Repeat the
        # same turf beyond its small exterior margins rather than copying an image plate.
        name=shared
        if 2<=col<=5 and 2<=row<=5:
            name=f"floor-{col}-{row}"
            X=np_x+col*CELL
            Y=np_y+row*CELL
            x=(X[0]*extent/8192-extent/2)/SCALE+627
            y=(Y[:,0]*extent/8192-extent/2)/SCALE+616
            mx,my=[a.astype(np.float32) for a in np.meshgrid(x,y)]
            main,apron=(cv2.remap(p,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)/255 for p in data)
            lawn=grass[Y%grass.shape[0],X%grass.shape[1]].astype(np.float32)
            # Low frequency variations anchor the larger areas while leaving individual blades quiet.
            shade=.025*np.cos(mx*.014+my*.003)+.023*np.sin(mx*.019-my*.011)
            lawn*=1+shade[...,None]
            packed=earth[Y%earth.shape[0],X%earth.shape[1]].astype(np.float32)
            paved=stone[Y%stone.shape[0],X%stone.shape[1]].astype(np.float32)
            color=lawn*(1-apron[...,None])+packed*apron[...,None]
            color=color*(1-main[...,None])+paved*main[...,None]
            band,alpha=paint_course(x,y,roads,edge)
            color=color*(1-alpha[...,None]*.72)+band*(alpha[...,None]*.72)
            color*=1-shadow(x[None,:],y[:,None])[...,None]
            as_texture(Image.fromarray(np.uint8(np.clip(color,0,255))),name)
        tile.update(texture=f"maps/{REVISION}/{name}",sha256=sha(TEXTURES/(name+".png")))
        touched.add(name)
    return touched


def assemble():
    cv2.setNumThreads(3)
    data=read(HERE/"baseline-map.json")
    stage=data["scene"]
    color=register_plates()
    terrain=surface(stage)
    prop_sprites(color,stage)
    silhouette_scatter(stage)
    stage.update(terrainSourceRevision=REVISION,sourceMapId=REVISION)
    stage["registrySha256"]=hashlib.sha256(json.dumps([stage["props"],stage["floorChunks"],stage["assets"]],
                                                      sort_keys=True).encode()).hexdigest()
    data.update(revision=REVISION,groundArtRevision=REVISION,subjectArtRevision=REVISION)
    write(HERE/"installed-map.json",data)
    print(len(terrain),"terrain pages,",len(stage["assets"]),"scene assets; full map and collision retained.")


if __name__=="__main__":
    assemble()
