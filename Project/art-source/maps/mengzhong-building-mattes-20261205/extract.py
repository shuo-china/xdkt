import copy, hashlib, json, uuid
from pathlib import Path
import numpy as np
import cv2
from PIL import Image, ImageDraw
ROOT=Path.cwd()
RES=ROOT/'assets/resources'
SLUG='mengzhong-building-mattes-20261205'
OUT=RES/'maps'/SLUG
STAGE=ROOT/'art-source/maps'/SLUG
OUT.mkdir(exist_ok=True);STAGE.mkdir(exist_ok=True)
M=json.loads((RES/'data/maps/mengzhong.json').read_text(encoding='utf-8-sig'))['scene']
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def points(s):return [tuple(map(int,p.split(','))) for p in s.split()]
# Local reject contours describe pixels belonging to backdrop or disconnected cutout crumbs,
# never architectural geometry. Source RGB and world placement are left unchanged.
reject={
'south-residence': [
'0,141 41,141 41,202 39,212 34,218 33,247 51,256 64,261 0,261',
'377,139 414,132 414,219 392,218 386,211 385,204 385,167',
'0,251 31,246 61,251 171,251 171,261 0,261',
'354,257 393,249 414,250 414,261 354,261'],
'subject-merchant-building':[
'0,162 44,165 53,168 45,177 43,189 34,197 27,207 19,222 15,242 15,260 0,258',
'743,86 846,89 846,156 826,154 808,153 804,149 788,142 776,134 760,124 751,113',
'828,151 846,146 846,216 834,207 829,197 824,180 837,170',
'823,223 846,222 846,322 834,321 830,315 827,300 827,272'],
'weapon-storefront':[
'364,0 525,0 525,197 502,194 492,184 493,169 489,157 476,151 470,142 461,136 454,121 451,102 449,85 445,71 445,60 428,62 412,58 398,51 386,43 379,33 365,26',
'496,154 525,153 525,225 508,214 501,201 501,192 493,184',
'0,138 38,137 30,150 23,157 17,165 11,176 5,189 0,190'],
'gemshop-building':[
'0,151 82,155 73,165 57,178 44,185 27,196 14,210 0,230',
'0,176 49,179 43,184 34,184 24,195 20,207 21,217 13,217 9,229 8,245 0,247',
'517,146 537,138 537,228 523,222 519,214 509,207 503,195 498,188 489,178 476,168 499,165 513,158',
'0,252 11,263 17,278 16,291 21,304 25,316 16,320 0,320'],
'tailor-building':[
'0,108 39,112 40,127 37,137 25,149 17,159 8,165 0,165',
'487,139 609,139 609,222 591,219 580,209 569,203 559,196 551,187 542,174 533,176 526,185 518,189 511,191 506,184 502,176 493,175 489,166 490,160',
'0,321 23,322 39,331 71,331 98,345 108,353 0,353'],
'subject-smith-building':[
'560,143 621,136 621,206 606,198 595,190 584,181 568,175 558,161'],
'tower-nw':[], 'tower-ne':[], 'tower-sw':[], 'tower-se':[],
'north-gate':[], 'south-gate':[],
'court-home-plate':[], 'court-inn-plate':[], 'court-home-main':[], 'court-home-wing':[],
'court-home-gate':[], 'court-inn-roofs':[]
}
def matte(name,img):
    pix=np.array(img); a=pix[:,:,3].astype(np.float32)
    h,w=a.shape
    removal=Image.new('L',(w*4,h*4))
    for poly in reject[name]:
        ImageDraw.Draw(removal).polygon([(x*4,y*4) for x,y in points(poly)],fill=255)
    a*=1.-np.array(removal.resize((w,h),Image.Resampling.LANCZOS),dtype=np.float32)/255
    if name.startswith('tower-') or name in ('north-gate','south-gate','court-home-main','court-inn-roofs','court-inn-plate','court-home-plate','subject-merchant-building','south-residence'):
        yy,xx=np.mgrid[:h,:w]; rgb=pix[:,:,:3].astype(np.float32)
        r,g,b=np.moveaxis(rgb,-1,0)
        # Restrict chroma-based grass matte to the upper/outer spill zones only,
        # never windows, roofs, foreground shrubs, door faces or wall masonry.
        trim=(yy<h*.43) if name.startswith('tower-') else (yy<h*.32)
        if name in ('south-residence','subject-merchant-building'):
            trim=(((xx<w*.10)|(xx>w*.94))&(yy<h*.43))| (yy<h*.12)
        if name=='court-home-plate':trim=(yy<h*.32)&(xx>w*.24)&(xx<w*.88)
        if name=='court-home-main':trim=(yy<h*.39)
        if name in ('court-inn-roofs','court-inn-plate'):trim=(yy<h*.33)
        green=np.minimum(np.clip((g-b-29)/21,0,1),np.clip((23-(r-g))/13,0,1))*np.clip((177-r)/28,0,1)
        a*=1-green*trim
    if name in ('gemshop-building','subject-merchant-building','weapon-storefront','south-residence'):
        yy,xx=np.mgrid[:h,:w]; rgb=pix[:,:,:3].astype(np.float32); r,g,b=np.moveaxis(rgb,-1,0)
        if name=='gemshop-building':
            trim=(xx<82)&(yy>164)&(yy<272)
            strength=np.clip((r-g-19)/15,0,1)*np.clip((r-159)/21,0,1)*np.clip((273-yy)/13,0,1)
        elif name=='subject-merchant-building':
            trim=((xx<65)&(yy>166)&(yy<258))|((xx>812)&(yy>142)&(yy<318))
            strength=np.clip((r-104)/18,0,1)*np.clip((g-b-33)/18,0,1)*np.clip((20-(r-g))/9,0,1)
            strength*=np.where(xx<65,np.clip((265-yy)/11,0,1),1.)
        elif name=='weapon-storefront':
            trim=((xx>365)&(yy<62))|((xx>439)&(yy>=61)&(yy<150))|((xx<40)&(yy>129)&(yy<168))
            strength=np.clip((r-134)/30,0,1)*np.clip((r-g-10)/16,0,1)*np.clip((124-b)/33,0,1)
        else:
            trim=(xx<81)&(yy<76)
            strength=np.clip((g-b-23)/23,0,1)*np.clip((23-(r-g))/12,0,1)
        a*=1-strength*trim
    if name=='subject-merchant-building':
        # Narrow the dragged grass skirts between the planted pots and stone foundation.
        yy,xx=np.mgrid[:h,:w]; rgb=pix[:,:,:3].astype(np.float32); r,g,b=np.moveaxis(rgb,-1,0)
        low=(yy>310)&(xx>45)&(xx<805)&~((xx>150)&(xx<207))&~((xx>389)&(xx<438))
        green=np.minimum(np.clip((g-b-21)/16,0,1),np.clip((24-(r-g))/14,0,1))*np.clip((184-r)/38,0,1)
        a*=1-green*low
    a=np.uint8(np.clip(a,0,255))
    count,lab,stats,ct=cv2.connectedComponentsWithStats(np.uint8(a>20),connectivity=8)
    maxid=np.argmax(stats[1:,cv2.CC_STAT_AREA])+1
    # Small independent chips originate outside the authored silhouette; retain legitimate big disconnected details.
    dust=np.flatnonzero((stats[:,cv2.CC_STAT_AREA]<=max(12, int(w*h*.00019)))&(np.arange(count)!=0)&(np.arange(count)!=maxid))
    if len(dust):
        mask=np.uint8(np.isin(lab,dust));mask=cv2.dilate(mask,np.ones((3,3),np.uint8));a[mask!=0]=0
    return Image.fromarray(np.dstack([pix[:,:,:3],a]))
