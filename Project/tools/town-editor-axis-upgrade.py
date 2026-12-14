"""Upgrade the staged existing editor without touching previous layouts."""
from pathlib import Path
import shutil
ROOT=Path(__file__).resolve().parents[1]
STAGE=ROOT.parent/'outputs/town-editor-reference-axis-20261113/editor'
PUB=STAGE/'public'

def replace(path,old,new):
    text=path.read_text(encoding='utf-8');assert old in text,old[:100];path.write_text(text.replace(old,new),encoding='utf-8')

grid=PUB/'grid.js'
replace(grid,"const g=scene.grid,byId", "const axis=!!scene.directionPolicy,g=scene.grid,byId")
replace(grid,"return {...e,col,row,x:a.x-offset[0]*(e.flip?-1:1),y:a.y-offset[1],scale:1};", "return {...e,col,row,x:a.x-offset[0]*(e.flip?-1:1),y:a.y-offset[1],scale:1,...(axis?{facingAxis:e.flip?'v+':'u+',rotation:0}:{})};")
replace(grid,"function validRow(e){", "function validRow(e){\n   if(axis&&((e.rotation!==undefined&&e.rotation!==0)||(e.facingAxis!==undefined&&e.facingAxis!==(e.flip?'v+':'u+'))))throw Error('人物和建筑只能朝向贴片的正交轴，禁止自由旋转');")
app=PUB/'app.js'
replace(app,"const KEY='top-heroes-town-strict-grid-v1',LEGACY=['top-heroes-town-independent-tile-rules-20261112-v1','top-heroes-town-editor-20261112-v1'];", "let KEY; const LEGACY=[];")
replace(app,"scene=await response.json();grid=TownGrid.model(scene);", "scene=await response.json();KEY='top-heroes-town-layout-'+scene.layoutNamespace;grid=TownGrid.model(scene);")
replace(app,"p.depth+' 格 · 底座前沿角对齐格点';", "p.depth+' 格 · 底座前沿角对齐格点';$('facing-rule').textContent='面朝'+(e.flip?'左下 ↙（V+）':'右下 ↘（U+）')+' · 正对贴片一侧';")
replace(app,"e.kind==='npc'?'人物':'建筑'", "({npc:'人物',building:'建筑',landmark:'地标',prop:'陈设'})[e.kind]||'陈设'")
replace(app,"function drawGrid(context)", "function facing(context,e){const a=grid.anchor(e),g=scene.grid,p=grid.spec(e.id),axis=e.flip?g.v:g.u;const length=105,mag=Math.hypot(...axis),dx=axis[0]/mag,dy=axis[1]/mag;context.save();context.strokeStyle='#ffe2a0';context.fillStyle='#ffe2a0';context.lineWidth=2/view.zoom;context.beginPath();context.moveTo(a.x,a.y);context.lineTo(a.x+dx*length,a.y+dy*length);context.stroke();const x=a.x+dx*length,y=a.y+dy*length,s=8/view.zoom;context.beginPath();context.moveTo(x,y);context.lineTo(x-dx*s-dy*s*.55,y-dy*s+dx*s*.55);context.lineTo(x-dx*s+dy*s*.55,y-dy*s-dx*s*.55);context.closePath();context.fill();context.restore()}\nfunction drawGrid(context)")
replace(app,"if(selected&&!row(selected).hidden)footprint(context,entity(selected),'#fff3bf');", "if(selected&&!row(selected).hidden){footprint(context,entity(selected),'#fff3bf');facing(context,entity(selected))}")
replace(app,"function loadLayout(data){return data.gridPolicy?{...grid.validate(data),migration:[]}:grid.migrate(data)}", "function loadLayout(data){if(data.gridPolicy?.id===scene.grid.id)return {...grid.validate(data),migration:[]};if(!Array.isArray(data.entities))throw Error('布局没有物件');const old=new Map(data.entities.map(e=>[e.id,e]));if([...old.keys()].some(id=>!template(id)))throw Error('布局含未知物件');const merged=scene.entities.map(e=>({...e,...old.get(e.id)}));return grid.migrate({entities:merged})}")
replace(app,"$('services').click();inspect();", "$('fit').click();inspect();")
replace(app,"'已导入旧布局并将 '+next.migration.length+' 个主体归格；原文件不变。'", "'已导入旧布局并归格，新增物件保留初始位置；原文件不变。'")
replace(app,"gridInfo:()=>clone(scene.grid)", "gridInfo:()=>clone(scene.grid),facingInfo:()=>clone(scene.directionPolicy)")
html=PUB/'index.html'
replace(html,'原版贴片 · 每次移动一整格','参考图场景 · 建筑与人物独立 · 整格摆放')
replace(html,'<div class="toolbar">','<div class="toolbar"><a class="legacy-link" href="legacy/">打开旧场景</a>')
replace(html,'<p id="placement-rule" class="hint"></p>','<p id="placement-rule" class="hint"></p><p id="facing-rule" class="hint"></p>')
replace(html,'>水平翻转</button>','>切换朝向 ↙ / ↘</button>')
replace(html,'隐藏格线只影响显示，整格规则始终生效。','建筑和人物均朝向贴片正交轴，不支持任意旋转。隐藏格线后整格规则仍生效。')
replace(html,'旧布局会归到最近可用格子，旧文件和旧缓存保留。','本场景独立保存。旧场景和历史布局可从上方入口打开。')
with (PUB/'style.css').open('a',encoding='utf-8') as f:f.write('\n.legacy-link{color:#5c402b;padding:8px;font-size:13px;white-space:nowrap}\n')
shutil.copyfile(ROOT/'tools/town-map-editor/server.py',STAGE/'server.py')
print(STAGE)
