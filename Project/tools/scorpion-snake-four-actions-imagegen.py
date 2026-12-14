"""Stage, install and verify the authorized four-action scorpion-snake artwork."""
from pathlib import Path
import argparse
import colorsys
import hashlib
import importlib.util
import json
import math
import shutil
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
REV = 'scorpion-snake-four-actions-imagegen-20261112'
SOURCE = ROOT / 'art-source/monsters' / REV
OUTPUT = ROOT.parent / 'outputs/scorpion-snake-death-installed-20261112'
STAGE = SOURCE / 'staged'
REPORT = ROOT / 'reports' / REV
ACTIVE = ROOT / 'art-source/monsters/frame-animation-active.json'
REL = 'assets/resources/spine/scorpion-snake-frames/'
NAME = 'ScorpionSnakeFrames'
CELL = (384, 256)
ANCHOR = (192, 224)
HEIGHT = 148
VIDEOS = {
    'idle': ROOT.parent / 'outputs/scorpion-snake-idle-move-20261112/scorpion-snake-idle.mp4',
    'move': ROOT.parent / 'outputs/scorpion-snake-idle-move-20261112/scorpion-snake-move.mp4',
    'attack': ROOT.parent / 'outputs/scorpion-snake-attack-fixed-backdrop-20261112/scorpion-snake-attack-fixed-backdrop.mp4',
}


def read(p):
    return json.loads(Path(p).read_text(encoding='utf-8-sig'))


def save(p, value):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def check(ok, message):
    if not ok:
        raise ValueError(message)


def resize_rgba(image, size):
    # Pillow RGBa performs the resampling on premultiplied colour.
    return image.convert('RGBa').resize(size, Image.Resampling.LANCZOS).convert('RGBA')


def components(alpha, minimum=12, ownership_gap=None):
    labels, count = ndimage.label(alpha > 12, np.ones((3, 3)))
    areas = np.bincount(labels.ravel())
    keep = areas >= minimum
    keep[0] = False
    if ownership_gap is not None and count:
        primary = 1 + int(np.argmax(areas[1:]))
        yy, xx = np.where(labels == primary)
        limits = (xx.min() - ownership_gap, yy.min() - ownership_gap,
                  xx.max() + ownership_gap, yy.max() + ownership_gap)
        for label in np.where(keep)[0]:
            ys, xs = np.where(labels == label)
            if xs.mean() < limits[0] or xs.mean() > limits[2] or ys.mean() < limits[1] or ys.mean() > limits[3]:
                keep[label] = False
    return alpha * keep[labels]


def video_info(p):
    d = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(p)]))
    return next(s for s in d['streams'] if s['codec_type'] == 'video')


def video_pose(p, index, info):
    w, h = info['width'], info['height']
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', f'{index / 24:.8f}', '-i', str(p),
                                   '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
    rgb = np.frombuffer(raw, np.uint8).reshape(h, w, 3).astype(float)
    border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3),
                             rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    delta = np.max(np.abs(rgb - bg), axis=2)
    # H3 left coloured key remnants around/in the creature while changing its backdrop.
    # The accepted master is entirely warm orange/cream/brown/red, with neutral eyes.
    # Reject only colours outside that envelope, then downsample the high-resolution
    # matte to recover subpixel alpha without carrying changing-colour clouds.
    foreign = (rgb[:, :, 1] > rgb[:, :, 0] + 6) | (rgb[:, :, 2] > rgb[:, :, 1] + 6)
    mask = (delta > 28) & ~foreign
    holes = ndimage.binary_fill_holes(mask) & ~mask
    labels, _ = ndimage.label(holes)
    sizes = np.bincount(labels.ravel())
    small = sizes <= 250
    small[0] = False
    mask |= small[labels] & ~foreign
    alpha = components(mask.astype(np.uint8) * 255, 24, ownership_gap=24).astype(float) / 255
    color = rgb.copy()
    color[alpha == 0] = 0
    rgba = np.dstack([color, alpha * 255]).round().astype(np.uint8)
    image = Image.fromarray(rgba)
    bbox = Image.fromarray(np.where(alpha > .5, 255, 0).astype(np.uint8)).getbbox()
    check(bbox is not None, 'Empty video matte')
    hue, saturation, value = colorsys.rgb_to_hsv(*(bg / 255))
    conflict = bool(10 < hue * 360 < 65 and saturation > .45)
    quality = {'sourceFrame': index, 'seconds': index / 24, 'backgroundRGB': bg.tolist(),
               'backgroundBorderDeviation': float(np.quantile(np.max(np.abs(border - bg), axis=1), .99)),
               'backgroundConflictsWithOrangeArmor': conflict, 'sourceBodyBounds': list(bbox)}
    return image, quality


