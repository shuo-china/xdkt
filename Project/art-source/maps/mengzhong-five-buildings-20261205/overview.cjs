const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const data=require(process.argv[2] === 'before' ? './baseline-map.json' : './installed-map.json');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname));

// A review camera in a separate browser context. The playable camera, HUD and store are unaffected.
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        const page=await browser.newPage({viewport:{width:900,height:1600},deviceScaleFactor:2});
        const errors=[]; const before=process.argv[2] === 'before';
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto('http://127.0.0.1:9400/?map=mengzhong');
        await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.npcDialogue?.targets.length===4&&
            __project.ui.phase==='ready'&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});
        const state=await page.evaluate(async()=>{
            const g=__project.game,s=g.sharedMapScene,revision=g.map.revision;
            g.pauseController.set('town-overview',true);
            g.hud.active=false;g.overlay.active=false;
            for(const a of g.actors.values())a.root.active=false;
            for(const t of g.npcDialogue.targets){if(t.bubble)t.bubble.active=false;if(t.avatar)t.avatar.active=false;}
            const bounds={left:-6,right:6,bottom:-6,top:6};
            s.next=bounds;s.wanted=s.boundsKey(bounds);
            await s.loadWindow();
            g.updateDepth?.();
            const camera=g.canvas.getComponent('cc.Canvas').cameraComponent,h=camera.orthoHeight*2,w=h*camera.camera.aspect;
            const factor=w/(1254*2.4);g.world.setScale(factor,factor,1);
            g.world.setPosition(0,26.4*factor,0);
            // Loading more props sets depthDirty. Sort the isolated view in the game's actual object draw order.
            const nodes=[...g.objects.children].filter(n=>n.sharedMapAssetId && n.active);
            nodes.sort((a,b)=>b.depth-a.depth||a.mapDrawOrder-b.mapDrawOrder).forEach((n,i)=>n.setSiblingIndex(i));
            return {revision,aspect:w/h,scale:factor,visibleScenery:nodes.length,numberOfNpcs:s.animated.size,registry:g.map.scene.registrySha256};
        });
        assert.equal(state.revision,data.revision);
        assert.equal(state.visibleScenery,data.scene.props.filter(p=>p.layer==='objects' && p.role!=='npc').length);
        assert.equal(state.numberOfNpcs,0);
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done)))));
        const box=await page.locator('canvas').boundingBox();
        assert.ok(Math.abs(box.width/box.height-state.aspect)<.004);
        await page.screenshot({path:path.join(out,before?'before.png':'game-overview.png'),clip:{x:box.x,y:box.y+(box.height-box.width)/2,width:box.width,height:box.width}});
        assert.deepEqual(errors,[]);
        fs.writeFileSync(path.join(out,before?'overview-before.json':'overview.json'),JSON.stringify({...state,screenshot:box.width*2,errors},null,2));
        console.log('PASS',state.visibleScenery,'runtime objects and',state.numberOfNpcs,'loaded animations');
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});



