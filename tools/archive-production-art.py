import argparse
import hashlib
import json
import os
import shutil
import struct
from pathlib import Path


PROJECT = Path(__file__).resolve().parents[1]
RES = PROJECT / 'assets/resources'
MON = PROJECT / 'art-source/monsters'
REPORT = PROJECT / 'reports'
OUT = PROJECT.parent / 'outputs'
DEMO = PROJECT.parent / 'Demo'
ARCHIVE = PROJECT / 'art-source/preserved-20261118'
ACTIONS = ('idle', 'move', 'attack')


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def checked_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        if path.read_bytes() != data:
            raise ValueError(f'Refusing to replace {path}')
        return
    with path.open('xb') as stream:
        stream.write(data)


def build(root):
    files = {}
    equipment = {}
    monsters = {}

    def save(source, relative, expected=None):
        relative = Path(relative).as_posix()
        target = root / relative
        checksum = digest(source)
        if expected is not None and checksum != expected:
            raise ValueError(f'Source mismatch: {source}')
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists():
            with source.open('rb') as src, target.open('xb') as dst:
                shutil.copyfileobj(src, dst)
        if digest(target) != checksum:
            raise ValueError(f'Archive mismatch: {target}')
        row = {'source': str(source.resolve()), 'sha256': checksum, 'bytes': target.stat().st_size}
        if target.suffix.lower() == '.png':
            with target.open('rb') as stream:
                head = stream.read(24)
            if head[:8] != b'\x89PNG\r\n\x1a\n':
                raise ValueError(f'Invalid PNG: {target}')
            row['pixels'] = struct.unpack('>II', head[16:24])
        if target.suffix.lower() == '.mp4':
            with target.open('rb') as stream:
                if stream.read(12)[4:8] != b'ftyp':
                    raise ValueError(f'Invalid MP4: {target}')
        if relative in files and files[relative] != row:
            raise ValueError(f'Duplicate output: {relative}')
        files[relative] = row
        return relative

    def catalog(filename, key='items'):
        return {row['id']: row for row in read(RES / 'data' / filename)[key]}

    bag = catalog('backpack-catalog.json')
    stones = catalog('recovery-stones.json')
    icons = read(PROJECT / 'art-source/ui/inventory-redesign-20261110/registration.json')['receipts']
    if set(bag) != {row['id'] for row in icons}:
        raise ValueError('Backpack receipts no longer match catalog')
    def icon(item, source, expected, runtime_hash):
        key = item['id']; base = Path('equipment/icons') / item['kind'] / key
        equipment[key] = {'name': item['name'], 'kind': item['kind'], 'equipId': item['equipId'],
                          'approved': save(PROJECT/source, base/'approved.png', expected),
                          'inGame': save(RES/(item['texture']+'.png'), base/'in-game.png', runtime_hash)}
    for row in icons:
        icon(bag[row['id']], row['source'], row['sourceSha256'], row['sha256'])
    for row in read(PROJECT / 'art-source/accessories/recovery-stones-installed-20261104/registration.json')['receipts']:
        item = next(item for item in stones.values() if item['rank'] == row['tier'])
        master = Path(row['master']); icon(item, master.with_name('approved-'+master.name), row['approvedSha256'], row['sha256'])
    if set(equipment) != set(bag) | set(stones):
        raise ValueError('Missing equipment')
    weapons = catalog('weapon-catalog.json', 'weapons')
    recipes = read(PROJECT/'art-source/weapons/weapon-handheld-four-pixels-20261105/recipe.json')['weapons']
    if set(weapons) != {row['id'] for row in recipes}:
        raise ValueError('Missing weapon master')
    for row in recipes:
        key = row['id']; base = Path('equipment/worn-weapons') / key
        item = next(item for item in equipment.values() if item['equipId'] == key)
        item['wornPrototype'] = save(PROJECT/row['master'], base/'prototype.png', row['masterSha256'])
        item['wornTexture'] = save(RES/(weapons[key]['texture']+'.png'), base/'in-game.png')
    for key, row in catalog('outfit-art.json', 'outfits').items():
        item = next(item for item in equipment.values() if item['equipId'] == key)
        base = Path('equipment/worn-outfits') / key
        receipt = DEMO/'art-source/outfits'/key/'replacement.json'
        reg = read(receipt)
        item['wornPrototype'] = save(DEMO/reg['master'], base/'prototype.png')
        item['designReceipt'] = save(receipt, base/'replacement.json')
        sources = {path for path in reg.get('extraSources', []) if isinstance(path,str) and path.lower().endswith('.png')}
        item['supplementaryDesigns'] = []
        for src in sorted(sources):
            source = DEMO/src; target = base/'design-inputs'/Path(src)
            if not source.is_file(): continue
            if not (root/target).exists() and len(str(root/target)) > 215:
                target = base/'design-inputs'/(hashlib.sha256(src.encode()).hexdigest()[:16]+'-'+source.name[-65:])
            item['supplementaryDesigns'].append(save(source,target))
        rig = RES/row['skeleton']; atlas = rig.with_suffix('.atlas')
        pages = [atlas.parent/line.strip() for line in atlas.read_text(encoding='utf-8-sig').splitlines() if line.strip().endswith('.png')]
        skeleton = next(src for src in (rig.with_suffix('.skel'),rig.with_suffix('.json')) if src.is_file())
        item['wornRig'] = [save(src,base/'rig'/src.name) for src in [skeleton,atlas,*pages]]
        if row['backAccessory']:
            back = row['backAccessory']; item['wornBack'] = save(RES/(back['texture']+'.png'),base/'back.png',back['spriteSha256'])

    active = read(MON/'frame-animation-active.json')['monsters']
    for key,row in active.items():
        base = Path('monsters')/key
        monsters[key] = {'videos': {}, 'imageInputs': [], 'currentRuntime': [], 'withoutVerifiedMP4': []}
        for src, sha in row['files'].items():
            if not src.endswith('.meta'):
                monsters[key]['currentRuntime'].append(save(PROJECT/src,base/'runtime'/Path(src).name,sha))
    def video(key, action, src, evidence, sha=None):
        if action in monsters[key]['videos']:
            raise ValueError(f'Duplicate action: {key}/{action}')
        if not Path(evidence).is_file():
            raise FileNotFoundError(evidence)
        monsters[key]['videos'][action] = {'file':save(src,Path('monsters')/key/'source-video'/(action+'.mp4'),sha), 'evidence':str(evidence)}
    def image(key, src, sha=None, name=None):
        monsters[key]['imageInputs'].append(save(src,Path('monsters')/key/'image-inputs'/(name or src.name),sha))
    fixed = {
        'deer': ([OUT/'deer-four-actions-20261113'/f'deer-{action}.mp4' for action in ACTIONS], MON/'deer-four-actions-20261113'),
        'bloodZombie': ([OUT/'blood-zombie-video-install-20261113'/(action+'.mp4') for action in ACTIONS], MON/'blood-zombie-video-install-20261113'),
        'sheep': ([MON/'sheep-video-install-20261113/sources'/name for name in ('sheep-idle-d2.mp4','sheep-move-d2.mp4','sheep-attack-clean.mp4')],MON/'sheep-video-install-20261113'),
        'scorpionSnake': ([MON/'scorpion-snake-four-actions-imagegen-20261112/creation'/f'{action}-source.mp4' for action in ACTIONS],MON/'scorpion-snake-four-actions-imagegen-20261112'),
        'evilCentipede': ([MON/'evil-pincer-four-actions-20261113/sources'/(action+'.mp4') for action in ACTIONS],MON/'evil-pincer-four-actions-20261113'),
        'niutoumo': ([PROJECT/'inputs/niutoumo'/f'niutoumo-{action}.mp4' for action in ('idle','move-small-arm','mace-attack')],MON/'niutoumo-four-actions-20261116/build.py'),
        'scorpion': ([Path.home()/'scorpion-loops-20261113'/action/f'scorpion-{action}.mp4' for action in ACTIONS[:2]]+[Path.home()/'scorpion-attack-20261113/scorpion-attack.mp4'],MON/'scorpion-four-actions-20261113/build.py'),
        'blackJawSpider': ([OUT/f'black-jaw-{action}-lite-20261113'/f'black-jaw-spider-{action}.mp4' for action in ACTIONS[:2]]+[OUT/'black-jaw-attack-lite-20261113-r2-prep/black-jaw-spider-attack-r2.mp4'],MON/'black-jaw-four-actions-20261113/process-videos.py'),
        'steelFangSpiderNew': ([OUT/f'steel-fang-new-angle-{action}-lite-20261113'/f'steel-fang-new-angle-{action}.mp4' for action in ACTIONS[:2]]+[OUT/'steel-fang-new-angle-attack-lite-20261113-user-retry1/steel-fang-new-angle-attack.mp4'],MON/'steel-fang-new-angle-four-actions-20261113'),
        'corpseKing': ([OUT/f'corpse-king-{action}-lite-20261113'/f'corpse-king-{action}.mp4' for action in ACTIONS[:2]]+[OUT/'corpse-king-attack-lite-20261113-frontonly-r4/corpse-king-attack.mp4'],OUT/'corpse-king-integration-20261113/build.py'),
        'demonDragonBruiser': ([OUT/f'molong-lishi-{folder}'/f'molong-lishi-{action}.mp4' for action,folder in zip(ACTIONS,('idle-lite-20261113-positive-r3-corrected','move-lite-20261113','attack-lite-20261113-green-r4'))],OUT/'molong-lishi-four-actions-20261113/process-videos.py'),
        'magicDragonLord': ([OUT/'demon-dragon-actions-prep-20261111'/(action+'.mp4') for action in ('idle','walk')],REPORT/'magic-dragon-live-integration-20261111/prepare-frames.py'),
    }
    for key,(paths,evidence) in fixed.items():
        if not evidence.is_file():
            evidence = next((evidence/name for name in ('receipt.json','registration.json','build.py') if (evidence/name).is_file()), MON/'frame-animation-active.json')
        receipt = read(evidence) if evidence.suffix=='.json' and evidence.name!='frame-animation-active.json' else {}
        for action,src in zip(ACTIONS,paths):
            expected = receipt.get('sourceVideos',{}).get(action) if isinstance(receipt,dict) else None
            if isinstance(expected,dict):
                expected = expected.get('sha256')
            video(key,action,src,evidence,expected if isinstance(expected,str) and len(expected)==64 else None)

    candidates = {}
    def locate(record):
        if not candidates:
            for folder in (REPORT, PROJECT/'inputs', OUT, Path('D:/art-output'), Path('D:/monster-masters-20261111'), Path('D:/game-art-output'), Path('D:/agent-sprite-forge/outputs')):
                for parent, dirs, names in os.walk(folder):
                    dirs[:] = sorted(sub for sub in dirs if sub.lower() not in {'node_modules','library','temp','build','before','.git','frames','frames-clean','frames-raw'})
                    for name in sorted(names):
                        if name.lower().endswith('.mp4'):
                            path = Path(parent)/name; candidates.setdefault(path.stat().st_size,[]).append(path)
        return next((path for path in candidates.get(record['bytes'],[]) if digest(path)==record['sha256']),None)
    def keyed(key, action, stage):
        meta = stage/'pipeline-meta.json'; record = read(meta)['video']; src = (stage/record['path']).resolve()
        if not src.is_file() or digest(src)!=record['sha256']:
            src = locate(record)
            if src is None: raise FileNotFoundError(f'{key}/{action}: {record}')
        video(key,action,src,meta,record['sha256'])
    stages = {'orc':'D:/art-output/orc-runtime-20261111','zumaStatue':'D:/art-output/statue-runtime-20261111',
              'whiteBoar':'D:/art-output/white-boar-current-integration-20261111','demonDragonBladesman':'D:/art-output/dragon-soldier-current-integration-20261111',
              'redBoar':REPORT/'red-boar-four-actions-current-20261111','womaGuard':REPORT/'woma-guard-current-integration-20261111',
              'womaWarlord':REPORT/'woma-warlord-current-integration-20261111','womaLeader':REPORT/'woma-four-actions-20261111',
              'huangquanLeader':REPORT/'huangquan-four-actions-20261111','zumaGuardian':REPORT/'hailuo-zuma-four-actions-prep-20261111'}
    for key,directory in stages.items():
        for action,name in zip(ACTIONS,('idle','walk','attack')):
            stage = Path(directory)/(name+'-keyed')
            if key=='zumaGuardian':
                stage = Path(directory)/('retake-plan-v2' if action=='attack' else '')/('processed-'+name+'-keyed')
            if action=='attack' and key=='womaGuard': stage = Path('D:/art-output/woma-guard-two-image-attack-runtime-20261111/attack-keyed')
            if action=='attack' and key=='womaLeader': stage = Path(directory)/'attack-v7-keyed'
            if action=='move' and key=='womaWarlord': stage = Path(directory)/'walk-dark-adapted'
            if action=='attack' and key=='huangquanLeader': stage = Path(directory)/'attack-v4-keyed'
            keyed(key,action,stage)
    receipt = REPORT/'zuma-2e79-runtime-20261111/input-hashes.json'
    for src,sha in read(receipt).items():
        src = Path(src)
        if src.suffix=='.mp4': video('zumaLeader',{'walk':'move'}.get(src.stem,src.stem),src,receipt,sha)
        else: image('zumaLeader',src,sha)
    stage = REPORT/'niumo-approved-lite4-prep-20261111'
    for action,name in zip(ACTIONS,('idle.mp4','walk.mp4','attack-revision-offline/attack.mp4')):
        video('niumoKing',action,stage/name,stage/'integration-engine/FINAL-REPORT.md')
    for row in read(REPORT/'magic-dragon-live-integration-20261111/verified-inputs.json')['frames']:
        image('magicDragonLord',Path(row['file']),row['sha256'])
    for key,src in [('scorpionSnake',MON/'scorpion-snake-four-actions-imagegen-20261112/creation/death-generated-original.png'),('evilCentipede',MON/'evil-pincer-four-actions-20261113/sources/death.png'),('huangquanLeader',REPORT/'huangquan-four-actions-20261111/death-six-generated.png'),('zumaGuardian',REPORT/'hailuo-zuma-four-actions-prep-20261111/image-death/raw-sheet.png')]:
        image(key,src)
    for key,row in monsters.items():
        sheet = MON/'frames-batch-20261110'/key/'generated.png'
        if not row['videos'] and sheet.exists(): image(key,sheet,name='historical-generated-sheet.png')
        row['withoutVerifiedMP4'] = [action for action in (*ACTIONS,'die') if action not in row['videos']]
    for key,folder in [('centipede','centipede-reference-20261110/source'),('scarecrow','scarecrow-reference-restart-20261110/source-left-original')]:
        for src in sorted((REPORT/folder).glob('*.png')): image(key,src)
    for filename in ('idle-hurt-sheet-v1.png','move-sheet-v1.png','attack-sheet-v1.png','die-sheet-v2.png'):
        image('redSnake',REPORT/'red-snake-v3-animation-20261111'/filename)
    manifest = {'version':1,'equipment':equipment,'monsters':monsters,'files':files}
    checked_write(root/'index.json',(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n').encode('utf8'))
    checked_write(root/'index.sha256',(digest(root/'index.json')+'  index.json\n').encode())


def verify(root):
    if digest(root/'index.json')!=(root/'index.sha256').read_text().split()[0]:
        raise ValueError('Archive index checksum mismatch')
    index = read(root/'index.json')
    for relative,record in index['files'].items():
        path = (root/relative).resolve()
        if not path.is_relative_to(root.resolve()) or path.stat().st_size!=record['bytes'] or digest(path)!=record['sha256']:
            raise ValueError(f'Verification failed: {relative}')
    videos = [len(row['videos']) for row in index['monsters'].values()]
    print(f"PASS: {len(index['equipment'])} equipment, {len(videos)} monsters, {sum(videos)} source clips across {sum(bool(count) for count in videos)} monsters, {len(index['files'])} verified files")


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['build','verify']); parser.add_argument('--archive', type=Path, default=ARCHIVE)
    args = parser.parse_args()
    if args.mode=='build': build(args.archive)
    verify(args.archive)
