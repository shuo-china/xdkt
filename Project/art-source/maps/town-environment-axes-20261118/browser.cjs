const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {run}=require('../town-art-redraw-20261118/browser.cjs');
const revision=path.basename(__dirname);
const out=path.resolve(__dirname,'../../../../outputs',revision);
const routes=JSON.parse(fs.readFileSync(path.join(out,'navigation.json'))).routes;
const scenes=[
    ['portal','mengzhong-center-teleport-stone'],['noticeboard-front','town-noticeboard'],
    ['pond',''],['south-pond-north',''],['decor-002-approach',''],['south-pond-south',''],
    ['tailor-yard-gate','wood-fence-panel']
];

async function checkEnvironment(page,width,approach,drawn){
    const environment=await page.evaluate(()=>__project.game.map.environmentArtRevision);
    assert.equal(environment,revision);
    const observed=[];
    for(const [route,expected] of scenes){
        await approach(page,routes.find(r=>r.name===route).approach);
        const state=await page.evaluate(()=>{
            const s=__project.game.sharedMapScene;
            return Array.from(s.visible,id=>{
                const p=s.placements[id], v=s.live.get(id), frame=s.frames.get(p.texture);
                return {id:p.id||'ground',path:p.texture,loaded:p.animation?!!v?.node.activeInHierarchy:
                    !!frame && v?.sprite?.spriteFrame===frame && v.node.activeInHierarchy};
            });
        });
        const installed=state.filter(a=>a.path.includes(revision));
        assert(installed.some(a=>a.id==='ground' && a.loaded));
        assert(installed.every(a=>a.loaded),route+' contains an unmounted texture');
        if(expected) assert(installed.some(a=>a.id===expected),route);
        if(route==='south-pond-south') assert(installed.some(a=>a.id.startsWith('front-wall-')));
        await page.screenshot({path:path.join(out,'game-'+width+'-'+route+'.png')});
        observed.push({route,textures:installed.length});
        if(route==='portal'){
            const [x,y]=await page.evaluate(()=>{
                const g=__project.game,box=g.worldMap.bubble.getComponent('cc.UITransform').getBoundingBoxToWorld();
                const cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
                const pos=cam.worldToScreen({x:box.x+box.width/2,y:box.y+box.height/2,z:0});
                const canvas=document.querySelector('canvas'),r=canvas.getBoundingClientRect();
                return [r.x+pos.x*r.width/canvas.width,r.y+(canvas.height-pos.y)*r.height/canvas.height];
            });
            if(width<720) await page.touchscreen.tap(x,y);
            else await page.mouse.click(x,y);
            await page.waitForFunction(()=>__project.game.worldMap.isOpen);
            await page.evaluate(()=>__project.game.worldMap.close());
            await page.waitForFunction(()=>!__project.game.paused);
            await drawn(page);
        }
    }
    return {revision,portalOpened:true,observed};
}

async function validatePreview(){
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        const page=await browser.newPage();
        await page.goto(pathToFileURL(path.join(out,'playable/preview.html')).href);
        await page.waitForFunction(()=>window.__scene?.ready);
        const result=await page.evaluate(()=>__scene.traverseAll());
        assert(result.ok && result.results.length===40 && result.results.every(r=>r.ok));
        fs.writeFileSync(path.join(out,'playable/chrome-navigation.json'),JSON.stringify(result,null,2));
    }finally{await browser.close();}
}

(async()=>{
    await validatePreview();
    await run({out,checkEnvironment,widths:[390,320,1280]});
})().catch(error=>{console.error(error);process.exitCode=1});
