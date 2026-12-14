import hashlib,json,uuid,copy
import numpy as np
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps
ROOT=Path.cwd()
RES=ROOT/'assets/resources'
REV='mengzhong-courtyard-joins-20261205'
OUTPUT=RES/'maps'/REV
STAGE=ROOT/'art-source/maps'/REV
SOURCE=ROOT/'art-source/maps/mengzhong-unified-town-20261205/originals/yards.png'
M=ROOT/'assets/resources/data/maps/mengzhong.json'
ORIG=RES/'maps/mengzhong-foundations-20261205'
IMAGE=Image.open(SOURCE).convert('RGBA')
OUTPUT.mkdir(exist_ok=True);STAGE.mkdir(exist_ok=True)
D=json.loads((ORIG.parent/(ORIG.name+'.meta')).read_text())
D['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,REV))
def write(file,d):file.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
write(OUTPUT.parent/(REV+'.meta'),D)
data={'source':str(SOURCE.relative_to(ROOT)), 'art_source':'existing: original ImageGen yard master, reconstructed with original contiguous pixels', 'excludeAssetIds':[], 'excludePropRegions':[], 'assets':{}, 'props':[]}
AFF={'inn':(4222,3238,1.478,1.48),'residence':(3406,3216,1.616,1.58)}
def add(name, key, contour, depth, layer='objects', role='courtyard-building'):
    # Extract directly from the uncut native master. Only alpha and crop are authored.
    pts=[tuple(map(int,p.split(','))) for p in contour.split()]
    x=min(a for a,b in pts)-2;y=min(b for a,b in pts)-2
    w=max(a for a,b in pts)-x+2;h=max(b for a,b in pts)-y+2
    # Supersample the silhouette alpha only; RGB texels stay at original atlas resolution.
    alpha=Image.new('L',(w*3,h*3));ImageDraw.Draw(alpha).polygon([((a-x)*3,(b-y)*3) for a,b in pts],fill=255)
    cut=IMAGE.crop((x,y,x+w,y+h))
    edge=np.asarray(alpha.resize((w,h),Image.Resampling.LANCZOS)).astype(np.float32)
    rgb=np.asarray(cut).astype(np.float32); rr,gg,bb=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
    Y,X=np.mgrid[y:y+h,x:x+w]
    trim=(Y<255)|((X>1187)&(Y<300)) if key=='inn' else ((Y<260)&~((X<198)&(Y>192)))|((X>498)&(Y<282))
    excess=np.minimum(np.clip((gg-bb-33)/17,0,1),np.clip((25-(rr-gg))/12,0,1))
    edge *= 1-excess*trim*np.clip((183-rr)/26,0,1)
    if name.startswith('court-inn-grass-'):
        border=np.minimum.reduce((X-x,Y-y,x+w-1-X,y+h-1-Y))
        edge*=np.clip((border-2)/9,0,1)
    if name=='court-home-plate':
        # Feather only the two tiny outer grass margins around existing shrubs.
        lip=((X<267)|(X>405))&(Y>493)
        radius=np.minimum(np.sqrt(((X-189)/42)**2+((Y-487)/48)**2),np.sqrt(((X-465)/44)**2+((Y-487)/48)**2))
        edge *= np.where(lip,np.clip((1.06-radius)*7,0,1),1)
    cut.putalpha(Image.fromarray(np.uint8(np.clip(edge,0,255))))
    path=OUTPUT/(name+'.png');cut.save(path,optimize=True)
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,f'{REV}/{name}'))
    meta=json.loads((ORIG/'cottage-east.png.meta').read_text())
    meta['uuid']=uid
    for s in meta['subMetas'].values():
        s['uuid']=uid+'@'+s['id'];s['displayName']=name
    meta['subMetas']['6c48a']['userData']['imageUuidOrDatabaseUri']=uid
    frame=meta['subMetas']['f9941']['userData']
    frame.update(width=w,height=h,rawWidth=w,rawHeight=h,imageUuidOrDatabaseUri=uid+'@6c48a')
    frame['vertices']['rawPosition']=[-w/2,-h/2,0,w/2,-h/2,0,-w/2,h/2,0,w/2,h/2,0]
    frame['vertices']['uv']=[0,h,w,h,0,0,w,0]
    for k in ('minPos','maxPos'):
        if k in frame['vertices']:frame['vertices'][k]=[-w/2,-h/2,0] if k=='minPos' else [w/2,h/2,0]
    meta['userData']['redirect']=uid+'@6c48a'
    write(path.with_suffix('.png.meta'),meta)
    data['assets'][name]={'texture':f'maps/{REV}/{name}','width':w,'height':h,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
    xx,yy,sx,sy=AFF[key]
    prop=dict(assetId=name,x=round(xx+(x+w/2)*sx,4),y=round(yy+(y+h)*sy,4),width=round(w*sx,4),height=round(h*sy,4),depth=round(yy+depth*sy,4),scale=1,pivot=[.5,1],role=role,rotation=0,flipX=False,layer=layer)
    data['props'].append(prop)
# The inn wears its masonry at the original perimeter. Its front door and steps
# are left open; the final path stops at the pre-existing external dirt spur.
add('court-inn-plate','inn','681,255 698,255 691,241 693,216 695,190 711,188 738,175 749,156 771,153 782,177 811,190 825,186 827,206 849,220 853,196 851,181 887,175 908,153 914,115 928,113 945,125 1054,126 1073,112 1090,116 1092,143 1105,168 1132,179 1149,177 1157,196 1164,220 1155,227 1163,243 1187,253 1194,266 1188,280 1198,302 1197,503 913,504 906,513 905,525 825,525 825,512 816,505 679,505',503,'rear','yard-ground')
add('court-inn-roofs','inn','684,255 698,255 691,241 693,216 695,190 711,188 738,175 749,156 771,153 782,177 811,190 825,186 827,206 849,220 853,196 851,181 887,175 908,153 914,115 928,113 945,125 1054,126 1073,112 1090,116 1092,143 1105,168 1132,179 1149,177 1157,196 1164,220 1155,227 1163,243 1187,253 1194,266 1188,280 1195,305 1192,327 1179,333 1154,326 1091,326 1076,382 1014,394 898,390 855,373 829,379 809,399 802,393 802,362 789,361 781,388 765,390 756,382 756,354 768,346 771,322 689,320',383)
add('court-inn-tables-left','inn','826,401 835,400 838,395 850,394 854,399 891,398 902,403 908,444 901,451 895,451 891,426 844,426 841,449 830,449 827,424 821,425',446,'objects','courtyard-detail')
add('court-inn-tables-right','inn','973,402 984,398 1007,397 1011,391 1027,391 1034,401 1043,402 1047,424 1040,425 1039,450 1030,452 1029,429 992,429 991,449 981,453 977,447 976,426 969,427',447,'objects','courtyard-detail')
add('court-inn-barrels','inn','1066,353 1074,336 1081,331 1126,329 1137,335 1141,362 1148,335 1166,331 1180,335 1182,367 1179,394 1161,412 1154,445 1140,448 1138,427 1095,430 1094,447 1081,449 1079,424 1064,422 1060,388',441,'objects','courtyard-detail')
add('court-inn-rail-front-west','inn','679,482 684,482 684,451 697,451 698,460 748,460 751,454 763,454 766,475 813,477 817,504 680,504',501,'objects','yard-wall')
add('court-inn-rail-front-east','inn','912,480 932,480 930,454 942,451 949,459 987,459 989,452 1005,451 1008,460 1054,459 1058,453 1070,451 1076,460 1135,458 1135,450 1150,449 1155,458 1185,458 1185,450 1199,449 1199,503 911,503',501,'objects','yard-wall')
# The residence master includes the intact interior surfaces and contact
# shadows underneath the main hall, the wing, tea table and blossom tree.
add('court-home-plate','residence','50,259 63,259 64,267 97,267 105,250 115,227 141,208 168,204 169,170 178,153 203,147 220,132 218,111 236,111 255,122 430,121 446,111 462,112 465,138 486,152 510,170 522,199 517,216 498,227 496,282 563,281 568,260 582,257 584,282 585,420 590,434 591,482 591,499 507,499 494,519 471,529 450,527 425,509 421,499 400,499 396,504 380,505 370,503 367,509 367,522 318,523 318,500 291,500 286,495 244,495 230,515 209,527 186,529 162,527 141,511 138,496 40,496 39,439 46,427 45,415 40,410 36,392 29,378 38,363 48,349 50,325',500,'rear','yard-ground')
add('court-home-main','residence','168,204 169,170 178,153 203,147 220,132 218,111 236,111 255,122 430,121 446,111 462,112 465,138 486,152 510,170 522,199 517,216 498,227 495,272 467,274 464,296 473,315 457,328 405,325 388,329 299,333 275,323 264,328 251,309 213,305 192,297 188,222',331)
add('court-home-wing','residence','29,380 37,361 53,337 60,316 67,284 85,281 106,291 228,291 247,283 253,295 252,312 264,323 274,330 286,356 291,376 285,395 274,401 274,432 270,441 49,441 47,419 42,413 44,393',438)
add('court-home-tea','residence','403,380 411,371 425,367 445,367 455,371 468,377 469,391 475,391 485,397 483,405 480,410 479,420 472,422 467,412 461,409 456,401 454,414 447,421 443,418 444,400 426,401 420,420 408,420 410,410 409,396 401,390',414,'objects','courtyard-detail')
add('court-home-blossom','residence','442,320 453,317 460,305 477,301 486,289 502,285 509,276 524,280 533,289 546,291 550,307 560,315 561,329 570,340 570,357 549,358 543,362 534,360 527,375 522,392 524,409 515,413 508,410 503,400 501,382 495,369 481,361 467,363 459,356 447,355 444,346 435,343 435,335',406,'objects','tree')
add('court-home-wall-left','residence','40,438 46,423 59,423 65,436 286,436 296,441 316,440 318,461 315,483 310,500 40,496',495,'objects','yard-wall')
add('court-home-wall-right','residence','382,435 567,435 567,425 585,424 590,434 591,483 591,499 397,499 396,505 375,503 376,481',497,'objects','yard-wall')
add('court-home-gate','residence','280,428 279,421 290,411 301,409 305,396 316,392 327,397 355,397 367,390 378,397 382,409 393,413 402,423 403,432 397,437 397,495 395,503 373,505 367,499 368,446 318,446 318,497 312,503 290,503 285,497 289,453 290,438 283,436',502,'objects','yard-gate')
data['props'][-1]['editorId']='vip-yard'
data['excludeAssetIds']=['cottage-west','vip-wing','vip-arch','vip-side-west','vip-side-east','vip-front-west','vip-front-east','vip-tea-table','vip-potted-pine','courtyard-north-tree','courtyard-blossom','north-yard-greenery','courtyard-front-left-tree','courtyard-front-right-tree','cottage-east','workshop-wing','workshop-kilns','workshop-east-wall','workshop-west-wall','workshop-table-left','workshop-table-right','workshop-front-west','workshop-front-east']
data['excludePropRegions']=[dict(assetIds=['courtyard-stepping-stone','field-shrub'],rect=[3480,3590,4370,4015])]
# Restore small grass overlap that conceals the obsolete grey doorstep cutout
# from the original floor chunk. Atop the floor, below the continuous new plate.
original=IMAGE
m0=json.loads(M.read_text(encoding='utf-8-sig'))
c=next(c for c in m0['scene']['floorChunks'] if c['x']<5400<c['x']+c['width'] and c['y']<4000<c['y']+c['height'])
IMAGE=Image.open(RES/(c['texture']+'.png')).convert('RGBA')
sx=c['width']/IMAGE.width;sy=c['height']/IMAGE.height
def topsoil(suffix,fromx,tox,tow):
    x=round((fromx-c['x'])/sx); y=round((3960-c['y'])/sy);w=round(tow/sx);h=round(75/sy)
    AFF['grass']=(tox-x*sx,3960-y*sy,sx,sy)
    add('court-inn-grass-'+suffix,'grass',f'{x},{y} {x+w},{y} {x+w},{y+h} {x},{y+h}',y-20,'rear','yard-ground')
topsoil('west',5320,5381,78)
topsoil('east',5573,5546,52)
IMAGE=original
data['removeProps']=data['excludeAssetIds']
data['addProps']=data['props']
data['propPatches']={}
write(STAGE/'courtyard-patch.json',data)
# Render art placement A/B at actual coordinates. The map is not edited here.
m=json.loads(M.read_text(encoding='utf-8-sig'));scene=m['scene'];asets=scene['assets'];props=scene['props']
def excluded(p):
    return p['assetId'] in data['excludeAssetIds'] or any(p['assetId'] in q['assetIds'] and q['rect'][0]<=p['x']<=q['rect'][2] and q['rect'][1]<=p['y']<=q['rect'][3] for q in data['excludePropRegions'])
def render(rect,new):
    out=Image.new('RGBA',(rect[2]-rect[0],rect[3]-rect[1]), (94,108,49,255))
    def put(tex,x,y,w,h,flip=False):
        if x+w<rect[0] or x>rect[2] or y+h<rect[1] or y>rect[3]: return
        im=Image.open(RES/(tex+'.png')).convert('RGBA')
        if flip:im=ImageOps.mirror(im)
        im=im.resize((round(w),round(h)),Image.Resampling.LANCZOS)
        out.alpha_composite(im,(round(x-rect[0]),round(y-rect[1])))
    for c in scene['floorChunks']:put(c['texture'],c['x'],c['y'],c['width'],c['height'])
    for p in sorted((([p for p in props if not excluded(p)]+data['props']) if new else props),key=lambda p:(p['layer']!='rear',p['depth'])):
        a=data['assets'].get(p['assetId']) or asets.get(p['assetId'])
        if a:put(a['texture'],p['x']-p['width']*p['pivot'][0],p['y']-p['height']*p['pivot'][1],p['width'],p['height'],p.get('flipX',False))
    return out
render((5350,3970,5610,4060),True).save(STAGE/'inn-gate-detail.png')
for prefix,rect in [('inn',(5180,3360,6050,4070)),('residence',(3410,3340,4410,4100))]:
    canvas=Image.new('RGB',((rect[2]-rect[0])*2,rect[3]-rect[1]))
    canvas.paste(render(rect,False),(0,0));canvas.paste(render(rect,True),(rect[2]-rect[0],0))
    canvas.thumbnail((1500,760));canvas.save(STAGE/(prefix+'-comparison.jpg'),quality=93)
print(STAGE/'courtyard-patch.json',len(data['assets']),len(data['props']))






