from pathlib import Path
R=Path(__file__).resolve().parents[1]
s=(R/'tools/equipment-size-browser-test.cjs').read_text(encoding='utf-8')
s=s.replace("art-source/weapons/inventory-icons-active.json","art-source/ui/inventory-icons-active.json")
s=s.replace("Math.min(v.size/base.baseWidth,v.size/base.baseHeight)","Math.min(v.size/(item.iconCanvasSize??base.baseWidth),v.size/(item.iconCanvasSize??base.baseHeight))")
start=s.index("   const ringRows=rows.filter")
end=s.index("   for(const v of rows)",start)
s=s[:start]+"   assert.ok(rows.every(v=>Math.abs(v.width-v.size)<1e-5&&Math.abs(v.height-v.size)<1e-5),'All 512 icon canvases share cell dimensions');\n"+s[end:]
s=s.replace("await p.goto('http://127.0.0.1:9400/?test=1')","await p.goto('http://127.0.0.1:9400/?test=1&inventoryRedesign=1')")
(R/'tools/inventory-redesign-browser-test.cjs').write_text(s,encoding='utf-8')
# Keep existing regression entry points on the current specification.
p=R/'tools/equipment-size-browser-test.cjs'
old=p.read_text(encoding='utf-8')
if 'inventory-redesign-browser-test.cjs' not in old:
 p.write_text("if(require('node:fs').existsSync(require('node:path').join(__dirname,'../art-source/ui/inventory-icons-active.json'))){require('./inventory-redesign-browser-test.cjs');}else{\n"+old+"\n}\n",encoding='utf-8')
# Shared drop checks use each icon's authored world scale and canvas specification.
p=R/'tools/equipment-drop-runtime-test.js';s=p.read_text(encoding='utf-8')
s=s.replace("const density=item.kind==='weapon'?.46:.38;","const density=(item.kind==='weapon'?.46:.38)*(item.dropIconScale??1),slotDensity=112/(item.iconCanvasSize??400);")
s=s.replace('item.width*.28','item.width*slotDensity').replace('item.height*.28','item.height*slotDensity').replace('n.position.x/.28','n.position.x/slotDensity').replace('(n.position.y+2)/.28','(n.position.y+2)/slotDensity')
p.write_text(s,encoding='utf-8')
p=R/'tools/weapon-inventory-browser-test.cjs';s=p.read_text(encoding='utf-8')
s=s.replace("const root=path.resolve(__dirname,'..'),active=require('../art-source/weapons/inventory-icons-active.json');","const root=path.resolve(__dirname,'..'),active=require(fs.existsSync(path.join(root,'art-source/ui/inventory-icons-active.json'))?'../art-source/ui/inventory-icons-active.json':'../art-source/weapons/inventory-icons-active.json');")
s=s.replace("if(!item.texture.includes('/derived-weapons/'))", "if(!item.texture.includes('/derived-weapons/')&&!item.texture.includes('/redesign-20261110/'))")
p.write_text(s,encoding='utf-8')
print('Prepared current icon geometry and shared drop regression tests')
