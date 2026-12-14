"""Repack existing raster Spine clips at their requested art scale, about each original root."""
import argparse
from hashlib import sha256
import io
import json
from pathlib import Path
import re

from PIL import Image, ImageDraw

REVISION = Path(__file__).resolve().parent
PROJECT = REVISION.parents[2]
MASTERS = REVISION.parent / 'frame-runtime-masters'
PIXELS = 'assets/resources/data/monster-pixels.json'
ACTIVE = REVISION.parent / 'frame-animation-active.json'
MANIFEST = PROJECT / 'resource-manifest.json'
PAGE_WIDTH = 2048


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def json_bytes(data, existing=None):
    raw = existing.read_bytes() if existing else b''
    body = (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    if b'\r\n' in raw:
        body = body.replace(b'\n', b'\r\n')
    if raw.startswith(b'\xef\xbb\xbf'):
        body = b'\xef\xbb\xbf' + body
    return body


def digest(raw):
    return sha256(raw).hexdigest()


def source_master(name, expected):
    file = MASTERS / expected / Path(name).name
    assert digest(file.read_bytes()) == expected, file
    return file


def parse_atlas(file, texture, names):
    data = file.read_text(encoding='utf-8-sig').strip()
    assert data.splitlines()[0] == texture
    entries = re.findall(
        r'^([^ \r\n]+)\n  rotate: false\n  xy: (\d+), (\d+)\n  size: (\d+), (\d+)'
        r'\n  orig: \4, \5\n  offset: 0, 0\n  index: -1$', data, re.MULTILINE)
    assert {row[0] for row in entries} == set(names) and len(entries) == len(names)
    return {name: tuple(map(int, (x, y, w, h))) for name, x, y, w, h in entries}


def pack(tiles, texture):
    x = y = row_height = 0
    positions = {}
    for name, tile in sorted(tiles.items(), key=lambda item: -item[1].height):
        if x + tile.width > PAGE_WIDTH:
            x, y, row_height = 0, y + row_height, 0
        positions[name] = (x, y)
        x += tile.width
        row_height = max(row_height, tile.height)
    height = y + row_height
    assert height <= 2048, height
    image = Image.new('RGBA', (PAGE_WIDTH, height))
    atlas = [texture, f'size: {PAGE_WIDTH},{height}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    for name, tile in tiles.items():
        x, y = positions[name]
        image.paste(tile, (x, y))
        atlas.extend([name, '  rotate: false', f'  xy: {x}, {y}',
                      f'  size: {tile.width}, {tile.height}', f'  orig: {tile.width}, {tile.height}',
                      '  offset: 0, 0', '  index: -1'])
        assert image.crop((x, y, x + tile.width, y + tile.height)).tobytes() == tile.tobytes()
    return image, ('\n'.join(atlas) + '\n').encode('utf-8')


def raw_frames(location, texture_height):
    source = PROJECT / location
    manifest = read(source / 'sprite-manifest.json')
    modes = {'idle':'idle', 'move':'walk', 'attack':'attack', 'die':'death'}
    files = {f'{action}_{index:02d}': source / file
             for action, source_action in modes.items()
             for index, file in enumerate(manifest['actions'][source_action]['frames'])}
    with Image.open(files['idle_00']) as idle:
        original_resize = texture_height/(manifest['anchor'][1]-idle.getchannel('A').getbbox()[1])
    return manifest['anchor'], original_resize, files


def render_source_frame(source_path, anchor, original_resize, region, old_size, new_size):
    # Sample the original RGBA frame once. Derive the crop from the old rig's
    # authored root, so the physical attachment still scales by the exact factor.
    with Image.open(source_path) as image:
        raw = image.convert('RGBA')
    old_w, old_h = old_size
    x = round(anchor[0]*original_resize + region['x']/2 - old_w/2)
    y = round(anchor[1]*original_resize - region['y']/2 - old_h/2)
    sx = raw.width / round(raw.width*original_resize)
    sy = raw.height / round(raw.height*original_resize)
    box = (x*sx, y*sy, (x+old_w)*sx, (y+old_h)*sy)
    if box[0]<0 or box[1]<0 or box[2]>raw.width or box[3]>raw.height:
        # Transparent padding when the registered atlas tile extends past a frame edge.
        pad = 8
        padded = Image.new('RGBA', (raw.width+pad*2,raw.height+pad*2))
        padded.paste(raw,(pad,pad))
        raw = padded
        box = tuple(v+pad for v in box)
    result = raw.resize(new_size, Image.Resampling.LANCZOS, box=box)
    result.putalpha(result.getchannel('A').point(lambda a: 0 if a<16 else a))
    return result


def picture(board, source, attachments, factor, y, label):
    draw = ImageDraw.Draw(board)
    draw.text((10, y-130), label, fill='white')
    for column, (action, index) in enumerate([('idle',0),('move',3),('attack',6),('die',3)]):
        name, x = f'{action}_{index:02d}', 150+column*255
        at = attachments[name]
        tile = source[name].resize((round(at['width']*factor),round(at['height']*factor)),
                                   Image.Resampling.LANCZOS)
        draw.line((x-102,y,x+102,y),fill='#527166')
        board.paste(tile,(round(x+at['x']*factor-tile.width/2),round(y-at['y']*factor-tile.height/2)),tile)
        draw.text((x-90,y+10),action,fill='white')


def rescale(kind, spec, output):
    factor = spec['factor']
    scaled = lambda n: round(n*factor,8)
    source = {name:source_master(name, expected) for name, expected in spec['baseline'].items()}
    texture, atlas, rig_file = source
    old_rig = read(source[rig_file])
    rig = json.loads(json.dumps(old_rig))
    old_attachments = old_rig['skins'][0]['attachments']['frame']
    assert set(rig['animations']) == set(spec['frames']) and len(old_attachments) == sum(spec['frames'].values())
    positions = parse_atlas(source[atlas], Path(texture).name, old_attachments)
    original_frames = raw_frames(spec['sourceFrames'],spec['calibration']['targetTextureHeight']) if 'sourceFrames' in spec else None
    old_page = Image.open(source[texture]).convert('RGBA')
    before, after = {}, {}
    max_edge_drift = 0
    for name, (x,y,w,h) in positions.items():
        old = old_page.crop((x,y,x+w,y+h))
        size = (round(w*factor),round(h*factor))
        if original_frames:
            anchor, original_resize, paths = original_frames
            frame = render_source_frame(paths[name],anchor,original_resize,old_attachments[name],old.size,size)
        else:
            frame = old.resize(size,Image.Resampling.LANCZOS)
        frame.putalpha(frame.getchannel('A').point(lambda a: 0 if a<3 else a))
        bbox = frame.getchannel('A').getbbox()
        assert bbox and 0 < bbox[0] < bbox[2] < frame.width and 0 < bbox[1] < bbox[3] < frame.height, (kind,name,bbox)
        hard_bounds = lambda im: im.getchannel('A').point(lambda v: 255 if v>=128 else 0).getbbox()
        edge_drift = max(abs(a*factor-b) for a,b in zip(hard_bounds(old),hard_bounds(frame)))
        max_edge_drift = max(max_edge_drift,edge_drift)
        before[name], after[name] = old, frame
    assert max_edge_drift <= 2.5, (kind,max_edge_drift)
    page, atlas_text = pack(after,Path(texture).name)
    for key in ('width','height'):
        rig['skeleton'][key] = scaled(rig['skeleton'][key])
    attachments = rig['skins'][0]['attachments']['frame']
    for region in attachments.values():
        for key in ('x','y','width','height'):
            region[key] = scaled(region[key])
    assert rig['animations'] == old_rig['animations']
    metrics = {key:[scaled(v) for v in value] if isinstance(value,list) else scaled(value)
               for key,value in spec['metrics'].items()}
    calibration = {**spec['calibration'],'artScale':factor}
    for key in ('scale','targetTextureHeight','textureBodyHeight'):
        if key in calibration:
            calibration[key] = scaled(calibration[key])
    if 'metrics' in calibration:
        calibration['metrics'] = metrics
    board = Image.new('RGB',(1040,372),'#273a33')
    picture(board,before,old_attachments,.145,165,'100%')
    picture(board,after,attachments,.145,344,f'{factor:.0%}')
    board.save(output / (kind+'-before-after.png'))
    buffer = io.BytesIO()
    page.save(buffer,format='PNG',optimize=True)
    content = {texture:buffer.getvalue(),atlas:atlas_text,rig_file:json_bytes(rig,source[rig_file])}
    record = {
        'art_source':'existing', 'factor':factor, 'pivot':'existing Spine root', 'frames':spec['frames'],
        'rasterInput':spec.get('sourceFrames','approved atlas frames'),
        'sourceAtlas':list(old_page.size), 'outputAtlas':list(page.size),
        'maxAlphaEdgeDriftTexturePixels':round(max_edge_drift,4), 'timelinesIdentical':True,
        'metrics':metrics, 'calibration':calibration, 'hashes':{name:digest(raw) for name,raw in content.items()},
    }
    return content, record


def register(name, raw):
    hash_value = digest(raw)
    master = MASTERS / hash_value / Path(name).name
    master.parent.mkdir(parents=True,exist_ok=True)
    if master.exists():
        assert master.read_bytes() == raw
    else:
        master.write_bytes(raw)
    return hash_value, master.relative_to(PROJECT).as_posix()


def install(content, specs, records):
    active = read(ACTIVE)
    pixels = read(PROJECT / PIXELS)
    manifest = read(MANIFEST)
    for kind, record in records.items():
        entry = active['monsters'][kind]
        assert pixels['monsters'][kind] == entry['metrics']
        for name, expected in specs[kind]['baseline'].items():
            current = digest((PROJECT/name).read_bytes())
            assert current == entry['files'][name] and current in (
                expected, record['hashes'][name], specs[kind]['supersededWorkInProgress'].get(name)), name
            entry['files'][name], entry['masters'][name] = register(name,content[name])
        entry.update(metrics=record['metrics'],currentCalibration=record['calibration'],
                     sizeRevision=REVISION.relative_to(PROJECT).as_posix())
        pixels['monsters'][kind] = record['metrics']
    content[PIXELS] = json_bytes(pixels, PROJECT / PIXELS)
    hash_value, master = register(PIXELS,content[PIXELS])
    row = next(r for r in active['dataReceipts'] if r['runtime']==PIXELS)
    row.update(master=master,sha256=hash_value)
    manifest_rows = {r['path'].replace('\\','/'):r for r in manifest['resources']}
    affected = dict(content)
    for name in ('assets/scripts/MapMonsterSpawns.ts','assets/scripts/FieldPopulation.ts'):
        if name in manifest_rows:
            affected[name]=(PROJECT/name).read_bytes()
    for name,raw in affected.items():
        row = manifest_rows[name]
        hash_value = digest(raw)
        row.update(sha256=hash_value,source=(PROJECT/name).as_posix(),sourceSha256=hash_value)
    for name,raw in content.items():
        (PROJECT/name).write_bytes(raw)
    ACTIVE.write_bytes(json_bytes(active,ACTIVE))
    MANIFEST.write_bytes(json_bytes(manifest,MANIFEST))
    (REVISION/'receipt.json').write_bytes(json_bytes(records))


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('--install',action='store_true')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    specs=read(REVISION/'sources.json')
    content, reports={}, {}
    for kind,spec in specs.items():
        files, reports[kind]=rescale(kind,spec,args.output)
        content.update(files)
    if args.install:
        install(content,specs,reports)
    (args.output/'asset-check.json').write_bytes(json_bytes(reports))
    for kind,record in reports.items():
        print(kind,record['factor'],record['sourceAtlas'],'->',record['outputAtlas'],record['maxAlphaEdgeDriftTexturePixels'])

