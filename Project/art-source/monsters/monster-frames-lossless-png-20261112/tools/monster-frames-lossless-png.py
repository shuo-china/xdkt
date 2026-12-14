"""Pixel-exact PNG recompression of the 13 currently exposed monster animations.

prepare/build/install/verify/compiled; all exports start from immutable before bytes.
The encoder is installed locally under this revision's reports/dependencies.
"""
from pathlib import Path
from PIL import Image
from io import BytesIO
import argparse
import copy
import hashlib
import importlib.metadata
import json
import re
import shutil
import struct
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'monster-frames-lossless-png-20261112'
SOURCE = ROOT / 'art-source/monsters' / VERSION
REPORT = ROOT / 'reports' / VERSION
ACTIVE = ROOT / 'art-source/monsters/frame-animation-active.json'
MANIFEST = ROOT / 'resource-manifest.json'
IDS = ['deer', 'evilCentipede', 'redBoar', 'whiteBoar', 'magicDragonLord',
       'womaLeader', 'demonDragonBladesman', 'zumaGuardian', 'niumoKing',
       'scorpion', 'huangquanLeader', 'womaGuard', 'womaWarlord']
OPTIONS = dict(level=4, optimize_alpha=False, bit_depth_reduction=False,
               color_type_reduction=False, palette_reduction=False)


def read(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))


def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sha(p):
    return digest(p.read_bytes())


def rel(p):
    return p.relative_to(ROOT).as_posix()


def snapshot():
    return {rel(p): sha(p) for p in sorted((ROOT / 'assets').rglob('*')) if p.is_file()}


def image_info(data):
    with Image.open(BytesIO(data)) as image:
        assert image.mode == 'RGBA'
        image.load()
        return dict(width=image.width, height=image.height, mode=image.mode,
                    rgbaSha256=digest(image.tobytes()), alphaBounds=image.getchannel('A').getbbox())


def non_idat(data):
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    offset, chunks = 8, []
    while offset < len(data):
        size = struct.unpack('>I', data[offset:offset + 4])[0]
        kind = data[offset + 4:offset + 8]
        if kind != b'IDAT':
            chunks.append(data[offset:offset + 12 + size])
        offset += 12 + size
    assert offset == len(data)
    return chunks


def exact(before, after):
    assert non_idat(before) == non_idat(after), 'Header or ancillary chunks changed'
    a, b = image_info(before), image_info(after)
    assert a == b, 'Decoded RGBA, alpha bounds or dimensions changed'
    # Include RGB values even at alpha=0, rather than comparing visible pixels only.
    with Image.open(BytesIO(before)) as old, Image.open(BytesIO(after)) as new:
        assert old.tobytes() == new.tobytes(), 'Pixel byte difference'
    return a


def prepare():
    assert not SOURCE.exists(), 'Immutable before revision already exists; never overwrite it'
    catalog = read(ROOT / 'assets/resources/data/monster-catalog.json')['monsters']
    active = read(ACTIVE)
    roster = (ROOT / 'assets/scripts/MonsterRoster.ts').read_text(encoding='utf-8')
    approved = re.findall(r"'([^']+)'", re.search(r'APPROVED_DISPLAY_MONSTERS[^=]*=\[([^\]]+)\]', roster).group(1))
    line = next(l for l in (ROOT / 'assets/scripts/DemoGame.ts').read_text(encoding='utf-8').splitlines()
                if '(this as any).monsterPreviewOptions=' in l)
    extras = re.findall(r"'([^']+)'", re.search(r'\|\|\[([^\]]+)\]\.includes', line).group(1))
    exclusions = re.findall(r"'([^']+)'", re.search(r'&&!\[([^\]]+)\]\.includes', line).group(1))
    assert set(IDS) == (set(approved) | set(extras)) - set(exclusions)
    rows, guarded = [], {ACTIVE, MANIFEST}
    for mid in IDS:
        monster = next(m for m in catalog if m['id'] == mid)
        base = ROOT / 'assets/resources' / monster['skeleton']
        atlas, skeleton = Path(str(base) + 'Pixels.atlas'), Path(str(base) + 'Pixels.json')
        pages = [atlas.parent / line.strip() for line in atlas.read_text(encoding='utf-8').splitlines()
                 if line.strip().endswith('.png')]
        row = dict(id=mid, name=monster['name'], skeleton=monster['skeleton'],
                   atlas=rel(atlas), json=rel(skeleton), pngs=[rel(p) for p in pages])
        rows.append(row)
        for p in [atlas, skeleton] + pages:
            guarded.update((p, Path(str(p) + '.meta')))
            assert active['monsters'][mid]['files'][rel(p)] == sha(p)
    guarded.update(ROOT / 'assets/resources/data' / name for name in ('monster-catalog.json', 'monster-pixels.json'))
    guarded.update(ROOT / 'assets/scripts' / name for name in ('DemoGame.ts', 'MonsterRoster.ts', 'MonsterTestViewer.ts'))
    SOURCE.mkdir(parents=True)
    for p in sorted(guarded):
        dest = SOURCE / 'before' / rel(p)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(p, dest)
    save(SOURCE / 'before-assets-sha256.json', snapshot())
    preparation = dict(version=VERSION, ids=IDS, rows=rows, guarded={rel(p): sha(p) for p in guarded},
                       authorization='User requested smaller files for these 13 monsters without changing quality or in-game display size.',
                       invariant='Exact decoded RGBA bytes including invisible RGB, dimensions and non-IDAT chunks; no resampling, frame removal, repacking, atlas, JSON, metadata, TS or game transform edits.')
    save(SOURCE / 'preparation.json', preparation)
    print(json.dumps(dict(prepared=len(rows), pngs=sum(len(r['pngs']) for r in rows))))


