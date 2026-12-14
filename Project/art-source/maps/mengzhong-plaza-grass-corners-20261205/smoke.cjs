const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const map = require('./installed-map.json');
const out = path.resolve(__dirname, '../../../../outputs', path.basename(__dirname));
const spots = [[526,429],[727,429],[526,814],[727,814]];
const goals = spots.map(([x,y])=>( {x:(x-627)*3.12/64,y:(616-y)*3.12/64} ));

async function verify() {
    const browser = await chromium.launch({channel:'chrome',headless:true});
    const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
    const problems=[];
    page.on('pageerror',e=>problems.push(e.message));
    page.on('console',m=>{if (['warning','error'].includes(m.type())) problems.push(m.text());});
    page.on('response',r=>{if (r.status()>=400) problems.push(r.status()+' '+r.url());});
    try {
        await page.goto('http://localhost:9400/?map=mengzhong');
        await page.waitForFunction(()=>window.__demoReady && __project.ui.phase==='ready' &&
            document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});
        const info = await page.evaluate(()=>{
            const m=__project.game.map;
            return {registry:m.scene.registrySha256,revision:m.revision,mapId:m.id,
                textures:m.scene.floorChunks.map(tile=>tile.texture)};
        });
        assert.equal(info.mapId,'mengzhong');
        assert.equal(info.revision,map.revision);
        assert.equal(info.registry,map.scene.registrySha256);
        assert.equal(info.textures.filter(name=>name.includes(map.revision)).length,4);
        const walked = [];
        for (const [i,goal] of goals.entries()) {
            const result=await page.evaluate(goal=>{
                const g=__project.game,b=g.battle;
                if(!b.canOccupy(goal.x,goal.y,b.hero.radius)) throw Error('Blocked grass corner');
                b.setInput(0,0);
                b.navigateTo(goal);
                let ticks=0;
                while(b.navigationPath.length && ticks<3500){b.step();ticks++;}
                g.updateWorld(1,true);
                return {ticks,delta:Math.hypot(b.hero.x-goal.x,b.hero.y-goal.y)};
            },goal);
            assert.ok(result.delta<.31,JSON.stringify(result));
            await page.waitForFunction(()=>{
                const m=__project.game.sharedMapScene;
                return !m.pending && m.committed===m.wanted && !m.waitingForView;
            });
            if (i===2) await page.screenshot({path:path.join(out,'southwest-390.png'),scale:'css'});
            walked.push({goal,...result});
        }
        await page.reload();
        await page.waitForFunction(()=>window.__demoReady && __project.game.map.id==='mengzhong');
        assert.equal(await page.evaluate(()=>__project.game.map.scene.registrySha256),map.scene.registrySha256);
        assert.deepEqual(problems,[]);
        fs.writeFileSync(path.join(out,'smoke.json'),JSON.stringify({release:new URL(page.url()).pathname,walked,problems}));
        console.log('PASS four grass corners on foot and 390-wide reload.');
    } finally {
        await browser.close();
    }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
