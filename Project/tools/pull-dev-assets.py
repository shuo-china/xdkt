"""Download game and build inputs plus the attack originals, leaving archives on GitHub."""
import json
from pathlib import Path
import subprocess
import sys


project = Path(__file__).resolve().parents[1]
art = project / 'art-source'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


# The equipment verifier reads the approved sources as well as the runtime icons.
include = {'assets/**', 'web/**', 'tools/**', 'art-source/effects/**', 'art-source/accessories/**'}
icons = read(art / 'ui/inventory-icons-active.json')
for receipt in read(project / icons['source'])['receipts']:
    for field in ('master', 'previousRuntime', 'source'):
        path = receipt.get(field, '')
        if path.startswith('art-source/'):
            include.add(Path(path).parent.as_posix() + '/**')

# Only include immutable masters for current rigs. The other revisions are optional.
for entry in read(art / 'monsters/frame-animation-active.json')['monsters'].values():
    include.update(path for path in entry.get('masters', {}).values() if path.endswith('.png'))

for monster in read(art / 'monster-attacks.json'):
    for record in monster['files']:
        path = Path('art-source') / record['path']
        include.add((path.parent / '*.png' if path.suffix == '.png' else path).as_posix())

patterns = ','.join('Project/' + path for path in sorted(include))
subprocess.run(['git', 'lfs', 'pull', '--include=' + patterns, '--exclude='],
               cwd=project.parent, check=True)
for script, command in [('check-checkout.py', '--dev'), ('inventory-redesign.py', 'verify'),
                        ('monster-frame-batch.py', 'guard')]:
    subprocess.run([sys.executable, '-X', 'utf8', project / 'tools' / script, command],
                   cwd=project, check=True)