def build():
    sys.path.insert(0, str(REPORT / 'dependencies'))
    import oxipng
    prep = read(SOURCE / 'preparation.json')
    output = SOURCE / 'generated'
    rows = []
    for monster in prep['rows']:
        for runtime in monster['pngs']:
            start = time.monotonic()
            before = (SOURCE / 'before' / runtime).read_bytes()
            assert digest(before) == prep['guarded'][runtime]
            candidate = oxipng.optimize_from_memory(before, **OPTIONS)
            candidate = candidate if len(candidate) < len(before) else before
            info = exact(before, candidate)
            dest = output / runtime
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(candidate)
            row = dict(id=monster['id'], runtime=runtime, beforeSha256=digest(before),
                       sha256=digest(candidate), beforeBytes=len(before), afterBytes=len(candidate),
                       savedBytes=len(before) - len(candidate), exactRGBA=True, unchangedNonIdatChunks=True,
                       seconds=round(time.monotonic() - start, 3), **info)
            rows.append(row)
            print(json.dumps(dict(runtime=runtime, savedPercent=round(row['savedBytes']/len(before)*100, 2),
                                  seconds=row['seconds'])), flush=True)
    summary = dict(version=VERSION, encoder='pyoxipng', encoderVersion=importlib.metadata.version('pyoxipng'),
                   options=OPTIONS, sources=['https://github.com/nfrasser/pyoxipng', 'https://github.com/oxipng/oxipng'],
                   rows=rows, pngBeforeBytes=sum(x['beforeBytes'] for x in rows), pngAfterBytes=sum(x['afterBytes'] for x in rows))
    summary['unchangedAnimationBytes'] = sum((SOURCE/'before'/m[k]).stat().st_size for m in prep['rows'] for k in ('atlas', 'json'))
    summary['totalBeforeBytes'] = summary['pngBeforeBytes'] + summary['unchangedAnimationBytes']
    summary['totalAfterBytes'] = summary['pngAfterBytes'] + summary['unchangedAnimationBytes']
    summary['savedBytes'] = summary['totalBeforeBytes'] - summary['totalAfterBytes']
    summary['savedPercent'] = summary['savedBytes'] / summary['totalBeforeBytes'] * 100
    save(SOURCE / 'encoding.json', summary)
    save(REPORT / 'compression.json', summary)
    print(json.dumps({k: v for k, v in summary.items() if k not in ('rows', 'sources')}), flush=True)