def place(image, factor, root, ground_lock=False):
    bounds = image.getbbox()
    if ground_lock:
        root = (root[0], bounds[3])
    image = resize_rgba(image, (max(1, round(image.width * factor)), max(1, round(image.height * factor))))
    xy = (round(ANCHOR[0] - root[0] * factor), round(ANCHOR[1] - root[1] * factor))
    canvas = Image.new('RGBA', CELL)
    canvas.alpha_composite(image, xy)
    a = np.array(canvas)
    a[:, :, 3][a[:, :, 3] <= 8] = 0
    a[a[:, :, 3] == 0] = 0
    canvas = Image.fromarray(a)
    # Existing scorpionSnake actor uses a left-facing texture and mirrors at runtime.
    canvas = canvas.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    bounds = canvas.getbbox()
    check(bounds and bounds[0] > 3 and bounds[1] > 3 and bounds[2] < CELL[0] - 3 and bounds[3] < CELL[1] - 3,
          'Frame touches the fixed sprite canvas; nothing may be silently cropped')
    return canvas


def build():
    check(not (SOURCE / 'registration.json').exists(), 'Already installed; staging rebuild refused')
    STAGE.mkdir(exist_ok=True)
    creation = SOURCE / 'creation'
    creation.mkdir(exist_ok=True)
    for name, p in VIDEOS.items():
        shutil.copy2(p, creation / f'{name}-source.mp4')
    for name in ['death-generated-original.png', 'death-prompt.txt', 'catalog-death-d2-reference.png']:
        shutil.copy2(OUTPUT / name, creation / name)
    shutil.copy2(ROOT.parent / 'outputs/scorpion-snake-attack-video-20261112/master-original.png', creation / 'master-original.png')
    original = read(ROOT / (REL + NAME + 'Pixels.json'))
    frames, evidence = {}, {}
    desired = {'idle': [0] + [.3 + i * 2.7 / 8 for i in range(1, 8)],
               'move': [1.0 + i * .96 / 12 for i in range(12)],
               'attack': [0, .16, .30, .43, .55, .70, 1.0, 1.2, 1.4, 1.6, 1.83, 2.1]}
    for action, times in desired.items():
        info = video_info(VIDEOS[action])
        cache = {}

        def get(index):
            if index not in cache:
                cache[index] = video_pose(VIDEOS[action], index, info)
            return cache[index]

        first, first_qa = get(0)
        box = first_qa['sourceBodyBounds']
        factor = HEIGHT / (box[3] - box[1])
        root = ((box[0] + box[2]) / 2, box[3])
        for _ in range(4):
            b = place(first, factor, root).getbbox()
            measured = b[3] - b[1]
            if measured == HEIGHT:
                break
            factor *= HEIGHT / measured
        output_frames, rows = [], []
        previous_index = -1
        for time in times:
            candidate = round(time * 24)
            picked = None
            for offset in [0, 1, -1, 2, -2, 3, -3, 4, -4]:
                index = max(0, candidate + offset)
                if index <= previous_index:
                    continue
                image, qa = get(index)
                if qa['backgroundConflictsWithOrangeArmor'] or qa['backgroundBorderDeviation'] > 8:
                    continue
                picked = image, qa
                break
            check(picked is not None, f'{action}: no safe matte close to source time {time}')
            image, qa = picked
            previous_index = qa['sourceFrame']
            output_frames.append(place(image, factor, root))
            rows.append(qa)
        frames[action] = output_frames
        evidence[action] = {'source': str(VIDEOS[action]), 'sourceSha256': sha(VIDEOS[action]),
                            'fixedSourceScale': factor, 'fixedSourceRoot': root, 'selected': rows,
                            'backgroundTreatment': 'Per-frame border colour measured from the supplied video; changing flat backdrops removed, not carried into the game. Orange-conflicting backdrop frames excluded.',
                            'noNewGeneration': True}

    sheet = Image.open(creation / 'death-generated-original.png').convert('RGBA')
    check(sheet.width % 4 == 0 and sheet.height % 3 == 0, 'Death sheet grid is not exact')
    cw, ch = sheet.width // 4, sheet.height // 3
    cuts = []
    for i in range(12):
        cut = sheet.crop((i % 4 * cw, i // 4 * ch, (i % 4 + 1) * cw, (i // 4 + 1) * ch))
        a = np.array(cut)
        a[:, :, 3] = components(a[:, :, 3], 20, ownership_gap=8)
        a[a[:, :, 3] == 0] = 0
        cuts.append(Image.fromarray(a))
    box = cuts[0].getbbox()
    factor = HEIGHT / (box[3] - box[1])
    for _ in range(4):
        b = place(cuts[0], factor, (cw / 2, box[3]), ground_lock=True).getbbox()
        measured = b[3] - b[1]
        if measured == HEIGHT:
            break
        factor *= HEIGHT / measured
    frames['die'] = [place(cut, factor, (cw / 2, box[3]), ground_lock=True) for cut in cuts]
    evidence['die'] = {'source': str(creation / 'death-generated-original.png'),
                       'sourceSha256': sha(creation / 'death-generated-original.png'),
                       'art_source': 'built-in image_gen', 'generationCalls': 1, 'frames': 12,
                       'fixedSourceScale': factor, 'grid': [4, 3],
                       'registration': 'One scale for the entire death action; tail-coil ground contact aligned per cell to correct generated sheet-row baseline drift. No per-frame rescaling.',
                       'alphaCleanup': 'Drop alpha <=12 and disconnected components below 20 source pixels; downscale premultiplied; exported alpha <=8 cleared.'}

    frame_dir = STAGE / 'frames'
    frame_dir.mkdir(exist_ok=True)
    attachments, animations, entries = {}, {}, []
    all_images = []
    for action in ['idle', 'move', 'attack', 'die']:
        fs = frames[action]
        n = len(fs)
        check(2 <= n <= 12, 'Frame cap exceeded')
        duration = original['animations'][action]['slots']['frame']['attachment'][-1]['time']
        # Contact frame six at .6 native seconds / unchanged 1.5 track speed = .4s combat hit.
        times = [i * .6 / 6 if i <= 6 else .6 + (duration - .6) * (i - 6) / (n - 6) for i in range(n)] if action == 'attack' else [i * duration / n for i in range(n)]
        keys = []
        for i, frame in enumerate(fs):
            name = f'{action}_{i:02d}'
            frame.save(frame_dir / (name + '.png'))
            box = frame.getbbox()
            cut = frame.crop(box)
            all_images.append((name, cut))
            attachments[name] = {'type': 'region', 'path': name,
                                  'x': (box[0] + box[2]) / 2 - ANCHOR[0],
                                  'y': ANCHOR[1] - (box[1] + box[3]) / 2,
                                  'width': cut.width, 'height': cut.height}
            keys.append({'time': round(times[i], 6), 'name': name})
            entries.append({'name': name, 'action': action, 'index': i, 'alphaBounds': list(box),
                            'visibleHeight': box[3] - box[1], 'rgbaSha256': hashlib.sha256(frame.tobytes()).hexdigest()})
        keys.append({'time': duration, 'name': keys[0 if action in ('idle', 'move') else -1]['name']})
        animations[action] = {'slots': {'frame': {'attachment': keys}}}

    # Compact shelf packing with two transparent pixels on each side, no added runtime texture.
    placements = {}
    x, y, row_h = 2, 2, 0
    for name, im in all_images:
        if x + im.width + 2 > 1024:
            x, y, row_h = 2, y + row_h + 4, 0
        placements[name] = (x, y)
        x += im.width + 4
        row_h = max(row_h, im.height)
    atlas_h = 2 ** math.ceil(math.log2(y + row_h + 2))
    atlas = Image.new('RGBA', (1024, atlas_h))
    lines = ['', NAME + '.png', f'size: 1024,{atlas_h}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    for name, im in all_images:
        x, y = placements[name]
        atlas.alpha_composite(im, (x, y))
        lines.extend([name, '  rotate: false', f'  xy: {x}, {y}', f'  size: {im.width}, {im.height}',
                      f'  orig: {im.width}, {im.height}', '  offset: 0, 0', '  index: -1'])
    atlas.save(STAGE / (NAME + '.png'), optimize=True)
    (STAGE / (NAME + 'Pixels.atlas')).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    sk = {'skeleton': {'spine': '3.8.99', 'fps': 30, 'width': CELL[0], 'height': CELL[1]},
          'bones': [{'name': 'root'}], 'slots': [{'name': 'frame', 'bone': 'root', 'attachment': 'idle_00'}],
          'skins': [{'name': 'default', 'attachments': {'frame': attachments}}], 'animations': animations}
    save(STAGE / (NAME + 'Pixels.json'), sk)
    for suffix in ['.png.meta', 'Pixels.atlas.meta', 'Pixels.json.meta']:
        shutil.copy2(ROOT / (REL + NAME + suffix), STAGE / (NAME + suffix))
    union = [min(e['alphaBounds'][0] for e in entries), min(e['alphaBounds'][1] for e in entries),
             max(e['alphaBounds'][2] for e in entries), max(e['alphaBounds'][3] for e in entries)]
    first = entries[0]['alphaBounds']
    metrics = {'height': HEIGHT, 'width': first[2] - first[0], 'shadowX': -18,
               'shadowWidth': round((first[2] - first[0]) * .6, 3),
               'previewBounds': [union[0] - ANCHOR[0] - 8, ANCHOR[1] - union[3] - 8,
                                 union[2] - ANCHOR[0] + 8, ANCHOR[1] - union[1] + 8]}
    report = {'revision': REV, 'id': 'scorpionSnake', 'counts': {a: len(f) for a, f in frames.items()},
              'canvas': CELL, 'anchor': ANCHOR, 'authoredFacing': 'right', 'runtimeFacing': 'left',
              'texturePixelToNativeUnit': 1, 'targetVisiblePixels': HEIGHT,
              'catalogReference': read(SOURCE / 'preparation.json')['catalogReference'],
              'durations': {a: animations[a]['slots']['frame']['attachment'][-1]['time'] for a in animations},
              'attackContact': {'frame': 6, 'nativeTime': .6, 'unchangedTrackSpeed': 1.5, 'combatHitSeconds': .4},
              'metrics': metrics, 'evidence': evidence, 'entries': entries,
              'runtimeSha256': {REL + NAME + suffix: sha(STAGE / (NAME + suffix)) for suffix in ['.png', 'Pixels.atlas', 'Pixels.json']}}
    save(STAGE / 'registration.json', report)
    contact = Image.new('RGB', (CELL[0] * 6, (CELL[1] + 28) * 8), '#e5e9d8')
    draw = ImageDraw.Draw(contact)
    for row, action in enumerate(['idle', 'move', 'attack', 'die']):
        for i, frame in enumerate(frames[action]):
            x, y = i % 6 * CELL[0], (row * 2 + i // 6) * (CELL[1] + 28)
            draw.text((x + 10, y + 7), f'{action} {i:02d} / native pixels', fill='#182722')
            # Review facing is the user's original right-facing artwork.
            im = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            contact.paste(im, (x, y + 28), im)
    contact.save(OUTPUT / 'four-actions-contact.png')
    preview(frames, animations)
    print(json.dumps({'staged': str(STAGE), 'counts': report['counts'], 'metrics': metrics, 'atlasSize': atlas.size}))


def preview(frames, animations):
    width, height = 960, 720
    movie = OUTPUT / 'scorpion-snake-four-actions-preview.mp4'
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{width}x{height}',
                          '-r', '24', '-i', '-', '-an', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
                          '-movflags', '+faststart', str(movie)], stdin=subprocess.PIPE)
    for tick in range(24 * 6):
        t = tick / 24
        im = Image.new('RGB', (width, height), '#e5e9d8')
        d = ImageDraw.Draw(im)
        for k, action in enumerate(['idle', 'move', 'attack', 'die']):
            keys = animations[action]['slots']['frame']['attachment']
            duration = keys[-1]['time']
            at = t % (duration + (0 if action in ('idle', 'move') else .5))
            index = max(i for i, key in enumerate(keys[:-1]) if key['time'] <= min(at, duration))
            tile = frames[action][index].transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            tile = resize_rgba(tile, (576, 384))
            x, y = k % 2 * 480 - 48, k // 2 * 360
            im.paste(tile, (x, y - 25), tile)
            d.text((k % 2 * 480 + 20, y + 12), action + ' / right D2 / 148 px baseline', fill='#182722')
        p.stdin.write(im.tobytes())
    p.stdin.close()
    check(p.wait() == 0, 'Preview encoding failed')


def install():
    check(not (SOURCE / 'registration.json').exists(), 'Already installed; repeat installation is refused')
    staged = read(STAGE / 'registration.json')
    baseline = read(SOURCE / 'baseline-assets.json')
    owned = list(staged['runtimeSha256']) + ['assets/resources/data/monster-pixels.json']
    for rel in owned:
        check(sha(ROOT / rel) == baseline[rel], 'Target changed since preparation: ' + rel)
    extra = ['resource-manifest.json', str(ACTIVE.relative_to(ROOT)).replace('\\', '/')]
    for rel in owned + extra:
        target = SOURCE / 'before' / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, target)
    for rel in staged['runtimeSha256']:
        shutil.copy2(STAGE / Path(rel).name, ROOT / rel)
    metrics_path = ROOT / 'assets/resources/data/monster-pixels.json'
    metrics = read(metrics_path)
    metrics['monsters']['scorpionSnake'] = staged['metrics']
    save(metrics_path, metrics)
    active = read(ACTIVE)
    entry = active['monsters']['scorpionSnake']
    previous = json.loads(json.dumps(entry))
    for rel in entry['files']:
        check((ROOT / rel).exists(), 'Unexpected missing scorpion file')
        digest = sha(ROOT / rel)
        master = ROOT / 'art-source/monsters/frame-runtime-masters' / digest / Path(rel).name
        if not master.exists():
            master.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / rel, master)
        check(sha(master) == digest, 'Immutable master differs')
        entry['files'][rel] = digest
        entry.setdefault('masters', {})[rel] = str(master.relative_to(ROOT)).replace('\\', '/')
    entry['metrics'] = staged['metrics']
    entry['previousApprovedReceipt'] = previous
    entry['fourActionsImagegenSource'] = str((SOURCE / 'registration.json').relative_to(ROOT)).replace('\\', '/')
    entry['stage'] = str(STAGE)
    for row in active.get('dataReceipts', []):
        if row['runtime'] == 'assets/resources/data/monster-pixels.json':
            digest = sha(metrics_path)
            master = ROOT / 'art-source/monsters/frame-runtime-masters' / digest / metrics_path.name
            if not master.exists():
                master.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(metrics_path, master)
            row.update(sha256=digest, master=str(master.relative_to(ROOT)).replace('\\', '/'))
    save(ACTIVE, active)
    manifest = read(ROOT / 'resource-manifest.json')
    for row in manifest['resources']:
        if row['path'] in owned:
            row.setdefault('previousApprovedReceipt', {k: v for k, v in row.items() if k != 'previousApprovedReceipt'})
            source = SOURCE / 'runtime-snapshot' / row['path']
            source.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / row['path'], source)
            row.update(sha256=sha(source), source=str(source), sourceSha256=sha(source))
    save(ROOT / 'resource-manifest.json', manifest)
    receipt = {**staged, 'runtimeSha256': {rel: sha(ROOT / rel) for rel in owned},
               'before': 'before', 'userApprovalScope': 'User explicitly authorized all four actions and installation; no additional generation calls.'}
    save(SOURCE / 'registration.json', receipt)
    verify()


