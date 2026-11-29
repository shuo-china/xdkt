const assert=require('node:assert/strict');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const path=require('node:path');
const {chromium}=require('playwright');
const {defaultId}=require('../assets/resources/data/outfit-art.json');
const screenshotDir=process.env.PROJECT_TEST_SCREENSHOTS;

async function point(page,name){
    return page.evaluate(name=>{
        const game=window.__project.game;
        function find(node){
            if(!node.activeInHierarchy)return null;
            if(node.name===name)return node;
            for(const child of node.children){const match=find(child);if(match)return match;}
        }
        const node=find(game.canvas);
        if(!node)throw Error('Missing visible node '+name);
        const camera=game.canvas.getComponent('cc.Canvas').cameraComponent;
        const height=camera.orthoHeight*2,width=height*camera.camera.aspect;
        const rect=document.querySelector('canvas').getBoundingClientRect();
        return {x:rect.x+(node.worldPosition.x-game.canvas.worldPosition.x+width/2)*rect.width/width,
            y:rect.y+(game.canvas.worldPosition.y+height/2-node.worldPosition.y)*rect.height/height};
    },name);
}

async function verify(browser,origin,width,height){
    const touch=width<720,context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
        const page=await context.newPage(),errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
        const click=async name=>{
            const {x,y}=await point(page,name);
            if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
        };
        const list=()=>page.waitForFunction(()=>{
            const {ui,game}=window.__project;
            return ui.phase==='ready'&&ui.state.page==='equipment'&&!ui.state.detail&&ui.main.root.active&&!ui.detailRoot.active&&game.paused;
        });
        const detail=id=>page.waitForFunction(id=>window.__project.ui.detailRoot.active&&window.__project.ui.state.detail?.itemId===id,id);
        const actions=()=>page.evaluate(()=>window.__project.ui.snapshot().detailView.actions);
        const screenshot=async name=>{
            if(!screenshotDir||width!==390)return;
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await page.screenshot({path:path.join(screenshotDir,name+'.png')});
        };
        const wornActions=slot=>[{id:'EquipAction-'+slot,label:'卸下',variant:'red'}];
        const equipped=slot=>page.evaluate(slot=>window.__project.store.get(slot)?.id??null,slot);
        const inBag=id=>page.evaluate(id=>window.__project.ui.snapshot().visibleIds.includes(id),id);
        const appearance=()=>page.evaluate(()=>{
            const {game,ui}=window.__project;
            return {weapon:game.weaponId,outfit:game.outfitId,back:!!game.outfitBack,
                heroAlpha:game.actors.get(0).skeleton.findSlot('archer24').color.a,
                previewAlpha:ui.preview?.skeleton.findSlot('archer24').color.a,
                previewOutfitMatches:ui.preview?.skeleton.skeletonData===game.skeletons.hero};
        });
        const url=new URL('/',origin);url.searchParams.set('map','mengzhong');
        await page.goto(url.href);await page.waitForFunction(()=>window.__demoReady);
        const items=await page.evaluate(()=>{
            const {game,store}=window.__project,slots={weapon:'weapon',outfit:'outfit',bracelet:'braceletLeft',ring:'ringRight',necklace:'necklace'};
            return game.economy.transaction(save=>Object.entries(slots).map(([kind,slot])=>{
                const worn=store.get(slot);
                const item=game.equipmentItems.find(item=>item.kind===kind&&item.equipId!==worn?.equipId
                    &&(kind!=='outfit'||game.outfits.some(outfit=>outfit.id===item.equipId&&outfit.backAccessory)));
                const id=game.economy.addInstance(save,item.id).instanceId;
                const otherSlot=kind==='ring'?'ringLeft':kind==='bracelet'?'braceletRight':null;
                const copyId=otherSlot?game.economy.addInstance(save,item.id).instanceId:null;
                return {kind,slot,equipId:item.equipId,id,otherSlot,copyId};
            }));
        });
        await click('BottomNav-equipment');await list();
        for(const {kind,slot,id,equipId,otherSlot,copyId} of items){
            await click('Category-'+kind);await click('InventoryItem-'+id);await detail(id);
            const accessory=kind==='bracelet'||kind==='ring';
            assert.deepEqual((await actions()).map(action=>action.label),accessory?['穿戴左手','穿戴右手']:['穿戴']);
            if(width===1280&&kind==='weapon'){
                await page.evaluate(equipId=>{
                    const game=window.__project.game;
                    game.originalPrepareForQa=game.prepareAppearance;
                    game.prepareAppearance=function(kind,id){return id===equipId?Promise.reject(new Error('QA asset failure')):this.originalPrepareForQa(kind,id);};
                },equipId);
                await click('EquipAction-'+slot);
                await page.waitForFunction(()=>window.__project.ui.detail.snapshot().notice.includes('QA asset failure'));
                assert.notEqual(await equipped(slot),id);await detail(id);
                await page.evaluate(()=>{const game=window.__project.game;game.prepareAppearance=game.originalPrepareForQa;delete game.originalPrepareForQa;});
            }
            const previous=await equipped(slot);
            await click('EquipAction-'+slot);await list();assert.equal(await equipped(slot),id);
            assert.equal(await inBag(id),false);
            if(previous)assert.equal(await inBag(previous),true);
            if(kind==='weapon'){
                const view=await appearance();assert.equal(view.weapon,equipId);assert.ok(view.heroAlpha>0&&view.previewAlpha>0);
            }
            if(kind==='outfit'){
                const view=await appearance();assert.equal(view.outfit,equipId);assert.equal(view.back,true);
            }

            if(otherSlot){
                assert.equal(await inBag(copyId),true);
                await click('InventoryItem-'+copyId);await detail(copyId);
                await click('EquipAction-'+otherSlot);await list();
                if(kind==='ring'){
                    await page.reload();await page.waitForFunction(()=>window.__demoReady);
                    await click('BottomNav-equipment');await list();await click('Category-'+kind);
                }
                assert.equal(await equipped(slot),id);assert.equal(await equipped(otherSlot),copyId);
                assert.equal(await inBag(id),false);assert.equal(await inBag(copyId),false);
                await click('Worn-'+otherSlot);await detail(copyId);
                await click('EquipAction-'+otherSlot);await list();
                assert.equal(await inBag(copyId),true);assert.equal(await inBag(id),false);
            }
            await click('Worn-'+slot);await detail(id);
            assert.deepEqual(await actions(),wornActions(slot));
            assert.deepEqual(await page.evaluate(()=>window.__project.ui.detail.actionRoot.children
                .filter(node=>node.activeInHierarchy).map(node=>node.name)),['EquipAction-'+slot]);
            if(kind==='outfit')await screenshot('worn-outfit-detail-390');
            await click('EquipAction-'+slot);await list();assert.equal(await equipped(slot),null);
            assert.equal(await inBag(id),true);
            const owned=await page.evaluate(id=>window.__project.game.economy.ownedItem(id)?.id,id);assert.equal(owned,id);
            if(kind==='weapon'){
                const view=await appearance();assert.equal(view.weapon,'');assert.equal(view.heroAlpha,0);assert.equal(view.previewAlpha,0);
            }
            if(kind==='outfit'){
                const view=await appearance();assert.equal(view.outfit,defaultId);assert.equal(view.back,false);
                assert.equal(view.previewOutfitMatches,true);assert.equal(view.heroAlpha,0);assert.equal(view.previewAlpha,0);
                await click('InventoryItem-'+id);await detail(id);await click('EquipAction-'+slot);await list();
                assert.equal(await equipped(slot),id);assert.equal((await appearance()).outfit,equipId);
                await click('Worn-'+slot);await detail(id);await click('EquipAction-'+slot);await list();
                assert.equal(await equipped(slot),null);assert.equal((await appearance()).outfit,defaultId);
            }
        }
        const stone=await equipped('bloodstone');
        await click('Worn-bloodstone');await detail(stone);
        const inspectStone=()=>page.evaluate(()=>{
            const panel=window.__project.ui.detail,view=panel.snapshot();
            const viewport=panel.viewport.getComponent('cc.UITransform');
            const content=panel.attributeContent.getComponent('cc.UITransform');
            const bounds=node=>node.getComponent('cc.UITransform').getBoundingBoxToWorld();
            const card=panel.modal.template.surface.getChildByName('ReferenceCardPixels');
            const frame=bounds(card),sourcePixel=card.worldScale.y;
            const lastRow=panel.rowNodes.filter(node=>node.name.startsWith('DetailRow-')).at(-1);
            // The inner gold rules on the sliced card are 164 source pixels from the top and 59 from the bottom.
            const topGap=(frame.yMax-bounds(panel.cell.root).yMax)/sourcePixel-164;
            const bottomGap=(bounds(lastRow).yMin-frame.yMin)/sourcePixel-59;
            return {actions:view.actions,basic:view.sections.basic,design:view.design,
                topGap,bottomGap,
                viewport:viewport.height,content:content.height,footerVisible:panel.actionRoot.activeInHierarchy};
        });
        const verifyStone=async()=>{
            const stone=await inspectStone();
            assert.deepEqual(stone.actions,[]);
            assert.equal(stone.footerVisible,false);
            assert.equal(stone.design.height,stone.design.naturalHeight);
            assert.equal(stone.design.height,stone.design.padding.top+253+stone.viewport+14+stone.design.padding.bottom);
            assert.equal(stone.viewport,stone.content);
            assert.ok(stone.topGap>0&&Math.abs(stone.topGap-stone.bottomGap)<2,
                `Unequal inner margins in card pixels: top ${stone.topGap}, bottom ${stone.bottomGap}`);
            assert.ok(stone.basic.some(row=>row.key==='hpRegenMilli'));
        };
        await verifyStone();
        await page.setViewportSize({width,height:height+50});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await verifyStone();
        await click('ModalClose');await list();
        await page.keyboard.press('Escape');await page.waitForFunction(()=>!window.__project.game.paused);

        const npcEntry=await page.evaluate(()=>{
            const game=window.__project.game;
            const target=game.npcDialogue.targets.find(target=>target.npc.functionId==='bloodstone');
            game.battle.hero.x=target.avatar.position.x/(1280/26);
            game.battle.hero.y=target.avatar.position.y/(1280/26);
            game.updateWorld(10);
            return target.bubble.name;
        });
        await click(npcEntry);
        await page.waitForFunction(()=>window.__project.ui.bloodstoneUpgrade?.active);
        assert.equal(await page.evaluate(()=>window.__project.ui.state.detail),null);
        await click('ModalClose');await page.waitForFunction(()=>!window.__project.game.paused);
        await page.reload();await page.waitForFunction(()=>window.__demoReady);
        for(const {slot} of items)assert.equal(await equipped(slot),null);
        const view=await appearance();assert.equal(view.weapon,'');assert.equal(view.outfit,defaultId);assert.equal(view.heroAlpha,0);
        await screenshot('cloth-on-empty-slot-390');
        await click('BottomNav-character');
        await page.waitForFunction(()=>window.__project.ui.phase==='ready'&&window.__project.ui.character.root.activeInHierarchy);
        assert.equal(await page.evaluate(()=>{
            const {ui,game}=window.__project;
            return ui.character.preview.skeleton.skeletonData===game.skeletons.hero;
        }),true);
        await screenshot('cloth-character-preview-390');
        assert.deepEqual(errors,[]);
        console.log('PASS',width,height,'unequip-only worn details, cloth fallback, inventory wear, bloodstone detail, NPC upgrade and reload');
    }finally{await context.close();}
}

(async()=>{
    let server,browser;
    try{
        let origin=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
        if(process.env.PROJECT_TEST_RELEASE){
            server=spawn(process.execPath,[require.resolve('./serve.cjs')],{env:{...process.env,DEMO_RELEASE:process.env.PROJECT_TEST_RELEASE,DEMO_BUILD_ROOT:'',PORT:'0',HOST:'127.0.0.1'},windowsHide:true});
            const [line]=await once(server.stdout,'data');origin=new URL(line.toString().trim().split(' ').at(-1)).origin;
        }
        browser=await chromium.launch({channel:'chrome',headless:true});
        const widths=process.env.PROJECT_TEST_WIDTH?[Number(process.env.PROJECT_TEST_WIDTH)]:[1280,390,320];
        for(const width of widths)await verify(browser,origin,width,width===1280?900:width===390?844:568);
    }finally{
        await browser?.close();
        if(server&&server.exitCode===null){const stopped=once(server,'close');server.kill();await stopped;}
    }
})().catch(error=>{console.error(error);process.exitCode=1;});