def install():
    assert not (SOURCE / 'registration.json').exists(), 'Installed revision exists; use verify'
    prep, encoding = read(SOURCE/'preparation.json'), read(SOURCE/'encoding.json')
    for runtime, expected in prep['guarded'].items():
        assert sha(ROOT/runtime) == expected, 'Concurrent change: ' + runtime
    assert snapshot() == read(SOURCE/'before-assets-sha256.json'), 'Concurrent asset changes; reconcile before install'
    active, manifest = read(ACTIVE), read(MANIFEST)
    previous_active = copy.deepcopy(active)
    records = {r['path']: r for r in manifest['resources']}
    added = []
    for receipt in encoding['rows']:
        runtime = receipt['runtime']
        generated = SOURCE / 'generated' / runtime
        before = (SOURCE / 'before' / runtime).read_bytes()
        assert exact(before, generated.read_bytes())
        assert sha(generated) == receipt['sha256']
        master = ROOT/'art-source/monsters/frame-runtime-masters'/receipt['sha256']/generated.name
        if not master.exists():
            master.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(generated, master)
        assert sha(master) == receipt['sha256']
        entry = active['monsters'][receipt['id']]
        entry['files'][runtime] = receipt['sha256']
        entry['masters'][runtime] = rel(master)
        entry['losslessPngSource'] = rel(SOURCE/'registration.json')
        if runtime not in records:
            record = dict(path=runtime)
            manifest['resources'].append(record)
            records[runtime] = record
            added.append(runtime)
        records[runtime].update(sha256=receipt['sha256'], source=master.as_posix(), sourceSha256=receipt['sha256'])
    active['losslessPngSource'] = rel(SOURCE/'registration.json')
    manifest['resourceCount'] = len(manifest['resources'])
    registration = dict(version=VERSION, authorization=prep['authorization'], invariant=prep['invariant'],
                        encoding=rel(SOURCE/'encoding.json'), ids=IDS, receipts=encoding['rows'],
                        previousActive=previous_active, addedManifestRows=added,
                        preservedRuntimeFiles=len(read(SOURCE/'before-assets-sha256.json'))-len(encoding['rows']),
                        totalBeforeBytes=encoding['totalBeforeBytes'], totalAfterBytes=encoding['totalAfterBytes'],
                        savedBytes=encoding['savedBytes'], savedPercent=encoding['savedPercent'],
                        generatedImages=0, billedApiCalls=0)
    for receipt in encoding['rows']:
        shutil.copy2(SOURCE/'generated'/receipt['runtime'], ROOT/receipt['runtime'])
    save(ACTIVE, active)
    save(MANIFEST, manifest)
    save(SOURCE/'registration.json', registration)
    verify()


