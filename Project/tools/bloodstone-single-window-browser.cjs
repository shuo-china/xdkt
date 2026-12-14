const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),rev='bloodstone-single-window-20261115';
const out=path.join(root,'reports',rev),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
fs.mkdirSync(out,{recursive:true});
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game.economyReady,null,{timeout:120000});
const saved=p=>p.evaluate(()=>JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))));
async function state(p){return p.evaluate(()=>{
    const u=__project.ui,g=__project.game,panels=[];
    function walk(n){if(!n.activeInHierarchy)return;if(['MainPopup','EquipmentDetailPopup','BloodstoneUpgradePanel'].includes(n.name))panels.push(n.name);for(const c of n.children)walk(c);}
    walk(g.hud);return {page:u.state.page,detail:u.state.detail,depth:u.snapshot().depth,upgrade:u.bloodstoneUpgrade?.active||false,panels,paused:g.paused};
});}
async function point(p,name){return p.evaluate(name=>{
    const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const f=find(c);if(f)return f;}return null;}
    const n=find(g.canvas);if(!n)throw Error('Missing active node '+name);
    const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,c=document.getElementById('GameCanvas'),r=c.getBoundingClientRect(),s=cam.worldToScreen(n.worldPosition);
    const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld();
    return {x:r.x+s.x/c.width*r.width,y:r.y+(1-s.y/c.height)*r.height,width:b.width*r.width/(cam.orthoHeight*2*cam.camera.aspect),height:b.height*r.height/(cam.orthoHeight*2)};
},name);}
async function click(p,name,touch){const v=await point(p,name),size=p.viewportSize();assert(v.x>=0&&v.x<=size.width&&v.y>=0&&v.y<=size.height,'on screen: '+name+JSON.stringify(v));if(touch)await p.touchscreen.tap(v.x,v.y);else await p.mouse.click(v.x,v.y);await frame(p);return v;}
async function aimAtNpc(p){await p.evaluate(()=>{const g=__project.game,a=g.npcDialogue.targets.find(t=>t.npc.functionId==='bloodstone').avatar;g.battle.hero.x=a.position.x/(1280/26);g.battle.hero.y=a.position.y/(1280/26);g.updateWorld(10);});await frame(p);}
async function onlyUpgrade(p,direct){await p.waitForFunction(()=>__project.ui.bloodstoneUpgrade?.active);await frame(p);const s=await state(p);assert.deepEqual(s.panels,['BloodstoneUpgradePanel']);assert.equal(s.paused,true);if(direct){assert.equal(s.detail,null);assert.equal(s.depth,1);}return s;}
async function closed(p){await frame(p);const s=await state(p);assert.equal(s.page,null);assert.equal(s.detail,null);assert.equal(s.upgrade,false);assert.equal(s.paused,false);assert.deepEqual(s.panels,[]);return s;}
async function run(browser,width,height,dpr){
    const touch=width<720,c=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:touch,isMobile:touch}),p=await c.newPage(),errors=[],warnings=[],rows=[];
    p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    try{
        await p.goto(base+'?map=mengzhong');await ready(p);await p.evaluate(()=>localStorage.setItem('bloodstone-window-sentinel','preserve'));const initial=await saved(p);
        await aimAtNpc(p);
        // Both native NPC hit targets must open the feature directly and dismiss in one action.
        for(const [entry,exit]of [['NpcFunctionBubble-west','ModalClose'],['NpcFunctionBubble-west','Escape'],['NpcFunctionBubble-west','shade']]){
            await click(p,entry,touch);const opened=await onlyUpgrade(p,true);const close=await point(p,'ModalClose');assert(close.width>=44&&close.height>=44);
            if(rows.length===0)await p.screenshot({path:path.join(out,`after-${width}x${height}.png`)});
            if(exit==='Escape')await p.keyboard.press('Escape');else if(exit==='shade'){
                const v=await p.evaluate(()=>{const r=document.getElementById('GameCanvas').getBoundingClientRect();return{x:r.x+4,y:r.y+4};});if(touch)await p.touchscreen.tap(v.x,v.y);else await p.mouse.click(v.x,v.y);
            }else await click(p,'ModalClose',touch);
            rows.push({entry,exit,opened,closed:await closed(p),close});assert.equal(await saved(p),initial);
        }
        // Repeated concurrent opens reuse one panel; stale requests cannot restore earlier pages.
        await p.evaluate(()=>Promise.all([__project.ui.openTownFunction('bloodstone'),__project.ui.openTownFunction('bloodstone'),__project.ui.openTownFunction('bloodstone')]));await onlyUpgrade(p,true);await click(p,'ModalClose',touch);await closed(p);
        // The equipped-stone detail keeps its intentional return target, with no windows behind the upgrade.
        await click(p,'BottomNav-equipment',touch);await p.waitForFunction(()=>__project.ui.phase==='ready');await click(p,'Worn-bloodstone',touch);const itemId=(await state(p)).detail.itemId;
        await click(p,'EquipmentBloodstoneUpgrade',touch);rows.push({entry:'equipment-detail',opened:await onlyUpgrade(p,false)});
        await p.screenshot({path:path.join(out,`equipment-upgrade-${width}x${height}.png`)});
        await click(p,'ModalClose',touch);const detail=await state(p);assert.equal(detail.detail.itemId,itemId);assert.equal(detail.upgrade,false);assert(detail.panels.includes('EquipmentDetailPopup'));assert.equal(detail.paused,true);
        await p.keyboard.press('Escape');await frame(p);assert.equal((await state(p)).detail,null);await p.keyboard.press('Escape');await closed(p);assert.equal(await saved(p),initial);
        // Scene-origin equipment follows the same detail return path.
        await p.evaluate(async()=>{const u=__project.ui;await u.open('equipment',{origin:'scene'});u.showDetail(u.equipment.get('bloodstone'),'bloodstone');});await frame(p);await click(p,'EquipmentBloodstoneUpgrade',touch);await onlyUpgrade(p,false);await p.keyboard.press('Escape');await frame(p);assert.equal((await state(p)).detail.itemId,itemId);await p.evaluate(()=>__project.ui.close());await closed(p);
        // Resizing an open direct entry cannot reactivate the equipment page or detail.
        await p.evaluate(()=>__project.ui.openTownFunction('bloodstone'));await onlyUpgrade(p,true);await p.setViewportSize({width:width===320?390:320,height:height===568?844:568});await frame(p);await onlyUpgrade(p,true);await click(p,'ModalClose',touch);await closed(p);await p.setViewportSize({width,height});
        assert.equal(await saved(p),initial);await p.reload();await ready(p);assert.equal(await saved(p),initial);await closed(p);
        if(width===390&&height===844){
            // Cancel a cold asynchronous load, then exercise the real failure/retry route.
            await p.evaluate(()=>{__project.ui.testLoadDelay=250;void __project.ui.openTownFunction('bloodstone');});await p.keyboard.press('Escape');await p.waitForTimeout(500);await closed(p);
            await p.reload();await ready(p);await p.evaluate(()=>{__project.ui.testLoadFailure=true;void __project.ui.openTownFunction('bloodstone');});await p.waitForFunction(()=>__project.ui.phase==='error');await p.evaluate(()=>__project.ui.testLoadFailure=false);await click(p,'PopupRetry',touch);await onlyUpgrade(p,true);await click(p,'ModalClose',touch);await closed(p);assert.equal(await saved(p),initial);
        }
        assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);const result={width,height,dpr,touch,rows,allStoragePreserved:true,errors,warnings};fs.writeFileSync(path.join(out,`browser-${width}x${height}.json`),JSON.stringify(result,null,2));console.log('PASS bloodstone single window',width,height,'DPR',dpr);return result;
    }catch(e){await p.screenshot({path:path.join(out,`failure-${width}x${height}.png`)}).catch(()=>{});fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({width,height,message:e.stack,state:await state(p).catch(()=>null),errors,warnings},null,2));throw e;}
    finally{await c.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{const results=[];for(const size of [[390,844,2],[320,568,3],[390,1000,1],[1280,900,1]])results.push(await run(browser,...size));fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify({status:'pass',base,results},null,2));}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
