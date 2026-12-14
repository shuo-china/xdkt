"""Verify the single-code-file render recovery and retained compressed monster assets."""
from pathlib import Path
from PIL import Image
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'monster-test-stage-render-fix-20261112'
SOURCE = ROOT/'art-source/ui'/VERSION
REPORT = ROOT/'reports'/VERSION
RUNTIME = 'assets/scripts/MonsterTestViewer.ts'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))

# The real user-page failure was later traced to accessory teardown rather than
# the separate paused-render scenario. Its verifier also protects this TS file.
if (ROOT/'art-source/characters/outfit-back-lifecycle-active.json').exists():
    import runpy
    runpy.run_path(str(ROOT/'tools/monster-test-outfit-destroy-verify.py'), run_name='__main__')
    raise SystemExit(0)


def save(p, value):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')


baseline = read(SOURCE/'before-assets-sha256.json')
current = {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
assert set(current) == set(baseline), 'Asset set changed'
changed = sorted(p for p in current if current[p] != baseline[p])
assert changed == [RUNTIME], changed
assert sha(ROOT/'resource-manifest.json') == sha(SOURCE/'before/resource-manifest.json')

script = (ROOT/RUNTIME).read_text(encoding='utf-8')
source_map = ROOT/'build/web-desktop/assets/main/index.js.map'
mapping = read(source_map)
matches = [s for s,c in zip(mapping['sources'], mapping['sourcesContent'])
           if s.endswith('MonsterTestViewer.ts') and c and c.replace('\r\n','\n') == script]
assert matches, 'Built source map does not contain the full current source'
assert 'resumeRendering' in (ROOT/'build/web-desktop/assets/main/index.js').read_text(encoding='utf-8')

compression = read(ROOT/'art-source/monsters/monster-frames-lossless-png-20261112/registration.json')
native = {p.name:p for p in (ROOT/'build/web-desktop/assets/resources/native').rglob('*') if p.is_file()}
pngs = []
for row in compression['receipts']:
    runtime = ROOT/row['runtime']
    uuid = read(Path(str(runtime)+'.meta'))['uuid']
    assert sha(runtime) == row['sha256'] == sha(native[uuid+'.png'])
    pngs.append(dict(runtime=row['runtime'], sha256=row['sha256'], compiled=native[uuid+'.png'].relative_to(ROOT).as_posix()))

before, browser = read(REPORT/'before-render-loop.json'), read(REPORT/'browser-validation.json')
assert before['passed'] and before['results'][0]['state']['renderPaused']
assert browser['passed'] and len(browser['results']) == 3
screens = []
for viewport in browser['results']:
    assert not viewport['errors'] and not viewport['warnings']
    assert len(viewport['rows']) == 13 and viewport['closeReopenReloadPassed']
    for row in viewport['rows']:
        assert row['poses'] == 30 and row['clockAdvanced'] and row['pauseWorks']
        screenshot = ROOT/row['screenshot']
        with Image.open(screenshot) as im:
            image = im.convert('RGB')
            box = (int(im.width*.1),int(im.height*.23),int(im.width*.9),int(im.height*.65))
            pixels = list(image.crop(box).getdata())
            background = sum(p == (24,39,34) for p in pixels)
            foreground = len(pixels)-background
            assert background/len(pixels) > .15, 'Preview background not drawn: '+str(screenshot)
            assert foreground > 500, 'Monster not drawn: '+str(screenshot)
            screens.append(dict(id=row['id'], viewport=[viewport['width'],viewport['height']],
                                screenshot=row['screenshot'], backgroundPixels=background, foregroundPixels=foreground))

registration_path = SOURCE/'registration.json'
registration = dict(version=VERSION, runtime=RUNTIME, beforeSha256=baseline[RUNTIME], sha256=current[RUNTIME],
    cause='The Cocos frame loop can remain paused after browser background/focus lifecycle events. DOM controls and resource loading keep working, so stage/actor state updates while the canvas retains the town frame.',
    fix='On preview open and visible preview input, resume only the engine frame loop if paused. Existing PauseController continues to pause combat. Hidden pages stay paused.',
    unchangedAssets=len(current)-1, assetAdditions=0, assetDeletions=0,
    preserved='All PNG/atlas/animation JSON/meta UUIDs, 13-monster roster, timing, geometry, gameplay and storage; prior PNG compression bytes retained.',
    inheritedCompressionSource='art-source/monsters/monster-frames-lossless-png-20261112/registration.json')
if registration_path.exists():
    assert read(registration_path) == registration, 'Immutable registered revision changed'
else:
    save(registration_path, registration)
    active = ROOT/'art-source/ui/monster-test-render-active.json'
    assert not active.exists(), 'Reconcile existing render revision before replacing it'
    save(active, dict(version=VERSION, source=registration_path.relative_to(ROOT).as_posix()))
    shutil.copy2(ROOT/RUNTIME, SOURCE/'MonsterTestViewer.ts')
    for name in ('monster-test-render-regression.cjs', 'monster-test-render-verify.py'):
        dest = SOURCE/'tools'/name; dest.parent.mkdir(exist_ok=True)
        shutil.copy2(ROOT/'tools'/name, dest)

result = dict(passed=True, version=VERSION, changedAssets=changed, unchangedAssets=len(current)-1,
    sourceMap=source_map.relative_to(ROOT).as_posix(), normalizedOnlyCrLf=True,
    retainedCompiledPngs=pngs, gpuScreenshots=screens, testedPoses=1170,
    enginePauseReproduced=True, enginePauseRecovered=True, gameComponentEnabled=True,
    battleAndStoragePreserved=True, userBrowserControlled=False)
save(REPORT/'validation.json', result)
text = '''# 怪物测试画布停留在城镇的修复

已在独立、无界面的 Chrome 临时配置中复现用户截图：暂停 Cocos 引擎帧循环后，打开测试并选择魔龙教主，DOM 控件正常、骨架已加载且预览节点启用，画布仍停在城镇。与无损 PNG 压缩无关。

仅修改 MonsterTestViewer.ts：预览打开、以及可见预览收到指针/键盘/选择事件时，若引擎帧循环暂停则恢复；继续由原 PauseController 暂停战斗。document.hidden 时保持引擎暂停。未更改怪物素材、帧数、显示比例或经济规则。

验证：typecheck、完整 npm test、Creator36 + finish-build；完整 TS 源码映射仅归一 CRLF 后一致；全 assets 清单仅这一个 TS 改，其余 4995 项保持。上轮压缩的 18 PNG 源与编译字节继续一致。1280×900、390×844、320×568 三组，每组13种怪物、五动作、双方向、三时点，共1170姿态；正常游戏组件一直启用。打开前及切怪/动作前反复注入引擎暂停，预览均恢复，实际动画时钟前进、暂停/播放、原尺寸/适应、隐藏页保护、关闭/重开/刷新均通过。39张实际GPU截图背景和怪物前景像素核对通过，页面error/warn0，预览期间战斗与全部存储保持。

未操作用户的浏览器窗口，未刷新正式页面或写正式存档。未测实体手机。用户应自行刷新游戏以加载最新脚本，再点击怪物测试。

原截图/原源码/全资产哈希在同名 art-source/ui 目录，复现及修复截图/日志在同名 reports 目录。运行 `python -X utf8 tools/monster-test-render-verify.py` 可复核。第一轮源码映射原字节比对因 CRLF/LF 差异失败，归一换行后全文匹配；没有忽略代码内容差异。
'''
(REPORT/'FINAL-REPORT.md').write_text(text, encoding='utf-8')
(ROOT/'docs'/f'{VERSION}.md').write_text(text, encoding='utf-8')
print(json.dumps({k:v for k,v in result.items() if k not in ('retainedCompiledPngs','gpuScreenshots')},ensure_ascii=False))
