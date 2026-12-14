from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];PUB=ROOT.parent/'outputs/town-editor-footprint-centered-20261113/editor/public';BEFORE=ROOT/'art-source/maps/town-editor-footprint-centered-20261113/before/public'
text=(BEFORE/'app.js').read_text(encoding='utf8')
def replace(old,new):
    global text
    assert old in text,old[:100];text=text.replace(old,new)
replace("function history(){", "function visibleAnchor(e){const p=grid.spec(e.id);return p.wholeSpriteInsideFootprint?grid.world(e.col+p.width/2,e.row+p.depth/2):grid.anchor(e)}\nfunction history(){")
replace("const p=grid.anchor(row(e.id));", "const p=visibleAnchor(row(e.id));")
replace("' 格 · 底座前沿角对齐格点'", "' 格 · 整张贴片在占地菱形内居中'")
replace("artSource:scene.artSource}", "artSource:scene.artSource,visualPlacementPolicy:clone(scene.visualPlacementPolicy),renderPlacements:state.entities.map(q=>{const e=entity(q.id);return {id:e.id,hidden:e.hidden,center:visibleAnchor(e),sprites:e.sprites.map(p=>({src:p.src,...spriteBox(e,p)}))}})}")
replace("const a=grid.anchor(e);", "const a=visibleAnchor(e);")
replace("const a=grid.anchor(e),g=scene.grid", "const a=visibleAnchor(e),g=scene.grid")
replace("depth:grid.anchor(e).y", "depth:visibleAnchor(e).y")
replace("grid.anchor(b).y-grid.anchor(a).y", "visibleAnchor(b).y-visibleAnchor(a).y")
replace("facingInfo:()=>clone(scene.directionPolicy)", "facingInfo:()=>clone(scene.directionPolicy),visibleAnchor:id=>visibleAnchor(entity(id)),spriteBoxes:id=>entity(id).sprites.map(p=>({src:p.src,...spriteBox(entity(id),p)})),renderInfo:()=>clone(scene.visualPlacementPolicy)")
(PUB/'app.js').write_text(text,encoding='utf8')
html=(BEFORE/'index.html').read_text(encoding='utf8')
html=html.replace('人物脚下在格心，建筑底座前沿角贴格点。','人物脚下在格心，建筑和装饰整张贴片在占地菱形内居中。').replace('建筑底座贴格点','整张贴片居中').replace('原版贴片','原版贴片').replace('参考图场景 · 建筑与人物独立 · 整格摆放','整张贴片入格 · 建筑与装饰居中 · 独立摆放')
(PUB/'index.html').write_text(html,encoding='utf8')
print(PUB)
