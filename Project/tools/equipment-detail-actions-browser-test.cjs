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
        const canvas=document.querySelector('#GameCanvas'),rect=canvas.getBoundingClientRect();
        const projected=camera.worldToScreen(node.worldPosition);
        return {x:rect.left+projected.x*rect.width/canvas.width,y:rect.bottom-projected.y*rect.height/canvas.height};
    },name);
}

async function verify(browser,origin,width,height){
    const touch=width<720,context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
        const page=await context.newPage(),errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
        const draw=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        const ready=()=>page.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&
            document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});
        const click=async name=>{
            await draw();
            const {x,y}=await point(page,name);
            if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
            await draw();
        };
        const list=()=>page.waitForFunction(()=>{
            const {ui,pause}=window.__project;
            return ui.phase==='ready'&&ui.state.page==='equipment'&&!ui.state.detail&&ui.main.root.active&&!ui.detailRoot.active&&pause.inputBlocked;
        });
        const detail=id=>page.waitForFunction(id=>window.__project.ui.detailRoot.active&&window.__project.ui.state.detail?.itemId===id,id);
        const actions=()=>page.evaluate(()=>window.__project.ui.snapshot().detailView.actions);
        const screenshot=async name=>{
            if(!screenshotDir)return;
            await draw();
            await page.screenshot({path:path.join(screenshotDir,name+'.png')});
        };
        const wornActions=slot=>[{id:'EquipAction-'+slot,label:'卸下',variant:'red'}];
        const equipped=slot=>page.evaluate(slot=>window.__project.store.get(slot)?.id??null,slot);
        const inBag=id=>page.evaluate(id=>window.__project.ui.snapshot().visibleIds.includes(id),id);
        const appearance=()=>page.evaluate(()=>{
            const {game,ui}=window.__project;
            return {weapon:game.weaponId,outfit:game.outfitId,back:!!game.outfitBack,
                heroAlpha:game.actors.get(0).skeleton.findSlot('archer24').color.a,
                previewAlpha:ui.preview?.skeleton?.findSlot('archer24')?.color.a,
                previewOutfitMatches:ui.preview?.skeleton?.skeletonData===game.skeletons.hero};
        });
        const url=new URL('/',origin);url.searchParams.set('map','mengzhong');
        await page.goto(url.href);await ready();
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
        const sword=await page.evaluate(()=>{
            const economy=__project.game.economy;
            return economy.transaction(save=>{
                save.experienceMilli=4040680000; // Level 60, the sample sword's wear requirement.
                save.gold=1000000;
                const base=economy.catalog.find(item=>item.name==='天龙圣剑');
                const item=economy.addInstance(save,base.id);
                // Legacy affix saves can contain repeated rolls, as shown in the approved mockup.
                delete item.equipmentAffixes;
                item.weaponAffixes=Array.from({length:3},()=>({stat:'criticalRateBps',value:300}));
                return item.instanceId;
            });
        });
        const verifyFooter=async (locked,actionArt)=>{
            const result=await page.evaluate(()=>{
                const {ui,game}=__project,detail=ui.detail;
                const camera=game.canvas.getComponent('cc.Canvas').cameraComponent;
                const canvas=document.querySelector('#GameCanvas').getBoundingClientRect();
                const css=canvas.height/(2*camera.orthoHeight);
                const lock=detail.actionRoot.getChildByName('DetailEquipmentLock');
                const buttons=[lock,...detail.actionNodes].map(node=>{
                    const rect=node.getComponent('cc.UITransform').getBoundingBoxToWorld();
                    const artwork=node.getChildByName('ActionArtwork');
                    const faceNode=artwork.getChildByName('ActionFace');
                    const face=faceNode.getComponent('cc.Sprite');
                    const painted=faceNode.getComponent('cc.UITransform').getBoundingBoxToWorld();
                    const caption=artwork.getChildByName('Text');
                    const icon=artwork.getChildByName('DetailLockIcon');
                    const localCss=node.worldScale.y*css;
                    const art=Object.keys(detail.assets.frames).find(key=>detail.assets.frames[key]===face.spriteFrame)
                        ??Object.keys(ui.skin.actions).find(key=>ui.skin.actions[key]===face.spriteFrame);
                    const label=caption.getComponent('cc.Label');
                    return {art,caption:label.string.replace(/\u200a/g,''),liveCaption:caption.activeInHierarchy,
                        font:label.fontSize*localCss,family:label.fontFamily,bold:label.isBold,
                        spaces:label.string.split('\u200a').length-1,
                        captionColor:[label.color.r,label.color.g,label.color.b],
                        iconHeight:icon?icon.getComponent('cc.UITransform').height*localCss:0,
                        iconOffset:icon?(icon.position.y-caption.position.y)*localCss:0,
                        lockIcon:icon?Object.keys(detail.assets.frames).find(key=>detail.assets.frames[key]===icon.getComponent('cc.Sprite').spriteFrame):null,
                        painted:[painted.width*css,painted.height*css],bottomDelta:(painted.yMin-rect.yMin)*css,
                        hit:[rect.width*css,rect.height*css],left:rect.xMin,right:rect.xMax,y:node.worldPosition.y};
                });
                return {canvasWidth:Math.min(canvas.width,490),buttons};
            });
            const {canvasWidth,buttons}=result;
            const [lock,...actions]=buttons;
            assert.equal(lock.art,locked?'secondary':'disabled');
            assert.equal(lock.lockIcon,locked?'owned-action-locked-icon':'owned-action-unlocked-icon');
            assert.equal(lock.caption,locked?'解锁':'上锁');
            assert.deepEqual(actions.map(button=>button.art),actionArt.map(key=>key==='remove'?'danger':'primary'));
            const expectedHeight=canvasWidth*.0981,expectedHitHeight=Math.max(expectedHeight,44.5);
            assert.ok(Math.abs(lock.iconHeight-lock.painted[1]*.55)<.08);
            assert.ok(Math.abs(lock.iconOffset+lock.iconHeight*.068)<.08);
            assert.ok(buttons.every((button,index)=>button.liveCaption&&button.y===lock.y&&
                button.hit[0]>=44.4&&Math.abs(button.hit[1]-expectedHitHeight)<.12&&Math.abs(button.painted[0]-button.hit[0])<.05&&
                Math.abs(button.painted[1]-expectedHeight)<.12&&Math.abs(button.bottomDelta)<.05&&
                Math.abs(button.font-button.painted[1]*.44)<.08&&button.font===lock.font&&
                button.family.endsWith('Microsoft YaHei')&&button.bold&&button.spaces===Array.from(button.caption).length-1&&
                button.captionColor.join(',')==='255,240,211'&&
                (!index||buttons[index-1].right<button.left)),JSON.stringify(result));
            return result;
        };
        const verifyPress=async (name,shot)=>{
            const inspect=()=>page.evaluate(name=>{
                const node=__project.ui.detail.actionRoot.getChildByName(name);
                const art=node.getChildByName('ActionArtwork');
                const hit=node.getComponent('cc.UITransform').getBoundingBoxToWorld();
                return {offset:art.position.y,scale:art.scale.x,hit:[hit.x,hit.y,hit.width,hit.height]};
            },name);
            const rest=await inspect(),{x,y}=await point(page,name);
            assert.equal(rest.offset,0);assert.equal(rest.scale,1);
            const cdp=touch?await context.newCDPSession(page):null;
            if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
            else{await page.mouse.move(x,y);await page.mouse.down();}
            await draw();
            const down=await inspect();
            assert.ok(down.offset<0&&Math.abs(down.scale-.99)<1e-6,JSON.stringify(down));
            assert.deepEqual(down.hit,rest.hit);
            if(width===390)await screenshot(shot);
            if(cdp){
                await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-65,id:1}]});
                await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
                await cdp.detach();
            }
            else{await page.mouse.move(x,y-65);await page.mouse.up();}
            await page.waitForFunction(name=>{
                const art=__project.ui.detail.actionRoot.getChildByName(name)?.getChildByName('ActionArtwork');
                return art?.position.y===0&&art.scale.x===1;
            },name,{timeout:2000});
            assert.deepEqual(await inspect(),rest);
        };
        const lockState=async (locked,actionArt='wear')=>{
            await page.waitForFunction(locked=>__project.ui.detail.snapshot().lockAction?.locked===locked,locked);
            const info=await page.evaluate(()=>{
                const {ui}=__project,detail=ui.detail,snapshot=detail.snapshot();
                return {lock:snapshot.lockAction,sections:snapshot.sections,
                    frame:detail.cell.root.getComponent('cc.Sprite').spriteFrame===ui.skin.frames['gear-red']};
            });
            const geometry=await verifyFooter(locked,[actionArt]);
            assert.deepEqual(info.lock,{locked,label:locked?'解锁':'上锁'});
            assert.deepEqual(info.sections.basic.map(row=>row.value),['10-52']);
            assert.deepEqual(info.sections.additional.map(row=>row.value),['3.0%','3.0%','3.0%']);
            assert.ok(info.frame);
            return geometry;
        };
        await click('Category-weapon');await click('InventoryItem-'+sword);await detail(sword);
        const unlocked=await lockState(false);await screenshot('unlocked-'+width);
        await verifyPress('DetailEquipmentLock','pressed-lock-390');
        await verifyPress('EquipAction-weapon','pressed-wear-390');
        const quickPress=page.waitForFunction(()=>__project.ui.detail.lockNode?.getChildByName('ActionArtwork').position.y<0,
            null,{timeout:3000});
        await click('DetailEquipmentLock');
        await quickPress;
        const locked=await lockState(true);await screenshot('locked-'+width);
        assert.deepEqual(locked,{...unlocked,buttons:[{...unlocked.buttons[0],art:'secondary',caption:'解锁',lockIcon:'owned-action-locked-icon'},unlocked.buttons[1]]});
        await verifyPress('DetailEquipmentLock','pressed-unlock-390');
        await page.reload();await ready();
        await click('BottomNav-recycle');
        await page.waitForFunction(()=>__project.ui.recyclePanel.active);
        assert(!await page.evaluate(id=>__project.ui.recyclePanel.snapshot().availableIds.includes(id),sword));
        await click('BottomNav-equipment');await list();
        await click('Category-weapon');await click('InventoryItem-'+sword);await detail(sword);await lockState(true);
        await click('EquipAction-weapon');await list();assert.equal(await equipped('weapon'),sword);
        await click('Worn-weapon');await detail(sword);await lockState(true,'remove');await screenshot('remove-'+width);
        await verifyPress('EquipAction-weapon','pressed-remove-390');
        await click('DetailEquipmentLock');await lockState(false,'remove');
        await click('EquipAction-weapon');await list();assert.equal(await equipped('weapon'),null);
        await click('BottomNav-recycle');
        await page.waitForFunction(()=>__project.ui.recyclePanel.active);
        assert(await page.evaluate(id=>__project.ui.recyclePanel.snapshot().availableIds.includes(id),sword));
        await click('BottomNav-equipment');await list();
        for(const {kind,slot,id,equipId,otherSlot,copyId} of items){
            await click('Category-'+kind);await click('InventoryItem-'+id);await detail(id);
            const accessory=kind==='bracelet'||kind==='ring';
            assert.deepEqual((await actions()).map(action=>action.label),accessory?['穿戴左手','穿戴右手']:['穿戴']);
            if(accessory){
                await verifyFooter(false,['wear-left','wear-right']);
                if(kind==='ring')await screenshot('hands-'+width);
            }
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
                    await page.reload();await ready();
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
                .filter(node=>node.activeInHierarchy).map(node=>node.name)),['DetailEquipmentLock','EquipAction-'+slot]);
            if(kind==='outfit'&&width===390)await screenshot('worn-outfit-detail-390');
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
            return {actions:view.actions,lockAction:view.lockAction,basic:view.sections.basic,design:view.design,
                topGap,bottomGap,
                viewport:viewport.height,content:content.height,footerVisible:panel.actionRoot.activeInHierarchy};
        });
        const verifyStone=async()=>{
            const stone=await inspectStone();
            assert.deepEqual(stone.actions,[]);
            assert.equal(stone.lockAction,null);
            assert.equal(stone.footerVisible,false);
            assert.ok(Math.abs(stone.design.height-stone.design.naturalHeight)<1e-6);
            const attributeTop=253-(58-46*.9);
            assert.ok(Math.abs(stone.design.height-stone.design.padding.top-attributeTop-stone.viewport-stone.design.padding.bottom)<1e-6);
            assert.ok(Math.abs(stone.viewport-stone.content)<1e-6);
            assert.ok(stone.topGap>0&&stone.bottomGap>0,
                `Content outside paper: top ${stone.topGap}, bottom ${stone.bottomGap}`);
            assert.ok(stone.basic.some(row=>row.key==='hpRegenMilli'));
        };
        await verifyStone();
        await page.setViewportSize({width,height:height+50});
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        await verifyStone();
        await click('ModalClose');await list();
        await page.keyboard.press('Escape');await page.waitForFunction(()=>!__project.ui.state.page&&!__project.pause.inputBlocked);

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
        await click('ModalClose');await page.waitForFunction(()=>!__project.ui.state.page&&!__project.pause.inputBlocked);
        await page.reload();await ready();
        for(const {slot} of items)assert.equal(await equipped(slot),null);
        const view=await appearance();assert.equal(view.weapon,'');assert.equal(view.outfit,defaultId);assert.equal(view.heroAlpha,0);
        if(width===390)await screenshot('cloth-on-empty-slot-390');
        await click('BottomNav-character');
        await page.waitForFunction(()=>__project.ui.phase==='ready'&&__project.ui.character.root.activeInHierarchy&&__project.ui.character.preview?.skeleton);
        assert.equal(await page.evaluate(()=>{
            const {ui,game}=window.__project;
            return ui.character.preview.skeleton.skeletonData===game.skeletons.hero;
        }),true);
        if(width===390)await screenshot('cloth-character-preview-390');
        assert.deepEqual(errors,[]);
        console.log('PASS',width,height,'lock and unlock, recycle protection, inventory wear and removal, cloth fallback, bloodstone detail, NPC upgrade and reload');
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
