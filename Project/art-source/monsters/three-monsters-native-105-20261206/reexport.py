"""Re-export the three approved game sprites at 105%, with no runtime scale changes."""
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import re
import sys

from PIL import Image, ImageDraw

REV=Path(__file__).resolve().parent
ROOT=REV.parents[2]
ACTIVE=REV.parent/'frame-animation-active.json'
MASTERS=REV.parent/'frame-runtime-masters'
PIXELS=ROOT/'assets/resources/data/monster-pixels.json'
MANIFEST=ROOT/'resource-manifest.json'
FACTOR=1.05
IDS=('whiteBoar','redBoar','womaGuard')
rx=re.compile(r'^(\w+)\n  rotate: false\n  xy: (\d+),\s*(\d+)\n  size: (\d+),\s*(\d+)\n  orig: (\d+),\s*(\d+)\n  offset: (\d+),\s*(\d+)\n  index: -1$',re.M)

def read(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def digest(raw): return sha256(raw).hexdigest()
def fmt(data, old=b''):
    result=(json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode()
    if b'\r\n' in old: result=result.replace(b'\n',b'\r\n')
    return (b'\xef\xbb\xbf' if old.startswith(b'\xef\xbb\xbf') else b'')+result
def replace(p,raw):
    t=p.with_suffix(p.suffix+'.native105-tmp')
    t.write_bytes(raw)
    os.replace(t,p)
def relative(p): return p.relative_to(ROOT).as_posix()
def keep(p,raw):
    dg=digest(raw)
    master=MASTERS/dg/p.name
    master.parent.mkdir(parents=True,exist_ok=True)
    if master.exists(): assert master.read_bytes()==raw
    else: replace(master,raw)
    return dg,relative(master)

def measure(img, geo):
    l,t,r,b=img.getchannel('A').point(lambda v:255 if v>=128 else 0).getbbox()
    x,y,w,h=geo
    return (x+(l/img.width-.5)*w,y+(.5-b/img.height)*h,
            x+(r/img.width-.5)*w,y+(.5-t/img.height)*h)

def sprite_pages(kind,entry,board,idx):
    base=ROOT/'assets/resources'/entry['skeleton']
    sp=Path(str(base)+'Pixels.json')
    ap=sp.with_suffix('.atlas')
    raw=ap.read_text(encoding='utf-8-sig').strip()
    png=ap.parent/raw.splitlines()[0]
    assert raw.count('.png')==1 and raw.count('rotate:')==len(rx.findall(raw))
    for p in (sp,ap,png): assert digest(p.read_bytes())==entry['files'][relative(p)],p
    old=read(sp); sk=deepcopy(old)
    assert old['bones']==[{'name':'root'}] and len(old['slots'])==1 and old['slots'][0]['bone']=='root'
    assert set(sk['animations'])=={'idle','attack','die','move'} and all(set(a)=={'slots'} for a in sk['animations'].values())
    at=sk['skins'][0]['attachments']['frame']
    source=Image.open(png).convert('RGBA')
    regions={name:tuple(map(int,values)) for name,*values in rx.findall(raw)}
    assert set(regions)=={v.get('path',n) for n,v in at.items()}
    frames={}; tiles={}
    max_rounding=0
    for name,v in at.items():
        assert v.get('type','region')=='region' and not any(k in v for k in ('scaleX','scaleY','rotation'))
        path=v.get('path',name)
        x,y,w,h,ow,oh,ox,oy=regions[path]
        assert x+w<=source.width and y+h<=source.height and ox+w<=ow and oy+h<=oh
        tile=source.crop((x,y,x+w,y+h))
        # Convert trimmed region coordinates to a self-contained exported frame.
        # This is the same geometry Spine computes from orig and bottom-left offset.
        sx,sy=v['width']/ow,v['height']/oh
        geometry=(v.get('x',0)+(ox+w/2-ow/2)*sx,
                  v.get('y',0)+(oy+h/2-oh/2)*sy,w*sx,h*sy)
        sw,sh=round(w*FACTOR),round(h*FACTOR)
        resized=tile.resize((sw,sh),Image.Resampling.LANCZOS)
        # Two pixels of genuine transparent padding guard against atlas bleed.
        padded=Image.new('RGBA',(sw+4,sh+4))
        padded.paste(resized,(2,2))
        gx,gy,gw,gh=(n*FACTOR for n in geometry)
        after=(gx,gy,gw*padded.width/sw,gh*padded.height/sh)
        v.update(dict(zip(('x','y','width','height'),(round(n,8) for n in after))))
        tiles[path]=padded
        frames[name]=(tile,padded,geometry,after)
        if tile.getchannel('A').getbbox():
            before_b=measure(tile,geometry)
            after_b=measure(padded,after)
            max_rounding=max(max_rounding,max(abs(q*FACTOR-r) for q,r in zip(before_b,after_b)))
        else: assert not padded.getchannel('A').getbbox()
    assert max_rounding<3.2,(kind,max_rounding)
    for k in ('x','y','width','height'):
        if k in sk['skeleton']: sk['skeleton'][k]=round(sk['skeleton'][k]*FACTOR,8)
    assert sk['animations']==old['animations']
    pos={}
    page_w=2048
    x=y=row=0
    for path,tile in sorted(tiles.items(),key=lambda p:(-p[1].height,-p[1].width,p[0])):
        if x+tile.width+1>page_w: x,y,row=0,y+row+1,0
        pos[path]=(x,y)
        x+=tile.width+1
        row=max(row,tile.height)
    page_h=y+row
    assert page_h<=2048
    page=Image.new('RGBA',(page_w,page_h))
    lines=['',png.name,f'size: {page_w},{page_h}','format: RGBA8888','filter: Linear,Linear','repeat: none']
    for path,tile in tiles.items():
        x,y=pos[path]
        page.paste(tile,(x,y))
        assert page.crop((x,y,x+tile.width,y+tile.height)).tobytes()==tile.tobytes()
        w,h=tile.size
        lines.extend((path,'  rotate: false',f'  xy: {x}, {y}',f'  size: {w}, {h}',f'  orig: {w}, {h}','  offset: 0, 0','  index: -1'))
    dr=ImageDraw.Draw(board)
    dr.text((18,idx*268+12),kind,fill='#f5e7cc')
    for i,act in enumerate(('idle','move','attack','die')):
        keys=[k['name'] for k in old['animations'][act]['slots']['frame']['attachment'] if k.get('name')]
        n=keys[0 if act=='idle' else len(keys)//2]
        tile0,tile1,g0,g1=frames[n]
        for j,(tile,g) in enumerate(((tile0,g0),(tile1,g1))):
            px,py=126+i*256+j*125,idx*268+198
            dr.line((px-56,py,px+56,py),fill='#6f8e7a')
            dr.text((px-48,py+15),f'{act} {100 if j==0 else 105}%',fill='#f5e7cc')
            z=.23
            im=tile.resize((round(g[2]*z),round(g[3]*z)),Image.Resampling.LANCZOS)
            board.alpha_composite(im,(round(px+g[0]*z-im.width/2),round(py-g[1]*z-im.height/2)))
    blob=BytesIO()
    page.save(blob,format='PNG',compress_level=6)
    return {sp:fmt(sk,sp.read_bytes()),ap:('\n'.join(lines)+'\n').encode(),png:blob.getvalue()},{
        'artSource':'existing frames','ratio':FACTOR,'frameCount':len(at),'unchangedTimelines':True,
        'pivot':'original Spine root','maxMeasuredAlphaRounding':round(max_rounding,4),
        'atlasBefore':list(source.size),'atlasAfter':list(page.size)
    }

def main(output,install):
    output.mkdir(parents=True,exist_ok=True)
    active=read(ACTIVE)
    pixels=read(PIXELS)
    manifest=read(MANIFEST)
    board=Image.new('RGBA',(1100,804),'#23352d')
    files={}
    records={}
    for idx,kind in enumerate(IDS):
        entry=active['monsters'][kind]
        assert entry['metrics']==pixels['monsters'][kind]
        made,result=sprite_pages(kind,entry,board,idx)
        files.update(made)
        prior=entry['metrics']
        metrics={key: [round(n*FACTOR,8) for n in val] if isinstance(val,list) else round(val*FACTOR,8) for key,val in prior.items()}
        pixels['monsters'][kind]=metrics
        records[kind]={**result,'beforeMetrics':prior,'afterMetrics':metrics}
        if install:
            for p,raw in made.items():
                entry['files'][relative(p)],entry['masters'][relative(p)]=keep(p,raw)
            entry['metrics']=metrics
            entry['nativeArtScaleRevision']={'source':relative(REV/'receipt.json'),'relativeFactor':FACTOR}
    board.convert('RGB').save(output/'monster-art-before-after.png')
    (output/'monster-art-check.json').write_bytes(fmt(records))
    if not install:
        print(json.dumps(records,ensure_ascii=False))
        return
    files[PIXELS]=fmt(pixels,PIXELS.read_bytes())
    dg,master=keep(PIXELS,files[PIXELS])
    receipt=next(x for x in active['dataReceipts'] if x['runtime']==relative(PIXELS))
    receipt.update(master=master,sha256=dg)
    byname={r['path'].replace('\\','/'):r for r in manifest['resources']}
    for p,raw in files.items():
        pn=relative(p)
        dg,master=keep(p,raw)
        if pn in byname:
            byname[pn].update(sha256=dg,source=(ROOT/master).as_posix(),sourceSha256=dg)
    backup=output/'before'
    assert not backup.exists(),backup
    for p in (*files,ACTIVE,MANIFEST):
        dst=backup/relative(p)
        dst.parent.mkdir(parents=True,exist_ok=True)
        dst.write_bytes(p.read_bytes())
    for p,raw in files.items(): replace(p,raw)
    replace(ACTIVE,fmt(active,ACTIVE.read_bytes()))
    replace(MANIFEST,fmt(manifest,MANIFEST.read_bytes()))
    replace(REV/'receipt.json',fmt(records))
    for p,raw in files.items(): assert p.read_bytes()==raw
    print(json.dumps(records,ensure_ascii=False))

if __name__=='__main__':
    main(Path(sys.argv[1]),'--install' in sys.argv)

