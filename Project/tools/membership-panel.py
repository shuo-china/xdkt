"""Receipts and scoped validation for the UI-only membership upgrade panel."""
from pathlib import Path
import hashlib, json, shutil, sys

ROOT = Path(__file__).resolve().parents[1]
REV = 'membership-upgrade-panel-20261105'
SOURCE = ROOT / 'art-source/ui' / REV
REPORT = ROOT / 'reports' / REV
CHANGED = ['assets/scripts/PopupManager.ts', 'assets/scripts/PopupSkin.ts']
NEW = ['assets/scripts/MembershipUpgradePanel.ts', 'assets/scripts/MembershipUpgradePanel.ts.meta',
       'assets/resources/art/membership-upgrade-panel.meta',
       'assets/resources/art/membership-upgrade-panel/skin.png',
       'assets/resources/art/membership-upgrade-panel/skin.png.meta']
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

def inventory(root):
    return {p.relative_to(root).as_posix(): sha(p) for p in (root/'assets').rglob('*') if p.is_file()}

def prepare():
    target = REPORT/'before-manifest.json'
    if target.exists():
        raise RuntimeError('Baseline already exists; refusing to replace it')
    for path in CHANGED + ['tools/verify-resources.py', 'design-qa.md']:
        src = ROOT/path
        dst = REPORT/'before'/path
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.exists(): shutil.copy2(src, dst)
    write(target, {'project': inventory(ROOT), 'demo': inventory(ROOT.parent/'Demo')})
    print('Captured runtime baseline and affected source snapshots')

def register():
    approved = SOURCE/'approved-design.png'
    source = {'revision': REV, 'mode': 'ui-only',
              'approvedDesign': approved.relative_to(ROOT).as_posix(),
              'approvedDesignSha256': sha(approved),
              'selectedOption': 'First displayed image in the latest spacious revision set',
              'receipts': [{'runtime': NEW[3], 'master': (SOURCE/'generated/skin.png').relative_to(ROOT).as_posix(),
                            'sha256': sha(ROOT/NEW[3])}],
              'entry': 'Bottom navigation > 商店 > 会员升级',
              'rules': {'configured': False, 'membershipLevel': None, 'nextLevel': None,
                        'bonuses': None, 'probability': None, 'yuanbaoCost': None,
                        'currencySource': 'existing TopHud.values.yuanbao, read only',
                        'writesEquipment': False, 'writesCurrency': False, 'writesProgression': False,
                        'writesStorage': False},
              'dismiss': ['outside shade', 'Escape'], 'topRightClose': False,
              'runtimeFiles': CHANGED + NEW}
    write(SOURCE/'source.json', source)
    write(ROOT/'art-source/ui/membership-upgrade-active.json',
          {'revision': REV, 'source': (SOURCE/'source.json').relative_to(ROOT).as_posix()})
    for path in CHANGED + NEW:
        dst = SOURCE/'runtime'/path
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT/path, dst)
    verify()

def verify():
    source = json.loads((SOURCE/'source.json').read_text(encoding='utf-8'))
    assert sha(ROOT/source['approvedDesign']) == source['approvedDesignSha256']
    for receipt in source['receipts']:
        assert sha(ROOT/receipt['runtime']) == sha(ROOT/receipt['master']) == receipt['sha256']
    for path in NEW:
        assert sha(ROOT/path) == sha(SOURCE/'runtime'/path), path
    print('PASS: selected design, authored PNG bytes, and new runtime files')

def compiled():
    build = ROOT/'build/web-desktop'
    png = ROOT/NEW[3]
    matches = [str(p.relative_to(build)) for p in build.rglob('*.png') if sha(p) == sha(png)]
    assert matches, 'Membership PNG absent from compiled build'
    wanted = CHANGED + [NEW[0]]
    sources = {}
    for path in build.rglob('*.js.map'):
        data = json.loads(path.read_text(encoding='utf-8'))
        for name, content in zip(data.get('sources', []), data.get('sourcesContent', [])):
            if content is None: continue
            for runtime in wanted:
                if name.replace('\\', '/').endswith('/'+Path(runtime).name):
                    if content.replace('\r\n','\n') == (ROOT/runtime).read_text(encoding='utf-8'):
                        sources[runtime] = path.relative_to(build).as_posix()
    assert set(sources) == set(wanted), sources
    write(REPORT/'compiled.json', {'png': matches, 'sources': sources})
    print('PASS: compiled PNG and all three runtime sources match live files')

def scope():
    before = json.loads((REPORT/'before-manifest.json').read_text(encoding='utf-8'))
    result = {}
    for name, root in [('project', ROOT), ('demo', ROOT.parent/'Demo')]:
        after = inventory(root)
        old = before[name]
        result[name] = {'baseline': len(old), 'current': len(after),
                        'changed': [p for p in old if p in after and old[p] != after[p]],
                        'added': [p for p in after if p not in old], 'deleted': [p for p in old if p not in after]}
    result['owned'] = {'changed': CHANGED, 'added': NEW, 'deleted': []}
    result['otherChanges'] = {name: {kind: [p for p in data[kind] if name != 'project' or p not in CHANGED+NEW]
                                    for kind in ['changed','added','deleted']} for name,data in result.copy().items() if name in ['project','demo']}
    # Parallel work may legitimately replace unrelated runtime assets. Record it,
    # but only require files owned by this integration to remain present.
    assert all((ROOT/path).is_file() for path in CHANGED+NEW)
    write(REPORT/'scope.json', result)
    print(json.dumps(result, ensure_ascii=False))

if __name__ == '__main__':
    active = ROOT/'art-source/ui/membership-upgrade-active.json'
    if active.exists() and json.loads(active.read_text(encoding='utf-8-sig')).get('revision') in ('membership-redesign-20261115','membership-first-faithful-20261115'):
        command = sys.argv[1]
        if command not in ('verify', 'compiled', 'scope'):
            raise SystemExit('The membership presentation has a newer revision; this historical writer cannot replace it.')
        import subprocess
        latest=json.loads(active.read_text(encoding='utf-8-sig')).get('revision')
        tool='membership-first-faithful.py' if latest=='membership-first-faithful-20261115' else 'membership-redesign.py'
        raise SystemExit(subprocess.call([sys.executable, '-X', 'utf8', str(ROOT/'tools'/tool), 'compiled' if command == 'compiled' else 'verify']))
    {'prepare': prepare, 'register': register, 'verify': verify, 'compiled': compiled, 'scope': scope}[sys.argv[1]]()
