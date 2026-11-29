/** CUA CDP integration tests against the actual compiled Cocos game. */
export async function characterPublicBrowserTest({cdp,viewport,tab,fs,report,sizes}){
 const check=(v,m)=>{if(!v)throw Error(m);};
 const run=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},{timeoutMs:30000});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 const frames=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
 const ready=()=>run('new Promise((r,j)=>{let end=Date.now()+25000;function f(){if(window.__project?.game?.battle&&window.__demoReady)r(true);else if(Date.now()>end)j(Error("Game timeout"));else setTimeout(f,50)}f()})');
 const loaded=()=>run('new Promise((r,j)=>{let end=Date.now()+25000;function f(){if(window.__project?.game?.popups?.phase==="ready")r(true);else if(Date.now()>end)j(Error("Popup timeout"));else setTimeout(f,30)}f()})');
 const point=name=>run(`(()=>{const g=__project.game;function find(n){if(!n.activeInHierarchy)return;if(n.name===${JSON.stringify(name)})return n;for(const c of n.children){let v=find(c);if(v)return v;}}const n=find(g.hud);if(!n)throw Error('Missing active node '+${JSON.stringify(name)});const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};})()`);
 const click=async name=>{let p=await point(name);for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1});await frames();};
 const nav=()=>run('(()=>{let n=__project.game.bottomNavigation;return [n.root,...n.buttons].map(n=>{let t=n.getComponent("cc.UITransform");return{name:n.name,p:[n.worldPosition.x,n.worldPosition.y],s:[n.worldScale.x,n.worldScale.y],size:[t.width,t.height]}})})()');
 const shot=async name=>{await fs.writeFile(report+'/'+name+'.png',await tab.screenshot({fullPage:false}));};
 let results=[];
 try{results=JSON.parse(await fs.readFile(report+'/browser-validation.json','utf8'));}catch{}
 await ready();
 const originalStorage=await run('({...localStorage})');
 await fs.writeFile(report+'/stable-storage-before.json',JSON.stringify(originalStorage,null,2));
 try{
  for(const [width,height] of sizes){
   await viewport.set({width:width*2,height:height*2});await tab.reload();await ready();await frames();
   check(await run('innerWidth')===width&&await run('innerHeight')===height,'Actual CSS viewport mismatch');
   const beforeNav=await nav(),beforeStore=await run('({...localStorage})');
   await click('BottomNav-character');await loaded();await frames();
   check(JSON.stringify(beforeNav)===JSON.stringify(await nav()),'Character page moved the fixed bottom navigation');
   const info=await run(`(()=>{let g=__project.game,u=g.popups,c=u.character,a=g.battle.characterAttributes,r=document.querySelector('canvas').getBoundingClientRect(),css=r.width/g.hud.getComponent('cc.UITransform').width;
    const box=n=>{let t=n.getComponent('cc.UITransform'),a=t.anchorPoint,s=n.worldScale,p=n.worldPosition;return{x:p.x-t.width*a.x*s.x,y:p.y-t.height*a.y*s.y,width:t.width*s.x,height:t.height*s.y}};
    const values=c.snapshot(),expected={maxHp:String(a.maxHp),hpRegen:Number((a.hpRegenMilli/1000).toFixed(3))+'点/秒',attack:a.attackRange.join('–'),defense:a.defenseRange.join('–'),critical:(a.criticalRateBps/100).toFixed(1)+'%',criticalDamage:(a.criticalDamageBps/100).toFixed(1)+'%',dropRate:'+'+Number((a.dropRateBonusBps/100).toFixed(2))+'%'};
    const cycle=g.battle.hero.skill.delayTime+g.battle.hero.skill.reloadTime;expected.attackSpeed=(g.battle.attributeProfile==='classic'?1000/a.attackIntervalMs:cycle>0?1000*a.attackSpeedBps/10000/cycle:0).toFixed(1)+'次/秒';
    return{revision:c.layoutRevision,geometry:{revision:c.geometryRevision,height:c.panelHeight,desired:c.desiredPanelHeight,capped:c.contentCapped},hudY:g.hud.worldPosition.y,hudWidth:g.hud.getComponent('cc.UITransform').width,hudHeight:g.hud.getComponent('cc.UITransform').height,navHeight:g.bottomNavigation.height,close:box(c.modal.close),closeCss:box(c.modal.close).width*css,values,expected,profile:g.battle.attributeProfile,paused:g.paused,time:g.battle.time,nativeAvatar:c.preview.skeleton.skeletonData===g.skeletons.hero,weapon:g.weaponId,outfit:g.outfitId,previewWeapon:c.preview.weapon,previewOutfit:c.preview.outfit,mainHidden:!u.main.root.active,frame:box(c.root),viewport:box(c.viewport),scroll:c.scroll.getMaxScrollOffset().y,
     labels:c.root.getComponentsInChildren('cc.Label').filter(l=>l.node.activeInHierarchy).map(l=>({name:l.node.name,text:l.string,font:l.fontSize,actualFont:l.actualFontSize,cssFont:Math.min(l.actualFontSize||l.fontSize,l.fontSize)*Math.abs(l.node.worldScale.x)*css,box:box(l.node)}))};})()`);
   check(info.revision==='character-detail-public-modal-20261113','Stale character design');
   check(info.geometry.revision==='character-detail-public-narrow-auto-20261113','Stale width/height geometry');
   check(Math.abs(info.frame.width/info.hudWidth-.76)<.001,'Public popup does not use the adjusted 76% width');
   check(info.geometry.height<=info.geometry.desired+.1,'Popup exceeds content height');
   if(!info.geometry.capped)check(Math.abs(info.geometry.height-info.geometry.desired)<.1&&info.scroll<.1,'Height does not follow actual content');
   check(info.closeCss>=43.9&&info.close.y>=info.hudY-info.hudHeight/2+info.navHeight-.1,'Public close overlaps navigation or is too small');
   check(info.frame.y+info.frame.height<=info.hudY+info.hudHeight/2+.1,'Public popup exceeds screen top');
   check(info.paused&&info.nativeAvatar&&info.mainHidden,'Pause/native avatar/obsolete frame isolation');
   check(info.labels.some(l=>l.name==='CharacterIdentity'&&/^Lv\.\d+$/.test(l.text)),'Only actual LV should remain');
   check(!info.labels.some(l=>/人物|战士/.test(l.text)),'Removed title/class is still visible');
   check(await run('__project.game.popups.character.modal.root.activeInHierarchy&&!__project.game.popups.character.modal.heading.node.active'),'Public modal/hidden title contract');
   check(info.weapon===info.previewWeapon&&info.outfit===info.previewOutfit,'Preview does not use the real current appearance');
   for(const [key,value] of Object.entries(info.expected))check(info.values[key]===value,'Actual battle attribute differs: '+key);
   for(const label of info.labels){
    check(!/示例|设计稿|勇者|更换装备|属性来源/.test(label.text),'Sample/design text leaked into runtime');
    check(label.cssFont>=13.9,'Text below 14 CSS px: '+label.name+' '+label.cssFont);
    check(label.box.x>=info.frame.x-.1&&label.box.x+label.box.width<=info.frame.x+info.frame.width+.1,'Horizontal text overflow: '+label.name);
   }
   check(info.labels.filter(l=>l.name.startsWith('CharacterValue-')).length===8,'Eight actual attribute values required');
   await run('new Promise(r=>setTimeout(()=>r(true),120))');check(await run('__project.game.battle.time')===info.time,'Battle advanced while the character page is open');
   const hp=await run('(()=>{let g=__project.game,c=g.popups.character,hp=g.battle.hero.hp;g.battle.hero.hp=1;c.refresh();let shown=c.healthValue.string;g.battle.hero.hp=hp;c.refresh();return shown})()');
   check(hp===info.values.maxHp,'Displayed HP is remaining health rather than actual maximum');
   await shot('after-'+width+'x'+height);
   // Native mouse wheel path, including content reaching its final value at short heights.
   const vp=await point('CharacterViewport');await cdp.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:vp.x,y:vp.y,deltaX:0,deltaY:1600});await frames();
   const scrolled=await run('(()=>{let c=__project.game.popups.character;return{offset:c.scroll.getScrollOffset().y,max:c.scroll.getMaxScrollOffset().y}})()');
   if(scrolled.max>1)check(scrolled.offset>0,'Native wheel cannot scroll a short character page');
   await shot('scrolled-'+width+'x'+height);
   check(JSON.stringify(beforeNav)===JSON.stringify(await nav()),'Scrolling moved the shared navigation');
   await click('BottomNav-character');check(await run('__project.ui.snapshot().page')===null,'Character close navigation failed');
   check(!await run('__project.game.paused'),'Closing character did not restore game pause state');
   await click('BottomNav-character');await loaded();await frames();check(await run('__project.game.popups.character.scroll.getScrollOffset().y')<.1,'Reopening did not reset scroll to top');
   await click('ModalClose');check(await run('__project.ui.snapshot().page')===null&&!await run('__project.game.paused'),'Public close did not return/resume');
   await click('BottomNav-character');await loaded();await frames();
   const pages=[];
   for(const page of ['equipment','skills','backpack','shop','character']){
    await click('BottomNav-'+page);await loaded();await frames();
    check(await run('__project.ui.snapshot().page')===page,'Bottom page switch failed: '+page);
    check(await run('__project.game.popups.main.root.active')===(page!=='character'),'Shared shell visibility regression: '+page);
    check(JSON.stringify(beforeNav)===JSON.stringify(await nav()),'Switching page moved the shared navigation');pages.push(page);
   }
   const afterStore=await run('({...localStorage})');check(JSON.stringify(Object.entries(beforeStore).sort())===JSON.stringify(Object.entries(afterStore).sort()),'Opening/reading/switching changed saved data');
   await tab.reload();await ready();await frames();await click('BottomNav-character');await loaded();await frames();
   check(JSON.stringify(Object.entries(afterStore).sort())===JSON.stringify(Object.entries(await run('({...localStorage})')).sort()),'Reload changed saved data');
   const row={width,height,info,scrolled,pages,navFixed:true,storageUnchanged:true,refresh:true};results.push(row);
   await fs.writeFile(report+'/browser-validation.json',JSON.stringify(results,null,2));
  }
 }finally{
  await run('localStorage.clear();'+Object.entries(originalStorage).map(([k,v])=>'localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+');').join(''));
  check(JSON.stringify(Object.entries(await run('({...localStorage})')).sort())===JSON.stringify(Object.entries(originalStorage).sort()),'Could not restore full independent test storage');
 }
 return results.map(r=>({width:r.width,height:r.height,minCssFont:Math.min(...r.info.labels.map(l=>l.cssFont)),scrollMax:r.info.scroll,liveStats:r.info.values}));
}
