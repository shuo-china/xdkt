const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const {format:formatAmount} = new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1,useGrouping:false});
const origin = process.env.QA_URL || 'http://127.0.0.1:9400/';
const output = process.env.RECYCLE_QA_OUTPUT;
const draw = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
const ready = page => page.waitForFunction(() => window.__demoReady && __project.game.economyReady &&
    document.querySelector('#game-loading')?.hidden !== false, null, {timeout:90000});

async function controls(page, touch) {
    const press = (x,y) => touch ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
    return async (name,offsetY=0) => {
        await draw(page);
        const point = await page.evaluate(([name,offsetY]) => {
            const game=__project.game,canvas=document.querySelector('#GameCanvas'),rect=canvas.getBoundingClientRect();
            const node=game.canvas.getComponentsInChildren('cc.UITransform').find(t=>t.node.name===name&&t.node.activeInHierarchy)?.node;
            if(!node)throw Error('Missing control '+name);
            const pos=node.worldPosition.clone();pos.y+=offsetY*Math.abs(node.worldScale.y);
            const p=game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(pos);
            return [rect.left+p.x*rect.width/canvas.width,rect.bottom-p.y*rect.height/canvas.height];
        },[name,offsetY]);
        assert(point[0]>=0&&point[1]>=0&&point[0]<page.viewportSize().width&&point[1]<page.viewportSize().height,
            name+' outside screen '+point);
        await press(...point);await draw(page);
        if(['RecycleAction','AutoRecycleSave','RecycleClear'].includes(name))await page.waitForFunction(name=>{
            const button=__project.game.canvas.getComponentsInChildren('cc.UITransform')
                .find(t=>t.node.name===name&&t.node.activeInHierarchy)?.node;
            return !button||button.getChildByName('ActionArtwork')?.position.y===0;
        },name);
    };
}

