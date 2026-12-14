const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.TOWN_BUBBLE_QA_URL || 'http://127.0.0.1:9418/?map=mengzhong&test=1';

async function run() {
    const browser=await chromium.launch({channel:'chrome',args:['--no-proxy-server','--enable-unsafe-swiftshader']});
    try {
        for (const touch of [false,true]) {
            const p=await browser.newPage({viewport:{width:390,height:844},isMobile:touch,hasTouch:touch});
            await p.goto(base);
            await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&
                __project.game.npcDialogue&&__project.game.levelRanking,null,{timeout:70000});
            const ids=await p.evaluate(()=>{
                for(const id of ['project-debug','project-map-selection']){
                    const n=document.getElementById(id);if(n)n.style.display='none';
                }
                const g=__project.game;
                if(g.levelRanking.statueHit||g.npcDialogue.targets.some(t=>t.hit||t.additionalHits?.length)){
                    throw new Error('Preview still has NPC body tap nodes.');
                }
                // Pin the camera to the actor for test coverage, without modifying production controls.
                g.sharedMapScene.positionCamera=function(world){
                    const a=this.qaFocus;
                    if(!a)return;
                    this.waitingForView=false;
                    world.setPosition(-a.position.x,-a.position.y-70);
                };
                // The boss entrance changes scenes, so exercise it after the in-town windows.
                const entries=g.npcDialogue.targets.map(t=>t.npc.id);
                if(!entries.includes('boss-home'))throw new Error('Missing BOSS之家 bubble');
                return [...entries.filter(id=>id!=='boss-home'),'rank','boss-home'];
            });
            assert.equal(ids.length,11);
            for(const id of ids) {
                const [body,bubble]=await p.evaluate(id=>{
                    const g=__project.game,rank=id==='rank';
                    const row=g.npcDialogue.targets.find(t=>t.npc.id===id);
                    const marker=rank?g.levelRanking.bubble:row.bubble;
                    const actor=marker.parent;
                    g.sharedMapScene.qaFocus=actor;
                    g.updateWorld(0,true);
                    const el=document.querySelector('#GameCanvas'),box=el.getBoundingClientRect();
                    const cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
                    const at=(node,px,py)=>{
                        const u=node.getComponent('cc.UITransform');
                        const w=u.convertToWorldSpaceAR({x:u.width*(px-u.anchorX),y:u.height*(py-u.anchorY),z:0});
                        const pt=cam.worldToScreen(w);
                        return [box.left+pt.x*box.width/el.width,box.bottom-pt.y*box.height/el.height];
                    };
                    return [at(actor,.5,.5),at(marker,.5,.5)];
                },id);
                const tap = async xy => {
                    assert.ok(xy[0]>=0&&xy[0]<390&&xy[1]>=0&&xy[1]<844, id+' offscreen: '+xy);
                    if(touch)await p.touchscreen.tap(...xy);else await p.mouse.click(...xy);
                };
                await tap(body);
                await p.waitForTimeout(170);
                const ui=await p.evaluate(()=>{
                    const g=__project.game;
                    return {modal:g.townModalOpen,paused:g.paused,page:__project.ui.snapshot().page??null};
                });
                assert.deepEqual(ui,{modal:false,paused:false,page:null},id+' body must not open a popup');
                await tap(bubble);
                if(id==='boss-home'){
                    await p.waitForFunction(()=>__project.game.npcDialogue.selected?.id==='boss-home');
                    const solo=await p.evaluate(()=>{
                        const g=__project.game;
                        if(!g.testing||g.economy.isServerAuthoritative)throw Error('Local QA save required');
                        g.economy.transaction(s=>{s.yuanbao=100;});
                        const card=g.npcDialogue.bossHome;
                        const el=document.querySelector('#GameCanvas'),box=el.getBoundingClientRect();
                        const cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
                        const at=cam.worldToScreen(card.choices[0].button.worldPosition);
                        return {xy:[box.left+at.x*box.width/el.width,box.bottom-at.y*box.height/el.height],
                            price:card.diamond.label.string,map:g.map.id,
                            priceCount:card.root.getComponentsInChildren('cc.Label').filter(l=>l.string==='100').length};
                    });
                    assert.equal(solo.price,'100');
                    assert.equal(solo.priceCount,1);
                    assert.equal(solo.map,'mengzhong');
                    await tap(solo.xy);
                    await p.waitForFunction(()=>window.__demoReady&&__project.game.map.id==='bossHomeTomb',null,{timeout:30000});
                    assert.equal(await p.evaluate(()=>__project.game.economy.wallet.yuanbao),0);
                    continue;
                }
                await p.waitForFunction(rank=>{
                    const g=__project.game;
                    return rank ? g.levelRanking.isOpen : g.townModalOpen||g.paused||Boolean(__project.ui.snapshot().page);
                },id==='rank',{timeout:7000});
                await p.evaluate(()=>{
                    const g=__project.game;
                    if(g.levelRanking.isOpen)g.levelRanking.close();
                    if(g.npcDialogue.isOpen)g.npcDialogue.close();
                    __project.ui.close();
                });
                await p.waitForFunction(()=>!__project.game.paused&&!__project.game.townModalOpen);
            }
            console.log('PASS '+(touch?'touch':'mouse')+': '+ids.length+' NPC/ranking bubbles open; all bodies stay closed');
            await p.close();
        }
    } finally { await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1});

