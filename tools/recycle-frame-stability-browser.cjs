
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const url=process.env.QA_URL||'http://127.0.0.1:9400/?map=mengzhong';
async function tap(p,name) {
    const point=await p.evaluate(name=>{
        const g=__project.game,el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect();
        const node=g.canvas.getComponentsInChildren('cc.UITransform').find(t=>t.node.name===name&&t.node.activeInHierarchy)?.node;
        if(!node)throw Error('Missing '+name);
        const c=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(node.worldPosition);
        return [r.x+c.x*r.width/el.width,r.y+(el.height-c.y)*r.height/el.height];
    },name);
    await p.mouse.click(...point);
    await p.waitForTimeout(120);
}
const snap=p=>p.evaluate(()=>Object.fromEntries(__project.ui.recyclePanel.cells.filter(({cell})=>cell.root.activeInHierarchy).map(({cell,check})=>{
    const sprite=cell.root.getComponent('cc.Sprite'),{x,y,width,height}=sprite.spriteFrame.rect;
    const {r,g,b,a}=sprite.color;
    return [cell.item.id,{frame:[x,y,width,height,r,g,b,a],checked:check.getChildByName('RecycleItemCheck').activeInHierarchy,
        rim:!!check.getChildByName('RecycleSelectionRim'),foreign:cell.root.getChildByName('Selected').active}];
})));
(async()=>{
    const b=await chromium.launch({channel:'chrome',headless:true});
    try{for(const [width,height] of [[320,568],[390,844],[1280,900]]){
        const ctx=await b.newContext({viewport:{width,height}});
        const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
        await p.goto(url);
        await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:90000});
        await p.evaluate(()=>{
            const e=__project.game.economy;
            const list=e.catalog.filter(i=>i.tier);
            const byTier=[...new Map(list.map(i=>[i.tier,i])).values()];
            e.transaction(s=>{for(const t of byTier.slice(0,5))e.addInstance(s,t.id);});
        });
        await tap(p,'BottomNav-recycle'); await p.waitForFunction(()=>__project.ui.recyclePanel.snapshot().open);
        const before=await snap(p),ids=Object.keys(before);
        assert(ids.length>=3);
        assert(new Set(Object.values(before).map(x=>String(x.frame))).size>=2);
        for(const id of ids.slice(0,3))await tap(p,'RecycleItem-'+id);
        const after=await snap(p);
        for(const [i,id] of ids.entries()){
           assert.deepEqual(after[id].frame,before[id].frame);
           assert.equal(after[id].checked,i<3);
           assert.equal(after[id].rim,false);
           assert.equal(after[id].foreign,false);
        }
        await tap(p,'RecycleClear');
        assert.deepEqual(await snap(p),before);
        assert.deepEqual(errors,[]);
        console.log('PASS',width,height,ids.length,'frames unchanged; green checks and Clear work');
        await ctx.close();
    }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