folder=RES/'maps/mengzhong-courtyard-joins-20261205.meta'
meta=json.loads(folder.read_text(encoding='utf-8-sig'))
meta['uuid']=str(uuid.uuid5(uuid.NAMESPACE_URL,SLUG))
write(OUT.parent/(SLUG+'.meta'),meta)
manifest={'assets':{},'report':{},'art_source':'existing scene sprites; crop and alpha cleanup only'}
comparisons={}
for name in reject:
    old=M['assets'][name]; src=RES/(old['texture']+'.png')
    orig=Image.open(src).convert('RGBA'); out=matte(name,orig)
    a=np.array(orig)[:,:,3]; b=np.array(out)[:,:,3]; diff=(a!=b)
    manifest['report'][name]={'pixelsReduced':int(diff.sum()),'nativeSize':list(orig.size),'oldPath':old['texture']}
    comparisons[name]=(orig,out)
    if not diff.any():continue
    dst=OUT/(name+'.png');out.save(dst,optimize=True)
    om=json.loads(src.with_suffix('.png.meta').read_text(encoding='utf-8-sig'))
    uid=str(uuid.uuid5(uuid.NAMESPACE_URL,f'{SLUG}/{name}'))
    o=om['uuid']
    om=json.loads(json.dumps(om).replace(o,uid))
    write(dst.with_suffix('.png.meta'),om)
    meta={**old,'texture':f'maps/{SLUG}/{name}','sha256':hashlib.sha256(dst.read_bytes()).hexdigest()}
    manifest['assets'][name]=meta
write(STAGE/'manifest.json',manifest)
write(STAGE/'measurements.json',manifest['report'])
def sheet(keys,file,cap):
    w=cap*2;ob=[]
    for k in keys:
        row=[]
        for im in comparisons[k]:
            if im.width>cap-16:
                p=im.copy();p.thumbnail((cap-16,999));im=p
            row.append(im)
        ob.append((k,row,max(p.height for p in row)+31))
    canvas=Image.new('RGB',(w,sum(o[2] for o in ob)),(82,73,89));D=ImageDraw.Draw(canvas);Y=0
    for k,cols,rh in ob:
        D.text((10,Y+8),k+' / before',fill='white');D.text((cap+10,Y+8),k+' / after',fill='white')
        for x,I in enumerate(cols):canvas.paste(I,(x*cap+(cap-I.width)//2,Y+25),I)
        Y+=rh
    canvas.save(STAGE/file)
sheet(['subject-merchant-building','south-residence','weapon-storefront','gemshop-building','tailor-building','subject-smith-building'],'shop-edge-comparisons.png',680)
sheet([k for k in reject if k not in ['subject-merchant-building','south-residence','weapon-storefront','gemshop-building','tailor-building','subject-smith-building']],'wall-court-edge-comparisons.png',530)
print(STAGE/'manifest.json',len(manifest['assets']))