def verify():
    override = read(ACTIVE)['monsters']['scorpionSnake'].get('singleAttackSource')
    if override:
        spec = importlib.util.spec_from_file_location('single_attack', ROOT / 'tools/scorpion-snake-single-attack.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.verify()
    reg = read(SOURCE / 'registration.json')
    check(set(reg['counts']) == {'idle', 'move', 'attack', 'die'}, 'Wrong action set')
    check(all(0 < n <= 12 for n in reg['counts'].values()), 'Frame cap exceeded')
    for rel, digest in reg['runtimeSha256'].items():
        check(sha(ROOT / rel) == digest, 'Runtime differs: ' + rel)
    baseline = read(SOURCE / 'baseline-assets.json')
    current = {str(p.relative_to(ROOT)).replace('\\', '/'): sha(p) for p in (ROOT / 'assets').rglob('*') if p.is_file()}
    changed = [rel for rel, digest in baseline.items() if current.get(rel) != digest]
    additions = [rel for rel in current if rel not in baseline]
    external = [rel for rel in changed if rel not in reg['runtimeSha256']]
    sk = read(ROOT / (REL + NAME + 'Pixels.json'))
    check(set(sk['animations']) == {'idle', 'move', 'attack', 'die'}, 'Runtime action set differs')
    for action, n in reg['counts'].items():
        keys = sk['animations'][action]['slots']['frame']['attachment']
        check(len(keys) == n + 1, 'Wrong frame timeline count')
        check(keys[-1]['time'] == reg['durations'][action], 'Existing duration changed')
    check(sk['animations']['attack']['slots']['frame']['attachment'][6]['time'] == .6, 'Contact no longer matches .4s game hit')
    for suffix in ['.png.meta', 'Pixels.atlas.meta', 'Pixels.json.meta']:
        check(sha(ROOT / (REL + NAME + suffix)) == baseline[REL + NAME + suffix], 'Existing asset UUID/meta changed')
    report = {'passed': True, 'ownRuntimeChanged': [p for p in changed if p in reg['runtimeSha256']],
              'otherConcurrentChanged': external, 'otherConcurrentAdded': additions,
              'baselineFiles': len(baseline), 'currentFiles': len(current), 'counts': reg['counts'],
              'metaUUIDPreserved': True, 'targetPixels': HEIGHT, 'combatTSChangedByThisTask': False,
              'displayRosterTSChange': reg.get('displayRosterRevision')}
    save(REPORT / 'verification.json', report)
    print(json.dumps(report))


def compiled():
    override = read(ACTIVE)['monsters']['scorpionSnake'].get('singleAttackSource')
    if override:
        spec = importlib.util.spec_from_file_location('single_attack', ROOT / 'tools/scorpion-snake-single-attack.py')
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.compiled()
    reg = read(SOURCE / 'registration.json')
    bundle = ROOT / 'build/web-desktop/assets/resources'
    checks = []

    def contains(value, target):
        if value == target:
            return True
        if isinstance(value, list):
            return any(contains(v, target) for v in value)
        if isinstance(value, dict):
            return any(contains(v, target) for v in value.values())
        return False

    for rel in reg['runtimeSha256']:
        src = ROOT / rel
        if src.suffix == '.ts':
            continue
        uid = read(Path(str(src) + '.meta'))['uuid']
        if src.suffix == '.json':
            output = next((bundle / 'import').rglob(uid + '.json'))
            ok = contains(read(output), read(src))
        else:
            output = next((bundle / 'native').rglob(uid + src.suffix))
            ok = src.read_bytes() == output.read_bytes()
        check(ok, 'Compiled resource differs: ' + rel)
        checks.append({'source': rel, 'sha256': sha(src), 'compiled': str(output.relative_to(ROOT)), 'passed': True})
    source_map = ROOT / 'build/web-desktop/assets/main/index.js.map'
    mapping = read(source_map)
    text = (ROOT / 'assets/scripts/MonsterRoster.ts').read_text().replace('\r\n', '\n')
    candidates = [i for i, path in enumerate(mapping['sources']) if path.endswith('MonsterRoster.ts')]
    check(any(mapping['sourcesContent'][i].replace('\r\n', '\n') == text for i in candidates),
          'Complete compiled display-roster TS differs')
    result = {'passed': True, 'checks': checks, 'fullTypeScriptSourceMatch': 'MonsterRoster.ts; CRLF normalized only'}
    save(REPORT / 'compiled-validation.json', result)
    print(json.dumps(result))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['build', 'install', 'verify', 'compiled'])
    args = parser.parse_args()
    globals()[args.command]()
