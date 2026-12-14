"""Record and verify the equipment-only compact layout without replacing game art."""
from pathlib import Path
import hashlib
import json
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
REV = 'equipment-compact-double-grid-20261113'
SOURCE = ROOT / 'art-source/ui' / REV
REPORT = ROOT / 'reports' / REV
SCRIPT = 'assets/scripts/PopupManager.ts'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def assets():
    return {p.relative_to(ROOT).as_posix(): sha(p)
            for p in (ROOT / 'assets').rglob('*') if p.is_file()}


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


def prepare():
    if SOURCE.exists():
        raise SystemExit('Refusing to overwrite this revision or its before snapshot')
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    write(SOURCE / 'before-assets.json', assets())
    for relative in [SCRIPT, 'art-source/ui/equipment-preview-active.json', 'design-qa.md']:
        original = ROOT / relative
        if original.exists():
            target = SOURCE / 'before' / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(original, target)
    refs = {
        'selected-layout.png': Path('D:/Codex/Home/generated_images/01a1d0d8-f605-7863-81d3-2032735dd5c6/exec-61fe011c-06ef-4043-9439-f77a47ea79e0.png'),
        'approved-slot-order.png': Path('D:/Codex/Home/generated_images/01a1d0d8-f605-7863-81d3-2032735dd5c6/exec-a4866a7a-28ef-45c6-b53f-28df27b765b9.png'),
        'user-reference.png': Path('C:/Users/ADMINI~1/AppData/Local/Temp/codex-clipboard-cbab63b7-d96f-4edc-a68f-796a8bf8522b.png'),
    }
    for name, original in refs.items():
        shutil.copy2(original, SOURCE / name)
    print('Prepared immutable baseline:', len(assets()), 'runtime files')


def verify():
    if (ROOT / 'art-source/ui/equipment-fluid-width-20261113/registration.json').exists():
        import subprocess
        subprocess.check_call([sys.executable, '-X', 'utf8', str(ROOT / 'tools/equipment-fluid-width.py'), 'compiled'])
        return
    baseline = json.loads((SOURCE / 'before-assets.json').read_text(encoding='utf8'))
    current = assets()
    assert set(current) == set(baseline), 'Runtime additions or deletions'
    changed = [p for p in baseline if current[p] != baseline[p]]
    assert changed == [SCRIPT], changed
    registered = SOURCE / 'registration.json'
    if registered.exists():
        receipt = json.loads(registered.read_text(encoding='utf8'))
        assert current[SCRIPT] == receipt['sha256'] == sha(ROOT / receipt['master']), 'Registered runtime script changed'
    source = (ROOT / SCRIPT).read_text(encoding='utf8')
    assert "uiNode('PreviewBackdrop'" not in source and "skin.image('Courtyard'" not in source
    scope = {'revision': REV, 'changed': changed, 'added': [], 'removed': [],
             'unchanged': len(baseline) - len(changed), 'currentSha256': current[SCRIPT],
             'allArtAndMetaUnchanged': True}
    write(REPORT / 'scope.json', scope)
    mapping = json.loads((ROOT / 'build/web-desktop/assets/main/index.js.map').read_text(encoding='utf8'))
    checked = []
    normalize = lambda text: text.replace('\r\n', '\n').lstrip('\ufeff')
    for name, compiled in zip(mapping['sources'], mapping['sourcesContent']):
        if not name or not compiled:
            continue
        tail = name.replace('\\', '/').split('/assets/scripts/')[-1]
        actual = ROOT / 'assets/scripts' / tail
        if '/assets/scripts/' not in name.replace('\\', '/') or not actual.is_file():
            continue
        assert normalize(actual.read_text(encoding='utf8')) == normalize(compiled), name
        checked.append(tail)
    assert 'PopupManager.ts' in checked, 'Missing changed compiled source'
    write(REPORT / 'compiled.json', {'completeSourceMappings': checked, 'count': len(checked)})
    print('PASS: one runtime script,', scope['unchanged'], 'unchanged assets;', len(checked), 'complete compiled TS mappings')


if __name__ == '__main__':
    {'prepare': prepare, 'verify': verify}[sys.argv[1]]()
