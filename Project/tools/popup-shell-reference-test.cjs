// Verify the actual rendered shell separately from the live content drawn on its paper.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.resolve(__dirname,'../reports/popup-shell-reference-20261112');
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function point(p,name){return p.evaluate(name=>{
    function find(n){if(!n.activeInHierarchy)return;if(n.name===name)return n;for(const c of n.children){const a=find(c);if(a)return a;}}
    const g=__project.game,n=find(g.hud);if(!n)throw Error('Missing '+name);
    const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=2*cam.orthoHeight,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
    return {x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});const results=[];
try{for(const [width,height] of [[1207,2147],[390,844],[320,568]]){
    const c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700}),p=await c.newPage(),issues=[];
    p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text());});
    p.on('response',r=>{if(r.status()>=400)issues.push(r.url()+':'+r.status());});
    await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1&rev=popup-shell-reference');await p.waitForFunction(()=>window.__demoReady&&__project.ui,null,{timeout:120000});
    const click=async name=>{const q=await point(p,name);if(width<700)await p.touchscreen.tap(q.x,q.y);else await p.mouse.click(q.x,q.y);await frame(p);};
    const ready=async id=>{await p.waitForFunction(id=>__project.ui.phase==='ready'&&__project.ui.state.page===id,id);await p.waitForTimeout(320);};
    const storage=()=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
    const before=await storage();
    await click('BottomNav-skills');await ready('skills');
    assert(await p.evaluate(()=>__project.ui.skills.root.activeInHierarchy&&!__project.game.bottomNavigation.root.active));
    const frozen=await p.evaluate(()=>JSON.stringify(__project.game.battle));
    const box=await p.evaluate(()=>{
        const g=__project.game,n=__project.ui.main.root,t=n.getComponent('cc.UITransform').getBoundingBoxToWorld(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
        const h=2*cam.orthoHeight,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
        return {x:r.x+(t.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-t.y-t.height)*r.height/h,width:t.width*r.width/w,height:t.height*r.height/h};
    });
    // CSS can lay out a 319.5px canvas on a 320px backing store. Compare within
    // a display pixel here; native-size fidelity is checked against every RGB pixel.
    assert(Math.abs(box.width-box.height*1207/1303)<1,JSON.stringify(box));assert(Math.abs(box.y+box.height-height)<1);
    await p.screenshot({path:path.join(out,width+'-skills.png')});
    await p.evaluate(()=>__project.ui.main.content.active=false);await frame(p);
    await p.screenshot({path:path.join(out,width+'-shell.png'),clip:{x:Math.round(box.x),y:Math.round(box.y),width:Math.round(box.width),height:Math.round(box.height)}});
    await p.evaluate(()=>__project.ui.main.content.active=true);await frame(p);
    await click('ReferenceFooter-world');await ready('skills');
    for(const id of ['character','equipment','shop']){
        await click('ReferenceFooter-'+id);await ready(id);
        assert.equal(await p.evaluate(()=>JSON.stringify(__project.game.battle)),frozen);
        if(id==='equipment'){
            await p.screenshot({path:path.join(out,width+'-equipment.png')});await click('Worn-weapon');
            assert(await p.evaluate(()=>!!__project.ui.state.detail));
            await p.keyboard.press('Escape');await frame(p);assert(!await p.evaluate(()=>__project.ui.state.detail));
        }
    }
    await click('ReferenceFooter-close');assert.equal(await p.evaluate(()=>__project.ui.state.page),null);
    assert(await p.evaluate(()=>__project.game.bottomNavigation.root.active&&!__project.game.paused));
    await click('BottomNav-backpack');await ready('backpack');
    assert(await p.evaluate(()=>__project.ui.backpack.root.activeInHierarchy));await click('ReferenceFooter-close');
    assert.equal(await storage(),before);assert.deepEqual(issues,[]);
    results.push({width,height,box,issues,fivePages:true,lockedWorld:true,back:true,saveUnchanged:true});
    fs.writeFileSync(path.join(out,'browser.json'),JSON.stringify(results,null,2));await c.close();console.log('PASS',width,height);
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
