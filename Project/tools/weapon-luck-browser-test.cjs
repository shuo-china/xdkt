
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const root=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const out=process.env.PROJECT_TEST_SCREENSHOTS;
async function verify(browser,width,height){
    const touch=width<720;
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try {
        const page=await context.newPage(), errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        const entry=new URL(root);entry.searchParams.set('map','mengzhong');entry.searchParams.set('test','1');
        const ready=async()=>{await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady,null,{timeout:70000});await page.evaluate(()=>{for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}});};
        await page.goto(entry.toString());await ready();
        const findPt=async(name)=>{
            await page.waitForFunction(name=>{
                const find=n=>n.activeInHierarchy&&(n.name===name||n.children.some(find));return find(__project.game.canvas);
            },name,{timeout:10000});
            return page.evaluate(name=>{
                const find=n=>n.activeInHierarchy&&(n.name===name?n:n.children.map(find).find(Boolean));
                const game=__project.game,canvas=document.querySelector('#GameCanvas'),r=canvas.getBoundingClientRect();
                const p=game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(find(game.canvas).worldPosition);
                return [r.left+p.x*r.width/canvas.width,r.bottom-p.y*r.height/canvas.height];
            },name);
        };
        const click=async n=>{const [x,y]=await findPt(n);if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);};
        const spare=await page.evaluate(()=>{
            const e=__project.game.economy;
            return e.transaction(s=>{s.gold=2500;s.yuanbao=25;s.weaponLuckRng=4096;return e.addInstance(s,e.catalog.find(i=>i.name==='青铜剑').id).instanceId;});
        });
        await click('NpcFunctionBubble-recycle');
        await page.waitForFunction(()=>__project.ui.snapshot().weaponLuckList?.view==='grid'&&!__project.ui.snapshot().weaponLuck);
        const listHead=await page.evaluate(()=>{
            const find=(n)=>n.activeInHierarchy&&(n.name==='EnhancementGridPanel'?n:n.children.map(find).find(Boolean));
            return find(__project.game.canvas).getChildByName('ModalTemplate').getChildByName('ModalTitle').getComponent('cc.Label').string;
        });
        assert.equal(listHead,'提升幸运');
        if(out&&width===390){await page.waitForTimeout(220);await page.screenshot({path:path.join(out,'weapon-luck-list.png')});}
        await click('EnhancementItem-'+spare);
        await page.waitForFunction(id=>__project.ui.snapshot().weaponLuck?.itemId===id&&__project.ui.snapshot().weaponLuck?.luck===0,spare);
        const bounds=await page.evaluate(()=>{
            const game=__project.game,find=(n,name)=>n.activeInHierarchy&&(n.name===name?n:n.children.map(c=>find(c,name)).find(Boolean));
            const box=n=>{const root=find(game.canvas,n),node=n==='ImproveWeaponLuck'?root?.getChildByName('ActionArtwork')?.getChildByName('ActionFace'):root,r=node?.getComponent('cc.UITransform').getBoundingBoxToWorld();return r?{x:r.x,y:r.y,w:r.width,h:r.height}:null;};
            return Object.fromEntries(['LuckGoldFrame','LuckDiamondFrame','LuckRisk','LuckRibbon','LuckWeaponName','LuckEffect','ImproveWeaponLuck','LuckCurrentWeapon','WeaponLuckPanel','BottomNavigation'].map(n=>[n,box(n)]));
        });
        assert.ok(bounds.LuckGoldFrame.x<bounds.LuckDiamondFrame.x);
        assert.ok(Math.abs(bounds.LuckGoldFrame.y-bounds.LuckDiamondFrame.y)<1);
        assert.equal(bounds.LuckRisk,null,'result range is no longer shown in the detail');
        assert.ok(bounds.LuckGoldFrame.y>bounds.ImproveWeaponLuck.y+bounds.ImproveWeaponLuck.h,'cost row does not overlap the visible action face: '+JSON.stringify(bounds));
        assert.ok(bounds.LuckEffect.y>bounds.LuckGoldFrame.y+bounds.LuckGoldFrame.h,'description sits comfortably above cost');

        assert.equal(await page.evaluate(()=>{
            const find=n=>n.activeInHierarchy&&(n.name==='LuckRibbon'?n:n.children.map(find).find(Boolean));
            return find(__project.game.canvas).getComponent('cc.UITransform').width;
        }),780);
        assert.ok(bounds.LuckRibbon.y>bounds.LuckEffect.y);
        assert.ok(bounds.LuckWeaponName.y>bounds.LuckRibbon.y);
        if(out&&width===390)await page.screenshot({path:path.join(out,'weapon-luck-popup.png')});
        await click('ImproveWeaponLuck');
        await page.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.luck===1);
        assert.deepEqual(await page.evaluate(()=>__project.game.economy.wallet),{gold:2000,yuanbao:20});
        assert.equal(await page.evaluate(()=>__project.game.economy.equippedWeaponLuck),0);
        if(out&&width===390)await page.screenshot({path:path.join(out,'weapon-luck-increased.png')});
        await page.keyboard.press('Escape');await page.waitForFunction(()=>__project.ui.snapshot().weaponLuckList?.view==='grid'&&!__project.ui.snapshot().weaponLuck);
        await page.keyboard.press('Escape');await page.waitForFunction(()=>!__project.ui.snapshot().page);
        if(out&&width===390)await page.screenshot({path:path.join(out,'weapon-luck-npc.png')});
        await page.reload();await ready();await click('NpcFunctionBubble-recycle');
        await click('EnhancementItem-'+spare);
        await page.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.luck===1);
        assert.deepEqual(await page.evaluate(()=>__project.game.economy.wallet),{gold:2000,yuanbao:20});
        if(out&&width===390){
            await page.keyboard.press('Escape');await page.keyboard.press('Escape');
            const dragon=await page.evaluate(async()=>{
                const e=__project.game.economy, item=e.catalog.find(x=>x.id.startsWith('weapon-tianlong-sword'));
                const id=e.transaction(s=>{
                    s.experienceMilli=20842500000;s.gold=28600;s.yuanbao=86;
                    const w=e.addInstance(s,item.id);w.weaponLuck=3;w.enhancement=4;w.locked=true;
                    w.dropAffixesV5=[{stat:'attack',value:[1,3]},{stat:'defense',value:[0,5]}];return w.instanceId;
                });
                await __project.store.equip('weapon',id);return id;
            });
            await click('NpcFunctionBubble-recycle');
            await click('EnhancementItem-'+dragon);
            await page.waitForFunction(()=>{
                const find=(n)=>n.activeInHierarchy&&(n.name==='LuckCurrentWeapon'?n:n.children.map(find).find(Boolean));
                const icon=find(__project.game.canvas)?.getChildByName('EquipmentIcon');
                return __project.ui.snapshot().weaponLuck?.luck===3&&!!icon?.getComponent('cc.Sprite')?.spriteFrame;
            });
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            const badges=await page.evaluate(()=>{
                const f=n=>n.activeInHierarchy&&(n.name==='LuckCurrentWeapon'?n:n.children.map(f).find(Boolean));
                const c=f(__project.game.canvas),active=n=>!!c.getChildByName(n)?.activeInHierarchy;
                return {lock:active('EquipmentLocked'),worn:active('EquipmentWorn'),level:c.getChildByName('EnhancementLevel').getComponent('cc.Label').string,
                    affixes:c.children.filter(n=>n.name.startsWith('EquipmentAffixDot-')&&n.activeInHierarchy).length};
            });
            assert.deepEqual(badges,{lock:true,worn:true,level:'+4',affixes:2});
            await page.screenshot({path:path.join(out,'weapon-luck-final.png')});
        }
        assert.deepEqual(errors,[]);
        console.log('PASS',width,height,'actual NPC opens shared list; selected unequipped weapon; row and ribbon; one deduction; back; reload');
    }finally{await context.close();}
}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
    for(const x of [[390,844],[320,568],[1280,900]])await verify(b,...x);
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});