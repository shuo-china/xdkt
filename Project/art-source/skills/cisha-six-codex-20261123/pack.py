"""Build six right-facing Cisha frames in the existing 3x2 Cocos texture."""
import base64
import hashlib
import io
import json
from pathlib import Path

from PIL import Image


HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
GUIDE = PROJECT.parent / '传奇图鉴/03_技能/打击效果'
CELL = 724
SOURCE_CELL = 512
WINDUP = HERE.parent / 'gongsha-style-only-20261123/before.png'
RELEASE = HERE.parent / 'cisha-style-only-20261123/atlas.png'


def codex(name):
    html = (GUIDE / (name + '.html')).read_text(encoding='utf-8')
    return json.JSONDecoder().raw_decode(html.split('const DATA=', 1)[1].lstrip())[0]


def pixels(entry):
    data = base64.b64decode(entry['data'].split(',', 1)[1])
    return Image.open(io.BytesIO(data)).convert('RGBA')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


if __name__ == '__main__':
    cisha, gongsha = codex('刺杀剑术'), codex('攻杀剑术')
    assert cisha['ms'] == 85
    assert sha(WINDUP) == '59843487d28c2194ec41b9cda8dcfafe5a382ce5bba60264e596bf7d24286e7c'
    assert sha(RELEASE) == '3b0d871899a19e881433439a3cce32cd231231f9cc54bec9f0545a43d61aec71'
    windup = Image.open(WINDUP).convert('RGBA')
    release = Image.open(RELEASE).convert('RGBA')
    atlas = Image.new('RGBA', (CELL * 3, CELL * 2))
    frames = []
    for i, frame in enumerate(cisha['sequences'][2]['frames']):
        ref = cisha['images'][frame['effect']]
        record = dict(frame=i+1, timeMs=i*cisha['ms'], body=frame['body'], weapon=frame['weapon'],
                      effect=frame['effect'], offset=[ref['x'], ref['y']])
        if i < 3:
            shared = gongsha['images'][gongsha['sequences'][2]['frames'][i]['effect']]
            # The codex uses identical light pixels for the two windups, with distinct offsets.
            assert pixels(ref).tobytes() == pixels(shared).tobytes()
            dx, dy = ref['x'] - shared['x'], ref['y'] - shared['y']
            source = windup.crop((2*SOURCE_CELL, i*SOURCE_CELL, 3*SOURCE_CELL, (i+1)*SOURCE_CELL))
            pad = (CELL-SOURCE_CELL)//2
            tile = Image.new('RGBA', (CELL, CELL))
            tile.paste(source, (pad+2*dx, pad+2*dy))
            record['nativeOffsetFromSharedLight'] = [dx, dy]
        else:
            col = i-3
            tile = release.crop((col*CELL,0,(col+1)*CELL,CELL))
        assert tile.getbbox()
        atlas.paste(tile, (i%3*CELL, i//3*CELL))
        frames.append(record)
    assert len(frames) == 6
    atlas.save(HERE / 'atlas.png', optimize=True)
    receipt = dict(art_source='existing', master=(HERE/'atlas.png').relative_to(PROJECT).as_posix(),
                   sha256=sha(HERE/'atlas.png'), runtime='assets/resources/art/cisha-extension.png',
                   sources=[p.relative_to(PROJECT).as_posix() for p in (WINDUP,RELEASE)],
                   rightFrames=6, left='runtime horizontal mirror', frames=frames)
    (HERE/'source.json').write_text(json.dumps(receipt,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
