"""Guarded installation of the approved thicker lion bracelet as the existing Knight Bracelet."""
from pathlib import Path
import argparse
import copy
import hashlib
import json
import shutil
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'knight-lion-bracelet-installed-20261112'
SOURCE = ROOT / 'art-source/ui' / VERSION
REPORT = ROOT / 'reports' / VERSION
APPROVED = ROOT.parent / 'outputs/knight-lion-bracelet-thicker-20261112/knight-lion-bracelet-thicker-512.png'
EXPECTED = '60880c2e1b06c6ab5a2cc099b61bd6f9e10d95223e46ce7c82885a5bdf3a14c7'
PREVIOUS = '5a0054737513c97cc8f4e4bab12d71d3469f0a6b16f7fa9a60bf51c3eb09f028'
ITEM = 'bracelet-knight-bracelet-8x-20261030'
INDEX = ROOT / 'art-source/ui/inventory-redesign-20261110/registration.json'
ACTIVE = ROOT / 'art-source/ui/inventory-icons-active.json'
BOUNDS = ROOT / 'reports/inventory-redesign-20261110/alpha-bounds.json'
CATALOG = ROOT / 'assets/resources/data/backpack-catalog.json'
MANIFEST = ROOT / 'resource-manifest.json'


def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))


def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def rel(p):
    return p.relative_to(ROOT).as_posix()


