const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const project = path.resolve(__dirname,'../../..');
const revision = path.basename(__dirname);
const out = path.resolve(project,'../outputs',revision);
const nav = JSON.parse(fs.readFileSync(path.join(out,'navigation.json'))).routes;
const base='http://127.0.0.1:9400/';
const previous='00d2ea235f7b4800';
const render = p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))));

async function approach(p,x,y){
    await p.evaluate(([x,y])=>{
        const g=__project.game;
        if(!g.battle.canOccupy(x,y,g.battle.hero.radius)) throw Error('Unreachable camera point');
        Object.assign(g.battle.hero,{x,y});
        g.battle.setInput(0,0);
        g.updateWorld(10);
    },[x,y]);
    await p.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending && s.committed===s.wanted});
    await render(p);
}
async function visit(p,route){
    const {x,y}=nav.find(r=>r.name===route).approach;
    await approach(p,x,y);
}
async function click(p,name){
    const pt=await p.evaluate(name=>{
        const g=__project.game;
        function search(n){
            if(!n.activeInHierarchy)return null;
            if(n.name===name)return n;
            for(const child of n.children){const found=search(child);if(found)return found;}
        }
        const n=search(g.canvas);
        if(!n)throw Error('Missing scene node '+name);
        const ui=n.getComponent('cc.UITransform'), local=n.position.clone();
        local.set((.5-ui.anchorX)*ui.width,(.5-ui.anchorY)*ui.height,0);
        const w=ui.convertToWorldSpaceAR(local);
        const s=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(w);
        const canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect();
        return {x:r.x+s.x*r.width/canvas.width,y:r.y+(canvas.height-s.y)*r.height/canvas.height};
    },name);
    const size=p.viewportSize();
    assert(pt.x>=0&&pt.y>=0&&pt.x<size.width&&pt.y<size.height,JSON.stringify({name,pt,size}));
    if(size.width<720)await p.touchscreen.tap(pt.x,pt.y);else await p.mouse.click(pt.x,pt.y);
    await render(p);
}
const storage=p=>p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
async function listMetrics(p){
    return p.evaluate(()=>{
        const ui=__project.ui,s=ui.equipmentShop,g=__project.game;
        const camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
        const canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect();
        function topY(node,offset){
            const v=node.position.clone();v.set(0,offset,0);
            const w=node.getComponent('cc.UITransform').convertToWorldSpaceAR(v);
            return rect.y+(canvas.height-camera.worldToScreen(w).y)*rect.height/canvas.height;
        }
        const first=s.rows[0],last=s.rows.at(-1),h=s.root.getComponent('cc.UITransform').height;
        return {count:s.items.length,first:s.items[0].id,last:s.items.at(-1).id,
                bodyTop:topY(ui.main.content,0),listTop:topY(s.root,h/2),listBottom:topY(s.root,-h/2),
                firstPaint:topY(first,93.5),lastBottom:topY(last,-93.5),rowPitch:topY(first,0)-topY(first,200),
                xScale:Math.abs(topY(first,0)-topY(first,1))};
    });
}
async function run(p,width,before){
    const ready=()=>p.waitForFunction(()=>window.__demoReady && __project.game.npcDialogue?.targets.length===7,null,{timeout:90000});
    if(before){
        // Use the prior release's entry HTML only in this isolated page. All hashed
        // subresources use their actual versioned HTTP paths on the same server.
        await p.route(base+'v/'+previous+'/?*',route=>route.fulfill({path:path.join(project,'build/mobile-web',previous,'index.html'),contentType:'text/html'}));
    }
    await p.goto((before?base+'v/'+previous+'/':base)+'?map=mengzhong',{waitUntil:'domcontentloaded'});
    await ready();
    assert.equal(await p.evaluate(()=>__project.game.map.noticeboardRevision),before?'town-noticeboard-balanced-large-20261113':revision);
    const save=await storage(p);
    const results=[];
    for(const [id,route] of before?[['tailor','tailor']]:[['tailor','tailor'],['weapons','weapons'],['jeweller','jeweller']]){
        await visit(p,route);
        await click(p,'NpcFunctionBubble-'+id);
        await p.waitForFunction(()=>__project.ui.phase==='ready' && __project.ui.state.page==='shop' && __project.ui.equipmentShop.root.active);
        await render(p);
        const m=await listMetrics(p);
        const inset=(m.listTop-m.bodyTop)/m.xScale;
        assert(Math.abs(inset-(before?16:42))<.02,JSON.stringify(m));
        assert(m.firstPaint>m.listTop && Math.abs(m.rowPitch/m.xScale-200)<.1);
        if(id==='tailor')await p.screenshot({path:path.join(out,(before?'prior-':'')+'shop-'+width+'.png')});
        await p.evaluate(()=>__project.ui.equipmentShop.scroll.scrollToBottom(0));
        await render(p);
        const bottom=await listMetrics(p);
        assert(bottom.lastBottom<=bottom.listBottom+.75,JSON.stringify(bottom));
        if(!before){
            await click(p,'ShopPurchase-'+bottom.last);
            await p.waitForFunction(id=>__project.ui.state.detail?.itemId===id,bottom.last);
            await p.keyboard.press('Escape');
            await p.waitForFunction(()=>__project.ui.state.depth===1);
        }
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>!__project.game.paused);
        results.push({id,inset,firstPaint:m.firstPaint,bodyTop:m.bodyTop,scale:m.xScale,items:m.count});
    }
    // A single camera reveals the crystal footprint and the former board position.
    await approach(p,-.75,-10.75);
    await p.screenshot({path:path.join(out,(before?'prior-':'')+'square-'+width+'.png')});
    if(!before){
        const scene=await p.evaluate(()=>{
            const g=__project.game,s=g.sharedMapScene,board=[...s.live.values()].find(v=>v.node.sharedMapAssetId==='town-noticeboard');
            const walk=(x,y)=>g.battle.canOccupy((x-3072)/64,(3072-y)/64,g.battle.hero.radius);
            return {art:!!board?.sprite.spriteFrame,oldSpot:walk(2842,3795),newBase:walk(3076.96,3615.34),
                crystals:s.placements.filter(v=>v.id==='subject-bloodstone-building').length,
                boards:s.placements.filter(v=>v.id==='town-noticeboard').length,
                west:g.npcDialogue.targets.find(t=>t.npc.id==='west').additionalHits.map(n=>n.name)};
        });
        assert.deepEqual(scene,{art:true,oldSpot:true,newBase:false,crystals:0,boards:1,west:['NpcAdditionalTap-west-cottage-east']});
        await click(p,'MapProp-town-noticeboard');
        assert.equal(await p.evaluate(()=>__project.game.paused),false);
        await visit(p,'bloodstone');
        await click(p,'NpcFunctionBubble-west');
        await p.waitForFunction(()=>__project.ui.snapshot().bloodstoneUpgrade?.open);
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>!__project.game.paused);
        await click(p,'NpcAdditionalTap-west-cottage-east');
        await p.waitForFunction(()=>__project.ui.snapshot().bloodstoneUpgrade?.open);
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>!__project.game.paused);
        assert.equal(await storage(p),save);
        await p.reload({waitUntil:'domcontentloaded'});
        await ready();
        assert.equal(await storage(p),save);
    }
    return {before,width,url:p.url(),results};
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        const report=[];
        for(const [width,height,before] of [[390,844,true],[390,844,false],[320,568,false],[1280,900,false]]){
            const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<720?2:1,hasTouch:width<720});
            const p=await ctx.newPage(),issues=[];
            p.on('pageerror',err=>issues.push(err.message));
            p.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text())});
            p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url())});
            const view=await run(p,width,before);
            assert.deepEqual(issues,[]);
            report.push(view);
            console.log('PASS',before?'previous':'current',width,view.results);
            await ctx.close();
        }
        fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(report,null,2));
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
