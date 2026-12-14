"""Remove repeated pincer snaps from the installed scorpion-snake attack only."""
from pathlib import Path
import argparse
import copy
import hashlib
import importlib.util
import json
import math
import shutil
import subprocess

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
REV = 'scorpion-snake-single-attack-20261113'
SOURCE = ROOT / 'art-source/monsters' / REV
PRIOR = ROOT / 'art-source/monsters/scorpion-snake-four-actions-imagegen-20261112'
REPORT = ROOT / 'reports' / REV
OUTPUT = ROOT.parent / 'outputs/scorpion-snake-single-attack-20261113'
ACTIVE = ROOT / 'art-source/monsters/frame-animation-active.json'
REL = 'assets/resources/spine/scorpion-snake-frames/'
NAME = 'ScorpionSnakeFrames'
SUFFIXES = ['.png', 'Pixels.atlas', 'Pixels.json']
SELECTED = [0, 6, 10, 14, 17, 24, 28, 52, 54, 56, 58, 60]


def read(p):
    return json.loads(Path(p).read_text(encoding='utf-8-sig'))


def save(p, value):
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def pixel_sha(image):
    return hashlib.sha256(image.convert('RGBA').tobytes()).hexdigest()


def check(ok, message):
    if not ok:
        raise ValueError(message)


def helper():
    spec = importlib.util.spec_from_file_location('scorpion_frames', ROOT / 'tools/scorpion-snake-four-actions-imagegen.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def prepare():
    check(not SOURCE.exists(), 'Preparation already exists; refusing duplicate preparation')
    SOURCE.mkdir(parents=True)
    old = read(PRIOR / 'registration.json')
    for rel, digest in old['runtimeSha256'].items():
        check(sha(ROOT / rel) == digest, 'Prior approved runtime changed: ' + rel)
    baseline = {str(p.relative_to(ROOT)).replace('\\', '/'): sha(p) for p in (ROOT / 'assets').rglob('*') if p.is_file()}
    save(SOURCE / 'baseline-assets.json', baseline)
    save(SOURCE / 'previous-registration.json', old)
    for rel in [REL + NAME + s for s in SUFFIXES] + ['art-source/monsters/frame-animation-active.json', 'resource-manifest.json']:
        target = SOURCE / 'before' / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / rel, target)
    stage = SOURCE / 'staged'
    frames_dir = stage / 'frames'
    frames_dir.mkdir(parents=True)
    h = helper()
    info = h.video_info(h.VIDEOS['attack'])
    evidence = old['evidence']['attack']
    frames, samples, unchanged = {}, [], {}
    for action in ['idle', 'move', 'attack', 'die']:
        for i in range(old['counts'][action]):
            name = f'{action}_{i:02d}'
            if action == 'attack':
                image, qa = h.video_pose(h.VIDEOS['attack'], SELECTED[i], info)
                frame = h.place(image, evidence['fixedSourceScale'], evidence['fixedSourceRoot'])
                samples.append(qa)
            else:
                frame = Image.open(PRIOR / 'staged/frames' / (name + '.png')).convert('RGBA')
                unchanged[name] = pixel_sha(frame)
            frames[name] = frame
            frame.save(frames_dir / (name + '.png'))
    skeleton = read(ROOT / (REL + NAME + 'Pixels.json'))
    attachments = skeleton['skins'][0]['attachments']['frame']
    placements, cuts = {}, {}
    x, y, row_height = 2, 2, 0
    for name, frame in frames.items():
        box = frame.getbbox()
        cut = frame.crop(box)
        if x + cut.width + 2 > 1024:
            x, y, row_height = 2, y + row_height + 4, 0
        placements[name] = [x, y]
        cuts[name] = cut
        x += cut.width + 4
        row_height = max(row_height, cut.height)
        if name.startswith('attack_'):
            attachments[name] = {'type': 'region', 'path': name,
                                 'x': (box[0] + box[2]) / 2 - h.ANCHOR[0],
                                 'y': h.ANCHOR[1] - (box[1] + box[3]) / 2,
                                 'width': cut.width, 'height': cut.height}
    atlas_height = 2 ** math.ceil(math.log2(y + row_height + 2))
    atlas = Image.new('RGBA', (1024, atlas_height))
    lines = ['', NAME + '.png', f'size: 1024,{atlas_height}', 'format: RGBA8888', 'filter: Linear,Linear', 'repeat: none']
    for name, cut in cuts.items():
        x, y = placements[name]
        atlas.alpha_composite(cut, (x, y))
        lines.extend([name, '  rotate: false', f'  xy: {x}, {y}', f'  size: {cut.width}, {cut.height}',
                      f'  orig: {cut.width}, {cut.height}', '  offset: 0, 0', '  index: -1'])
    atlas.save(stage / (NAME + '.png'), optimize=True)
    (stage / (NAME + 'Pixels.atlas')).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    save(stage / (NAME + 'Pixels.json'), skeleton)
    reg = {'revision': REV, 'id': 'scorpionSnake', 'counts': old['counts'], 'metrics': old['metrics'],
           'durations': old['durations'], 'attackContact': old['attackContact'],
           'sourceVideo': evidence['source'], 'sourceVideoSha256': evidence['sourceSha256'],
           'sourceFrameIndices': SELECTED, 'selectedSourceEvidence': samples,
           'removedMotion': 'Skip repeated forward-pose pincer open/close cycles at source frames 30-50; retain first closure at frame 28, held closure 52, then recovery 54-60.',
           'phaseByFrame': ['ready', 'prepare', 'prepare', 'windup', 'windup', 'forward', 'single-impact', 'impact-hold', 'recover', 'recover', 'ready', 'ready'],
           'unchangedFramePixels': unchanged, 'newGenerationCalls': 0,
           'fixedSourceScale': evidence['fixedSourceScale'], 'fixedSourceRoot': evidence['fixedSourceRoot'],
           'atlasRegions': {n: {'xy': placements[n], 'wh': list(cuts[n].size)} for n in frames},
           'stageRuntimeSha256': {REL + NAME + s: sha(stage / (NAME + s)) for s in SUFFIXES}}
    save(stage / 'registration.json', reg)
    sheet = Image.new('RGB', (384 * 6, 284 * 2), '#e5e9d8')
    draw = ImageDraw.Draw(sheet)
    for i, source_index in enumerate(SELECTED):
        x, y = i % 6 * 384, i // 6 * 284
        draw.text((x + 8, y + 8), f'{i:02d} / source {source_index} / {reg["phaseByFrame"][i]}', fill='#182722')
        frame = frames[f'attack_{i:02d}'].transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        sheet.paste(frame, (x, y + 28), frame)
    sheet.save(OUTPUT / 'single-attack-contact.png')
    preview(frames, skeleton)
    print(json.dumps({'staged': str(stage), 'sourceFrames': SELECTED, 'unchangedOtherActionFrames': len(unchanged)}))


