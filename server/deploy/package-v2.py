"""Build a private archive without credentials, player data, QA output or dependencies."""
import argparse
import json
import time
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED

ROOT = Path(__file__).resolve().parents[2]
SERVER = ROOT / 'server'
VERSION = json.loads((SERVER / 'package.json').read_text(encoding='utf8'))['version']
PREFIX = 'Xiaodao-'
ALREADY_PACKED = {'.png', '.jpeg', '.jpg', '.mp3', '.webp', '.ogg', '.gz', '.zip', '.mp4', '.pvr'}


def paths(folder, pattern='*'):
    for f in sorted(folder.rglob(pattern)):
        if not f.is_file() or {'__pycache__', '.git', 'node_modules'}.intersection(f.parts):
            continue
        if f.name.startswith('.env') or f.suffix.lower() in {'.pfx', '.pem', '.key', '.pyc', '.log'}:
            continue
        if f.resolve() != f.absolute():
            raise ValueError('Unexpected link ' + str(f))
        yield f


def add(z, f, name=None):
    entry = ZipInfo(name or f.relative_to(ROOT).as_posix(), date_time=time.localtime()[:6])
    entry.compress_type = ZIP_STORED if f.suffix.lower() in ALREADY_PACKED else ZIP_DEFLATED
    z.writestr(entry, f.read_bytes())


def server_files(z):
    for item in ['.env.example', 'package.json', 'package-lock.json', 'README.md']:
        add(z, SERVER / item)
    for item in ['sql', 'deploy']:
        for f in paths(SERVER / item):
            add(z, f)


def build(out, source, overlay=False):
    subprocess.run([sys.executable, 'Project/tools/v2-rules.py'], cwd=ROOT, check=True)
    if overlay and source:
        raise ValueError('An IIS overlay contains compiled runtime files only')
    client = ROOT / 'Project'
    if (json.loads((client / 'package.json').read_text(encoding='utf8'))['version'] != VERSION or
            f"RELEASE='{VERSION}'" not in (client / 'assets/scripts/core/ProtocolV2.ts').read_text(encoding='utf8')):
        raise ValueError('Client/server release versions differ')
    out.mkdir(parents=True, exist_ok=True)
    kind = 'Server-IIS-Overlay' if overlay else ('Source' if source else 'Server')
    dest = out / (PREFIX + kind + '-v' + VERSION + '.zip')
    if dest.exists():
        raise FileExistsError('Use an empty output folder for each new build ' + str(dest))
    with TemporaryDirectory(dir=out) as temp:
        temp = Path(temp)
        stage = temp / dest.name
        with ZipFile(stage, 'w', allowZip64=True) as z:
            if overlay:
                for f in paths(SERVER / 'sql', '*.sql'):
                    add(z, f)
                # V1 deployments can still have src/ and tests/ after a merge.
                # Never let an npm entry point run those files against the upgraded DB.
                package = json.loads((SERVER / 'package.json').read_text(encoding='utf8'))
                scripts = {k: v for k, v in package['scripts'].items() if k.endswith(':prod')}
                scripts['start'] = scripts['dev'] = scripts['start:prod']
                scripts['check:binlog'] = scripts['check:binlog:prod']
                package['scripts'] = scripts
                z.writestr('server/package.json', json.dumps(package, ensure_ascii=False, indent=2) + '\n',
                           compress_type=ZIP_DEFLATED)
                add(z, SERVER / 'package-lock.json')
                add(z, SERVER / 'deploy' / 'web.config.iis.example', 'server/deploy/web.config.iis.v2.example')
                add(z, SERVER / 'deploy' / 'IIS-Upgrade.txt')
            else:
                server_files(z)
            if source:
                for item in ['tsconfig.json', 'tsconfig.build.json']:
                    add(z, SERVER / item)
                for item in ['server/src', 'server/tests', 'Project/assets', 'Project/tools',
                             'Project/web', 'Project/settings', 'Project/build-templates', 'Project/extensions']:
                    for f in paths(ROOT / item):
                        add(z, f)
                for item in ['package.json', 'package-lock.json', 'tsconfig.json', 'build-config.json',
                             'build-config.wechatgame.json', 'build.ps1', 'start.ps1', 'resource-manifest.json']:
                    add(z, ROOT / 'Project' / item)
            else:
                compiled = temp / 'dist'
                subprocess.run(['node', 'node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json',
                                '--outDir', str(compiled), '--sourceMap', 'false'], cwd=SERVER, check=True)
                for entry in ['server/src/index.js', 'server/src/roleStorageMaintenance.js',
                              'Project/assets/scripts/core/ProtocolV2.js']:
                    if not (compiled / entry).is_file():
                        raise ValueError('Unexpected build layout ' + entry)
                manifest_path = 'server/src/deployment.json'
                if overlay and not (compiled / manifest_path).is_file():
                    raise ValueError('Missing overlay guard')
                for f in paths(compiled):
                    if overlay and f.relative_to(compiled).as_posix() == manifest_path:
                        continue
                    add(z, f, 'server/dist/' + f.relative_to(compiled).as_posix())
                for f in paths(ROOT / 'Project/assets/resources/data', '*.json'):
                    add(z, f)
        if overlay:
            with ZipFile(stage, 'a', compression=ZIP_DEFLATED) as z:
                files = {name: sha256(z.read(name)).hexdigest() for name in z.namelist()
                         if name.startswith(('server/dist/', 'server/sql/', 'Project/assets/resources/data/'))}
                z.writestr('server/dist/' + manifest_path, json.dumps({'overlay': True, 'files': files}))
        with ZipFile(stage) as z:
            if z.testzip() or len(z.namelist()) != len(set(z.namelist())):
                raise ValueError('Invalid release archive')
        stage.rename(dest)
    print(dest, dest.stat().st_size)


def hashes(out):
    lines = []
    for f in sorted(out.glob(PREFIX + '*-v' + VERSION + '.zip')):
        h = sha256()
        with f.open('rb') as buf:
            for chunk in iter(lambda: buf.read(1024 * 1024), b''):
                h.update(chunk)
        lines.append(f'{h.hexdigest()}  {f.name}')
    (out / 'SHA256SUMS.txt').write_text(chr(10).join(lines) + chr(10), encoding='ascii')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('out', type=Path)
    parser.add_argument('--source', action='store_true')
    parser.add_argument('--iis-overlay', action='store_true')
    parser.add_argument('--hashes', action='store_true')
    args = parser.parse_args()
    if args.hashes:
        hashes(args.out.resolve())
    else:
        build(args.out.resolve(), args.source, args.iis_overlay)