def snapshot():
    return {rel(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}


def package(p):
    image = Image.open(p).convert('RGBA')
    alpha = image.getchannel('A').point(lambda value: 0 if value <= 3 else value)
    image.putalpha(alpha)
    box = alpha.getbbox()
    assert box
    image = image.crop(box)
    size = tuple(max(1, round(value * 420 / max(image.size))) for value in image.size)
    image = image.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')
    final = Image.new('RGBA', (512, 512))
    final.alpha_composite(image, ((512-size[0])//2, (512-size[1])//2))
    return final


def install():
    assert not SOURCE.exists(), 'Immutable revision exists; run verify, never overwrite before.'
    assert sha(APPROVED) == EXPECTED
    index, active, bounds, manifest = map(read, (INDEX, ACTIVE, BOUNDS, MANIFEST))
    row = next(r for r in index['receipts'] if r['id'] == ITEM)
    previous = copy.deepcopy(row)
    target = ROOT / row['runtime']
    assert sha(target) == sha(ROOT / row['master']) == previous['sha256'] == PREVIOUS
    item = next(i for i in read(CATALOG)['items'] if i['id'] == ITEM)
    assert item['name'] == '骑士手镯' and item['attack'] == [2,2] and item['kind'] == 'bracelet'
    assert item['rank'] == 6 and item['tier'] == '进阶'
    assert item['dropIconScale'] == row['dropIconScale']
    assert abs(420 * item['dropIconScale'] - row['legacyVisibleExtent']) < 1e-9
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    assert record['sha256'] == record['sourceSha256'] == sha(Path(record['source'])) == PREVIOUS
    shared = [INDEX, ACTIVE, BOUNDS, CATALOG, MANIFEST, target, Path(str(target)+'.meta')]
    guarded = {p: sha(p) for p in shared}
    baseline = snapshot()
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    save(SOURCE / 'before-assets-sha256.json', baseline)
    for p in shared:
        dest = SOURCE / 'before' / rel(p)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
    raw = SOURCE / 'approved-original.png'
    shutil.copy2(APPROVED, raw)
    creation = ROOT.parent / 'outputs/knight-lion-bracelet-thicker-20261112'
    shutil.copytree(creation, SOURCE / 'creation')
    (SOURCE / 'authorization.txt').write_text('用户明确要求：替换掉骑士手镯的图片，放到游戏里。采用最新附图保留金色狮子头、加粗金色椭圆开口镯身的确认稿，不采用银色兽头转向稿。\n', encoding='utf-8')
    master = SOURCE / 'knight-lion-bracelet-512.png'
    image = package(raw)
    image.save(master)
    box = list(image.getchannel('A').getbbox())
    assert max(box[2]-box[0], box[3]-box[1]) == 420
    digest = sha(master)
    row.update(source=rel(raw), sourceSha256=EXPECTED, master=rel(master), output=rel(master),
               sha256=digest, alphaBounds=box, normalization='approved-knight-lion-bracelet-longest420-20261112',
               revisionSource=rel(SOURCE / 'registration.json'), previousApprovedReceipt=previous)
    save(SOURCE / 'registration.json', dict(
        version=VERSION, itemId=ITEM, name='骑士手镯', appearance='金色狮首·加粗椭圆开口环',
        authorization='User approved the latest attached golden lion bracelet with a thickened gold band and explicitly requested replacing the existing Knight Bracelet image in game. This supersedes the earlier silver-beast variants.',
        generationDuringInstallation=0, billedApiCalls=0,
        approvedOriginalSha256=EXPECTED, approvedOriginalBytesArchived=True,
        normalization='Alpha<=3 dust cleanup; tight crop; premultiplied proportional LANCZOS to the existing visible longest420, centered512 RGBA; no redraw or rotation.',
        previousReceipt=previous, receipts=[row], previousActive=active,
        preserved='Catalog bytes, ID, name, bracelet category/slots, attack2-2, rank6, advanced tier, transforms, visible longest420, dropIconScale and legacy drop extent, meta UUID, all other assets.',
    ))
    for p, expected in guarded.items():
        assert sha(p) == expected, f'Concurrent change; reconcile before installing: {p}'
    active['knightLionOverrideSource'] = rel(SOURCE / 'registration.json')
    bounds[ITEM] = [box[0]-256, 256-box[3], box[2]-256, 256-box[1]]
    record.update(sha256=digest, source=master.as_posix(), sourceSha256=digest)
    shutil.copy2(master, target)
    for p, value in [(INDEX,index),(ACTIVE,active),(BOUNDS,bounds),(MANIFEST,manifest)]:
        save(p, value)
    verify()


def verify(compiled=False):
    reg = read(SOURCE / 'registration.json')
    row = reg['receipts'][0]
    assert next(r for r in read(INDEX)['receipts'] if r['id'] == ITEM) == row
    assert read(ACTIVE)['knightLionOverrideSource'] == rel(SOURCE / 'registration.json')
    assert sha(ROOT / row['source']) == EXPECTED
    assert sha(ROOT / row['master']) == sha(ROOT / row['runtime']) == row['sha256']
    image = Image.open(ROOT / row['runtime'])
    assert image.size == (512,512) and image.mode == 'RGBA'
    assert image.tobytes() == package(ROOT / row['source']).tobytes()
    assert list(image.getchannel('A').getbbox()) == row['alphaBounds']
    assert image.getchannel('A').getextrema() == (0,255)
    assert sha(CATALOG) == sha(SOURCE / 'before' / rel(CATALOG))
    assert sha(ROOT / (row['runtime']+'.meta')) == sha(SOURCE / 'before' / (row['runtime']+'.meta'))
    old_index = read(SOURCE / 'before' / rel(INDEX))
    assert [r for r in read(INDEX)['receipts'] if r['id'] != ITEM] == [r for r in old_index['receipts'] if r['id'] != ITEM]
    assert row['previousApprovedReceipt'] == next(r for r in old_index['receipts'] if r['id'] == ITEM)
    for p in [ACTIVE, BOUNDS]:
        now, before = read(p), read(SOURCE / 'before' / rel(p))
        if p == ACTIVE:
            now.pop('knightLionOverrideSource')
        else:
            now.pop(ITEM); before.pop(ITEM)
        assert now == before, str(p)
    before_manifest, manifest = read(SOURCE / 'before' / rel(MANIFEST)), read(MANIFEST)
    assert [r for r in manifest['resources'] if r['path'] != row['runtime']] == [r for r in before_manifest['resources'] if r['path'] != row['runtime']]
    record = next(r for r in manifest['resources'] if r['path'] == row['runtime'])
    assert record['sha256'] == record['sourceSha256'] == sha(Path(record['source'])) == row['sha256']
    baseline, current = read(SOURCE / 'before-assets-sha256.json'), snapshot()
    changed = sorted(p for p in baseline.keys() | current.keys() if baseline.get(p) != current.get(p))
    assert changed == [row['runtime']], changed
    compiled_icons = []
    if compiled:
        for r in read(INDEX)['receipts']:
            uid = read(ROOT / (r['runtime']+'.meta'))['uuid']
            native = ROOT / f'build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png'
            assert sha(native) == sha(ROOT / r['runtime']) == r['sha256'], str(native)
            compiled_icons.append(dict(id=r['id'], sha256=r['sha256']))
    result = dict(passed=True, runtimeChanged=changed, unchangedAssets=len(baseline)-1,
                  catalogBytesUnchanged=True, metaBytesUnchanged=True, other62ReceiptsUnchanged=True,
                  sourceReexportPixelExact=True, noGenerationDuringInstallation=True,
                  sha256=row['sha256'], alphaBounds=row['alphaBounds'], compiledIcons=compiled_icons)
    save(REPORT / ('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps({k:v for k,v in result.items() if k != 'compiledIcons'}, ensure_ascii=False))
    if compiled: print('PASS:',len(compiled_icons),'equipment compiled PNGs match registered runtime bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['install','verify','compiled'])
    action = parser.parse_args().action
    install() if action == 'install' else verify(action == 'compiled')