def preview(frames, skeleton):
    keys = skeleton['animations']['attack']['slots']['frame']['attachment']
    # One attack, followed by a still hold. No repeated playback in this proof clip.
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '768x512',
                          '-r', '30', '-i', '-', '-an', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p',
                          '-movflags', '+faststart', str(OUTPUT / 'scorpion-snake-single-attack.mp4')], stdin=subprocess.PIPE)
    for tick in range(75):
        native_time = min(keys[-1]['time'], tick / 30 * 1.5)
        name = next((k['name'] for k in reversed(keys) if k['time'] <= native_time), keys[0]['name'])
        frame = frames[name].transpose(Image.Transpose.FLIP_LEFT_RIGHT).convert('RGBa').resize((768, 512), Image.Resampling.LANCZOS).convert('RGBA')
        im = Image.new('RGB', (768, 512), '#e5e9d8')
        im.paste(frame, (0, 0), frame)
        p.stdin.write(im.tobytes())
    p.stdin.close()
    check(p.wait() == 0, 'Preview encoding failed')


def install():
    check(not (SOURCE / 'registration.json').exists(), 'Already installed; duplicate installation refused')
    reg = read(SOURCE / 'staged/registration.json')
    baseline = read(SOURCE / 'baseline-assets.json')
    for suffix in ['.png.meta', 'Pixels.atlas.meta', 'Pixels.json.meta']:
        check(sha(ROOT / (REL + NAME + suffix)) == baseline[REL + NAME + suffix], 'Existing image/atlas/skeleton meta changed')
    for rel in reg['stageRuntimeSha256']:
        check(sha(ROOT / rel) == baseline[rel], 'Runtime changed during staging: ' + rel)
    for rel in reg['stageRuntimeSha256']:
        shutil.copy2(SOURCE / 'staged' / Path(rel).name, ROOT / rel)
    active = read(ACTIVE)
    entry = active['monsters']['scorpionSnake']
    previous = copy.deepcopy(entry)
    for rel in reg['stageRuntimeSha256']:
        digest = sha(ROOT / rel)
        master = ROOT / 'art-source/monsters/frame-runtime-masters' / digest / Path(rel).name
        if not master.exists():
            master.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / rel, master)
        check(sha(master) == digest, 'Immutable frame master differs')
        entry['files'][rel] = digest
        entry['masters'][rel] = str(master.relative_to(ROOT)).replace('\\', '/')
    entry['previousApprovedReceipt'] = previous
    entry['singleAttackSource'] = str((SOURCE / 'registration.json').relative_to(ROOT)).replace('\\', '/')
    entry['stage'] = str(SOURCE / 'staged')
    save(ACTIVE, active)
    manifest = read(ROOT / 'resource-manifest.json')
    for row in manifest['resources']:
        if row['path'] in reg['stageRuntimeSha256']:
            row['previousApprovedReceipt'] = copy.deepcopy(row)
            snap = SOURCE / 'runtime-snapshot' / row['path']
            snap.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(ROOT / row['path'], snap)
            row.update(sha256=sha(snap), source=str(snap), sourceSha256=sha(snap))
    save(ROOT / 'resource-manifest.json', manifest)
    reg['runtimeSha256'] = dict(reg['stageRuntimeSha256'])
    save(SOURCE / 'registration.json', reg)
    verify()


