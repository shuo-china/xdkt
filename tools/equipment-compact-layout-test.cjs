// Integration checks use a fresh headless Chrome profile, never the user's browser or saves.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),revision='equipment-compact-double-grid-20261113';
const before=process.argv.includes('--before'),report=path.join(root,'reports',revision,before?'before':'after');
const frames=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
const slots=['weapon','outfit','necklace','bloodstone','braceletLeft','braceletRight','ringLeft','ringRight'];
const pages=['character','skills','equipment','backpack','shop'];

async function box(p,name){
    return p.evaluate(name=>{
        const g=__project.game;
        function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
        const n=find(g.hud);if(!n)throw Error('Missing active '+name);
        const t=n.getComponent('cc.UITransform'),s=n.worldScale,cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
        const h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
        return {x:r.x+(n.worldPosition.x-t.anchorX*t.width*s.x-g.canvas.worldPosition.x+w/2)*r.width/w,
            y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y-(1-t.anchorY)*t.height*s.y)*r.height/h,
            width:t.width*s.x*r.width/w,height:t.height*s.y*r.height/h};
    },name);
}

async function run(browser,width,height){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700});
    const p=await context.newPage(),issues=[];
    p.on('pageerror',e=>issues.push(e.message));
    p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.type()+': '+m.text());});
    p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
    const click=async name=>{const b=await box(p,name),x=b.x+b.width/2,y=b.y+b.height/2;
        if(width<700)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);await frames(p);};
    const ready=id=>p.waitForFunction(id=>__project.ui.phase==='ready'&&__project.ui.state.page===id,id);
    const storage=()=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
    try{
        await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
        await p.waitForFunction(()=>window.__demoReady&&__project.ui,null,{timeout:120000});
        await p.evaluate(()=>document.fonts.ready.then(()=>true));await frames(p);
        const saved=await storage();
        await click('BottomNav-equipment');await ready('equipment');await frames(p);
        const geometry=await p.evaluate(()=>{
            const u=__project.ui,t=n=>n.getComponent('cc.UITransform');
            return {worn:u.worn.map(({slot,cell})=>({slot,x:cell.root.position.x,y:cell.root.position.y,size:cell.size,item:cell.item?.id||null})),
                preview:{x:u.preview.root.position.x,y:u.preview.root.position.y,scale:u.preview.body.scale.x,
                    shadows:u.preview.root.children.filter(c=>c.name==='Shadow').length},
                names:u.equipmentPage.children.map(n=>n.name),tabY:u.tabs[0].position.y,
                gridTop:u.grid.root.position.y+t(u.grid.root).height/2,gridHeight:t(u.grid.root).height,
                gridBottom:u.grid.root.position.y-t(u.grid.root).height/2,pool:u.grid.cells.length};
        });
        const boxes=Object.fromEntries(await Promise.all(slots.map(async slot=>[slot,await box(p,'Worn-'+slot)])));
        const panel=await box(p,'MainPopup'),tabs=await box(p,'Category-weapon'),grid=await box(p,'EquipmentGrid');
        assert.equal(geometry.worn.length,8);assert.equal(geometry.preview.shadows,1);assert.equal(geometry.preview.scale,.58);
        assert(!geometry.names.includes('PreviewBackdrop')&&!geometry.names.includes('Courtyard'));
        assert(geometry.worn.every(v=>v.size===124),'Keep the existing equipped icon and hit sizes');
        if(!before){
            const s=Object.fromEntries(geometry.worn.map(v=>[v.slot,v]));
            // Assert the user-facing grouping and order independently of the chosen coordinates.
            assert(s.weapon.x<s.outfit.x&&s.outfit.x<0&&s.necklace.x<s.bloodstone.x&&s.bloodstone.x<0);
            assert(s.braceletLeft.x>0&&s.braceletLeft.x<s.braceletRight.x&&s.ringLeft.x>0&&s.ringLeft.x<s.ringRight.x);
            for(const [a,b] of [['weapon','outfit'],['necklace','bloodstone'],['braceletLeft','braceletRight'],['ringLeft','ringRight']])assert.equal(s[a].y,s[b].y);
            assert.equal(s.weapon.x,s.necklace.x);assert.equal(s.outfit.x,s.bloodstone.x);
            assert.equal(s.braceletLeft.x,s.ringLeft.x);assert.equal(s.braceletRight.x,s.ringRight.x);
            assert(s.weapon.y>s.necklace.y&&s.braceletLeft.y>s.ringLeft.y);
            assert.equal(new Set(geometry.worn.map(v=>v.y)).size,2);
            assert(geometry.gridHeight>=390,'Reclaimed area must reach the equipment list');
            for(const [slot,a] of Object.entries(boxes)){
                assert(a.x>=panel.x&&a.x+a.width<=panel.x+panel.width,slot+' outside popup');
                assert(a.y>=panel.y&&a.y+a.height<tabs.y,slot+' collides with filter row');
                for(const [other,b] of Object.entries(boxes))if(slot!==other)
                    assert(a.x+a.width<=b.x+.01||b.x+b.width<=a.x+.01||a.y+a.height<=b.y+.01||b.y+b.height<=a.y+.01,slot+' overlaps '+other);
            }
            assert(tabs.y+tabs.height<grid.y,'Filter row separated from list');
        }
        await p.screenshot({path:path.join(report,`${width}x${height}-equipment.png`)});
        const previewClip={x:panel.x,y:panel.y+39*panel.width/1207,width:panel.width,
            height:(before?720:430)*panel.width/1207};
        await p.screenshot({path:path.join(report,`${width}x${height}-preview.png`),clip:previewClip});
        // Every equipped slot must still select its own detail; empty accessories select their category.
        const clicked=[];
        for(const slot of slots){
            const item=await p.evaluate(slot=>__project.store.get(slot)?.id||null,slot);
            await click('Worn-'+slot);
            if(item){assert.deepEqual(await p.evaluate(()=>({id:__project.ui.state.detail?.itemId,slot:__project.ui.state.detail?.slot})),{id:item,slot});
                if(slot==='bloodstone'&&!before){await click('EquipmentBloodstoneUpgrade');assert(await p.evaluate(()=>__project.ui.bloodstoneUpgrade.active));await p.keyboard.press('Escape');await frames(p);}
                await p.keyboard.press('Escape');await frames(p);
            }else assert.equal(await p.evaluate(()=>__project.ui.category),slot.replace(/Left|Right/,''));
            assert.equal(await storage(),saved,'Reading a slot changed storage');clicked.push(slot);
        }
        for(const kind of ['weapon','outfit','bracelet','ring','necklace']){
            await click('Category-'+kind);assert.equal(await p.evaluate(()=>__project.ui.category),kind);
            const first=await p.evaluate(()=>__project.ui.grid.cells.find(c=>c.item&&c.root.active)?.root.name||null);
            if(first){await click(first);assert(await p.evaluate(()=>!!__project.ui.state.detail));await p.keyboard.press('Escape');await frames(p);}
        }
        await click('Category-weapon');
        const time=await p.evaluate(()=>__project.game.battle.time);
        for(const id of pages){
            if(await p.evaluate(id=>__project.ui.state.page!==id,id)){await click('BottomNav-'+id);await ready(id);}
            await frames(p);assert.equal(await p.evaluate(()=>__project.game.battle.time),time);
            assert(await p.evaluate(()=>__project.game.paused));
            if(['character','backpack','shop'].includes(id))await p.screenshot({path:path.join(report,`${width}x${height}-${id}.png`)});
        }
        await click('BottomNav-shop');assert.equal(await p.evaluate(()=>__project.ui.state.page),null);
        assert.equal(await storage(),saved);
        // Closing/reloading does not change the player's persistent state.
        await p.reload();await p.waitForFunction(()=>window.__demoReady&&__project.ui,null,{timeout:120000});
        assert.equal(await storage(),saved);await click('BottomNav-equipment');await ready('equipment');
        await frames(p);assert.equal(await storage(),saved);
        assert.deepEqual(issues,[]);
        console.log('PASS',before?'before':'after',width,height,'grid',geometry.gridHeight,'slots',clicked.length);
        return {width,height,geometry,boxes,panel,grid,tabs,clicked,storageUnchanged:true,reloaded:true,issues};
    }finally{await context.close();}
}

(async()=>{
    fs.mkdirSync(report,{recursive:true});
    const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
    try{for(const [w,h] of [[320,568],[390,844],[850,1280],[1207,2147]])results.push(await run(browser,w,h));}
    finally{await browser.close();}
    fs.writeFileSync(path.join(report,'results.json'),JSON.stringify(results,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
