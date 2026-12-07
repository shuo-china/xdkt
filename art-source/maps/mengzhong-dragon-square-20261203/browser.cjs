const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const revision = path.basename(__dirname);
const out = path.resolve(__dirname, '../../../../outputs', revision);
const map = require('./installed-map.json');
const services = require('../../../assets/resources/data/mengzhong-npcs.json').npcs;
const panels = {strengthen:'enhancement', bloodstone:'bloodstoneUpgrade', membership:'membershipUpgrade'};
const ready = page => page.waitForFunction(() => window.__demoReady && __project.game.npcDialogue?.targets.length === 7 &&
    __project.ui.phase === 'ready' && document.querySelector('#game-loading')?.hidden !== false);
async function settled(page) {
    await page.waitForFunction(() => {
        const s = __project.game.sharedMapScene;
        return !s.pending && s.wanted === s.committed && !s.waitingForView;
    });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
async function geometry(page) {
    return page.evaluate(() => {
        const g = __project.game, scene = g.sharedMapScene;
        const camera = g.canvas.getComponent('cc.Canvas').cameraComponent;
        const canvas = document.querySelector('#GameCanvas'), rect = canvas.getBoundingClientRect();
        const pixel = (x,y) => {
            const p = camera.worldToScreen({x,y,z:0});
            return {x:rect.left+p.x*rect.width/canvas.width,y:rect.bottom-p.y*rect.height/canvas.height};
        };
        const bounds = n => {
            const b = n.getComponent('cc.UITransform').getBoundingBoxToWorld();
            const tl=pixel(b.xMin,b.yMax), br=pixel(b.xMax,b.yMin);
            return {left:tl.x,right:br.x,top:tl.y,bottom:br.y,x:(tl.x+br.x)/2,y:(tl.y+br.y)/2};
        };
        const result = {};
        for (const t of g.npcDialogue.targets) {
            const key=t.npc.assetId, def=g.map.scene.assets[key].animation;
            const pose=t.avatar.getChildByName('MapNpcAnimatedVisual').getComponent('cc.Sprite');
            const frames=scene.poses.get(key);
            if (!pose.enabledInHierarchy || !pose.spriteFrame || frames.length !== def.frames.length || !frames.every(Boolean))
                throw Error('Missing animated pose for '+key);
            result[t.npc.id] = {badge:bounds(t.bubble), body:bounds(t.hit), frames:frames.length};
        }
        result.portal = {badge:bounds(g.worldMap.bubble)};
        return result;
    });
}
async function visit(browser,width,height) {
    const touch=width<700, page=await browser.newPage({viewport:{width,height},hasTouch:touch,
        deviceScaleFactor:width===390?2:1});
    const errors=[], warnings=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text()); if(m.type()==='warning') warnings.push(m.text());});
    page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url());});
    try {
        await page.goto('http://127.0.0.1:9400/?map=mengzhong');
        await ready(page); await settled(page);
        const state=await page.evaluate(()=>({art:__project.game.map.scene.registrySha256, rev:__project.game.map.dragonSquareRevision}));
        assert.equal(state.art,map.scene.registrySha256);
        assert.equal(state.rev,revision);
        const geo=await geometry(page);
        await page.screenshot({path:path.join(out,'arrival-'+width+'.png')});
        const clicked=[];
        const click = async point => {
            assert(point.x>0 && point.x<width && point.y>0 && point.y<height, JSON.stringify(point));
            if(touch) await page.touchscreen.tap(point.x,point.y); else await page.mouse.click(point.x,point.y);
        };
        for (const npc of services) {
            // Verify both registered ways to enter from the natural town arrival camera.
            for (const target of ['badge','body']) {
                const point=(await geometry(page))[npc.id][target];
                await click(point);
                await page.waitForFunction(({kind,panel,category})=>{
                    const ui=__project.ui,s=ui.snapshot();
                    if(kind==='shop') return s.page==='shop' && ui.shopCategory===category;
                    if(kind==='bestiary') return s.page==='bestiary' && s.bestiary?.count>0;
                    return s[panel]?.open;
                },{kind:npc.functionId,panel:panels[npc.functionId],category:npc.shopCategory},{timeout:5000}).catch(e=>{
                    throw Error(npc.id+' '+target+' at '+JSON.stringify(point)+' '+e.message);
                });
                await page.evaluate(()=>__project.ui.close());
                await page.waitForFunction(()=>!__project.game.paused);
                clicked.push(npc.id+'/'+target);
            }
        }
        await click(geo.portal.badge);
        await page.waitForFunction(()=>__project.game.worldMap.isOpen);
        await page.evaluate(()=>__project.game.worldMap.close());
        clicked.push('portal');
        if(width===390){
            const doors={north:'smith-door',west:'bloodstone-door',east:'membership-door',tailor:'tailor-gate',jeweller:'jeweller-gate'};
            const routes=require(path.join(out,'navigation.json')).routes;
            for(const npc of services.filter(n=>n.additionalHitAssetIds?.length)){
                const pt=routes.find(r=>r.name===doors[npc.id]).approach;
                await page.evaluate(p=>{
                    const g=__project.game;
                    if(!g.battle.canOccupy(p.x,p.y,g.battle.hero.radius))throw Error('Blocked shop approach');
                    Object.assign(g.battle.hero,p);g.updateWorld(10);
                },pt);
                await settled(page);
                const target=await page.evaluate(id=>{
                    const g=__project.game,n=g.npcDialogue.targets.find(t=>t.npc.id===id).additionalHits[0];
                    const pos=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(n.worldPosition);
                    const c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
                    return {x:r.left+pos.x*r.width/c.width,y:r.bottom-pos.y*r.height/c.height};
                },npc.id);
                if(npc.id==='west')await page.screenshot({path:path.join(out,'bloodstone-workshop-390.png')});
                await click(target);
                await page.waitForFunction(({kind,panel,category})=>{
                    const ui=__project.ui,s=ui.snapshot();
                    return kind==='shop' ? ui.shopCategory===category && s.page==='shop' : s[panel]?.open;
                },{kind:npc.functionId,panel:panels[npc.functionId],category:npc.shopCategory});
                await page.evaluate(()=>__project.ui.close());
                await page.waitForFunction(()=>!__project.game.paused);
                clicked.push(npc.id+'/building');
            }
        }
        await page.reload(); await ready(page); await settled(page);
        assert.deepEqual(Object.keys(await geometry(page)),Object.keys(geo));
        assert.deepEqual(errors,[]); assert.deepEqual(warnings,[]);
        const report={width,height,url:page.url(),state,geometry:geo,clicked,errors,warnings};
        fs.writeFileSync(path.join(out,'browser-'+width+'.json'),JSON.stringify(report,null,2));
        console.log('PASS',width,clicked.length,'verified entrance taps');
    } finally {await page.close();}
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try {for(const [w,h] of [[390,844],[320,568],[1280,900]]) await visit(browser,w,h);}
    finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
