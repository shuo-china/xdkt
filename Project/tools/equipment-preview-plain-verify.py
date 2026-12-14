"""Verify the equipment preview's scenery-only removal and immutable surrounding assets."""
from pathlib import Path
import hashlib,json,subprocess,sys

R=Path(__file__).resolve().parents[1]
active=json.loads((R/'art-source/ui/equipment-preview-active.json').read_text(encoding='utf8'))
if active['revision']=='equipment-compact-double-grid-20261113':
    sys.exit(subprocess.call([sys.executable,'-X','utf8',str(R/'tools/equipment-compact-layout.py'),'verify']))
S=R/'art-source/ui/equipment-preview-plain-20261113'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
baseline=json.loads((S/'before-assets.json').read_text(encoding='utf8'))
current={p.relative_to(R).as_posix():sha(p) for p in (R/'assets').rglob('*') if p.is_file()}
changed=[p for p in baseline if current.get(p)!=baseline[p]]
assert changed==['assets/scripts/PopupManager.ts'],changed
assert set(current)==set(baseline),'Unexpected runtime addition or removal'
before=(S/'before/assets/scripts/PopupManager.ts').read_bytes()
lines=[line for line in before.splitlines(keepends=True) if b"const backdrop=uiNode('PreviewBackdrop'" in line or b'const f=skin.frames.courtyard,scale=' in line or b"skin.image('Courtyard',backdrop" in line]
assert len(lines)==3
assert before.replace(b''.join(lines),b'')==(R/'assets/scripts/PopupManager.ts').read_bytes()
mapping=json.loads((R/'build/web-desktop/assets/main/index.js.map').read_text(encoding='utf8'))
for name in ['PopupManager','EquipmentViews','ReferencePopup','CharacterPanelFaithful','BottomNavigation']:
    index=next(i for i,s in enumerate(mapping['sources']) if s.endswith('/'+name+'.ts'))
    normalize=lambda s:s.replace('\r\n','\n').lstrip('\ufeff')
    assert normalize(mapping['sourcesContent'][index])==normalize((R/'assets/scripts'/f'{name}.ts').read_text(encoding='utf8'))
print('PASS scenery-only source diff,',len(baseline)-1,'unchanged assets, no additions/removals, complete compiled source mappings')
