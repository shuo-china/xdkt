/** Run inside cua_repl with its documented CDP/viewport capabilities; no separate browser driver. */
export async function characterPanelBrowserTest({cdp,viewport,fs,report,tab,sizes=[[390,844]]}){
    const check=(condition,message)=>{if(!condition)throw Error(message);};
    const evaluate=async expression=>{
        const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},{timeoutMs:25000});
        if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
        return r.result?.value;
    };
    const settle=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
    const wait=ms=>evaluate(`new Promise(r=>setTimeout(()=>r(true),${ms}))`);
    const ready=()=>evaluate('new Promise((resolve,reject)=>{const end=Date.now()+20000;const check=()=>window.__demoReady?resolve(true):Date.now()>end?reject(Error("game load timeout")):setTimeout(check,100);check();})');
    const point=name=>evaluate(`(()=>{const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===${JSON.stringify(name)})return n;for(const c of n.children){const v=find(c);if(v)return v;}}const n=find(g.hud);if(!n)throw Error('Missing active node '+${JSON.stringify(name)});const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};})()`);
    const state=()=>evaluate('window.__project.ui.snapshot()');
    const pressKey=async key=>{await tab.pressKey(null,key);await settle();};
    const screenshot=async (name,width,height)=>{
        const zoom=Math.round((await evaluate('devicePixelRatio'))*1000000)/1000000;
        const image=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:width*zoom,height:height*zoom,scale:1/zoom}});
        await fs.writeFile(report+'/'+name+'.png',Buffer.from(image.data,'base64'));
    };
    const startStorage=await evaluate('localStorage.getItem("project.equipment")');
    let rows=[];try{rows=JSON.parse(await fs.readFile(report+'/browser-validation.json','utf8'));}catch{}
    try{
        for(const [width,height] of sizes){
            await viewport.set({width:width*2,height:height*2});
            await cdp.send('Page.reload',{});await ready();await settle();
            const dimensions=await evaluate('({width:innerWidth,height:innerHeight})');
            check(dimensions.width===width&&dimensions.height===height,'Unexpected CSS viewport '+JSON.stringify(dimensions));
            // IAB does not expose Input.dispatchTouchEvent. These are real mouse/cancel tests at narrow CSS sizes.
            const touch=false;
            await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false,maxTouchPoints:1});
            const click=async name=>{
                const p=await point(name);
                if(touch){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
                else for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1});
                await settle();
            };
            // Cold character load, cancelled load, then real error and retry through the UI.
            await evaluate('window.__project.ui.testLoadDelay=350');
            await click('BottomNav-character');check((await state()).phase==='loading','Character should show loading');
            await click('BottomNav-character');await wait(400);
            check((await state()).page===null,'Cancelled load reopened the page');
            // A cancelled successful load may cache the skin. Error/retry uses a fresh page.
            await cdp.send('Page.reload',{});await ready();await settle();
            await evaluate('window.__project.ui.testLoadFailure=true');await click('BottomNav-character');
            check((await state()).phase==='error','Missing retry state');
            await evaluate('window.__project.ui.testLoadFailure=false');await click('PopupRetry');
            await evaluate('new Promise((r,j)=>{const end=Date.now()+10000;const f=()=>window.__project.ui.phase==="ready"?r(true):Date.now()>end?j(Error("popup timeout")):setTimeout(f,30);f();})');await settle();
            const snapshot=await state();check(snapshot.page==='character'&&snapshot.depth===1,'Character page unavailable');
            const content=await evaluate(`(()=>{const s=window.__project,g=s.game,u=s.ui,c=u.character,result=[];function walk(n){if(!n.activeInHierarchy)return;const l=n.getComponent('cc.Label');if(l)result.push({name:n.name,text:l.string,size:l.actualFontSize||l.fontSize});n.children.forEach(walk);}walk(c.root);if(c.staticText)result.push(...c.staticText);return{labels:result,paused:g.paused,time:g.battle.time,hp:g.battle.hero.maxHp,preview:c.preview.skeleton.skeletonData===g.skeletons.hero,appearance:{weapon:g.weaponId,outfit:g.outfitId},navOverride:g.bottomNavigation.overrideArt.active||g.bottomNavigation.referenceSkin.active,bounds:[c.healthLabel.node||c.healthLabel,c.healthValue.node,...c.rows.flatMap(r=>[r.label.node||r.label,r.value.node])].map(n=>({name:n.name,box:n.getComponent('cc.UITransform').getBoundingBoxToWorld(),font:n.getComponent('cc.Label')?.actualFontSize||n.getComponent('cc.Label')?.fontSize||36})),frame:u.main.root.getComponent('cc.UITransform').getBoundingBoxToWorld()};})()`);
            check(content.paused&&content.preview&&content.navOverride,'Pause/avatar/close state');
            check(!content.labels.some(l=>/勇者|更换装备|属性来源|基础 \+ 装备|设计示例/.test(l.text)),'Removed mock content still present');
            check(content.labels.find(l=>l.name==='CharacterValue-maxHp').text===String(content.hp),'Maximum HP mismatch');
            check(!content.labels.find(l=>l.name==='CharacterValue-maxHp').text.includes('/'),'HP must be maximum only');
            check(content.labels.find(l=>l.name==='CharacterAttributesTitle').text==='基础属性','Attribute title');
            check(content.labels.every(l=>l.size>=22),'Unreadably shrunken character label');
            for(const {box,name} of content.bounds){check(box.x>=content.frame.x&&box.x+box.width<=content.frame.x+content.frame.width+.1,name+' horizontal overflow');check(box.y>=content.frame.y&&box.y+box.height<=content.frame.y+content.frame.height,name+' vertical overflow');}
            await wait(160);check(await evaluate('window.__project.game.battle.time')===content.time,'Battle advanced inside popup');
            const maxHealthOnly=await evaluate('(()=>{const g=window.__project.game,hp=g.battle.hero.hp;g.battle.hero.hp=1;window.__project.ui.refresh();const value=window.__project.ui.snapshot().character.maxHp;g.battle.hero.hp=hp;return value;})()');check(maxHealthOnly===String(content.hp),'Health label tracks current HP');
            await screenshot(`iab-${width}x${height}-character`,width,height);
            // Real navigation and normal equipment detail action, then reflected appearance/range.
            await click('BottomNav-equipment');check((await state()).page==='equipment','Equipment regression');
            const candidate=await evaluate('window.__project.store.items.find(i=>i.kind==="weapon"&&i.id!==window.__project.store.get("weapon").id).id');
            await click('InventoryItem-'+candidate);check((await state()).depth===2,'Equipment detail regression');
            await click('EquipAction-weapon');await click('BottomNav-character');
            const changed=await evaluate('({shown:window.__project.ui.snapshot().character.attack,range:window.__project.game.battle.attackRange,preview:window.__project.ui.character.preview.skeleton.skeletonData===window.__project.game.skeletons.hero})');
            check(changed.shown===(changed.range[0]===changed.range[1]?String(changed.range[0]):changed.range.join('–'))&&changed.preview,'Equipment values did not sync');
            for(const page of ['skills','shop','equipment','character']){await click('BottomNav-'+page);check((await state()).page===page,'Navigation failed '+page);}
            await pressKey('Escape');check((await state()).page===null&&!await evaluate('window.__project.game.paused'),'Escape did not resume');
            // Drag out and back: must not open the character panel or move the hero.
            const p=await point('BottomNav-character');
            await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
            for(const y of [p.y-40,p.y])await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y,button:'left',buttons:1});
            await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});await settle();
            check((await state()).page===null&&!await evaluate('window.__project.game.pointer'),'Cancelled drag opened/moved');
            await click('BottomNav-character');await screenshot(`iab-${width}x${height}-weapon-updated`,width,height);
            await click('BottomNav-character');check((await state()).page===null,'First navbar button did not close');
            // Shade dismissal and independent pause owners.
            await click('BottomNav-character');
            const shadePoint=await evaluate('({x:document.querySelector("canvas").getBoundingClientRect().x+1,y:innerHeight/2})');for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:shadePoint.x,y:shadePoint.y,button:'left',clickCount:1});await settle();
            check((await state()).page===null,'Outside shade did not dismiss');
            await evaluate('window.__project.pause.set("character-test",true)');await click('BottomNav-character');await click('BottomNav-character');
            check(await evaluate('window.__project.game.paused'),'Closing removed another pause owner');await evaluate('window.__project.pause.set("character-test",false)');
            rows=rows.filter(r=>r.width!==width||r.height!==height);
            rows.push({width,height,touch,checkedAt:new Date().toISOString(),coldCancel:true,errorRetry:true,snapshot,content,changed,closedAndResumed:true,escape:true,dragCancelled:true,shade:true,pauseOwnership:true});
            await fs.writeFile(report+'/browser-validation.json',JSON.stringify(rows,null,2));
        }
        return rows;
    }finally{
        // This is the user's IAB profile: restore the exact equipment save after test wear.
        await evaluate(startStorage===null?'localStorage.removeItem("project.equipment")':`localStorage.setItem("project.equipment",${JSON.stringify(startStorage)})`);
        await cdp.send('Page.reload',{});await ready();await settle();
    }
}