def verify(compiled=False):
    prep, reg = read(SOURCE/'preparation.json'), read(SOURCE/'registration.json')
    active, manifest = read(ACTIVE), read(MANIFEST)
    previous = read(SOURCE/'before/art-source/monsters/frame-animation-active.json')
    expected_active = copy.deepcopy(previous)
    expected_active['losslessPngSource'] = rel(SOURCE/'registration.json')
    records = {r['path']: r for r in manifest['resources']}
    checks = []
    build = ROOT/'build/web-desktop/assets/resources'
    native = {p.name: p for p in (build/'native').rglob('*') if p.is_file()} if compiled else {}
    for receipt in reg['receipts']:
        runtime, expected = receipt['runtime'], receipt['sha256']
        assert sha(ROOT/runtime) == sha(SOURCE/'generated'/runtime) == expected
        info = exact((SOURCE/'before'/runtime).read_bytes(), (ROOT/runtime).read_bytes())
        entry = active['monsters'][receipt['id']]
        assert entry['files'][runtime] == expected == sha(ROOT/entry['masters'][runtime])
        assert records[runtime]['sha256'] == records[runtime]['sourceSha256'] == sha(Path(records[runtime]['source'])) == expected
        old_entry = expected_active['monsters'][receipt['id']]
        old_entry['files'][runtime] = expected
        old_entry['masters'][runtime] = entry['masters'][runtime]
        old_entry['losslessPngSource'] = rel(SOURCE/'registration.json')
        check = dict(runtime=runtime, exactRGBA=True, sameDimensions=True, unchangedNonIdatChunks=True, **info)
        if compiled:
            uuid = read(ROOT/(runtime+'.meta'))['uuid']
            target = native[uuid+'.png']
            assert sha(target) == expected, 'Compiled PNG differs: ' + runtime
            check['compiled'] = rel(target)
            check['compiledSha256'] = expected
        checks.append(check)
    assert active == expected_active, 'Unexpected active changes'
    before_manifest = read(SOURCE/'before/resource-manifest.json')
    expected_manifest = copy.deepcopy(before_manifest)
    old_records = {r['path']: r for r in expected_manifest['resources']}
    for receipt in reg['receipts']:
        runtime = receipt['runtime']
        if runtime not in old_records:
            old_records[runtime] = dict(path=runtime)
            expected_manifest['resources'].append(old_records[runtime])
        old_records[runtime].update(records[runtime])
    expected_manifest['resourceCount'] = len(expected_manifest['resources'])
    assert expected_manifest == manifest, 'Unrelated manifest entries changed'
    baseline = read(SOURCE/'before-assets-sha256.json')
    current = snapshot()
    changed = {p for p in current if current[p] != baseline.get(p)}
    expected_changes = {r['runtime'] for r in reg['receipts'] if r['beforeSha256'] != r['sha256']}
    assert set(current) == set(baseline), 'Unexpected asset additions/deletions'
    assert changed == expected_changes, 'Unexpected runtime changes: '+str(changed ^ expected_changes)
    for runtime, expected in prep['guarded'].items():
        if runtime not in expected_changes and runtime not in (rel(ACTIVE), rel(MANIFEST)):
            assert sha(ROOT/runtime) == expected
    animation_checks = []
    if compiled:
        imports = {p.name:p for p in (build/'import').rglob('*.json')}
        def contains(value, target):
            if value == target:
                return True
            if isinstance(value, dict):
                return any(contains(v, target) for v in value.values())
            if isinstance(value, list):
                return any(contains(v, target) for v in value)
            return False
        for monster in prep['rows']:
            for kind in ('atlas', 'json'):
                runtime = monster[kind]
                uuid = read(ROOT/(runtime+'.meta'))['uuid']
                target = native[uuid+'.atlas'] if kind == 'atlas' else imports[uuid+'.json']
                if kind == 'atlas':
                    assert target.read_bytes() == (ROOT/runtime).read_bytes()
                else:
                    assert contains(read(target), read(ROOT/runtime)), 'Compiled skeleton differs: ' + runtime
                animation_checks.append(dict(runtime=runtime, compiled=rel(target), passed=True))
    result = dict(passed=True, ids=IDS, pngs=len(checks), changedAssets=sorted(changed),
                  unchangedAssets=len(current)-len(changed), addedAssets=0, deletedAssets=0,
                  totalBeforeBytes=reg['totalBeforeBytes'], totalAfterBytes=reg['totalAfterBytes'],
                  savedBytes=reg['savedBytes'], savedPercent=reg['savedPercent'], compiled=compiled,
                  checks=checks, unchangedCompiledAnimations=animation_checks)
    save(REPORT/('compiled-validation.json' if compiled else 'validation.json'), result)
    print(json.dumps({k:v for k,v in result.items() if k not in ('checks','unchangedCompiledAnimations')}, ensure_ascii=False))


