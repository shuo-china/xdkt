"""Check the editable Cocos project and live asset references in a clean checkout."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / 'assets/resources'
TEX = ('.png', '.webp', '.jpg', '.jpeg', '.gif', '.plist')
LFS = b'version https://git-lfs.github.com/spec/v1'
issues = set()
checked = set()


def verify(path):
    if path in checked:
        return
    checked.add(path)
    if not path.is_file():
        issues.add('Missing: ' + str(path.relative_to(ROOT)))
        return
    with path.open('rb') as f:
        if f.read(len(LFS)) == LFS:
            issues.add('Git LFS content not downloaded: ' + str(path.relative_to(ROOT)))
    if path.is_relative_to(ROOT / 'assets') and not Path(str(path) + '.meta').is_file():
        issues.add('Missing Creator .meta: ' + str(path.relative_to(ROOT)))


def read(path):
    verify(path)
    return json.loads(path.read_text(encoding='utf-8-sig'))


def resource(key, extensions):
    key = re.sub(r'/(spriteFrame|texture)$', '', key)
    options = [RES / (key + suffix) for suffix in extensions]
    verify(next((p for p in options if p.is_file()), options[0]))


def image(value):
    if isinstance(value, str) and value.startswith(('art/', 'maps/')):
        resource(value, TEX)


def textures(value):
    if isinstance(value, list):
        for it in value:
            textures(it)
    elif isinstance(value, dict):
        for key, val in value.items():
            if key in {'texture', 'minimapTexture', 'iconTexture', 'spriteTexture'}:
                image(val)
            textures(val)


def check_spine(key):
    resource(key, ('.json', '.skel'))
    atlas = next((RES / (key + suffix) for suffix in ('.atlas', '.atlas.txt')
                  if (RES / (key + suffix)).is_file()), None)
    if atlas is None:
        # Pixel rigs can be distinct JSON/atlas variants tied to a shared PNG.
        resource(key, ('.atlas',))
        return
    verify(atlas)
    for line in atlas.read_text(encoding='utf-8-sig').splitlines():
        page = line.strip()
        if page.lower().endswith(TEX[:5]) and not page.startswith('#'):
            verify(atlas.parent / page)


catalog = read(RES / 'data/map-catalog.json')
for entry in catalog['maps']:
    image(entry.get('minimapTexture'))
    config = read(RES / (entry['resource'] + '.json'))
    textures(config)
for name in ('backpack-catalog', 'mengzhong-world-map', 'mengzhong-npcs'):
    textures(read(RES / f'data/{name}.json'))
for entry in read(RES / 'data/monster-catalog.json')['monsters']:
    if entry.get('skeleton'):
        check_spine(entry['skeleton'] + 'Pixels')
for path in RES.rglob('*'):
    if path.is_file() and path.suffix.lower() in {
        *TEX, '.atlas', '.json', '.skel', '.bin', '.mp3', '.wav', '.ogg', '.otf', '.ttf', '.effect'
    }:
        verify(path)
for folder in ('art-source', 'inputs', 'web'):
    for path in (ROOT / folder).rglob('*'):
        if path.is_file() and path.suffix.lower() in {
            *TEX, '.psd', '.aseprite', '.blend', '.mp4', '.webm', '.mov', '.mkv', '.wav', '.mp3',
            '.otf', '.ttf',
        }:
            verify(path)
if issues:
    raise SystemExit('\n'.join(sorted(issues)))
print(f'PASS: {len(checked)} project, art and media files checked.')


