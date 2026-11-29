"""Scoped receipts for shared popup frames and bottom entry motion."""
from pathlib import Path
import hashlib, json, shutil, sys
R=Path(__file__).resolve().parents[1]
REV='shared-popup-components-20261105'
S=R/'art-source/ui'/REV
P=R/'reports'/REV
CHANGED=['PopupSkin.ts','PopupManager.ts','CharacterPanelFaithful.ts','SkillListPanel.ts','BloodstoneUpgradePanel.ts','MembershipUpgradePanel.ts']
NEW=['BottomPopup.ts','BottomPopup.ts.meta']
sha=lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,x):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def inventory():
    return {p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
def prepare():
    assert not (P/'before.json').exists(), 'Do not replace baseline'
    write(P/'before.json',inventory())
    for name in CHANGED:
        target=P/'before'/name;target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy2(R/'assets/scripts'/name,target)
    print('Baseline captured')
def finish():
    before=json.loads((P/'before.json').read_text(encoding='utf-8'));after=inventory()
    scope={'baseline':len(before),'current':len(after),'changed':[p for p in before if p in after and before[p]!=after[p]],'added':[p for p in after if p not in before],'deleted':[p for p in before if p not in after], 'ownedChanged':['assets/scripts/'+x for x in CHANGED],'ownedAdded':['assets/scripts/'+x for x in NEW]}
    write(P/'scope.json',scope)
    for name in CHANGED+NEW:
        target=S/'runtime'/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/'assets/scripts'/name,target)
    write(S/'source.json',{'revision':REV,'scope':'shared frame for character/skills/equipment/backpack/shop; shared bottom motion for root pages, membership and bloodstone','runtimeFiles':['assets/scripts/'+x for x in CHANGED+NEW],'artworkChanged':False,'gameplayChanged':False})
    write(R/'art-source/ui/shared-popup-active.json',{'revision':REV,'source':(S/'source.json').relative_to(R).as_posix()})
    print(json.dumps({k:v for k,v in scope.items() if k!='changed'},ensure_ascii=False))
def compiled():
    build=R/'build/web-desktop';wanted=CHANGED+['BottomPopup.ts'];found={}
    for p in build.rglob('*.js.map'):
        d=json.loads(p.read_text(encoding='utf-8'))
        for name,content in zip(d.get('sources',[]),d.get('sourcesContent',[])):
            filename=name.replace('\\','/').split('/')[-1]
            if filename in wanted and content is not None and content.replace('\r\n','\n')==(R/'assets/scripts'/filename).read_text(encoding='utf-8'):
                found[filename]=p.relative_to(build).as_posix()
    assert set(found)==set(wanted),found
    write(P/'compiled.json',found);print('PASS: all 7 compiled TS sources equal current source')
if __name__=='__main__':{'prepare':prepare,'finish':finish,'compiled':compiled}[sys.argv[1]]()