def finalize():
    reg = read(SOURCE/'registration.json')
    before = read(REPORT/'browser-before.json')
    after_path = REPORT/'browser-after.json'
    after = read(after_path) if after_path.exists() else None
    assert before['passed'] and read(REPORT/'compiled-validation.json')['passed']
    # A completed screenshot can be checked offline even when the interactive
    # sampling run stopped at its later, separate layout-state assertion.
    comparisons = []
    for index, old in enumerate(before['results']):
        if after:
            new = after['results'][index]
            assert (old['width'], old['height']) == (new['width'], new['height'])
            assert [dict(id=m['id'],poses=m['poses']) for m in old['rows']] == [dict(id=m['id'],poses=m['poses']) for m in new['rows']]
        for a in old['rows']:
            after_screenshot = REPORT/'after'/Path(a['screenshot']).name
            with Image.open(ROOT/a['screenshot']) as im_a, Image.open(after_screenshot) as im_b:
                assert im_a.size == im_b.size
                pixels_a = im_a.convert('RGBA').tobytes()
                pixels_b = im_b.convert('RGBA').tobytes()
                assert pixels_a == pixels_b, 'GPU screenshot differs: ' + a['id'] + ' ' + str(old['width'])
                comparisons.append(dict(id=a['id'], viewport=[old['width'], old['height']],
                                        identicalRGBA=True, rgbaSha256=digest(pixels_b)))
    save(REPORT/'render-comparison.json', dict(passed=True, exactMatches=len(comparisons), comparisons=comparisons))
    summary = dict(version=VERSION, monsters=13, pngs=18, totalBeforeMB=reg['totalBeforeBytes']/1e6,
                   totalAfterMB=reg['totalAfterBytes']/1e6, savedMB=reg['savedBytes']/1e6,
                   savedPercent=reg['savedPercent'], exactDecodedPngs=18, exactGpuScreenshots=len(comparisons),
                   fullStateCrossRunComparisonCertified=bool(after),
                   viewports=[[1280,900],[390,844],[320,568]],
                   validation=rel(REPORT/'validation.json'), compiledValidation=rel(REPORT/'compiled-validation.json'),
                   noRuntimeGeometryOrTimingChanges=True,
                   userBrowser='Opened game/13-monster test at user request, stopped all UI control immediately when requested.')
    save(REPORT/'summary.json', summary)
    text = f'''# 13 种怪物帧动画 PNG 无损压缩

当前默认怪物测试中的 13 种：鹿、邪恶钳虫、红野猪、白野猪、魔龙教主、沃玛教主、魔龙刀兵、祖玛卫士、牛魔王、蝎子、黄泉教主、沃玛卫士、沃玛战将。

动画文件总大小由 {summary['totalBeforeMB']:.2f} MB 降为 {summary['totalAfterMB']:.2f} MB，节省 {summary['savedMB']:.2f} MB（{summary['savedPercent']:.2f}%）。仅重新编码实际引用的 18 张 PNG。JSON、atlas、帧数、时间、UV、偏移、尺寸、人物比例和游戏显示大小均保持。13 种共 520 张独立帧图。

pyoxipng 9.1.1，level=4，关闭透明像素优化、位深降低、颜色类型降低和调色板降低。所有 PNG 的非 IDAT 块保持原字节；完整 RGBA 解码字节相同，包括透明像素的 RGB。原图和旧来源在不可变 before 目录及已有内容寻址 masters 中保留。新增编码结果保存为新 masters，active 只同步本次 PNG 收据并追加 losslessPngSource，旧来源链保留。resource-manifest 只补充本次此前未登记的 18 行。

验证：18 PNG 解码字节完全相同；全部 assets 文件清单核对（仅 18 PNG 改，其余 4978 项不变）；typecheck；Creator 构建及 finish-build；18 编译 PNG 原字节与源一致、13 atlas 和 13 动画 JSON 编译内容一致。独立 Chrome 在 1280×900、390×844、320×568 下，39 张最终定格实际 GPU 画布截图经离线解码逐字节核对完全一致。两轮分别遍历 1170 个动作/方向/时点，HTTP PNG 哈希、页面 error/warn、预览战斗及存储检查通过；末尾跨轮中间采样布局/适应倍率断言不同，未记作全状态跨轮数值一致，诊断保留 qa-history/browser-cross-run-layout.json。用户要求停止操控电脑后未再运行浏览器自动化。

用户随后要求打开游戏，已按指令打开正式 Chrome 游戏的 13 种怪物测试列表，既有井中月/战神盔甲选择保持；用户说“不要操控电脑”后立即停止所有 UI 输入，仅离线完成文件核对和报告。未测实体手机或完整经济流程。本次没有改变运行 TS，因此未重复与本次变更无关的 TS 单元测试。PNG 无损编码缩小文件体积，解码后的贴图像素量保持。Creator 两条既有构建配置提示保留在 build-stderr.log。

复核：`python -X utf8 tools/monster-frames-lossless-png.py verify` / `compiled`。prepare/install 拒绝重复覆盖；build 始终从不可变 before 导出。报告在 `reports/{VERSION}/`；权威收据在 `art-source/monsters/{VERSION}/registration.json`。

编码器文档：https://github.com/nfrasser/pyoxipng 、https://github.com/oxipng/oxipng 。
'''
    (REPORT/'FINAL-REPORT.md').write_text(text, encoding='utf-8')
    (ROOT/'docs'/f'{VERSION}.md').write_text(text, encoding='utf-8')
    (SOURCE/'README.md').write_text(text, encoding='utf-8')
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['prepare', 'build', 'install', 'verify', 'compiled', 'finalize'])
    args = parser.parse_args()
    if args.command == 'compiled':
        verify(True)
    else:
        globals()[args.command]()
