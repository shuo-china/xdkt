"""Summarize observed browser motion and assemble unmodified screenshot crops."""
from pathlib import Path
from PIL import Image
import difflib,json
R=Path(__file__).resolve().parents[1]
P=R/'reports/shared-popup-components-20261105'
scope=json.loads((P/'scope.json').read_text(encoding='utf-8'))
assert set(scope['ownedChanged']).issubset(scope['changed']),scope['changed']
parallel=[p for p in scope['changed'] if p not in scope['ownedChanged']]
assert not [p for p in scope['changed'] if Path(p).suffix.lower() in ['.png','.json','.meta']]
assert set(scope['added'])==set(scope['ownedAdded']) and not scope['deleted']
motion={}
for p in P.glob('motion-*.json'):
    rows=json.loads(p.read_text(encoding='utf-8'))
    begin=min(range(len(rows)),key=lambda i:rows[i]['y'])
    segment=rows[begin:]
    assert len({round(r['y'],2) for r in segment})>=3,p.name
    assert all(b['y']>=a['y']-.01 for a,b in zip(segment,segment[1:])),p.name
    last=segment[-1]
    bottom=last['y']-last['height']*last['scale']/2
    assert abs(bottom-(-640+96))<.01,(p.name,bottom)
    motion[p.stem]={'samples':len(rows),'distinctPositions':len({round(r['y'],2) for r in segment}),'settledBottom':bottom,'monotonicUpward':True}
final=json.loads((P/'iab-final.json').read_text(encoding='utf-8'))
assert final['errors']==[] and final['viewportOverrideReset']
desktop=json.loads((P/'desktop-checks.json').read_text(encoding='utf-8'))
assert desktop['unchangedAcrossPages'] and desktop['membershipNoMutation'] and desktop['bloodstoneNoMutation']
short=json.loads((P/'short-skill-checks.json').read_text(encoding='utf-8'))
assert short['beforeDrag']==short['afterDrag'] and abs(short['offset']-short['max'])<.01 and short['oldChrome']==[]
before=json.loads((P/'before.json').read_text(encoding='utf-8'))
checks={'typecheck':'passed','npmTest':'passed','motionUnitTest':'passed','build':'Creator exit 36 and finish-build completed','compiled':'all seven runtime TS sources match','runtimeBaseline':len(before),'runtimePreserved':len(before)-len(scope['changed']),'ownedChanged':6,'ownedAdded':2,'runtimeDeleted':0,'existingImagesChanged':False,'globalResources':'not passed: unrelated backpack-navigation-20261105.png missing','viewports':[[651,622],[390,844],[320,568]],'browserErrors':[],'motion':motion,'unverified':['physical phones','native touch injection','separate Chrome/Edge browser suites']}
checks['parallelChanges']=parallel
(P/'checks.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
patch=[]
for name in scope['ownedChanged']:
    path=R/name
    patch.extend(difflib.unified_diff((P/'before'/path.name).read_text(encoding='utf-8').splitlines(True),path.read_text(encoding='utf-8').splitlines(True),fromfile='before/'+path.name,tofile=name))
(P/'runtime-changes.patch').write_text(''.join(patch),encoding='utf-8')
shots=[]
for name in ['character-default.png','skills-default.png','membership-final.png']:
    img=Image.open(P/name).convert('RGB');assert img.size==(651,622)
    shots.append(img.crop((150,0,501,622)))
out=Image.new('RGB',(351*3+24,622),(239,234,224))
for i,img in enumerate(shots):out.paste(img,(i*363,0))
out.save(P/'final-panels.png')
print('PASS: observed motion, pause/state preservation, short-screen scrolling, source scope and screenshot proof')
