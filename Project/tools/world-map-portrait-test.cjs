const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function source(name, dependencies = {}) {
    const code = fs.readFileSync(path.join(root, 'assets/scripts', name + '.ts'), 'utf8');
    const js = ts.transpileModule(code, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
    const context = {exports:{}, require:key=>dependencies[key] || {}};
    vm.runInNewContext(js.outputText,context);
    return context.exports;
}
const {worldMapPortraitLayout, worldMapLevelText, MengzhongWorldMap} = source('MengzhongWorldMap');
const data = require('../assets/resources/data/mengzhong-world-map.json');
const visible = data.regions.filter(r=>r.visible).sort((a,b)=>a.plaqueRect[1]-b.plaqueRect[1]);
const names = ['试炼场','蜈蚣洞','石墓','沃玛','祖玛','魔龙','火龙'];
const ranges = ['1–9级','10–20级','21–29级','30–36级','37–46级','47–54级','55级以上'];
assert.deepEqual(visible.map(r=>r.name),names);
assert.deepEqual(visible.map(r=>worldMapLevelText(r.targetScene)),ranges);
assert.equal(worldMapLevelText('mengzhong'),'');
let nextLevel=1;
for(const [i,region] of visible.entries()) {
    const bounds=worldMapLevelText(region.targetScene).match(/\d+/g).map(Number);
    assert.equal(bounds[0],nextLevel,'Suggested levels must be contiguous at '+region.id);
    if(i===visible.length-1)assert.equal(bounds.length,1,'Final recommendation stays open-ended');
    else {
        assert.ok(bounds.length===2 && bounds[1]>=bounds[0]);
        nextLevel=bounds[1]+1;
    }
}
assert.deepEqual(visible.map(r=>r.levelBadge),['green','green','amber','amber','amber','red','red']);
assert.deepEqual(Object.keys(data.appearance.regionPreviews).sort(),visible.map(r=>r.id).sort());
const inside = MengzhongWorldMap.prototype.withinHitArea;
for(const region of visible){
    assert.deepEqual(visible.filter(r=>inside(region.landmark[0]*data.width,region.landmark[1]*data.height,r.hitArea)).map(r=>r.id),[region.id]);
    assert.ok(region.enabled && region.targetScene && region.teleportCost.currency==='gold');
    assert.ok(Number.isSafeInteger(region.teleportCost.amount));
    const [l,t,r,b]=region.plaqueRect,[x,y]=region.levelCenter;
    assert.ok(x>l && x<r && y>(t+b)/2 && y<b);
}
assert.deepEqual(data.regions.find(r=>r.id===data.current).hitArea,[]);
assert.equal(data.regions.some(r=>r.id==='lost-desert'),false);
assert.equal(visible.filter(r=>inside(455,485,r.hitArea)).length,0);
for(const id of [data.current,'lost-desert']) {
    const map={catalog:data,root:{active:true},selected:''};
    MengzhongWorldMap.prototype.select.call(map,id);
    assert.equal(map.selected,'');
}
const results=[];
for(const [width,height] of [[390,844],[320,568],[320,844],[1280,900],[844,390],[543,595],[815,893],[1630,1786],[640,360],[2560,1271],[3840,1907]]){
    const g=worldMapPortraitLayout(width,height,data.portrait,data.regions,data.current);
    assert.equal(g.markers.length,7);
    assert.equal(g.detailHeight,56);
    assert.equal(g.columnWidth,Math.min(480,width));
    assert.ok(g.imageWidth<=g.columnWidth+.001 && Math.abs(g.imageHeight/g.imageWidth-data.height/data.width)<.0001);
    assert.ok(g.cardHeight<=height+.001 && Math.abs(g.cardHeight-g.mapHeight-56)<.001);
    const limit=(g.imageHeight-g.mapHeight)/2;
    for(const a of g.markers) {
        assert.ok(a.hitHeight>=44 && a.hitWidth>=44);
        assert.ok(Math.abs(a.x)+a.hitWidth/2<=g.imageWidth/2);
        const pan=Math.max(-limit,Math.min(limit,-a.y));
        assert.ok(Math.abs(a.y+pan)+a.hitHeight/2<=g.mapHeight/2+.001,'Unreachable '+a.id);
        if(width<=390 || width===1280) {
            const openingPan=-limit+Math.min(limit,18*g.scale);
            assert.ok(Math.abs(a.y+openingPan)+a.hitHeight/2<=g.mapHeight/2+.001,'Offscreen at open: '+a.id);
        }
        for(const b of g.markers.filter(m=>m!==a)) {
            assert.ok(Math.abs(a.x-b.x)>=(a.hitWidth+b.hitWidth)/2 || Math.abs(a.y-b.y)>=(a.hitHeight+b.hitHeight)/2,
                'Overlapping signs '+a.id+' '+b.id);
        }
    }
    results.push({width,height,image:[g.imageWidth,g.imageHeight],markers:g.markers});
}
const report=path.join(root,'reports',data.revision);
fs.mkdirSync(report,{recursive:true});
fs.writeFileSync(path.join(report,'layout.json'),JSON.stringify({results},null,2));
console.log('PASS seven world map destinations, continuous suggested levels, landmark hit areas, native footer and reachable targets at eleven viewport sizes');
