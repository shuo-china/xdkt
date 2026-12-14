const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const map = require('./installed-map.json');
const out = path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const asset = 'plaza-dragon-inlay';

async function visit(browser,width,height) {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width===390?2:1,hasTouch:width<700});
    const page=await context.newPage();
    const issues=[];
    page.on('pageerror',e=>issues.push(e.message));
    page.on('console',m=>{if(['warning','error'].includes(m.type()))issues.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
    try {
        await page.goto('http://localhost:9400/?map=mengzhong');
        await page.waitForFunction(()=>window.__demoReady && __project.ui.phase==='ready' &&
            document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});
        await page.waitForFunction(key=>{
            const s=__project.game.sharedMapScene,i=s.placements.findIndex(p=>p.id===key);
            return !s.pending && !!s.live.get(i)?.sprite.spriteFrame;
        },asset);
        const state=await page.evaluate(key=>{
            const g=__project.game,s=g.sharedMapScene;
            const index=s.placements.findIndex(p=>p.id===key);
            const view=s.live.get(index);
            const floor=[...s.live.values()].filter(v=>v.node.name.startsWith('MapFloor-'));
            let walkable=0;
            for(let y=-5;y<=5;y+=.22) for(let x=-5;x<=5;x+=.22){
                if(Math.hypot(x,y)>5.16)continue;
                if(!g.battle.canOccupy(x,y,g.battle.hero.radius))throw Error('Blocked relief sample '+[x,y]);
                walkable++;
            }
            const p=s.placements[index];
            return {revision:g.map.revision,registry:g.map.scene.registrySha256,
                centered:p.x===0&&p.y===0,rear:p.ground&&view.node.parent===g.ground,
                aboveFloor:floor.length>0&&floor.every(f=>f.node.getSiblingIndex()<view.node.getSiblingIndex()),
                walkable,buttonVisible:g.worldMap.bubble.activeInHierarchy, edgingTiles:g.map.scene.floorChunks.filter(c=>c.texture.includes(g.map.revision)).length};
        },asset);
        assert.equal(state.revision,map.revision);
        assert.equal(state.registry,map.scene.registrySha256);
        assert.equal(state.edgingTiles,12);
        assert.ok(state.centered&&state.rear&&state.aboveFloor&&state.buttonVisible,JSON.stringify(state));
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        if(width===390)await page.screenshot({path:path.join(out,'inlay-390.png'),scale:'css'});
        const route=await page.evaluate(()=>{
            const g=__project.game,b=g.battle,out=[];
            for(const goal of [{x:-6,y:0},{x:6,y:0},{x:0,y:0}]){
                b.navigateTo(goal);
                let ticks=0;
                while(b.navigationPath.length&&ticks<1500){
                    b.step();ticks++;
                    if(!b.canOccupy(b.hero.x,b.hero.y,b.hero.radius))throw Error('Blocked while crossing inlay');
                }
                out.push({ticks,error:Math.hypot(b.hero.x-goal.x,b.hero.y-goal.y)});
            }
            g.updateWorld(1,true);
            return out;
        });
        assert.ok(route.every(r=>r.error<.31&&r.ticks>0),JSON.stringify(route));
        const point=await page.evaluate(()=>{
            const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
            const p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(g.worldMap.bubble.worldPosition);
            return [r.left+p.x*r.width/c.width,r.bottom-p.y*r.height/c.height];
        });
        if(width<700)await page.touchscreen.tap(...point);else await page.mouse.click(...point);
        await page.waitForFunction(()=>__project.game.worldMap.isOpen);
        assert.deepEqual(issues,[]);
        return {width,release:new URL(page.url()).pathname,state,route};
    } finally {
        await context.close();
    }
}

(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try {
        const runs=[];
        for(const [width,height] of [[390,844],[320,568],[1280,900]])runs.push(await visit(browser,width,height));
        fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(runs,null,2));
        console.log('PASS rendered ground order, walkable dragon, crossing and world map on three viewports.');
    } finally {
        await browser.close();
    }
})().catch(e=>{console.error(e);process.exitCode=1;});

