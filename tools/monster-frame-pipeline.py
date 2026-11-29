"""Deterministic whole-raster animation packer. Never installs runtime resources.

python tools/monster-frame-pipeline.py CONFIG.json --out reports/REV/staged/ID
Requires Pillow. See reports/monster-frame-migration-20261110/pipeline.md.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import re
import uuid
from PIL import Image

ACTIONS = ('idle', 'move', 'attack', 'hurt', 'die')
NS = uuid.UUID('48917329-5813-54ce-ab20-053544681d8b')

def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))

def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def digest(data):
    return hashlib.sha256(data).hexdigest()

def require(ok, message):
    if not ok:
        raise ValueError(message)

def pack(config_path, out, project):
    config_path, out, project = Path(config_path).resolve(), Path(out).resolve(), Path(project).resolve()
    # Output is deliberately staged: even accidental --out assets/... is rejected.
    require(not out.is_relative_to(project / 'assets'), 'Output must not be inside runtime assets')
    require(not out.exists(), 'Output exists; select a new staging directory (no overwrites)')
    cfg = read(config_path)
    mid, revision = cfg['id'], cfg['revision']
    require(re.fullmatch(r'[A-Za-z][A-Za-z0-9_-]*', mid) is not None, 'Unsafe monster id')
    require(isinstance(revision, str) and bool(revision), 'revision required')
    require(set(cfg['actions']) == set(ACTIONS), 'Exactly idle/move/attack/hurt/die required')
    pixels_path = project / 'assets/resources/data/monster-pixels.json'
    metrics = read(pixels_path)['monsters'][mid]
    height = float(metrics['height'])
    require(math.isfinite(height) and height > 0, 'Invalid existing monster height')
    size = int(cfg.get('cellSize', 256))
    ground = int(cfg.get('groundY', size - 16))
    cols = int(cfg.get('columns', 8))
    floor = int(cfg.get('alphaFloor', 8))
    require(16 <= size <= 2048 and 0 < ground < size and 1 <= cols <= 16 and 0 <= floor < 255, 'Invalid packing settings')
    base = cfg.get('name', mid[0].upper() + mid[1:] + 'Frames')
    require(re.fullmatch(r'[A-Za-z][A-Za-z0-9]*', base) is not None, 'Unsafe resource name')
    all_frames, animations, hashes = [], {}, {}
    for action in ACTIONS:
        spec = cfg['actions'][action]
        frames = spec['frames']
        require(len(frames) == int(spec['expectedCount']) and len(frames) >= 2, action + ': incomplete action frames')
        dt = float(spec['secondsPerFrame'])
        require(math.isfinite(dt) and dt > 0, action + ': invalid frame duration')
        timeline = []
        for index, entry in enumerate(frames):
            source = (config_path.parent / entry['file']).resolve()
            with Image.open(source) as image:
                require(image.mode in ('RGBA', 'LA') or 'transparency' in image.info, str(source) + ': alpha channel required')
                cut = image.convert('RGBA')
            box = entry.get('crop', [0, 0, cut.width, cut.height])
            require(len(box) == 4 and all(isinstance(v, int) for v in box), 'Crop must contain four integers')
            require(0 <= box[0] < box[2] <= cut.width and 0 <= box[1] < box[3] <= cut.height, 'Crop outside source')
            cut = cut.crop(box)
            alpha = cut.getchannel('A').point(lambda x: 0 if x <= floor else x)
            cut.putalpha(alpha)
            # Canonicalize invisible RGB for hash comparisons.
            clean = Image.new('RGBA', cut.size)
            clean.paste(cut, (0, 0))
            clean.putdata([p if p[3] else (0, 0, 0, 0) for p in clean.getdata()])
            cut = clean
            bounds = cut.getbbox()
            require(bounds is not None, action + ': empty frame')
            if cfg.get('rejectEdgeTouch', True):
                require(bounds[0] > 0 and bounds[1] > 0 and bounds[2] < cut.width and bounds[3] < cut.height, action + ': artwork touches crop boundary')
            factor = float(entry.get('scale', 1))
            require(math.isfinite(factor) and 0 < factor <= 16, 'Invalid explicit source scale')
            # Aligned exports retain their common canvas and foot origin by default.
            # Tight crops require explicit opt-in and explicit placement, to avoid erasing jumps.
            if entry.get('trim', False):
                cut = cut.crop(bounds)
                require('position' in entry, 'Trimmed frames require explicit position')
            if factor != 1:
                cut = cut.resize((max(1, round(cut.width * factor)), max(1, round(cut.height * factor))), Image.Resampling.LANCZOS)
            xy = entry.get('position', [0, 0])
            require(len(xy) == 2 and all(isinstance(v, int) for v in xy), 'Position must contain two integers')
            require(xy[0] >= 0 and xy[1] >= 0 and xy[0] + cut.width <= size and xy[1] + cut.height <= size, 'Frame exceeds cell')
            frame = Image.new('RGBA', (size, size))
            frame.alpha_composite(cut, tuple(xy))
            authored = cfg.get('authoredFacing', 'left')
            runtime = cfg.get('runtimeFacing', authored)
            require(authored in ('left', 'right') and runtime in ('left', 'right'), 'Invalid facing')
            if authored != runtime:
                frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            bounds = frame.getbbox()
            frame_hash = digest(frame.tobytes())
            require(frame_hash not in hashes, f'{action}_{index:02}: duplicate whole frame of {hashes.get(frame_hash)}')
            name = f'{action}_{index:02d}'
            hashes[frame_hash] = name
            timeline.append({'time': round(index * dt, 6), 'name': name})
            all_frames.append((frame, {'name': name, 'action': action, 'index': index, 'source': str(source), 'sourceSha256': digest(source.read_bytes()), 'crop': box, 'sourceScale': factor, 'position': xy, 'alphaBounds': list(bounds), 'rgbaSha256': frame_hash}))
        timeline.append({'time': round(len(frames) * dt, 6), 'name': timeline[0 if action in ('idle', 'move') else -1]['name']})
        animations[action] = {'slots': {'frame': {'attachment': timeline}}}
    first_bounds = all_frames[0][0].getbbox()
    native_scale = height / (first_bounds[3] - first_bounds[1])
    rows = math.ceil(len(all_frames) / cols)
    atlas = Image.new('RGBA', (cols * size, rows * size))
    require(max(atlas.size) <= 8192, 'Atlas exceeds 8192px')
    lines = ['', base + '.png', f'size: {atlas.width},{atlas.height}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    attachments, entries = {}, []
    for n, (frame, entry) in enumerate(all_frames):
        x, y = n % cols * size, n // cols * size
        name = entry['name']
        atlas.alpha_composite(frame, (x, y))
        attachments[name] = {'type': 'region', 'path': name, 'x': 0, 'y': (ground - size / 2) * native_scale, 'width': size * native_scale, 'height': size * native_scale}
        lines += [name, '  rotate: false', f'  xy: {x}, {y}', f'  size: {size}, {size}', f'  orig: {size}, {size}', '  offset: 0, 0', '  index: -1']
        entries.append(dict(entry, packed=[x, y, size, size]))
    skeleton = {'skeleton': {'spine': '3.8.99', 'fps': 30, 'width': size * native_scale, 'height': size * native_scale}, 'bones': [{'name': 'root'}], 'slots': [{'name': 'frame', 'bone': 'root', 'attachment': 'idle_00'}], 'skins': [{'name': 'default', 'attachments': {'frame': attachments}}], 'animations': animations}
    # Identity includes monster + revision, never reused from deer or another monster.
    uid = lambda role: str(uuid.uuid5(NS, mid + '/' + revision + '/' + role))
    png_meta = read(project / 'assets/resources/spine/chicken/Chicken.png.meta')
    old = png_meta['uuid']
    png_meta = json.loads(json.dumps(png_meta).replace(old, uid('png')).replace('Chicken', base))
    for sub in png_meta['subMetas'].values():
        sub['userData']['wrapModeS'] = sub['userData']['wrapModeT'] = 'clamp-to-edge'
    output_meta = {base + '.png.meta': png_meta, base + 'Pixels.atlas.meta': {'ver': '1.0.0', 'importer': '*', 'imported': True, 'uuid': uid('atlas'), 'files': ['.atlas', '.json'], 'subMetas': {}, 'userData': {}}, base + 'Pixels.json.meta': {'ver': '1.2.7', 'importer': 'spine-data', 'imported': True, 'uuid': uid('json'), 'files': ['.json'], 'subMetas': {}, 'userData': {'atlasUuid': uid('atlas')}}}
    # Check against all existing main asset identities before emitting output.
    existing_ids = {read(p).get('uuid') for p in (project / 'assets').rglob('*.meta')}
    require(not ({uid(k) for k in ('png', 'atlas', 'json', 'folder')} & existing_ids), 'Asset UUID already installed; use a new revision')
    out.mkdir(parents=True)
    atlas.save(out / (base + '.png'))
    (out / (base + 'Pixels.atlas')).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    save(out / (base + 'Pixels.json'), skeleton)
    for filename, data in output_meta.items():
        save(out / filename, data)
    save(out / 'folder-meta.json', {'ver': '1.2.0', 'importer': 'directory', 'imported': True, 'uuid': uid('folder'), 'files': [], 'subMetas': {}, 'userData': {}})
    for frame, entry in all_frames:
        path = out / 'frames' / (entry['name'] + '.png')
        path.parent.mkdir(exist_ok=True)
        frame.save(path)
    union = [min(e['alphaBounds'][0] for e in entries), min(e['alphaBounds'][1] for e in entries), max(e['alphaBounds'][2] for e in entries), max(e['alphaBounds'][3] for e in entries)]
    report = {'passed': True, 'id': mid, 'revision': revision, 'renderer': 'whole-frame region swap; one fixed root and one fixed slot', 'directions': 'left/right via existing runtime horizontal mirror; only one raster facing authored', 'counts': {a: len(cfg['actions'][a]['frames']) for a in ACTIONS}, 'uniqueFrameHashes': len(hashes), 'nativeScale': native_scale, 'existingMetrics': metrics, 'existingMetricsFileSha256': digest(pixels_path.read_bytes()), 'firstIdleHeight': height, 'suggestedPreviewBounds': [(union[0] - size / 2) * native_scale, (ground - union[3]) * native_scale, (union[2] - size / 2) * native_scale, (ground - union[1]) * native_scale], 'referenceEvidence': cfg.get('referenceEvidence', {}), 'limitations': ['Structural validation does not certify art quality, reference identity, action semantics, timing, or game integration.', 'No runtime files, catalog, metrics, character or head assets modified.', 'Height is preserved from monster-pixels.json; original width is recorded, not forced by stretching new art.'], 'entries': entries}
    report['orientation'] = {'authoredFacing': cfg.get('authoredFacing', 'left'), 'runtimeFacing': cfg.get('runtimeFacing', cfg.get('authoredFacing', 'left')), 'wholeCanvasMirrored': cfg.get('authoredFacing', 'left') != cfg.get('runtimeFacing', cfg.get('authoredFacing', 'left'))}
    save(out / 'registration.json', report)
    save(out / 'config-used.json', cfg)
    return report

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('config', type=Path)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--project', type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    try:
        report = pack(args.config, args.out, args.project)
    except (ValueError, KeyError, OSError, TypeError) as exc:
        parser.exit(2, 'REJECTED: ' + str(exc) + '\n')
    print(json.dumps({k: report[k] for k in ('id', 'counts', 'uniqueFrameHashes', 'nativeScale', 'firstIdleHeight')}, ensure_ascii=False))

if __name__ == '__main__':
    main()
