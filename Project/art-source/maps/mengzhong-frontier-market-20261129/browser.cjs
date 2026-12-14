const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const project = path.resolve(__dirname, '../../..');
const revision = path.basename(__dirname);
const out = path.resolve(project, '../outputs', revision);
const before = process.argv.includes('--before');
const cases = [
    ['strengthen','north','enhancement'], ['weapons','weapons','shop'],
    ['tailor','tailor','shop'], ['jeweller','jeweller','shop'], ['membership','east','membershipUpgrade'],
    ['recycle','south','recycle'], ['bloodstone','west','bloodstoneUpgrade'], ['portal',null,'world']
];
const routes = require(path.join(project, 'reports/town-greenery-decoration-20261115/navigation.json')).routes;
const shots = (page, name) => page.screenshot({path:path.join(out,name+'.png')});
const ready = page => page.waitForFunction(() => window.__demoReady && window.__project?.game?.npcDialogue?.targets.length === 7, null, {timeout:120000});
const settled = async page => {
    await page.waitForFunction(() => {const s=__project.game.sharedMapScene; return !s.pending && s.committed===s.wanted;});
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
};
function gameplaySave(snapshot) {
    const entries=JSON.parse(snapshot);
    return entries.map(([key,value])=>{
        if(!['project.player.progress','project.player.progress.backup'].includes(key))return [key,value];
        const pack=JSON.parse(value), records={...pack.records}, economy=JSON.parse(records['project.economy.v1']);
        // pagehide flushes elapsed play time into the checksummed save and its mirror.
        delete economy.activePlayMs;delete economy.revision;
        records['project.economy.v1']=economy;
        return [key,{version:pack.version,records}];
    });
}
async function visit(browser, width, height) {
    const ctx = await browser.newContext({viewport:{width,height}, deviceScaleFactor:width<720?2:1, hasTouch:width<720});
    const page=await ctx.newPage(), errors=[], warnings=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
    page.on('response', r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    try {
        const base=process.env.TOWN_QA_URL || 'http://127.0.0.1:9400/';
        await page.goto(new URL('?map=mengzhong',base).href,{waitUntil:'domcontentloaded'});
        await ready(page);
        await settled(page);
    const state=await page.evaluate(()=>({rev:__project.game.map.frontierMarketRevision, map:__project.game.map.id,
        art:__project.game.map.scene.registrySha256}));
        assert.equal(state.map,'mengzhong');assert.equal(state.rev,before?undefined:revision);
        await shots(page,(before?'before-':'arrival-')+width);
        if(before) return {width,state};
        assert.equal(state.art,require('./installed-map.json').scene.registrySha256);
        const storage=()=>page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
        const saved=await storage(), services=[];
        for(const [route,id,panel] of cases) {
            const point=routes.find(r=>r.name===route).approach;
            await page.evaluate(({pt,id})=>{
                const g=__project.game;
                if(!g.battle.canOccupy(pt.x,pt.y,g.battle.hero.radius))throw Error('Unwalkable doorstep');
                if(id){
                    const actor=g.npcDialogue.targets.find(t=>t.npc.id===id);
                    const prop=g.map.scene.props.find(p=>p.assetId===actor.npc.assetId);
                    const x=(prop.x-3072)/64, y=(3072-prop.y)/64;
                    for(const [dx,dy] of [[2.2,-2.4],[-2.2,-2.4],[2.4,-1.8],[-2.4,-1.8]]){
                        if(g.battle.canOccupy(x+dx,y+dy,g.battle.hero.radius)){pt={x:x+dx,y:y+dy};break;}
                    }
                }
                Object.assign(g.battle.hero,pt);g.battle.setInput(0,0);g.updateWorld(10);
            },{pt:point,id});
            await settled(page);
            const info=await page.evaluate(id=>{
                const g=__project.game, s=g.sharedMapScene, t=g.npcDialogue.targets.find(t=>t.npc.id===id);
                const node=t?t.bubble:g.worldMap.bubble;
                if(!node.activeInHierarchy)throw Error('Inactive entrance');
                const area=node.getComponent('cc.UITransform').getBoundingBoxToWorld();
                const point=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:area.x+area.width/2,y:area.y+area.height/2,z:0});
                const canvas=document.querySelector('canvas'), rect=canvas.getBoundingClientRect();
                const item={x:rect.x+point.x*rect.width/canvas.width,y:rect.y+(canvas.height-point.y)*rect.height/canvas.height};
                if(t) {
                    const sprite=t.avatar.getChildByName('MapNpcAnimatedVisual').getComponent('cc.Sprite');
                    if(!sprite.enabledInHierarchy || !sprite.spriteFrame)throw Error('Missing character');
                    const b=sprite.node.getComponent('cc.UITransform').getBoundingBoxToWorld();
                    const camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
                    const bl=camera.worldToScreen({x:b.x,y:b.y,z:0}),tr=camera.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});
                    item.crop=[rect.x+bl.x*rect.width/canvas.width,rect.y+(canvas.height-tr.y)*rect.height/canvas.height,
                        rect.x+tr.x*rect.width/canvas.width,rect.y+(canvas.height-bl.y)*rect.height/canvas.height];
                    const art=g.map.scene.assets[t.npc.assetId],poses=s.poses.get(t.npc.assetId);
                    item.atlas=art.animation.texture;item.frames=poses.length;
                    if(!poses.every(Boolean)||poses.length!==art.animation.frames.length)throw Error('Missing pose');
                    const durations=art.animation.frames.map(f=>f.durationMs);
                    const cycle=durations.reduce((a,b)=>a+b,0), clock=s.clock;
                    const anchor=[sprite.node.position.x,sprite.node.position.y];
                    let start=0;
                    for(let i=0;i<poses.length;i++){
                        const delta=(start+durations[i]/2-s.clock%cycle+cycle)%cycle;
                        s.updateAnimations(delta/1000);
                        if(sprite.spriteFrame!==poses[i]||sprite.node.position.x!==anchor[0]||sprite.node.position.y!==anchor[1]){
                            throw Error('Frame or foot anchor mismatch for '+id+' at '+i);
                        }
                        start+=durations[i];
                    }
                    s.clock=clock-1;s.updateAnimations(.001);
                }
                return item;
            },id);
            if(id)assert(info.atlas.includes(revision));
            assert(info.x>0 && info.x<width && info.y>0 && info.y<height);
            if(width===390)await shots(page,'game-'+route+'-390');
            if(width<720)await page.touchscreen.tap(info.x,info.y);else await page.mouse.click(info.x,info.y);
            await page.waitForFunction(panel=>{
                if(panel==='world')return __project.game.worldMap.isOpen;
                const s=__project.ui.snapshot();return s.phase==='ready'&&(panel==='shop'?s.page==='shop':s[panel]?.open);
            },panel,{timeout:18000});
            if(panel==='world')await page.evaluate(()=>__project.game.worldMap.close());else await page.evaluate(()=>__project.ui.close());
            await page.waitForFunction(()=>!__project.game.paused);
            services.push({route,panel,...info});
        }
        const residents=[];
        for(const route of require(path.join(out,'navigation.json')).routes.filter(v=>v.name.startsWith('ambient-'))){
            await page.evaluate(({pt,key})=>{
                const g=__project.game,prop=g.map.scene.props.find(p=>p.assetId===key);
                const x=(prop.x-3072)/64+2.0,y=(3072-prop.y)/64-2.2;
                for(const [dx,dy] of [[0,0],[-4,0],[0,1],[-4,1],[1,1],[-5,1]]){
                    if(g.battle.canOccupy(x+dx,y+dy,g.battle.hero.radius)){pt={x:x+dx,y:y+dy};break;}
                }
                Object.assign(g.battle.hero,pt);g.battle.setInput(0,0);g.updateWorld(10);
            },{pt:route.approach,key:route.name});
            await settled(page);
            const hit=await page.evaluate(key=>{
                const g=__project.game,s=g.sharedMapScene,idx=s.placements.findIndex(p=>p.id===key);
                const v=s.live.get(idx);
                if(!v?.sprite?.spriteFrame||!v.sprite.enabledInHierarchy)throw Error('Resident missing '+key);
                if(g.npcDialogue.targets.some(t=>t.npc.assetId===key))throw Error('Unexpected service');
                const bounds=v.node.getComponent('cc.UITransform').getBoundingBoxToWorld();
                const p=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen({x:bounds.x+bounds.width*.48,y:bounds.y+bounds.height*.57,z:0});
                const canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect();
                const camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
                const bl=camera.worldToScreen({x:bounds.x,y:bounds.y,z:0}),tr=camera.worldToScreen({x:bounds.x+bounds.width,y:bounds.y+bounds.height,z:0});
                return {x:r.x+p.x*r.width/canvas.width,y:r.y+(canvas.height-p.y)*r.height/canvas.height,
                    crop:[r.x+bl.x*r.width/canvas.width,r.y+(canvas.height-tr.y)*r.height/canvas.height,
                        r.x+tr.x*r.width/canvas.width,r.y+(canvas.height-bl.y)*r.height/canvas.height]};
            },route.name);
            if(width===390)await shots(page,'game-'+route.name+'-390');
            if(width<720)await page.touchscreen.tap(hit.x,hit.y);else await page.mouse.click(hit.x,hit.y);
            await settled(page);assert.equal(await page.evaluate(()=>__project.game.paused),false);
            residents.push({name:route.name,crop:hit.crop});
        }
        assert.equal(await storage(),saved);
        await page.reload({waitUntil:'domcontentloaded'});await ready(page);
        const restored=await storage();
        assert.deepEqual(gameplaySave(restored),gameplaySave(saved));
        assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
        return {width,height,state,url:page.url(),services,residents,errors,warnings};
    } finally {await ctx.close();}
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try {
        const results=[];
        for (const [w,h] of before?[[390,844]]:[[390,844],[320,568],[1280,900]]) {
            results.push(await visit(browser,w,h));console.log('PASS town',w);
        }
        fs.writeFileSync(path.join(out,before?'before.json':'browser.json'),JSON.stringify(results,null,2));
    } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
