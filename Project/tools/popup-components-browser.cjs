const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const origin = process.env.POPUP_TEST_ORIGIN || 'http://127.0.0.1:9400';
const output = process.env.POPUP_TEST_OUTPUT || path.resolve(__dirname,'../../outputs/popup-components-20261119');
const frame = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const ready = page => page.waitForFunction(() => window.__demoReady === true && window.__project.game.economyReady,null,{timeout:90000});
async function verify(browser,width,height){
    const mobile = width < 600, context = await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1});
    const page = await context.newPage(), errors = [], checked = [], spacing = {};
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(['error','warning'].includes(message.type())) errors.push(message.text());});
    const locate = async (name,child) => page.evaluate(([name,child])=>{
        const {game,ui}=window.__project;
        function find(node){if(!node.activeInHierarchy)return null;if(node.name===name)return node;for(const child of [...node.children].reverse()){const match=find(child);if(match)return match;}return null;}
        const target=find(game.canvas),node=child?(target?.getChildByName(child)??target?.getChildByName('ActionArtwork')?.getChildByName(child)):target;if(!node)throw Error('Missing: '+name);
        const camera=game.canvas.getComponent('cc.Canvas').cameraComponent, canvas=document.getElementById('GameCanvas'), rect=canvas.getBoundingClientRect();
        const pos=camera.worldToScreen(node.worldPosition), bounds=node.getComponent('cc.UITransform');
        const face=(node.getChildByName('ActionFace')??node.getChildByName('ActionArtwork')?.getChildByName('ActionFace'))?.getComponent('cc.Sprite');
        return {x:rect.left+pos.x*rect.width/canvas.width,y:rect.bottom-pos.y*rect.height/canvas.height,
            height:bounds.height*node.worldScale.y*rect.height/(camera.orthoHeight*2),text:node.getComponent('cc.Label')?.string.replace(/\u200a/g,''),
            role:Object.keys(ui.skin?.actions||{}).find(key=>ui.skin.actions[key]===face?.spriteFrame),dangerArt:!!face&&face.spriteFrame===ui.skin?.actions.danger,gray:face?.grayscale};
    },[name,child]);
    const click = async name => {const point=await locate(name);assert(point.x>=0&&point.x<width&&point.y>=0&&point.y<height,name+': '+JSON.stringify(point));
        if(mobile)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);await frame(page);};
    const escape = async () => {await page.keyboard.press('Escape');await frame(page);};
    const closed = () => page.waitForFunction(()=>!window.__project.ui.state.page&&!window.__project.game.paused);
    const sections={
        recycle:['RecycleRewardHeadingPill','RecycleGoldFrame','RecycleAction'],
        enhancement:['EnhancementResourcesHeadingPill','EnhancementGoldFrame','EquipmentEnhance'],
        bloodstone:['BloodstoneResourcesHeadingPill','BloodstoneYuanbaoFrame','BloodstoneEnhance'],
        membership:['MembershipResourceHeadingPill','MembershipYuanbaoFrame','MembershipUpgradeAction'],
        travel:['TravelResourcesHeadingPill','TravelGoldFrame','WorldMapTravelConfirm'],
    };
    const shot = async name => {
        if(sections[name]){
            const [heading,frameName,following]=sections[name];
            const pill=await locate(heading),icon=await locate(frameName),below=await locate(following,'ActionFace');
            const top=icon.y-icon.height/2-(pill.y+pill.height/2),bottom=below.y-below.height/2-(icon.y+icon.height/2);
            spacing[name]={top,bottom};
            assert(top>0&&bottom>0&&Math.abs(top-bottom)<1,name+' resource gaps: '+JSON.stringify(spacing[name]));
        }
        if(name==='death'||name==='deathNotice'){
            const home=await locate('DeathReturnToTown'),paid=await locate('DeathReviveInPlace');
            const gap=paid.y-paid.height/2-(home.y+home.height/2);
            assert(gap>=11.9&&home.height>=44&&paid.height>=44);
            assert.equal((await locate('DeathReturnToTown','Text')).text,'免费回城');
            for(const label of ['RevivalCost','RevivalDiamondIcon']){
                const box=await locate(label);
                assert(Math.abs(box.y-paid.y)+box.height/2<=paid.height/2,label+' fits the paid button');
            }
            spacing[name]={gap};
        }
        await page.screenshot({path:path.join(output,name+'-'+width+'.png')});
    };
    const npc = async id => {await page.evaluate(id=>{const game=window.__project.game, target=game.npcDialogue.targets.find(target=>target.npc.id===id);
        game.battle.hero.x=target.avatar.position.x/(1280/26);game.battle.hero.y=target.avatar.position.y/(1280/26);game.updateWorld(10);},id);
        await page.waitForFunction(()=>!window.__project.game.sharedMapScene.waitingForView);
        await frame(page);await click('NpcFunctionBubble-'+id);await page.waitForFunction(()=>window.__project.ui.state.page&&window.__project.ui.phase==='ready');await frame(page);};
    const snap = () => page.evaluate(()=>window.__project.game.economy.snapshot);
    const panel = key => page.waitForFunction(key=>window.__project.ui[key]?.active,key);
    try {
        await page.goto(origin+'/?map=mengzhong');await ready(page);
        await click(await page.evaluate(()=>window.__project.game.worldMap.bubble.name));
        await page.waitForFunction(()=>window.__project.game.worldMap.markers.some(marker=>marker.region.id==='zuma'));
        const markerName=await page.evaluate(()=>{
            const map=window.__project.game.worldMap,marker=map.markers.find(marker=>marker.region.id==='zuma');
            map.offset.y=-marker.node.position.y;map.applyTransform();return marker.node.name;
        });
        await frame(page);await click(markerName);await page.waitForFunction(()=>window.__project.game.worldMap.destination?.root.activeInHierarchy);
        await shot('travel');await page.reload();await ready(page);
        for(const section of ['character','skills','equipment','shop']){
            await click('BottomNav-'+section);await page.waitForFunction(section=>window.__project.ui.phase==='ready'&&window.__project.ui.state.page===section,section);await frame(page);
            const paper=await page.evaluate(()=>{
                const {ui}=window.__project, panel=ui.state.page==='character'?ui.character.root:ui.main.root;
                const sprite=panel.getComponent('cc.Sprite');
                return sprite?.enabled&&sprite.spriteFrame===ui.skin.navigationPaper&&!panel.getChildByName('ModalTemplate').activeInHierarchy;
            });
            assert.ok(paper,section+' uses the navigation parchment');await locate('BottomNav-'+section);
            if(section==='skills'){
                const list=await locate('SkillsViewport'),first=await locate('SkillCard-gongsha'),second=await locate('SkillCard-cisha'),last=await locate('SkillCard-zhuri');
                assert(first.y<second.y,'Gongsha is above Cisha');
                assert(first.y-first.height/2>=list.y-list.height/2-1&&last.y+last.height/2<=list.y+list.height/2+1,'all collapsed skill rows fit');
            }
            if(section==='equipment'){
                for(const kind of ['weapon','outfit','bracelet','ring','necklace','all']){await click('Category-'+kind);assert.equal(await page.evaluate(()=>window.__project.ui.category),kind);}
                await shot('equipment');await click('Worn-bloodstone');
                const stone=await page.evaluate(()=>window.__project.ui.detail.snapshot());
                assert.deepEqual(stone.actions,[]);
                assert.ok(Math.abs(stone.design.height-stone.design.naturalHeight)<.01);
                await click('ModalClose');
                assert.equal(await page.evaluate(()=>window.__project.ui.state.detail),null);
            }
            await click('BottomNav-'+section);await closed();checked.push('bottom:'+section);
        }
        // The backpack panel still supports direct scene presentation.
        await page.evaluate(()=>window.__project.ui.open('backpack',{origin:'scene'}));
        await page.waitForFunction(()=>window.__project.ui.backpack.root.activeInHierarchy);
        await click('ModalClose');await closed();checked.push('scene:backpack');
        await npc('west');await panel('bloodstoneUpgrade');await locate('ReferenceCardPixels');let before=await snap();
        assert.equal((await locate('BloodstoneEnhance')).role,'primary');assert((await locate('ModalClose')).height>=44);await shot('bloodstone');await click('BloodstoneEnhance');
        let after=await snap();assert.equal(before.yuanbao-after.yuanbao,80);assert((await locate('BloodstoneEnhance')).gray);
        await click('BloodstoneEnhance');assert.deepEqual(await snap(),after);await click('ModalClose');await closed();checked.push('bloodstone:paid, insufficient, single close');
        await page.evaluate(()=>window.__project.game.economy.transaction(save=>{save.experienceMilli=9_800*1000;save.gold=1000000;save.yuanbao=100000;save.enhancementRng=62;}));
        await npc('east');await panel('membershipUpgrade');const vipQuote=await page.evaluate(()=>window.__project.game.economy.nextMembership);before=await snap();
        assert.equal((await locate('MembershipUpgradeAction')).role,'primary');await shot('membership');await click('MembershipUpgradeAction');after=await snap();
        assert.equal(after.vip,before.vip+1);assert.equal(before.gold-after.gold,vipQuote.gold);assert.equal(before.yuanbao-after.yuanbao,vipQuote.yuanbao);await escape();await closed();checked.push('membership:upgrade');
        await npc('weapons');const item=await page.evaluate(()=>{const {ui,game}=window.__project;const id=ui.equipmentShop.items[0].id;return {id,quote:game.economy.shopQuote(id)};});
        const shopPrices=()=>page.evaluate(id=>{
            const {ui}=window.__project;
            const row=ui.equipmentShop.rows.find(n=>n.name==='ShopItem-'+id).getChildByName('ShopPrices');
            const text=node=>node.getChildByName('ShopPrice-goldValue').getComponent('cc.Label').string;
            return [text(row),ui.detailRoot.activeInHierarchy?text(ui.detail.purchasePrice.root):null];
        },item.id);
        const goldPair=owned=>item.quote.gold.toLocaleString('en-US')+'/'+owned.toLocaleString('en-US');
        await shot('shop');await click('ShopPurchase-'+item.id);before=await snap();
        assert.deepEqual(await shopPrices(),[goldPair(before.gold),goldPair(before.gold)]);
        await click('ShopDetailPurchase');after=await snap();
        assert.deepEqual(await shopPrices(),[goldPair(after.gold),null]);
        assert.equal(await page.evaluate(()=>__project.ui.state.depth),1);
        assert.equal(after.instances.length,before.instances.length+1);assert.equal(before.gold-after.gold,item.quote.gold);assert.equal(before.yuanbao-after.yuanbao,item.quote.yuanbao);
        const purchased=after.instances.find(row=>!before.instances.some(old=>row.instanceId===old.instanceId)).instanceId;
        await escape();await closed();checked.push('shop:buy');
        await npc('north');await panel('enhancementPanel');await click('EnhancementItem-'+purchased);
        assert.equal((await locate('EquipmentEnhance')).role,'primary');await shot('enhancement');before=await snap();
        const fee=await page.evaluate(()=>window.__project.ui.enhancementPanel.snapshot().preview);await click('EquipmentEnhance');after=await snap();
        assert.equal(before.gold-after.gold,fee.goldCost);assert.equal(before.yuanbao-after.yuanbao,fee.yuanbaoCost);
        assert.equal(after.instances.find(row=>row.instanceId===purchased).enhancement,1);await escape();await escape();await closed();checked.push('enhancement:paid');
        await npc('south');await panel('recyclePanel');await click('RecycleItem-'+purchased);await click('RecycleClear');await click('RecycleItem-'+purchased);
        const reward=await page.evaluate(()=>window.__project.ui.recyclePanel.snapshot());assert.equal((await locate('RecycleClear')).role,'secondary');await shot('recycle');before=await snap();await click('RecycleAction');assert.deepEqual(await snap(),before);await click('RecycleAction');after=await snap();
        assert.equal(after.instances.length,before.instances.length-1);assert.equal(after.gold-before.gold,reward.expectedGold);assert.equal(after.yuanbao-before.yuanbao,reward.expectedYuanbao);await escape();await closed();checked.push('recycle:selection,clear,reward');
        await page.reload();await ready(page);assert.deepEqual(await snap(),after);checked.push('persist');
        await click('BottomNav-skills');await page.waitForFunction(()=>window.__project.ui.phase==='ready');await click('SkillHeader-gongsha');await shot('skill');
        const skillQuote=await page.evaluate(()=>window.__project.game.economy.nextSkill('gongsha'));before=await snap();await click('SkillAction-gongsha');after=await snap();
        assert.equal(after.skills.gongsha,before.skills.gongsha+1);assert.equal(before.gold-after.gold,skillQuote.gold);assert.equal(before.yuanbao-after.yuanbao,skillQuote.yuanbao);await escape();await closed();checked.push('skills:paid');
        await page.evaluate(()=>{const {actions}=window.__project.ui.skin;window.restorePopupTheme=()=>{actions.primary=original;};const original=actions.primary;actions.primary=actions.danger;});
        try{
            await click('BottomNav-skills');await click('SkillHeader-gongsha');assert((await locate('SkillAction-gongsha')).dangerArt);await escape();
            await npc('weapons');assert((await locate('ShopPurchase-'+item.id)).dangerArt);await escape();await closed();
        }finally{await page.evaluate(()=>{window.restorePopupTheme();delete window.restorePopupTheme;});}
        checked.push('one theme change:skills and shop');
        await page.goto(origin+'/?map=mengzhong&test=1');await ready(page);await page.locator('#project-map-selection > button').click();
        assert(await page.locator('#project-map-dialog').isVisible());assert(await page.locator('#project-map-dialog a').count()>1);
        await page.keyboard.press('Escape');await page.locator('#project-map-dialog').waitFor({state:'hidden'});checked.push('native map dialog:Escape');
        await page.goto(origin+'/?map=squareForest');await ready(page);await page.evaluate(()=>{const battle=window.__project.game.battle,enemy=battle.units.find(unit=>unit.kind!=='hero');battle.applyHit({...enemy,attrs:{...enemy.attrs,3:100000}},battle.hero,{dmg:10000});});
        await page.waitForFunction(()=>window.__project.game.deathRecovery?.root.activeInHierarchy);await frame(page);await escape();assert(await page.evaluate(()=>window.__project.game.deathRecovery.root.activeInHierarchy));
        assert.equal(await page.evaluate(()=>window.__project.game.deathRecovery.template?.close.active??window.__project.game.deathRecovery.panel.getChildByName('ModalTemplate').getChildByName('ModalClose').active),false);
        await shot('death');before=await snap();await click('DeathReviveInPlace');after=await snap();assert.equal(before.yuanbao-after.yuanbao,10);checked.push('death:no dismiss,paid revive');
        await page.evaluate(()=>{
            const game=window.__project.game;game.economy.transaction(save=>{save.yuanbao=0;});
            const battle=game.battle,enemy=battle.units.find(unit=>unit.kind!=='hero');
            battle.applyHit({...enemy,attrs:{...enemy.attrs,3:100000}},battle.hero,{dmg:10000});
        });
        await page.waitForFunction(()=>window.__project.game.deathRecovery.root.activeInHierarchy);await frame(page);
        await click('DeathReviveInPlace');
        assert.equal(await page.evaluate(()=>__project.game.messages.textFor(__project.game.deathRecovery)),'钻石不足，可免费回城');
        await shot('deathNotice');
        assert.deepEqual(errors,[]);return {width,height,releaseUrl:page.url(),checked,spacing,errors};
    } catch(error){await shot('failure');throw new Error(width+' after '+checked.join(', ')+': '+error.stack+'; console='+errors.join(';'));}finally{await context.close();}
}
(async()=>{fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
    try{const results=[];for(const [width,height] of [[390,844],[320,640],[1280,800]]){results.push(await verify(browser,width,height));console.log('PASS',width);}fs.writeFileSync(path.join(output,'browser.json'),JSON.stringify(results,null,2));}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
