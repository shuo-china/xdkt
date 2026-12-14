import json,copy,hashlib,uuid
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
import cv2
ROOT=Path.cwd()
RES=ROOT/'assets/resources'
OLD=RES/'maps/mengzhong-building-mattes-20261205'
REV='mengzhong-building-mattes-r2-20261205'
OUT=RES/'maps'/REV
AUD=ROOT/'art-source/maps'/REV
OUT.mkdir(exist_ok=True);AUD.mkdir(exist_ok=True)
M=json.loads((RES/'data/maps/mengzhong.json').read_text(encoding='utf-8-sig'))['scene']
def write(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def name_uuid(name):return str(uuid.uuid5(uuid.NAMESPACE_URL,f'{REV}/{name}'))
def poly(w,h,txt):
 im=Image.new('L',(w*4,h*4))
 ImageDraw.Draw(im).polygon([tuple(int(a)*4 for a in p.split(',')) for p in txt.split()],fill=255)
 return np.array(im.resize((w,h),Image.Resampling.LANCZOS),dtype=np.float32)/255.
P={
'weapon-storefront':{
 'tan':[
 '24,208 34,204 43,200 51,195 56,190 59,190 61,211 59,235 58,251 59,275 58,292 57,314 53,323 48,319 42,316 30,316 24,315 24,301 22,294 22,283 22,264 23,245 22,234 23,217',
 '492,154 504,150 524,158 524,225 509,217 501,202 501,194 497,186 496,176',
 '382,23 400,47 418,51 429,57 422,66 420,65 408,59 398,53 385,43 376,37',
 ],
 'clear':[
 '506,231 520,228 525,238 525,352 515,353 509,344 509,326 510,308 509,293 507,281 506,264 505,248',
 '0,140 23,139 25,160 20,164 5,174 0,174',
 '24,257 32,256 33,277 24,278',
 '40,256 47,255 48,277 40,276',
 '53,256 55,256 55,275 52,276',
 '25,295 34,294 37,297 45,297 47,294 50,294 50,307 43,313 29,312 25,308',
 ]},
'subject-smith-building':{
 'tan':[
 '9,224 22,225 22,232 18,239 19,250 16,259 14,269 16,284 12,292 4,291 2,273 0,223',
 '578,219 597,220 599,243 599,264 594,268 590,267 589,253 586,244 580,238 576,234',
 ],
 'clear':[
 '529,229 548,228 569,228 570,232 571,250 565,252 549,252 538,250 529,250',
 '0,228 14,228 15,239 15,250 14,263 13,272 10,277 0,278',
 '557,219 560,214 561,212 566,213 568,218 569,221 556,223',
 '605,219 620,220 621,330 607,329 603,320 604,297 604,277 603,257 602,237',
 ]},
'gemshop-building':{
 'tan':[
 '0,171 77,161 82,164 82,195 83,231 85,258 82,269 77,269 71,264 63,260 48,256 31,261 24,269 14,268 0,255',
 '0,254 16,254 20,264 19,279 20,294 24,305 33,315 42,319 37,326 0,326',
 ],
 'clear':[
 '77,266 82,264 83,275 80,285 79,295 78,307 76,317 71,322 68,321 72,310 75,300 76,285',
 ]},
'tailor-building':{
 'tan':[
 '23,161 28,154 33,148 39,145 46,140 52,138 60,139 65,145 73,150 78,151 87,145 100,144 108,148 103,152 95,156 86,159 70,162 58,166 48,169 39,170 26,171 16,169',
 ],
 'clear':[]}
}
D=json.loads((OLD.parent/(OLD.name+'.meta')).read_text(encoding='utf-8-sig')); D['uuid']=name_uuid('folder');write(OUT.parent/(REV+'.meta'),D)
A={}; Q={}; IM={}
for k,z in P.items():
 src=OLD/(k+'.png')
 im=Image.open(src).convert('RGBA')
 raw=np.array(im);h,w=raw.shape[:2]
 alpha=raw[:,:,3]
 rr,gg,bb=np.moveaxis(raw[:,:,:3].astype(np.float32),-1,0)
 t=np.zeros((h,w),np.float32)
 for shape in z['tan']:t=np.maximum(t,poly(w,h,shape))
 c=np.zeros_like(t)
 for shape in z['clear']:c=np.maximum(c,poly(w,h,shape))
 # Colour-separate backdrop paint from timber, iron, and cloth. The zone
 # paths physically limit the selection to open bays, not actual panels.
 th={'weapon-storefront':(145,24,22,13),'subject-smith-building':(135,24,19,14),'gemshop-building':(126,16,17,13),'tailor-building':(144,23,18,13)}[k]
 tan=np.clip((rr-th[0])/th[2],0,1)*np.clip((rr-gg-th[1])/th[3],0,1)
 if k in ('weapon-storefront','tailor-building'):
    # Preserve bright red canvas and saturated timber in the open shapes.
    tan*=np.clip((64-(rr-gg))/14,0,1)
 if k=='weapon-storefront':
    yy,xx=np.mgrid[:h,:w]
    # Rigid horizontal rail and spear-shaft pixels are excluded from colour removal.
    supports=((xx>22)&(xx<62)&(((yy>=248)&(yy<=256))|((yy>=281)&(yy<=286))))
    tan[supports]*=.10
 aa=np.uint8(np.clip(alpha*(1-np.maximum(c,t*tan)),0,255))
 opt=raw.copy();opt[:,:,3]=aa;dst=OUT/(k+'.png')
 rel=(f'maps/{REV}/{k}')
 Image.fromarray(opt).save(dst,optimize=True)
 meta=json.loads(src.with_suffix('.png.meta').read_text(encoding='utf-8-sig'))
 meta=json.loads(json.dumps(meta).replace(meta['uuid'],name_uuid(k)))
 write(dst.with_suffix('.png.meta'),meta)
 A[k]={**M['assets'][k],'texture':rel,'sha256':hashlib.sha256(dst.read_bytes()).hexdigest()}
 Q[k]={'original':str(src.relative_to(ROOT)),'reduced':int((aa<alpha).sum()),'fullyRemoved':int(((aa==0)&(alpha>128)).sum()),'rect':list(im.size)}
 IM[k]=[im,Image.fromarray(opt)]
write(AUD/'manifest.json',{'assets':A,'report':Q,'art_source':'existing production sprite texture; semantic alpha extraction only, RGB and dimensions unchanged'})
panels=[('weapon-storefront',(0,125,123,335)),('weapon-storefront',(363,0,525,353)),('subject-smith-building',(0,211,82,353)),('subject-smith-building',(520,198,621,327)),('gemshop-building',(0,155,110,327)),('tailor-building',(0,110,145,220))]
board=Image.new('RGB',(1344,748),'#5c5264');D=ImageDraw.Draw(board)
for i,(k,r) in enumerate(panels):
 x=i%3*448;y=i//3*374
 for j,tag in enumerate(('before','after')):
    q=IM[k][j].crop(r);q=q.resize((int(q.width*1.2),int(q.height*1.2)),Image.Resampling.NEAREST);q.thumbnail((213,347))
    board.paste(q,(x+10+224*j,y+22),q)
    D.text((x+10+224*j,y+7),k+' '+tag,fill='white')
board.save(AUD/'targeted-holes-before-after.png')
print(Q)