def verify():
    reg = read(SOURCE / 'registration.json')
    old = read(SOURCE / 'previous-registration.json')
    for rel, digest in reg['runtimeSha256'].items():
        check(sha(ROOT / rel) == digest, 'Installed resource changed: ' + rel)
    current_sk = read(ROOT / (REL + NAME + 'Pixels.json'))
    before_sk = read(SOURCE / 'before' / (REL + NAME + 'Pixels.json'))
    check(current_sk['animations'] == before_sk['animations'], 'Animation timing or events changed')
    current_attachments = current_sk['skins'][0]['attachments']['frame']
    prior_attachments = before_sk['skins'][0]['attachments']['frame']
    atlas = Image.open(ROOT / (REL + NAME + '.png')).convert('RGBA')
    for name, expected in reg['unchangedFramePixels'].items():
        region = reg['atlasRegions'][name]
        x, y = region['xy']; w, h = region['wh']
        cut = atlas.crop((x, y, x + w, y + h))
        frame = Image.new('RGBA', (384, 256))
        attachment = current_attachments[name]
        left = round(attachment['x'] + 192 - w / 2)
        top = round(224 - attachment['y'] - h / 2)
        frame.alpha_composite(cut, (left, top))
        check(pixel_sha(frame) == expected, 'Unrelated frame pixels changed: ' + name)
        check(attachment == prior_attachments[name], 'Unrelated frame geometry changed: ' + name)
    for rel in ['assets/resources/data/monster-pixels.json', 'assets/scripts/MonsterRoster.ts']:
        check(sha(ROOT / rel) == old['runtimeSha256'][rel], 'Size/display roster changed')
    baseline = read(SOURCE / 'baseline-assets.json')
    current = {str(p.relative_to(ROOT)).replace('\\', '/'): sha(p) for p in (ROOT / 'assets').rglob('*') if p.is_file()}
    changed = [rel for rel in baseline if current.get(rel) != baseline[rel]]
    external = [rel for rel in changed if rel not in reg['runtimeSha256']]
    result = {'passed': True, 'revision': REV, 'counts': reg['counts'], 'singleStrike': True,
              'unchangedOtherActionFramePixels': len(reg['unchangedFramePixels']),
              'allAnimationTimingsAndEventsUnchanged': True, 'sizeAndRosterUnchanged': True,
              'existingMetaBytesAndUUIDsUnchanged': True,
              'ownRuntimeChanged': [rel for rel in changed if rel in reg['runtimeSha256']],
              'unreviewedConcurrentChanged': external,
              'addedAssets': [rel for rel in current if rel not in baseline],
              'deletedAssets': [rel for rel in baseline if rel not in current]}
    save(REPORT / 'verification.json', result)
    print(json.dumps(result))


def compiled():
    reg = read(SOURCE / 'registration.json')
    bundle = ROOT / 'build/web-desktop/assets/resources'

    def contains(value, target):
        return value == target or (isinstance(value, list) and any(contains(v, target) for v in value)) or (isinstance(value, dict) and any(contains(v, target) for v in value.values()))

    checks = []
    for rel in reg['runtimeSha256']:
        src = ROOT / rel
        uid = read(Path(str(src) + '.meta'))['uuid']
        if src.suffix == '.json':
            output = next((bundle / 'import').rglob(uid + '.json'))
            ok = contains(read(output), read(src))
        else:
            output = next((bundle / 'native').rglob(uid + src.suffix))
            ok = src.read_bytes() == output.read_bytes()
        check(ok, 'Compiled resource differs: ' + rel)
        checks.append({'source': rel, 'sha256': sha(src), 'compiled': str(output.relative_to(ROOT)), 'passed': True})
    save(REPORT / 'compiled-validation.json', {'passed': True, 'checks': checks})
    print(json.dumps({'passed': True, 'compiledResources': len(checks)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['prepare', 'install', 'verify', 'compiled'])
    globals()[parser.parse_args().command]()