async function check(browser,width,height){
    const touch=width<700,ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:width===390?2:1});
    try{
        const page=await ctx.newPage(),issues=[];
        page.on('pageerror',err=>issues.push(err.message));
        page.on('console',msg=>{if(['error','warning'].includes(msg.type()))issues.push(msg.text());});
        page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
        const capture=async name=>{if(output)await page.screenshot({path:path.join(output,name+'-'+width+'.png')});};
        const openMap=async map=>{await page.goto(new URL('?map='+map,origin).href);await ready(page);};
        const snap=()=>page.evaluate(()=>__project.ui.recyclePanel.snapshot());
        const record=()=>page.evaluate(()=>__project.game.economy.snapshot);
        const checkBody=async(settings)=>{
            const geometry=await page.evaluate(()=>{
                const ui=__project.ui,panel=ui.recyclePanel,view=panel.settingsOpen?panel.settings:panel.manual;
                const common=ui.main.root;
                const rect=node=>{
                    const {width,height,anchorX,anchorY}=node.getComponent('cc.UITransform');
                    const w=width*node.worldScale.x,h=height*node.worldScale.y;
                    const xMin=node.worldPosition.x-w*anchorX,yMin=node.worldPosition.y-h*anchorY;
                    return {xMin,yMin,xMax:xMin+w,yMax:yMin+h,width:w,height:h};
                };
                const paper=rect(common),scale=panel.root.worldScale.x;
                const bodyOrigin=view.worldPosition;
                const bounds=node=>{
                    const r=rect(node);
                    return [(r.xMin-bodyOrigin.x)/scale,(bodyOrigin.y-r.yMax)/scale,r.width/scale,r.height/scale];
                };
                const tierParent=panel.settingsOpen?view.getChildByName('AutoTiers'):view;
                const face=(parent,name)=>parent.getChildByName(name).getChildByName('ActionFace');
                const tierFaces=['入门','成长','进阶','名器','王者','天龙'].map(tier=>face(tierParent,(panel.settingsOpen?'AutoTier-':'RecycleTier-')+tier));
                const tiers=tierFaces.map(bounds);
                const checks=(panel.settingsOpen?panel.settingChecks:panel.tierChecks).map(({node},i)=>{
                    const [x,y]=bounds(node),[tierX,tierY]=tiers[i];
                    return [x-tierX,y-tierY].map(Math.round);
                });
                const sameTierFrames=tierFaces.every((face,i)=>face.getComponent('cc.Sprite').spriteFrame===panel.art.frames['manual-tier-'+i]);
                const game=__project.game,canvas=document.querySelector('#GameCanvas');
                const canvasRect=canvas.getBoundingClientRect(),camera=game.canvas.getComponent('cc.Canvas').cameraComponent;
                const point=(x,y)=>{
                    const world=common.worldPosition.clone();world.x=x;world.y=y;
                    const screen=camera.worldToScreen(world);
                    return [canvasRect.left+screen.x*canvasRect.width/canvas.width,canvasRect.bottom-screen.y*canvasRect.height/canvas.height];
                };
                const action=(panel.settingsOpen?view:panel.footer).getChildByName(panel.settingsOpen?'AutoRecycleSave':'RecycleAction');
                const contentHeight=rect(ui.main.content).height/scale;
                const protection=panel.settingsOpen?bounds(view.getChildByName('AutoProtection')):null;
                const footerStart=protection?protection[1]+protection[3]:
                    Math.max(...['RecycleDiamondFrame','RecycleGoldFrame'].map(name=>{
                        const [,y,,height]=bounds(panel.footer.getChildByName(name));
                        return y+height;
                    }));
                return {
                    tiers,checks,sameTierFrames,
                    sharedPaper:common.getComponent('cc.Sprite').enabled&&common.getComponent('cc.Sprite').spriteFrame===ui.skin.navigationPaper,
                    status:bounds(face(view,panel.settingsOpen?'AutoRecycleSwitch':'RecycleOpenSettings')),
                    switchFace:panel.settingsOpen?bounds(panel.settingsSwitch):null,
                    action:bounds(action.getChildByName('ActionArtwork').getChildByName('ActionFace')),
                    actionHit:bounds(action),
                    contentHeight,footerStart,
                    protection,
                    heading:bounds(view.getChildByName(panel.settingsOpen?'AutoTierHeading':'RecycleTierHeading')),
                    grid:panel.settingsOpen?null:bounds(panel.viewport),
                    clip:[...point(paper.xMin,paper.yMax),...point(paper.xMax,paper.yMin)],
                    margins:{left:(bodyOrigin.x-paper.xMin)/scale,top:(paper.yMax-bodyOrigin.y)/scale,
                        bottom:(bodyOrigin.y-paper.yMin)/scale},
                };
            });
            const rounded=bounds=>bounds.map(value=>Math.round(value));
            assert(geometry.sharedPaper&&geometry.sameTierFrames);
            assert.equal(Math.round(geometry.margins.left),24);
            assert(geometry.margins.top>30&&geometry.margins.bottom>geometry.contentHeight);
            assert.equal(Math.round(geometry.contentHeight),settings?889:1575);
            assert.equal(Math.round(geometry.contentHeight-geometry.footerStart),settings?205:189);
            assert.deepEqual(rounded(geometry.status),[43,45,1016,124]);
            const [actionX,actionY,actionW,actionH]=geometry.action;
            assert.equal(Math.round(actionX+actionW/2),551);
            assert(Math.abs(actionY+actionH/2-(geometry.footerStart+geometry.contentHeight)/2)<.01);
            assert(actionW>0&&actionH>0&&actionW<=geometry.actionHit[2]+.01&&actionH<=geometry.actionHit[3]+.01);
            assert.deepEqual(rounded(geometry.heading),settings?[78,205,944,73]:[79,197,944,73]);
            assert.equal(new Set(geometry.tiers.map(b=>Math.round(b[0]))).size,3);
            assert.equal(new Set(geometry.tiers.map(b=>Math.round(b[1]))).size,2);
            if(settings){
                assert.deepEqual(rounded(geometry.protection),[83,567,935,117]);
                assert(geometry.action[1]>geometry.footerStart);
                assert.deepEqual(rounded(geometry.switchFace),[855,71,179,72]);
            }
            else assert.deepEqual(rounded(geometry.grid),[45,531,1010,586]);
            const [x,y,right,bottom]=geometry.clip;
            assert(x>=-1&&y>=-1&&right<=width+1&&bottom<=height+1,JSON.stringify(geometry.clip));
            return geometry;
        };
        const referenceShot=async(name,geometry)=>{
            if(!output)return;
            const [x,y,right,bottom]=geometry.clip;
            await page.screenshot({path:path.join(output,name+'-panel-'+width+'.png'),
                clip:{x:Math.max(0,x),y:Math.max(0,y),width:right-Math.max(0,x),height:bottom-Math.max(0,y)}});
            fs.writeFileSync(path.join(output,name+'-geometry-'+width+'.json'),JSON.stringify(geometry,null,2));
        };
        const tap=await controls(page,touch);
        await openMap('mengzhong');
        await tap('BottomNav-recycle');
        let view=await snap();
        assert(view.open&&!view.settingsOpen&&!view.auto.enabled);
        assert.equal(view.total,0);
        const emptySave=await record();
        const tierChecked=tier=>page.evaluate(tier=>{
            const panel=__project.ui.recyclePanel;
            return panel.tierChecks.some(({node})=>node.name==='RecycleTier-'+tier+'Check'&&node.activeInHierarchy);
        },tier);
        await tap('RecycleTier-天龙');
        assert(await tierChecked('天龙'));
        view=await snap();
        assert.deepEqual([view.selectedCount,view.expectedGold,view.expectedYuanbao],[0,0,0]);
        await capture('empty-tier-picked');
        await tap('RecycleAction');
        assert.equal((await snap()).notice,'没有可回收的装备');
        assert(await tierChecked('天龙'));
        assert.deepEqual(await record(),emptySave);
        await tap('RecycleTier-天龙');
        assert(!await tierChecked('天龙'));
        await tap('RecycleTier-天龙');
        await tap('RecycleClear');
        assert(!await tierChecked('天龙'));
        await tap('RecycleTier-入门');
        await tap('RecycleOpenSettings');
        await page.keyboard.press('Escape');await draw(page);
        assert(await tierChecked('入门'));
        assert.deepEqual(await record(),emptySave);
        const ids=await page.evaluate(()=>{
            const e=__project.game.economy;
            return e.transaction(s=>{
                const types=['入门','成长','进阶','名器','王者','天龙'].map(tier=>e.catalog.find(i=>i.tier===tier).id);
                const make=tier=>e.addInstance(s,types[tier]);
                const locked=make(0);locked.locked=true;
                const enhanced=make(0);enhanced.enhancement=3;
                const bought=make(1);bought.shopPurchased=true;
                for(let i=0;i<36;i++)make(i%types.length);
                return {locked:locked.instanceId,enhanced:enhanced.instanceId,bought:bought.instanceId};
            });
        });
        await draw(page);
        view=await snap();
        assert(view.open&&!view.settingsOpen&&!view.auto.enabled);
        assert(await tierChecked('入门'));
        assert.equal(view.selectedCount,6);
        assert(!view.selectedIds.includes(ids.enhanced));
        await tap('RecycleTier-入门');
        assert.equal((await snap()).selectedCount,0);
        const removed=await page.evaluate(()=>__project.ui.recyclePanel.root.getComponentsInChildren('cc.UITransform')
            .map(t=>t.node.name).filter(name=>['RecycleTitle','RecycleSettingsTitle','RecycleSettingsBack','AutoRecyclePending'].includes(name)));
        assert.deepEqual(removed,[]);
        assert(!view.availableIds.includes(ids.locked));
        await tap('RecycleTier-入门');
        view=await snap();assert.equal(view.selectedCount,6);
        assert(!view.selectedIds.includes(ids.enhanced));
        await tap('RecycleItem-'+ids.enhanced);
        assert((await snap()).selectedIds.includes(ids.enhanced));
        await tap('RecycleClear');assert.equal((await snap()).selectedCount,0);
        await tap('RecycleTier-进阶');view=await snap();
        const manualGeometry=await checkBody(false);
        await capture('manual');
        const before=await record();
        await tap('RecycleAction');
        const after=await record();
        assert.equal(after.gold-before.gold,view.expectedGold);
        assert.equal(after.yuanbao-before.yuanbao,view.expectedYuanbao);
        assert.equal(after.instances.length,before.instances.length-6);
        assert.equal((await snap()).selectedCount,0);
        await tap('RecycleTier-天龙');
        const drag=await page.evaluate(()=>{
            const g=__project.game,panel=__project.ui.recyclePanel,canvas=document.querySelector('#GameCanvas');
            const r=canvas.getBoundingClientRect(),camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
            function point(node,dy){
                const pos=node.worldPosition.clone();pos.y+=dy*Math.abs(node.worldScale.y);
                const p=camera.worldToScreen(pos);
                return {x:r.left+p.x*r.width/canvas.width,y:r.bottom-p.y*r.height/canvas.height};
            }
            const frame=panel.footer.getChildByName('RecycleDiamondFrame'),action=panel.footer.getChildByName('RecycleAction');
            const rowBottom=point(frame,-frame.getComponent('cc.UITransform').height/2).y;
            const face=action.getChildByName('ActionArtwork').getChildByName('ActionFace'),buttonTop=point(face,face.getComponent('cc.UITransform').height/2).y;
            return {start:point(panel.viewport,-panel.gridHeight*.34),end:point(panel.viewport,panel.gridHeight*.34),gap:buttonTop-rowBottom};
        });
        assert(drag.gap>=4,'reward-to-button gap '+drag.gap);
        if(touch){
            const session=await ctx.newCDPSession(page);
            await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[drag.start]});
            for(let i=1;i<=8;i++){
                const point={x:drag.start.x,y:drag.start.y+(drag.end.y-drag.start.y)*i/8};
                await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point]});
            }
            await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await session.detach();
        }else{
            await page.mouse.move(drag.start.x,drag.start.y);await page.mouse.down();
            await page.mouse.move(drag.end.x,drag.end.y,{steps:12});await page.mouse.up();
        }
        await page.waitForFunction(()=>!__project.ui.recyclePanel.scroll.isAutoScrolling());
        await draw(page);
        const selected=await snap();assert(selected.scrollOffset>0);
        await tap('RecycleOpenSettings');await tap('AutoRecycleSwitchFace');
        await tap('AutoTier-王者');
        assert.deepEqual((await snap()).draft.tiers,['入门','成长','王者']);
        await page.keyboard.press('Escape');await draw(page);
        view=await snap();assert(!view.auto.enabled);assert.deepEqual(view.selectedIds,selected.selectedIds);
        assert(Math.abs(view.scrollOffset-selected.scrollOffset)<1);
        await tap('RecycleOpenSettings');assert.deepEqual((await snap()).draft.tiers,['入门','成长']);
        const switchOff=()=>page.evaluate(()=>{
            const panel=__project.ui.recyclePanel;
            const face=panel.settingsSwitch.getComponent('cc.Sprite').spriteFrame;
            const off=face===panel.art.frames['auto-switch-off'];
            if(off!==panel.settingsOff.activeInHierarchy)throw Error('Switch caption and texture differ');
            return off;
        });
        assert.equal(await switchOff(),true);
        await capture('automatic-off');
        await tap('AutoRecycleSwitchFace');
        assert.equal(await switchOff(),false);
        const settingsGeometry=await checkBody(true);
        for(const index of [0,2,3])assert(Math.abs(settingsGeometry.clip[index]-manualGeometry.clip[index])<.01);
        assert(settingsGeometry.clip[1]>manualGeometry.clip[1]);
        const columnGeometry=({tiers})=>tiers.map(([x,,w,h])=>[x,w,h].map(Math.round));
        assert.deepEqual(columnGeometry(settingsGeometry),columnGeometry(manualGeometry));
        assert.deepEqual(settingsGeometry.checks,manualGeometry.checks);
        const gap=([,top,,height],[,nextTop])=>Math.round(nextTop-top-height);
        assert.equal(gap(settingsGeometry.status,settingsGeometry.heading),36);
        assert.equal(gap(settingsGeometry.heading,settingsGeometry.tiers[0]),29);
        assert.equal(gap(settingsGeometry.tiers[0],settingsGeometry.tiers[3]),15);
        assert.equal(gap(settingsGeometry.tiers.at(-1),settingsGeometry.protection),36);
        await capture('automatic');
        await referenceShot('automatic',settingsGeometry);
        await tap('AutoTier-入门');
        await tap('AutoTier-进阶');
        assert.deepEqual((await snap()).draft.tiers,['成长','进阶']);
        const overrides=await page.evaluate(()=>__project.ui.recyclePanel.settingChecks.map(check=>check.node.activeInHierarchy));
        assert.deepEqual(overrides,[false,true,true,false,false,false]);
        await tap('AutoTier-进阶');
        await tap('AutoTier-入门');
        const expected=await page.evaluate(()=>{
            const e=__project.game.economy,s=e.snapshot,worn=Object.values(s.equipped);
            const ids=s.instances.filter(i=>!worn.includes(i.instanceId)&&!i.enhancement&&!i.locked&&
                ['入门','成长'].includes(e.catalog.find(v=>v.id===i.catalogId).tier)).map(i=>i.instanceId);
            return {ids,quote:e.recycleQuote(ids)};
        });
        assert(expected.ids.includes(ids.bought));
        await tap('AutoRecycleSave');
        view=await snap();assert(view.auto.enabled&&!view.settingsOpen);
        assert.deepEqual((await checkBody(false)).clip,manualGeometry.clip);
        assert.match(view.notice,/^\u56de\u6536\u6210\u529f(?: |$)/);
        const swept=await record();
        assert.equal(swept.gold-after.gold,expected.quote.gold);
        assert.equal(swept.yuanbao-after.yuanbao,expected.quote.yuanbao);
        assert.deepEqual(swept.instances,after.instances.filter(i=>!expected.ids.includes(i.instanceId)));
        assert.deepEqual(swept.equipped,before.equipped);
        await tap('RecycleClear');
        await tap('BottomNav-recycle');
        await tap('BottomNav-recycle');
        view=await snap();
        const frameSignature=()=>page.evaluate(()=>{
            const cells=__project.ui.recyclePanel.cells.filter(({cell})=>cell.root.activeInHierarchy);
            return Object.fromEntries(cells.map(({cell})=>{
                const sprite=cell.root.getComponent('cc.Sprite'),{x,y,width,height}=sprite.spriteFrame.rect;
                return [cell.item.id,[x,y,width,height,sprite.color.toHEX()]];
            }));
        });
        const unselected=await frameSignature();
        for(const index of [0,1,12])await tap('RecycleItem-'+view.availableIds[index]);
        assert.deepEqual(await frameSignature(),unselected,'Selection must not tint or change the rarity frame');
        view=await snap();
        assert.equal(view.selectedCount,3);
        const gear=await page.evaluate(()=>{
            const ui=__project.ui,panel=ui.recyclePanel,skin=ui.skin;
            const frames=Object.entries(skin.frames).filter(([key])=>key.startsWith('gear-')).map(([,frame])=>frame);
            const clip=panel.viewport.getComponent('cc.UITransform');
            const viewportHalf=clip.height*panel.viewport.worldScale.y/2;
            const toCheck=panel.cells.filter(({cell})=>{
                const node=cell.root;
                const half=node.getComponent('cc.UITransform').height*node.worldScale.y/2;
                return node.activeInHierarchy&&Math.abs(node.worldPosition.y-panel.viewport.worldPosition.y)+half<=viewportHalf+.01;
            });
            return {visible:toCheck.length,checked:toCheck.filter(({check})=>check.activeInHierarchy).length,
                shared:toCheck.every(({cell})=>frames.includes(cell.root.getComponent('cc.Sprite').spriteFrame)),
                square:toCheck.every(({cell})=>{
                    const {width,height}=cell.root.getComponent('cc.UITransform');return width===height;
                }),rewards:panel.rewards.map(({label})=>label.string),count:panel.count.string};
        });
        assert.deepEqual(gear,{visible:15,checked:3,shared:true,square:true,
            rewards:[formatAmount(view.expectedYuanbao),formatAmount(view.expectedGold)],count:'已选 3 件'});
        const badge=await page.evaluate(()=>{
            const panel=__project.ui.recyclePanel;
            const {cell,check}=panel.cells.find(({check})=>check.activeInHierarchy);
            const frame=cell.root.getComponent('cc.UITransform');
            const icon=check.getChildByName('RecycleItemCheck');
            const size=icon.getComponent('cc.UITransform');
            const rim=check.getChildByName('RecycleSelectionRim');
            const hasRim=!!rim;
            const cellBounds=frame.getBoundingBoxToWorld();
            const iconBounds=size.getBoundingBoxToWorld();
            return {diameter:size.width,dx:iconBounds.x+iconBounds.width/2-cellBounds.x-cellBounds.width/2,
                dy:iconBounds.y+iconBounds.height/2-cellBounds.y-cellBounds.height/2,hasRim,
                localToWorld:icon.worldScale.x};
        });
        assert.equal(badge.diameter,64);
        assert.ok(Math.abs(badge.dx)<.001);
        assert.ok(Math.abs(badge.dy)<.001);
        assert.equal(badge.hasRim,false);
        if(output)fs.writeFileSync(path.join(output,'badge-geometry-'+width+'.json'),JSON.stringify(badge,null,2));
        await capture('manual-enabled');
        await referenceShot('manual',manualGeometry);
        await tap('RecycleOpenSettings');await tap('AutoRecycleSave');
        assert.equal((await snap()).notice,'');
        assert.deepEqual((await record()).instances,swept.instances);
        await tap('BottomNav-recycle');
        await page.reload();await ready(page);
        assert.deepEqual((await record()).instances,swept.instances);
        await tap('BottomNav-recycle');assert((await snap()).auto.enabled);
        await tap('RecycleOpenSettings');await tap('AutoRecycleSwitchFace');
        await tap('BottomNav-recycle');assert(!(await snap()).open);
        await tap('BottomNav-recycle');view=await snap();
        assert(view.open&&!view.settingsOpen&&view.auto.enabled);
        await tap('BottomNav-recycle');
        if(width===390){
            // Visit the original map placements, whose independent rendering includes the NPC animation.
            const approach=async id=>{
                await page.evaluate(id=>{
                    const g=__project.game,p=g.sharedMapScene.placements.find(p=>p.id===id);
                    Object.assign(g.battle.hero,{x:p.x/(1280/26),y:p.y/(1280/26)-1});g.updateWorld(0,true);
                },id);
                await page.waitForFunction(id=>__project.game.objects.children.some(n=>n.sharedMapAssetId===id&&n.activeInHierarchy),id);
                await page.waitForFunction(()=>!__project.game.sharedMapScene.waitingForView);
            };
            for(const id of ['subject-recycle-npc','subject-merchant-building']){
                await approach(id);
                await tap('MapProp-'+id,35);
                assert.equal(await page.evaluate(()=>__project.ui.state.page),null);
            }
            await approach('subject-recycle-npc');await capture('town');
            const town=await page.evaluate(()=>{
                const g=__project.game,n=g.objects.children.find(n=>n.sharedMapAssetId==='subject-recycle-npc');
                return {children:n.children.map(c=>c.name),targets:g.npcDialogue.targets.map(t=>t.npc.id),animated:g.sharedMapScene.animationSnapshot().some(a=>a.assetId==='subject-recycle-npc')};
            });
            assert(town.animated&&!town.targets.includes('south')&&!town.children.some(n=>n.includes('Bubble')||n.includes('Tap')));
            for(const [id,asset,kind] of [['weapons','weapon-seller-npc','weapon'],['tailor','tailor-visitor','armor'],['jeweller','gemshop-npc','accessory']]){
                await approach(asset);await tap('NpcFunctionBubble-'+id);
                assert.equal(await page.evaluate(()=>__project.ui.shopCategory),kind);
                await page.keyboard.press('Escape');await draw(page);
            }
            await openMap('squareForest');
            const kill=await page.evaluate(()=>{
                const game=__project.game,e=game.economy,b=game.battle;
                const target=b.units.find(u=>u.kind==='deer'&&u.hp>0);
                const before=e.snapshot,original=e.random;
                const assigned=[];
                const add=e.addInstance;
                e.random=(_,stream)=>stream?0.99:0;
                e.addInstance=function(s,id){assigned.push(id);return add.call(this,s,id);};
                try{
                    b.events.length=0;
                    b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:target.maxHp}},target,{dmg:10000});
                    const receipt=b.events.find(v=>v.type==='death'&&v.unit===target.id)?.reward;
                    if(!receipt)throw Error('Missing death receipt: '+b.economyError);
                    game.consumeEvents();
                    const tiers=e.autoRecycle.tiers;
                    const kept=assigned.filter(id=>!tiers.includes(e.catalog.find(i=>i.id===id).tier));
                    return {count:assigned.length,kept,receipt,items:e.snapshot.instances.slice(before.instances.length).map(i=>i.catalogId),
                        gold:e.wallet.gold-before.gold,diamonds:e.wallet.yuanbao-before.yuanbao};
                }finally{e.random=original;e.addInstance=add;}
            });
            assert(kill.count>kill.kept.length);
            assert.deepEqual(kill.items,kill.kept);assert.deepEqual(kill.receipt.items,kill.kept);
            assert.equal(kill.gold,kill.receipt.gold);assert.equal(kill.diamonds,kill.receipt.yuanbao);
        }
        assert.deepEqual(issues,[]);
        console.log('PASS',width,height,'manual',view.total,'swept',expected.ids.length,'release',page.url());
    }finally{await ctx.close();}
}
(async()=>{
    if(output)fs.mkdirSync(output,{recursive:true});
    const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--enable-unsafe-swiftshader']});
    try{for(const [w,h] of [[390,844],[320,568],[1280,900]])await check(browser,w,h);}
    finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
