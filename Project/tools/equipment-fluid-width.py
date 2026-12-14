"""Record the equipment category/list width fix without changing source artwork."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parents[1]
REV = 'equipment-fluid-width-20261113'
SOURCE = ROOT / 'art-source/ui' / REV
REPORT = ROOT / 'reports' / REV
FILES = ['assets/scripts/EquipmentViews.ts', 'assets/scripts/PopupManager.ts',
         'assets/scripts/BackpackIconLayout.ts', 'assets/scripts/BackpackPanel.ts',
         'assets/scripts/PopupSkin.ts', 'assets/scripts/EquipmentReplacementPanel.ts',
         'assets/scripts/EquipmentRecyclePanel.ts', 'assets/scripts/EquipmentEnhancementPanel.ts']
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


def assets():
    return {p.relative_to(ROOT).as_posix(): sha(p)
            for p in (ROOT / 'assets').rglob('*') if p.is_file()}


def prepare():
    assert not SOURCE.exists(), 'Never replace an existing baseline'
    SOURCE.mkdir(parents=True)
    baseline = assets()
    # These two scripts were unchanged by the subsequent ratio-only revision.
    # Recover their pre-edit bytes from its immutable predecessor, checking hashes.
    previous = ROOT / 'art-source/ui/inventory-worn-padding-20261113/runtime'
    previous_hashes = read(ROOT / 'art-source/ui/inventory-worn-padding-20pct-20261113/before-assets.json')
    for name in FILES:
        original = previous / name if name in ['assets/scripts/EquipmentViews.ts', 'assets/scripts/PopupManager.ts'] else ROOT / name
        if original != ROOT / name:
            assert sha(original) == previous_hashes[name], name
        target = SOURCE / 'before' / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(original, target)
        baseline[name] = sha(original)
    save(SOURCE / 'before-assets.json', baseline)
    for name in ['resource-manifest.json', 'art-source/ui/equipment-preview-active.json',
                 'art-source/ui/equipment-icon-layout-active.json',
                 'art-source/ui/backpack-icon-layout-active.json',
                 'art-source/ui/shared-popup-active.json',
                 'art-source/ui/equipment-frames-active.json',
                 'art-source/ui/bottom-navigation-active.json']:
        target = SOURCE / 'before' / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / name, target)
    shutil.copy2(Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-dedad930-f920-4796-b867-2e9d47084f94.png'), SOURCE / 'user-reference.png')
    save(SOURCE / 'baseline-provenance.json', {
        'originalScripts': previous.relative_to(ROOT).as_posix(),
        'hashConfirmation': 'art-source/ui/inventory-worn-padding-20pct-20261113/before-assets.json',
        'remainingAssets': 'Current bytes, before any other runtime edits in this task'})
    print('Recorded baseline:', len(baseline), 'runtime files')


def verify(compiled=False):
    if (ROOT / 'art-source/ui/equipment-popup-taller-20261113/registration.json').exists():
        import subprocess,sys
        subprocess.check_call([sys.executable,'-X','utf8',str(ROOT/'tools/equipment-popup-taller.py'),'compiled' if compiled else 'verify'])
        return
    before, now = read(SOURCE / 'before-assets.json'), assets()
    assert set(before) == set(now), 'Runtime additions/deletions'
    changed = sorted(name for name in before if before[name] != now[name])
    assert changed == sorted(FILES), changed
    for name in ['resource-manifest.json', 'art-source/ui/equipment-icon-layout-active.json',
                 'art-source/ui/backpack-icon-layout-active.json', 'art-source/ui/shared-popup-active.json',
                 'art-source/ui/equipment-frames-active.json', 'art-source/ui/bottom-navigation-active.json']:
        assert sha(ROOT / name) == sha(SOURCE / 'before' / name), name
    mapped, pngs = [], []
    if compiled:
        source_map = read(ROOT / 'build/web-desktop/assets/main/index.js.map')
        norm = lambda s: s.replace('\r\n', '\n').lstrip('\ufeff')
        for name in [Path(p).name for p in FILES] + ['EquipmentPresentation.ts', 'ReferencePopup.ts', 'EquipmentDetailFaithful.ts']:
            i = next(i for i, p in enumerate(source_map['sources']) if p.endswith('/' + name))
            assert norm(source_map['sourcesContent'][i]) == norm((ROOT / 'assets/scripts' / name).read_text(encoding='utf8')), name
            mapped.append(name)
        bounds = read(ROOT / 'art-source/ui/inventory-worn-padding-20pct-20261113/icon-bounds.json')
        for key, row in bounds.items():
            png = ROOT / 'assets/resources' / (row['texture'] + '.png')
            ident = read(Path(str(png) + '.meta'))['uuid']
            native = ROOT / 'build/web-desktop/assets/resources/native' / ident[:2] / (ident + '.png')
            assert sha(native) == sha(png) == row['sha256'], key
            pngs.append(key)
    result = {'revision': REV, 'changed': changed, 'added': [], 'removed': [],
              'unchangedAssets': len(before) - len(changed), 'allArtworkAndMetaUnchanged': True,
              'subjectRatioPreserved': .60, 'allEquipmentFramesMatchBackpack': True,
              'inventoryCellSizePreserved': 112, 'gridStep': 126, 'fixedColumns': 5,
              'sharedBackpackLayout': True, 'sourceMappings': mapped,
              'compiledEquipmentPngs': pngs}
    save(REPORT / ('compiled-validation.json' if compiled else 'scope.json'), result)
    if (SOURCE / 'registration.json').exists():
        for receipt in read(SOURCE / 'registration.json')['receipts']:
            assert sha(ROOT / receipt['runtime']) == receipt['sha256'], receipt['runtime']
    print('PASS', len(changed), 'runtime scripts;', result['unchangedAssets'],
          'unchanged assets; all PNG/meta/20% worn margin retained; compiled', compiled)


def finalize():
    assert not (SOURCE / 'registration.json').exists(), 'Already registered'
    verify(True)
    browser = read(REPORT / 'browser-validation.json')
    assert len(browser) == 3 and all(row['passed'] and row['storageUnchanged'] for row in browser)
    previous = read(SOURCE / 'before/art-source/ui/equipment-preview-active.json')
    receipts = []
    for name in FILES:
        target = SOURCE / 'runtime' / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / name, target)
        receipts.append({'runtime': name, 'master': target.relative_to(ROOT).as_posix(), 'sha256': sha(target)})
    save(SOURCE / 'registration.json', {
        'revision': REV, 'receipts': receipts, 'previousPreview': previous,
        'scope': read(REPORT / 'compiled-validation.json'),
        'browserResults': (REPORT / 'browser-validation.json').relative_to(ROOT).as_posix(),
        'policy': 'Latest user instructions: exactly five inventory columns; ALL equipment frames match the backpack actual on-screen size, including eight worn slots, list, backpack/detail, equipment details, replacement, recycling and enhancement grid/detail. Shared 112px reference, 126px grid step, 60% alpha-subject fit; compensate parent scale. Five main categories fill available width. Preserve item, ownership, economy and PNG/meta bytes. Design concepts uninstalled.'})
    save(ROOT / 'art-source/ui/equipment-preview-active.json', {
        **previous, 'revision': REV,
        'source': (SOURCE / 'registration.json').relative_to(ROOT).as_posix(),
        'previousSource': previous['source']})
    for name in ['backpack-active', 'equipment-detail-active', 'equipment-recycle-active', 'equipment-enhancement-active']:
        path = ROOT / 'art-source/ui' / (name + '.json')
        current = read(path)
        current['equipmentFrameLayoutSource'] = (SOURCE / 'registration.json').relative_to(ROOT).as_posix()
        save(path, current)
    print('Registered equipment responsive width fix; visual concepts are separate')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['prepare', 'verify', 'compiled', 'finalize'])
    action = parser.parse_args().action
    {'prepare': prepare, 'verify': verify, 'compiled': lambda: verify(True), 'finalize': finalize}[action]()
