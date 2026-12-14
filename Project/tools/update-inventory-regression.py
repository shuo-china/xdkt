from pathlib import Path
R=Path(__file__).resolve().parents[1]
p=R/'tools/test.cjs';s=p.read_text(encoding='utf-8')
old="assert.deepEqual(bag.items.filter(x=>x.kind==='necklace'),necklaces)"
new="assert.deepEqual(bag.items.filter(x=>x.kind==='necklace').map(gameplayFields),necklaces.map(gameplayFields))"
if old in s:
 s=s.replace(old,new)
 pos=s.index('const necklaces=')
 s=s[:pos]+"const presentationFields=new Set(['texture','width','height','displayRotation','displayOffset','displayOffsetAdjustment','displayScale','iconCanvasSize','dropIconScale']);\nconst gameplayFields=i=>Object.fromEntries(Object.entries(i).filter(([k])=>!presentationFields.has(k)));\n"+s[pos:]
 p.write_text(s,encoding='utf-8')
print('Kept complete necklace gameplay identity/stat assertions; appearance fields verified separately by registered icon hashes')
