const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const output=process.env.MOBILE_QA_OUTPUT||path.resolve(__dirname,'../reports/mobile-web-performance/after');
const base=process.env.QA_URL||'http://127.0.0.1:9400/';
const draw=page=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok)))));
const ready=(page,id)=>page.waitForFunction(id=>window.__demoReady&&window.__project?.game.map.id===id,id,{timeout:60000});
const memory=p=>p.evaluate(async()=>(await System.import('cc')).director.root.device.memoryStatus.textureSize);
async function tap(page,name){
    await draw(page);
    const pos=await page.evaluate(name=>{
        const g=__project.game,walk=n=>{
            if(!n.activeInHierarchy)return;
            if(n.name===name)return n;
            for(const child of n.children){const hit=walk(child);if(hit)return hit;}
        };
        const n=walk(g.canvas);if(!n)throw new Error('Missing '+name);
        const ui=n.getComponent('cc.UITransform');
        const q=ui.convertToWorldSpaceAR({x:(.5-ui.anchorX)*ui.width,y:(.5-ui.anchorY)*ui.height,z:0});
        const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,v=cam.worldToScreen(q),el=document.querySelector('canvas'),r=el.getBoundingClientRect();
        return {x:r.x+v.x*r.width/el.width,y:r.y+(el.height-v.y)*r.height/el.height};
    },name);
    assert(pos.x>=0&&pos.x<390&&pos.y>=0&&pos.y<844,name+' offscreen '+JSON.stringify(pos));
    await page.touchscreen.tap(pos.x,pos.y);
}
async function settleView(page){
    await page.waitForFunction(()=>{
        const g=__project.game,s=g.sharedMapScene;
        return !s.pending&&s.wanted===s.committed&&!s.waitingForView;
    });
    await draw(page);
}
async function portal(page){
    await page.evaluate(()=>{const g=__project.game;Object.assign(g.battle.hero,g.map.heroSpawn);g.updateWorld(10);});
    await settleView(page);await tap(page,'TeleportStoneBubble');
    await page.waitForFunction(()=>__project.game.worldMap.root?.active);
}
async function select(page,id){
    if(id==='lost-desert'){
        const p=await page.evaluate(()=>{
            const g=__project.game,m=g.worldMap,art=m.catalog.portrait.map;
            const q={x:(455-art[0]-art[2]/2)*m.mapScale,y:m.imageSize.height/2-(485-art[1])*m.mapScale,z:0};
            m.offset.y=-q.y*m.zoom;m.applyTransform();
            const world=m.content.getComponent('cc.UITransform').convertToWorldSpaceAR(q);
            const pos=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(world);
            const el=document.querySelector('canvas'),r=el.getBoundingClientRect();
            return {x:r.left+pos.x*r.width/el.width,y:r.top+(el.height-pos.y)*r.height/el.height};
        });
        await page.touchscreen.tap(p.x,p.y);
    }else{
    await page.evaluate(id=>{const m=__project.game.worldMap,n=m.markers.find(r=>r.region.id===id).node;
        m.offset.y=-n.position.y*m.zoom;m.applyTransform();},id);
    await tap(page,'WorldRegion-'+id);
    }
    await page.waitForFunction(id=>{const m=__project.game.worldMap;return m.selected===id&&m.destination?.root.active;},id);
}
async function coverage(page){
    let checkedFloorTiles=0;
    for(const [px,py] of [[0,0],[-.42,-.42],[.42,.42],[-.42,.42],[.42,-.42]]){
        await page.evaluate(([px,py])=>{
            const g=__project.game;g.paused=true;g.battle.hero.x=g.map.width*px;g.battle.hero.y=g.map.height*py;g.updateWorld(10);
        },[px,py]);
        await page.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending&&s.wanted===s.committed;});
        const counts=await page.evaluate(()=>{
            const g=__project.game,s=g.sharedMapScene;g.updateWorld(0);
            const centre={x:-g.world.position.x,y:-g.world.position.y},size=g.hud.getComponent('cc.UITransform').contentSize;
            let expected=0;
            s.placements.forEach((p,i)=>{
                if(!p.id&&Math.abs(p.x-centre.x)<(size.width+p.w)/2&&Math.abs(p.y-centre.y)<(size.height+p.h)/2){
                    expected++;if(!s.live.get(i)?.sprite.spriteFrame)throw Error('Missing visible tile '+p.name);
                }
            });
            for(const id of s.visible){
                const v=s.live.get(id);if(!(v.pose||v.sprite).spriteFrame?.texture?.isValid)throw Error('Invalid texture '+id);
            }
            const depths=g.objects.children.map(n=>n.depth||0);
            if(depths.some((d,i)=>i&&d>depths[i-1]+.001))throw Error('Depth inversion');
            return [expected,s.visible.size,s.placements.length];
        });
        // Some authored maps have cutouts at the corner probes.
        checkedFloorTiles+=counts[0];assert(counts[1]<counts[2]);
    }
    assert(checkedFloorTiles>0);
}
async function run(){
    const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--enable-unsafe-swiftshader']});
    const report={maps:[],townMemory:[],issues:[]},issues=report.issues;
    try{
        const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
        const page=await ctx.newPage();
        page.on('pageerror',e=>issues.push(e.stack));page.on('console',m=>{if(m.type()==='error')issues.push(m.text());});
        await page.goto(base);await ready(page,'mengzhong');
        report.release=page.url();
        const lateRequests=[];
        page.on('request',request=>{if(/^https?:/.test(request.url()))lateRequests.push(request.url());});
        await ctx.setOffline(true);
        await page.evaluate(async()=>{
            const cc=await System.import('cc'),method=cc.SpriteFrame.prototype.getGFXTexture;
            cc.SpriteFrame.prototype.getGFXTexture=function(){
                if(!this.texture){
                    const nodes=cc.director.getScene().getComponentsInChildren(cc.Sprite).filter(s=>s.spriteFrame===this);
                    throw Error('Missing sprite texture in '+location.search+' on '+nodes.map(s=>s.node.name).join(','));
                }
                return method.call(this);
            };
        });
        const npcIds=await page.evaluate(()=>__project.game.npcDialogue.targets.map(t=>t.npc.id));
        for(const id of npcIds){
            await page.evaluate(id=>{const g=__project.game,avatar=g.npcDialogue.targets.find(t=>t.npc.id===id).avatar;
                g.battle.hero.x=avatar.position.x/(1280/26);g.battle.hero.y=avatar.position.y/(1280/26);g.updateWorld(10);},id);
            console.log('Town NPC',id);await settleView(page);await tap(page,'NpcFunctionBubble-'+id);
            await page.waitForFunction(()=>__project.game.popups.phase==='ready'&&__project.game.popups.state.page);
            await page.keyboard.press('Escape');await page.waitForFunction(()=>!__project.game.pauseController.active);
        }
        report.npcs=npcIds;
        await portal(page);
        const wallet=()=>page.evaluate(()=>__project.game.economy.wallet);
        assert.deepEqual(await wallet(),{gold:0,yuanbao:0});
        const caveFare=await page.evaluate(()=>{
            const {worldMap,economy}=__project.game;
            const cost=worldMap.catalog.regions.find(r=>r.id==='centipede-cave').teleportCost;
            const fare={gold:cost.amount,yuanbao:cost.yuanbao??0};
            economy.transaction(s=>Object.assign(s,fare));
            return fare;
        });
        for(const id of ['newborn-forest','centipede-cave','stone-tomb','woma','zuma','demon-dragon','fire-dragon','lost-desert']){
            await select(page,id);console.log('Preview',id);
            assert(await page.evaluate(()=>__project.game.worldMap.destination.currentPreview.rect.width>0));
            if(id==='fire-dragon'){
                const before=await wallet();
                assert.equal(await page.evaluate(()=>__project.game.worldMap.destination.confirmLabel.string),'暂未开放');
                assert.equal(await page.evaluate(()=>__project.game.worldMap.destination.resourcesRow.active),false);
                await tap(page,'WorldMapTravelConfirm');
                await page.waitForFunction(()=>__project.game.messages.current?.text==='火龙暂未开放');
                assert.equal(await page.evaluate(()=>__project.game.map.id),'mengzhong');
                assert.deepEqual(await wallet(),before);
                report.fireDragonClosed=true;
            }
            await page.evaluate(()=>__project.game.worldMap.clearSelection());
        }
        await select(page,'centipede-cave');
        const before=await wallet();
        await tap(page,'WorldMapTravelConfirm');await ready(page,'centipedeCave');
        assert.deepEqual(await wallet(),{gold:before.gold-caveFare.gold,yuanbao:before.yuanbao-caveFare.yuanbao});
        await tap(page,'ReturnToTown');await ready(page,'mengzhong');
        report.travelFareVerified=true;
        for(const target of ['squareForest','lostDesert','womaTemple','womaForestTemple','demonDragonWasteland','centipedeCave']){
            await page.evaluate(target=>__project.game.switchMap(target),target);await ready(page,target);
            const g=await page.evaluate(()=>{const g=__project.game;return {id:g.map.id,props:g.map.scene.props.length,
                live:g.sharedMapScene.live.size,skills:[g.gongshaFrames.length,g.liehuoFrames.length,Object.keys(g.swordFrames).length]};});
            console.log('Checking camera coverage',target);assert(g.skills.every(n=>n>0));await coverage(page);
            report.maps.push(g);
            await page.evaluate(()=>{const g=__project.game;g.paused=false;return g.returnToMengzhong();});await ready(page,'mengzhong');
            await draw(page);report.townMemory.push(await memory(page));
        }
        for(let i=0;i<5;i++){
            await page.evaluate(()=>__project.game.switchMap('squareForest'));await ready(page,'squareForest');
            await page.evaluate(()=>__project.game.returnToMengzhong());await ready(page,'mengzhong');await draw(page);
            report.townMemory.push(await memory(page));
        }
        const warm=report.townMemory.slice(-5);
        assert(Math.max(...warm)-Math.min(...warm)<12*1024*1024,'Town residency grew after repeated travel');
        assert.deepEqual(lateRequests,[],'A town entry or field requested HTTP after startup');
        report.gameplayHttpRequests=lateRequests.length;
        assert.deepEqual(issues,[]);report.status='pass';console.log(JSON.stringify(report));
    }catch(error){report.failure=String(error);throw error;}finally{
        fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'streaming.json'),JSON.stringify(report,null,2));
        await browser.close();
    }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
