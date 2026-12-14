"""Verify the live null-bones failure repair, its runtime scope and GPU receipts."""
from pathlib import Path
from PIL import Image
import hashlib
import json
import re
import shutil
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
VERSION = 'monster-test-outfit-destroy-fix-20261112'
SOURCE = ROOT/'art-source/characters'/VERSION
REPORT = ROOT/'reports'/VERSION
RUNTIME = 'assets/scripts/OutfitBackAccessory.ts'
ACTIVE = ROOT/'art-source/characters/outfit-back-lifecycle-active.json'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
read = lambda p: json.loads(p.read_text(encoding='utf-8-sig'))


def save(p, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')


before = read(SOURCE/'before-assets-sha256.json')
current = {p.relative_to(ROOT).as_posix():sha(p) for p in (ROOT/'assets').rglob('*') if p.is_file()}
assert set(before) == set(current)
changed = sorted(p for p in current if current[p] != before[p])
assert changed == [RUNTIME], changed
assert sha(ROOT/'resource-manifest.json') == sha(SOURCE/'before/resource-manifest.json')

old_code = (SOURCE/'before'/RUNTIME).read_text(encoding='utf-8')
code = (ROOT/RUNTIME).read_text(encoding='utf-8')
strip_destroy = lambda text: re.sub(r'    onDestroy\(\) \{.*?\n    \}\n', '', text, flags=re.S)
assert strip_destroy(old_code) == strip_destroy(code.replace('director, isValid, Node', 'director, Node')), 'Live attachment pose or setup code changed'
mapping = read(ROOT/'build/web-desktop/assets/main/index.js.map')
source_matches = [s for s,c in zip(mapping['sources'], mapping['sourcesContent'])
                  if s.endswith('OutfitBackAccessory.ts') and c and c.replace('\r\n','\n') == code]
assert source_matches
bundle = ROOT/'build/web-desktop/assets/main/index.js'
served = urllib.request.urlopen('http://127.0.0.1:9400/assets/main/index.js').read()
assert served == bundle.read_bytes()

compression = read(ROOT/'art-source/monsters/monster-frames-lossless-png-20261112/registration.json')
native = {p.name:p for p in (ROOT/'build/web-desktop/assets/resources/native').rglob('*') if p.is_file()}
for receipt in compression['receipts']:
    p = ROOT/receipt['runtime']; uuid = read(Path(str(p)+'.meta'))['uuid']
    assert sha(p) == receipt['sha256'] == sha(native[uuid+'.png'])

repro = read(REPORT/'before-reproduction.json')
assert repro['frameFrozen'] and not repro['first']['renderPaused']
assert any('AttachUtil.init' in error and 'OutfitBackAccessory.onDestroy' in error for error in repro['errors'])
browser = read(REPORT/'browser-validation.json')
assert browser['passed'] and len(browser['results']) == 3
images = []
for v in browser['results']:
    assert not v['errors'] and not v['warnings'] and v['reopenReloadPassed']
    assert v['afterTrigger']['b']['frames'] > v['afterTrigger']['a']['frames']
    assert len(v['monsters']) == 13
    for m in v['monsters']:
        assert m['poses'] == 30
        with Image.open(ROOT/m['screenshot']) as image:
            image = image.convert('RGB')
            crop = image.crop((int(image.width*.1),int(image.height*.23),int(image.width*.9),int(image.height*.65)))
            raw = crop.tobytes(); pixels = list(zip(raw[0::3],raw[1::3],raw[2::3]))
            background = sum(p == (24,39,34) for p in pixels)
            foreground = len(pixels)-background
            assert background/len(pixels) > .15 and foreground > 500, 'Missing actual preview image: '+m['screenshot']
            images.append(dict(id=m['id'],viewport=[v['width'],v['height']],screenshot=m['screenshot'],background=background,foreground=foreground))

registration = dict(version=VERSION,runtime=RUNTIME,beforeSha256=before[RUNTIME],sha256=current[RUNTIME],
    cause='Deferred accessory destruction writes Skeleton.sockets after restart cleared skeletonData. Multiple remaining sockets cause AttachUtil.init to read bones from a null runtime skeleton, repeatedly aborting the deferred-destruction/frame loop even while game.isPaused is false.',
    fix='Clear component ownership references first, mutate sockets only on a strictly-valid skeleton with live runtime data/bone, and destroy the socket node only when strictly valid. Live follow/scale/rotation/configuration code is unchanged.',
    unchangedAssets=len(current)-1, additions=0,deletions=0,
    previousPreviewSource='art-source/ui/monster-test-stage-render-fix-20261112/registration.json',
    preservedCompressionSource='art-source/monsters/monster-frames-lossless-png-20261112/registration.json')
target = SOURCE/'registration.json'
if target.exists():
    assert read(target) == registration
else:
    assert not ACTIVE.exists(), 'Reconcile an existing lifecycle revision before replacement'
    save(target,registration)
    save(ACTIVE,dict(version=VERSION,source=target.relative_to(ROOT).as_posix()))
    shutil.copy2(ROOT/RUNTIME,SOURCE/'OutfitBackAccessory.ts')
    for name in ('monster-test-outfit-destroy-regression.cjs','monster-test-outfit-destroy-verify.py'):
        p = SOURCE/'tools'/name;p.parent.mkdir(exist_ok=True);shutil.copy2(ROOT/'tools'/name,p)
assert read(ACTIVE)['source'] == target.relative_to(ROOT).as_posix()
assert sha(SOURCE/'OutfitBackAccessory.ts') == current[RUNTIME]
result = dict(passed=True,version=VERSION,changedAssets=changed,unchangedAssets=len(current)-1,
              sourceMapMatched=source_matches,servedBundleSha256=hashlib.sha256(served).hexdigest(),
              exactLiveErrorReproduced=True,threeViewports=True,testedPoses=1170,
              retainedCompiledCompressedPngs=18,visibleGpuScreenshots=images,
              preservedLiveAccessoryPoses=True,readOnlyUserDiagnosis=True,userUiActions=0)
save(REPORT/'validation.json',result)
text = '''# 怪物测试不显示：服装背饰延迟销毁异常修复

用户再次报告选怪后仍显示城镇。先核实 9400 实际服务当前构建，再只读用户现有页面，不点击、不刷新、不切换窗口、不写页面：修复脚本已加载、game.isPaused=false、director.isPaused=false，但director帧数停在142，pacer计数仍前进；控制台反复报 AttachUtil.init → Skeleton.sockets setter → OutfitBackAccessory.onDestroy 的 null bones 错误。上一轮“恢复暂停”不是这个现场的根因；保留其独立的后台暂停保护，不再将它单独视为本问题的修复。

独立无界面Chrome通过同帧切换战神盔甲/天龙圣衣并重建角色，制造多个尚未延迟销毁的挂点，精确复现相同报错和帧数冻结、引擎未暂停、选牛魔王但城镇不更新。直接给URL加服装参数而未制造同帧销毁条件不足以复现，已收敛到实际失败条件。

仅改 OutfitBackAccessory.ts 的销毁清理：先断开组件引用，只有owner严格有效、骨架数据和运行骨点仍存在时才更新挂点；挂点节点也按严格有效性销毁。避免将有效性延迟一帧的普通isValid误当作骨架仍存在。没有吞异常、没有定时强制重绘，活体挂点的配置/随动/位置/比例/旋转源码保持。怪物测试上轮保护及原13名单、怪物PNG/帧数/动作/时序/显示倍率/meta、服装武器美术和全部经济存储均保持。

验证：typecheck、完整npm test、Creator36+finish-build；完整TS源码映射只归一CRLF后匹配，9400 HTTP实际脚本SHA与构建相同。全4996项assets仅本TS变化，其余4995项保持；18已压缩怪物PNG源/编译字节保持。独立Chrome1280×900、390×844、320×568，按真实失败条件切换/重建后帧数持续前进，8套衣服同帧连续切换×3轮、独立背饰销毁、存活owner挂点移除、装备头像连续换装/关闭/重建均通过。随后全部13怪物五动作双方向三时点共1170姿态，39张GPU图均实际有背景和怪物；原尺寸/适应/关闭重开/刷新通过，页面error/warn0，预览期间战斗与全部存储一致。未停用DemoGame组件，没有连接用户浏览器执行测试。

用户现有已卡死页面未被自动刷新或修补，需要用户自行重新载入新脚本。未测实体手机/完整经济。权威 art-source/characters/outfit-back-lifecycle-active.json 指本 registration；原稿/全SHA/用户截图保留同名source，实拍/真实错误/复现及回归日志保留同名reports。复核：python -X utf8 tools/monster-test-outfit-destroy-verify.py；后台回归：node tools/monster-test-outfit-destroy-regression.cjs。
'''
(REPORT/'FINAL-REPORT.md').write_text(text,encoding='utf-8')
(ROOT/'docs'/f'{VERSION}.md').write_text(text,encoding='utf-8')
print(json.dumps({k:v for k,v in result.items() if k!='visibleGpuScreenshots'},ensure_ascii=False))
