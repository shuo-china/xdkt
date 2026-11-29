const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const project = path.resolve(__dirname, '../../..');
const defaultOut = path.resolve(project, '../outputs/town-art-redraw-20261118');
const before = process.argv.includes('--before');
const base = process.env.TOWN_QA_URL || 'http://127.0.0.1:9400/';
const routes = require(path.join(project, 'reports/town-greenery-decoration-20261115/navigation.json')).routes;
const visits = [
    ['strengthen','north','enhancement'], ['weapons','weapons','shop'], ['tailor','tailor','shop'],
    ['jeweller','jeweller','shop'], ['membership','east','membershipUpgrade'],
    ['recycle','south','recycle'], ['bloodstone','west','bloodstoneUpgrade']
];
const readSave = page => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
const drawn = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));

async function approach(page, point) {
    await page.evaluate(pt => {
        const game = __project.game;
        if (!game.battle.canOccupy(pt.x, pt.y, game.battle.hero.radius)) throw new Error('No walkable approach');
        Object.assign(game.battle.hero, pt);
        game.battle.setInput(0,0);
        game.updateWorld(10);
    }, point);
    await page.waitForFunction(() => {
        const scene = __project.game.sharedMapScene;
        return !scene.pending && scene.committed === scene.wanted;
    });
    await drawn(page);
}

async function run({out=defaultOut, checkEnvironment, widths=before ? [390] : [390,1280]}={}) {
    const browser = await chromium.launch({channel:'chrome',headless:true});
    const results = [];
    try {
        for (const width of widths) {
            const context = await browser.newContext({viewport:{width,height:width===390?844:width===320?568:900},
                deviceScaleFactor:width<720?2:1, hasTouch:width<720});
            const page = await context.newPage(), errors = [], warnings = [];
            page.on('pageerror', error => errors.push(String(error)));
            page.on('console', message => {
                if (message.type()==='error') errors.push(message.text());
                if (message.type()==='warning') warnings.push(message.text());
            });
            page.on('response', response => {if(response.status() >= 400) errors.push(response.status()+' '+response.url())});
            await page.goto(base+'?map=mengzhong', {waitUntil:'domcontentloaded'});
            const ready = () => page.waitForFunction(() => window.__demoReady && window.__project?.game.npcDialogue, null, {timeout:90000});
            await ready();
            const artRevision = await page.evaluate(() => __project.game.map.subjectArtRevision || null);
            assert.equal(artRevision, before ? null : 'town-art-redraw-20261118');
            const saved = await readSave(page), seen = [];
            for (const [route,id,panel] of visits) {
                await approach(page, routes.find(r => r.name===route).approach);
                const state = await page.evaluate(id => {
                    const g = __project.game, t = g.npcDialogue.targets.find(t => t.npc.id===id);
                    const sprite = t.avatar.getChildByName('MapNpcAnimatedVisual').getComponent('cc.Sprite');
                    if (!sprite.spriteFrame || !sprite.enabledInHierarchy) throw new Error('Unloaded character '+id);
                    const box = t.bubble.getComponent('cc.UITransform').getBoundingBoxToWorld();
                    const cam = g.canvas.getComponent('cc.Canvas').cameraComponent;
                    const pt = cam.worldToScreen({x:box.x+box.width/2,y:box.y+box.height/2,z:0});
                    const canvas = document.querySelector('canvas'), rect = canvas.getBoundingClientRect();
                    const assets = g.map.scene.assets[t.npc.assetId], scene=g.sharedMapScene;
                    const frames=scene.poses.get(t.npc.assetId), durations=assets.animation.frames.map(f=>f.durationMs);
                    const clock=scene.clock, total=durations.reduce((a,b)=>a+b,0);
                    const anchor=[sprite.node.position.x,sprite.node.position.y];
                    let start=0;
                    for(let i=0;i<frames.length;i++){
                        const target=start+durations[i]/2;
                        scene.updateAnimations(((target-scene.clock%total+total)%total)/1000);
                        if(sprite.spriteFrame!==frames[i] || sprite.node.position.x!==anchor[0] || sprite.node.position.y!==anchor[1]){
                            throw new Error('Wrong pose or displaced anchor for '+id+' frame '+i);
                        }
                        start+=durations[i];
                    }
                    scene.clock=clock-1;
                    scene.updateAnimations(.001);
                    return {x:rect.x+pt.x*rect.width/canvas.width, y:rect.y+(canvas.height-pt.y)*rect.height/canvas.height,
                        atlas:assets.animation.texture, poses:frames.length, fixedAnchor:anchor};
                },id);
                assert(state.x>=0 && state.x<width && state.y>=0 && state.y<page.viewportSize().height);
                if (!before) assert(state.atlas.includes('town-art-redraw-20261118'));
                if (width===390 || route==='strengthen') {
                    await page.screenshot({path:path.join(out,(before?'before-':'game-')+width+'-'+route+'.png')});
                }
                if (!before) {
                    if(width<720) await page.touchscreen.tap(state.x,state.y);
                    else await page.mouse.click(state.x,state.y);
                    await page.waitForFunction(panel => {
                        const ui=__project.ui.snapshot();
                        return ui.phase==='ready' && (panel==='shop' ? ui.page==='shop' : ui[panel]?.open);
                    },panel,{timeout:20000});
                    await page.evaluate(() => __project.ui.close());
                    await page.waitForFunction(() => !__project.game.paused);
                }
                seen.push({id,panel,...state});
            }
            const environment=checkEnvironment ? await checkEnvironment(page,width,approach,drawn) : undefined;
            assert.equal(await readSave(page), saved);
            await page.reload({waitUntil:'domcontentloaded'});
            await ready();
            assert.equal(await readSave(page), saved);
            assert.deepEqual(errors,[]);
            if (checkEnvironment) assert.deepEqual(warnings,[]);
            results.push({width,artRevision,url:page.url(),seen,environment,errors,warnings});
            await context.close();
            console.log('PASS',width,seen.length,'service visits, refresh and isolated save');
        }
        fs.writeFileSync(path.join(out,(before?'before-':'')+'browser.json'), JSON.stringify(results,null,2));
    } finally {
        await browser.close();
    }
}
module.exports={run};
if (require.main === module) run().catch(err => {console.error(err);process.exitCode=1});
