"""Re-bake only the Fire Canyon lava-bank transition from its original terrain masks."""
from pathlib import Path
import argparse, hashlib, json, math, sys, uuid
from collections import defaultdict

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / 'assets/resources'
MAP = RES / 'data/maps/scorching-canyon.json'
REV = 'scorching-canyon-soft-lava-20261205'
DIR = RES / 'maps' / REV
REPORT = ROOT.parent / 'outputs' / REV


def read(path):
    return json.loads(path.read_text('utf-8-sig'))


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def encode(doc):
    return (json.dumps(doc, ensure_ascii=False, indent=2) + '\n').encode()


def new_meta(path, source):
    meta = read(source)
    ident = str(uuid.uuid5(uuid.NAMESPACE_URL, REV + '/' + path.name))
    value = json.loads(json.dumps(meta).replace(meta['uuid'], ident))
    if 'subMetas' in value:
        for entry in value['subMetas'].values():
            if 'displayName' in entry:
                entry['displayName'] = path.stem
    Path(str(path) + '.meta').write_bytes(encode(value))


def run(authoring, install):
    sys.path.insert(0, str(authoring / 'tools'))
    import scorching_canyon_loop as recipe

    material = recipe.parent.material_tiles()
    def repeat(tile):
        t = np.concatenate([tile, tile[:, ::-1]], axis=1)
        return np.concatenate([t, t[::-1]], axis=0).astype(np.float32)

    dry, bank = repeat(material[0]), repeat(material[4])
    source = authoring / 'art-source/maps/scorching-canyon-no-road-20261104'
    masks = np.load(source / 'layout-masks.npz')
    lava, dist = masks['lava'], masks['dist']
    before = MAP.read_bytes()
    m = json.loads(before.decode('utf-8-sig'))
    assert m['revision'] == 'scorching-canyon-no-road-20261104'
    assert 'shorelineArtRevision' not in m
    scene = m['scene']
    assert (scene['sourceWidth'], scene['sourceHeight']) == (23040, 13824)
    chunks = scene['floorChunks']
    REPORT.mkdir(parents=True, exist_ok=True)
    if install:
        DIR.mkdir(parents=True, exist_ok=True)
    bins = defaultdict(list)
    sprites = {}
    for p in read(source / 'decorations.json')['decals']:
        key = p['assetId']
        a = scene['assets'][key]
        wh = (round(a['width']*.64), round(a['height']*.64))
        if key not in sprites:
            im = Image.open(RES / (a['texture'] + '.png')).convert('RGBA')
            sprites[key] = np.asarray(im.resize(wh, Image.Resampling.LANCZOS).getchannel('A'),np.float32) / 255
        x, y = round(p['x']-wh[0]*.5), round(p['y']-wh[1]*.5)
        for ty in range(y//768, (y+wh[1]-1)//768+1):
            for tx in range(x//768, (x+wh[0]-1)//768+1):
                bins[tx,ty].append((key,x,y))
    samples, changed, coverage = [], [], 0
    for row in chunks:
        ox, oy, w, h = (row[k] for k in ('x','y','width','height'))
        yy, xx = np.ogrid[:h, :w]
        wx, wy = -180+(xx+ox+.5)/64, 80-(yy+oy+.5)/64
        wet = recipe.sample_uv(lava,wx,wy).astype(bool)
        if not wet.any():
            continue
        ey, ex = np.ogrid[:h+192, :w+192]
        xw,yw = -180+(ex+ox-96+.5)/64,80-(ey+oy-96+.5)/64
        expanded = recipe.sample_uv(lava,xw,yw).astype(np.uint8)*255
        blurred = np.asarray(Image.fromarray(expanded).filter(ImageFilter.GaussianBlur(24)))[96:-96,96:-96].astype(np.float32)/255
        wave = (np.sin(wx*3.2+wy*1.7)+np.sin(wx*1.1-wy*4.3))*.5
        flow = np.clip((blurred-(.62+wave*.11))/.035,0,1)
        inner = np.clip((blurred-.53)/.28,0,1)
        fade = (1-inner*inner*(3-2*inner))*(1-flow)*wet
        if not (fade>=.01).any():
            continue
        cliff = (recipe.sample_uv(dist,xw,yw)<=2).astype(np.uint8)*255
        if cliff.any():
            vicinity = np.asarray(Image.fromarray(cliff).filter(ImageFilter.GaussianBlur(28)))[96:-96,96:-96].astype(np.float32)/255
            fade *= np.clip(1-vicinity*4,0,1) * (recipe.sample_uv(dist,wx,wy)>2)
        if not (fade>=.01).any():
            continue
        # Don't repaint an authored overlay: transfer only the underlying bank delta
        # through its exact accumulated opacity.
        for key,x,y in bins[ox//768,oy//768]:
            a = sprites[key]
            l,t,r,b = max(ox,x),max(oy,y),min(ox+w,x+a.shape[1]),min(oy+h,y+a.shape[0])
            if l<r and t<b:
                fade[t-oy:b-oy,l-ox:r-ox] *= 1-a[t-y:b-y,l-x:r-x]
        tx,ty = (xx+ox)%1024,(yy+oy)%1024
        patch = (np.sin(wx*.087+wy*.12)+np.cos(wx*.13-wy*.065))*.5
        dry_rgb = [71,37,39]+dry[ty,tx]*.4+np.maximum(0,patch[:,:,None])*np.array([15,10,-7])
        bank_rgb = [49,29,31]+bank[ty,tx]*.35
        old_path = RES / (row['texture']+'.png')
        assert digest(old_path.read_bytes()) == row['sha256'], old_path
        im = Image.open(old_path).convert('RGBA')
        old = np.array(im)
        arr = old.copy()
        out = np.rint(np.clip(old[:,:,:3]+(dry_rgb-bank_rgb)*fade[:,:,None],0,255)).astype(np.uint8)
        arr[:,:,:3] = out
        diff = np.any(arr!=old,axis=2)
        n = int(diff.sum())
        if not n:
            continue
        assert not diff[~wet].any() and not diff[flow==1].any()
        assert np.array_equal(arr[:,:,3],old[:,:,3])
        coverage += n
        name = f'ground-{ox//768}-{oy//768}'
        print(name, n, flush=True)
        if install:
            target = DIR / (name+'.png')
            Image.fromarray(arr).save(target)
            new_meta(target, Path(str(old_path)+'.meta'))
            changed.append((row.copy(), target))
            row.update(texture=f'maps/{REV}/{name}',sha256=digest(target.read_bytes()))
        if len(samples)<20:
            # Snapshot standard QA crops, with opaque compositing only for inspection.
            for mask in [diff&(blurred<=.57)&(old[:,:,0]<60)]:
                yy2,xx2=np.where(mask)
                if len(xx2)<80:
                    continue
                x,y=int(np.median(xx2)),int(np.median(yy2))
                box=(min(max(0,x-144),w-288),min(max(0,y-84),h-168))
                l,t=box;size=(l+288,t+168)
                if diff[t:t+168,l:l+288].sum()<350:continue
                a=im.crop((*box,*size)); c=Image.fromarray(arr).crop((*box,*size))
                samples.append((n, (ox+x,oy+y),a,c))
    samples.sort(key=lambda item:-item[0])
    if samples:
        sheet=Image.new('RGB',(576,len(samples[:8])*168),(39,40,42))
        for i,(_,pt,a,c) in enumerate(samples[:8]):
            sheet.paste(a,(0,i*168),a);sheet.paste(c,(288,i*168),c)
        sheet.save(REPORT/'shoreline-before-after.jpg',quality=95)
    if install:
        assert 10<len(changed)<160 and coverage>10000
        new_meta(DIR, Path(str(changed[0][1].parent.parent/'scorching-canyon-no-road')+'.meta'))
        m['shorelineArtRevision']=REV
        # Check that only the intended texture references and audit tag changed.
        pristine=json.loads(before.decode('utf-8-sig'))
        check=json.loads(json.dumps(m))
        check.pop('shorelineArtRevision')
        check['scene']['floorChunks']=pristine['scene']['floorChunks']
        assert check==pristine
        assert len(chunks)==len(pristine['scene']['floorChunks'])
        for a,b in zip(chunks,pristine['scene']['floorChunks']):
            assert all(a[k]==b[k] for k in ('x','y','width','height'))
        assert MAP.read_bytes()==before, 'Fire Canyon changed concurrently, review before writing'
        out=encode(m)
        MAP.write_bytes(out.replace(b'\n',b'\r\n') if b'\r\n' in before else out)
        (REPORT/'verification.json').write_bytes(encode({'map':m['id'],'revision':REV,
            'patchedChunks':len(changed),'pixels':coverage,'moltenPixelsAndTerrainAlphaPreserved':True,
            'gameplayAndPlacementsIdentical':True,'reviewPixels':[s[1] for s in samples[:8]]}))
    print(f'Bank RGB changes: {coverage} pixels; {len(changed)} installed chunks')


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--authoring-root',type=Path,default=ROOT.parent/'Demo')
    cli.add_argument('--install',action='store_true')
    opt=cli.parse_args()
    run(opt.authoring_root.resolve(),opt.install)
