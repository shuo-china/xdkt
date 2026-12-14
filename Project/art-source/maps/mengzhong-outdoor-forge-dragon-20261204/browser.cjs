const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const map=require('./installed-map.json'),layout=require('./layout.json'),services=require('./services.json').npcs;
const regions=require('../../../assets/resources/data/mengzhong-world-map.json').regions.filter(r=>r.visible);
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));
const ref=(x,y)=>({x:(x-627)*2.6/64,y:(616-y)*2.6/64});
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game?.map.id==='mengzhong'&&
    __project.game.npcDialogue?.targets.length===7&&__project.ui.phase==='ready'&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});

async function walk(page,goal){
    const ticks=await page.evaluate(p=>{
        const g=__project.game,b=g.battle;b.setInput(0,0);b.navigateTo(p);
        let n=0;
        while(b.navigationPath.length&&n<3200){b.step();n++;}
        if(Math.hypot(b.hero.x-p.x,b.hero.y-p.y)>.32)throw Error('Missed the target on foot '+JSON.stringify(p));
        g.updateWorld(1,true);return n;
    },goal);
    await page.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending&&s.committed===s.wanted&&!s.waitingForView;});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    return ticks;
}
async function point(page,selector){
    return page.evaluate(q=>{
        const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
        const camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
        let v;
        if(q.ref){
            const base=g.objects.worldPosition,s=g.objects.worldScale;
            v={x:base.x+(q.ref[0]-627)*2*s.x,y:base.y+(616-q.ref[1])*2*s.y,z:base.z};
        }else{
            let n;
            if(q.npc)n=g.npcDialogue.targets.find(t=>t.npc.id===q.npc)[q.part];
            else if(q.part==='button')n=g.worldMap.bubble;
            else if(q.part==='back')n=g.worldMap.back;
            else if(q.part==='region')n=g.worldMap.markers.find(m=>m.region.id===q.id).node;
            else if(q.part==='confirm')n=g.worldMap.destination.confirmButton;
            else n=g.returnToTown.root;
            if(!n?.activeInHierarchy)throw Error('Inactive control '+JSON.stringify(q));
            v=n.worldPosition;
        }
        const s=camera.worldToScreen(v);
        return {x:r.x+s.x*r.width/c.width,y:r.bottom-s.y*r.height/c.height};
    },selector);
}
async function poseCapture(page,index,file){
    // Wait for the live game to reach the pose, then hold its map-art clock for the screenshot only.
    const evidence=await page.evaluate(index=>new Promise((resolve,reject)=>{
        const start=performance.now(),s=__project.game.sharedMapScene;
        function inspect(){
            const entry=s.animationSnapshot().find(e=>e.assetId==='subject-smith-npc');
            if(entry?.frame===index){
                const t=__project.game.npcDialogue.targets.find(v=>v.npc.id==='north');
                const sprite=t.avatar.getChildByName('MapNpcAnimatedVisual').getComponent('cc.Sprite');
                if(sprite.spriteFrame!==s.poses.get(t.npc.assetId)[index])return reject(Error('Pose not on the actual renderer'));
                window.restoreMapPose=s.updateAnimations;s.updateAnimations=()=>{};
                requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(entry)));
            }else if(performance.now()-start>9500)reject(Error('Forge animation failed to reach '+index));
            else requestAnimationFrame(inspect);
        }
        inspect();
    }),index);
    try{await page.screenshot({path:path.join(out,file),scale:'css'});}
    finally{await page.evaluate(()=>{__project.game.sharedMapScene.updateAnimations=window.restoreMapPose;delete window.restoreMapPose;});}
    return evidence;
}
async function visit(browser,width,height){
    const touch=width<700;
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,deviceScaleFactor:width===390?2:1});
    const p=await ctx.newPage(),errors=[],warnings=[],interactions=[],poses=[],walks=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
    const tap=async q=>{
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        const pos=await point(p,q);assert.ok(pos.x>=0&&pos.x<width&&pos.y>=0&&pos.y<height,'Off-screen '+JSON.stringify(q));
        if(touch)await p.touchscreen.tap(pos.x,pos.y);else await p.mouse.click(pos.x,pos.y);
        interactions.push({q,pos});
    };
    const move=async(name,goal)=>walks.push({name,ticks:await walk(p,goal)});
    const verifyPanel=async npc=>{
        await p.waitForFunction(n=>{
            const u=__project.ui,s=u.snapshot();
            if(n.functionId==='shop')return s.page==='shop'&&u.shopCategory===n.shopCategory;
            if(n.functionId==='bestiary')return s.page==='bestiary';
            return !!s[{strengthen:'enhancement',bloodstone:'bloodstoneUpgrade',membership:'membershipUpgrade'}[n.functionId]]?.open;
        },npc,{timeout:7000});
        await p.evaluate(()=>__project.ui.close());
        await p.waitForFunction(()=>!__project.game.pauseController.inputBlocked);
    };
    let stage='boot';
    try{
        await p.goto('http://127.0.0.1:9400/?map=mengzhong');await ready(p);
        const state=await p.evaluate(()=>{
            const g=__project.game,s=g.sharedMapScene;
            const i=s.placements.findIndex(p=>p.id==='courtyard-sandstone-dragon'),v=s.live.get(i);
            return {registry:g.map.scene.registrySha256,revision:g.map.forgeCourtyardRevision,flat:v.node.parent===g.ground,
                active:v.sprite.enabledInHierarchy&&!!v.sprite.spriteFrame,stone:g.map.scene.props.some(q=>q.editorId==='portal')};
        });
        assert.deepEqual(state,{registry:map.scene.registrySha256,revision:map.forgeCourtyardRevision,flat:true,active:true,stone:false});
        await p.waitForFunction(()=>__project.game.worldMap.bubble.activeInHierarchy);
        await p.screenshot({path:path.join(out,'arrival-'+width+'.png'),scale:'css'});
        stage='walk over carving';
        await move('centre',map.plazaTravel.center);
        await move('south rim',ref(649,756));assert.equal(await p.evaluate(()=>__project.game.worldMap.bubble.activeInHierarchy),false);
        if(width===390)await p.screenshot({path:path.join(out,'dragon-390.png'),scale:'css'});
        stage='outdoor forge';
        const smith=services.find(n=>n.id==='north');
        await move('smith customer',layout.goals.north);
        const liveStation=await p.evaluate(()=>{
            const g=__project.game,t=g.npcDialogue.targets.find(t=>t.npc.id==='north'),s=g.sharedMapScene;
            const box=t.bubble.getChildByName('NpcBubbleBackground').getComponent('cc.UITransform').getBoundingBoxToWorld();
            const base=g.objects.worldPosition,scale=g.objects.worldScale;
            const badgeLeft=627+(box.xMin-base.x)/(2*scale.x),badgeRight=627+(box.xMax-base.x)/(2*scale.x);
            return {frames:s.poses.get(t.npc.assetId).length,markerOffset:t.bubble.position.x,badgeLeft,badgeRight,shop:g.map.scene.assets['subject-smith-building'].texture};
        });
        assert.equal(liveStation.frames,6);assert.equal(liveStation.markerOffset,smith.bubbleOffsetX);
        assert.ok(liveStation.badgeLeft>291&&liveStation.badgeRight<330,'Badge overlaps the furnace mouth or painted hammer sign');
        assert.ok(liveStation.shop.endsWith('/forge-empty-threshold'));
        if(width===390){
            for(const i of [0,1,2,3,5])poses.push(await poseCapture(p,i,'forge-phase-'+i+'-390.png'));
        }else poses.push(await poseCapture(p,2,'forge-'+width+'.png'));
        const [footX,footY]=layout.forgeWorkstation.feet;
        for(const target of [{ref:[footX+9,footY-23]},{ref:layout.forgeWorkstation.strike},{ref:[370,751]},{npc:'north',part:'bubble'}]){
            stage='forge hit '+JSON.stringify(target);await tap(target);await verifyPanel(smith);
        }
        for(const npc of services.filter(n=>n.id!=='north')){
            stage='visit '+npc.id;await move(npc.id,layout.goals[npc.id]);
            await tap({npc:npc.id,part:'hit'});await verifyPanel(npc);
            if(npc.id==='weapons'){await tap({ref:[359,537]});await verifyPanel(npc);}
        }
        stage='return to map and purchase travel';
        await move('square',map.plazaTravel.center);
        await p.waitForFunction(()=>__project.game.worldMap.bubble.activeInHierarchy);
        assert.equal(regions.length,7);
        const route=regions[width===320?6:width===390?3:1];
        const cost=[route.teleportCost.amount||0,route.teleportCost.yuanbao||0];
        await p.evaluate(cost=>__project.game.economy.transaction(s=>{s.gold=cost[0]+173;s.yuanbao=cost[1]+21;}),cost);
        await tap({part:'button'});await p.waitForFunction(()=>__project.game.worldMap.isOpen&&__project.game.worldMap.markers.length===7);
        stage='select '+route.id;
        await tap({part:'region',id:route.id});await p.waitForFunction(id=>__project.game.worldMap.selected===id&&__project.game.worldMap.destination.root.activeInHierarchy,route.id,{timeout:7500});
        assert.deepEqual(await p.evaluate(()=>{const m=__project.game.worldMap.destination;return [m.cost,m.yuanbaoCost];}),cost);
        stage='travel to '+route.id;
        await tap({part:'confirm'});await p.waitForFunction(id=>window.__demoReady&&window.__project?.game?.map.id===id&&__project.game.returnToTown?.root.activeInHierarchy&&
            document.querySelector('#game-loading')?.hidden!==false,route.targetScene,{timeout:90000});
        stage='return from '+route.id;
        await tap({part:'return'});await ready(p);
        const after=await p.evaluate(()=>{const g=__project.game;return {wallet:g.economy.wallet,hero:{x:g.battle.hero.x,y:g.battle.hero.y}};});
        assert.deepEqual(after,{wallet:{gold:173,yuanbao:21},hero:map.heroSpawn});
        await p.reload();await ready(p);
        assert.deepEqual(await p.evaluate(()=>__project.game.economy.wallet),after.wallet);
        assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
        fs.writeFileSync(path.join(out,'browser-'+width+'.json'),JSON.stringify({width,height,state,release:new URL(p.url()).pathname,
            liveStation,poses,walks,interactions,paidTrip:{id:route.id,cost,after},reload:true,errors,warnings},null,2));
        console.log('PASS',width,'forge, anvil, shop, six other NPCs, dragon, seven-marker map and paid return');
    }catch(e){await p.screenshot({path:path.join(out,'qa-'+width+'.png'),scale:'css'}).catch(()=>{});throw Error(stage+' '+width+' '+e.message+' '+JSON.stringify({errors,warnings}));}
    finally{await ctx.close();}
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{for(const [w,h] of [[390,844],[320,568],[1280,900]])await visit(browser,w,h);}
    finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
