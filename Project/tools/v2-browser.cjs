const { chromium }=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path');
const {decodeServerFrames}=require('../assets/scripts/core/ProtocolV2');
const root=process.argv[2],host='127.0.0.1:19482';
const origin='http://'+host;
async function tapHudNode(page, nodeName) {
    await page.waitForFunction(
        name =>
            window.__project?.game?.hud
                ?.getComponentsInChildren('cc.UITransform')
                .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    const [x, y] = await page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.hud
            .getComponentsInChildren('cc.UITransform')
            .find(item => item.node.name === name && item.node.activeInHierarchy);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas
            .getComponent('cc.Canvas')
            .cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [
            rect.left + (screen.x * rect.width) / canvas.width,
            rect.top + (1 - screen.y / canvas.height) * rect.height,
        ];
    }, nodeName);
    await page.touchscreen.tap(x, y);
}

async function tapWorldObjectNode(page, nodeName) {
    await page.waitForFunction(
        name =>
            window.__project?.game?.world
                ?.getComponentsInChildren('cc.UITransform')
                .some(t => t.node.name === name && t.node.activeInHierarchy),
        nodeName,
        { timeout: 15000 }
    );
    const [x, y] = await page.evaluate(async name => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const g = window.__project.game;
        const t = g.world
            .getComponentsInChildren('cc.UITransform')
            .find(item => item.node.name === name && item.node.activeInHierarchy);
        const box = t.getBoundingBoxToWorld();
        const screen = g.canvas
            .getComponent('cc.Canvas')
            .cameraComponent.worldToScreen({ x: box.center.x, y: box.center.y, z: 0 });
        const canvas = document.querySelector('canvas');
        const rect = canvas.getBoundingClientRect();
        return [
            rect.left + (screen.x * rect.width) / canvas.width,
            rect.top + (1 - screen.y / canvas.height) * rect.height,
        ];
    }, nodeName);
    await page.touchscreen.tap(x, y);
}

async function run(){
 const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--enable-unsafe-swiftshader']});
 try{
 for(const width of [390,320,1280]){
    const page=await browser.newPage({viewport:{width,height:width===1280?800:844},hasTouch:true,isMobile:width<600});
    const issues=[];
    let opens=0,connected=0,snapshot=0,ready=false;
    page.on('pageerror',e=>issues.push(e.message));
    page.on('console',msg=>{if(['error','warning'].includes(msg.type()))console.log(msg.text().slice(0,160));});
    await page.route('**/*',r=>new URL(r.request().url()).host===host?r.continue():r.abort());
    page.on('websocket',ws=>{
        const u=new URL(ws.url());
        if(u.host!==host||u.search)issues.push('Unexpected socket or query string');
        opens++;
        ws.on('framereceived',({payload})=>{
            for(const {message:m} of decodeServerFrames(payload)){
                if(m.type==='connected')connected++;
                if(m.type==='town.snapshot')snapshot++;
            }
        });
    });
    const url=origin+'/?devAccount=v2qa'+width;
    try{
        await page.goto(url);
        await page.waitForFunction(()=>window.__demoReady||window.__roleNamePending,undefined,{timeout:35000});
        if(await page.evaluate(()=>window.__roleNamePending)) {
            await page.waitForTimeout(650);
            const h=width===1280?800:844, scale=Math.min(width/390,h/694);
            await page.mouse.click(width/2,h/2+21*scale);
            await page.waitForTimeout(150);
            await page.keyboard.insertText('风行'+width);
            await page.keyboard.press('Enter');
            await page.waitForTimeout(350);
            await page.mouse.click(width/2,h/2+82*scale);
        }
        for(let trial=0;trial<2;trial++){
            if(trial)await page.reload();
            await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economy?.characterLevel>=1,undefined,{timeout:45000});
            await page.waitForTimeout(800);
            const state=await page.evaluate(()=>{const g=window.__project.game;return {map:g.map.id,lv:g.economy.characterLevel,...g.economy.wallet};});
            assert.equal(state.map,'mengzhong');assert.equal(state.lv,1);
            console.log(width,trial,state);
        }
        assert.ok(connected>=2&&snapshot>=2);
        await page.screenshot({path:path.join(root,'town-'+width+'.png')});
        if(width===390){
            await tapWorldObjectNode(page,'TeleportStoneTap');
            await tapHudNode(page,'WorldRegion-newborn-forest');
            await tapHudNode(page,'WorldMapTravelConfirm');
            await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.map.id==='squareForest'&&window.__project.game.isServerField,undefined,{timeout:35000});
            await page.waitForTimeout(1200);
            await page.screenshot({path:path.join(root,'forest-390.png')});
            const previous=connected;
            await page.evaluate(()=>window.__project.game.cloudSession.ws.close(4000,'QA'));
            await page.waitForTimeout(4500);
            assert.ok(connected>previous,'Server did not reconnect');
            console.log('PASS world map travel, authoritative field and socket recovery');
        }
        assert.deepEqual(issues,[]);ready=true;
    }finally{
        console.log({opens,connected,snapshot,issues,ready});
        if(!ready)await page.screenshot({path:path.join(root,'debug-'+width+'.png')});
        await page.close();
    }
 }
 const old=await browser.newPage();
 await old.goto(origin+'/?devAccount=v2qaold&clientVersion=1.0.7');
 await old.waitForFunction(()=>document.querySelector('#taptap-startup')?.dataset.loadNotice==='yes',undefined,{timeout:30000});
 assert.ok(!await old.evaluate(()=>window.__demoReady));
 console.log('PASS V2 packaged H5, WebSocket authentication, town snapshots, reload, old client rejected');
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
