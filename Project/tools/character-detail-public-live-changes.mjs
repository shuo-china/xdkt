/** Isolated valid save fixture, then real in-game equipment actions; restore every key. */
export async function characterPublicLiveChanges({cdp,viewport,tab,fs,report}){
 const check=(v,m)=>{if(!v)throw Error(m);};
 const run=async expression=>{const r=await cdp.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},{timeoutMs:30000});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 const frame=()=>run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
 const wait=condition=>run('new Promise((r,j)=>{let end=Date.now()+25000;function f(){if('+condition+')r(true);else if(Date.now()>end)j(Error("Condition timeout"));else setTimeout(f,30)}f()})');
 const point=name=>run(`(()=>{const g=__project.game;function find(n){if(!n.activeInHierarchy)return;if(n.name===${JSON.stringify(name)})return n;for(const c of n.children){let v=find(c);if(v)return v;}}let n=find(g.hud);if(!n)throw Error('Missing '+${JSON.stringify(name)});let cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h}})()`);
 const click=async name=>{const p=await point(name);for(const type of ['mousePressed','mouseReleased'])await cdp.send('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',clickCount:1});await frame();};
 const original=await run('({...localStorage})');let proof;
 try{
  await viewport.set({width:780,height:1688});await tab.reload();await wait('window.__demoReady&&window.__project');
  const fixture=await run(`(()=>{let g=__project.game,key=g.economy.key,s=g.economy.snapshot;
   let items=['weapon-tianlong-sword-411-shortchain-r4-a2-20261028','outfit-tianlong-holy-robe-male-8x-20261030'].map((id,i)=>{let instance={instanceId:'eq-'+s.nextId++,catalogId:id,enhancement:i===0?1000:0,locked:false,protected:false,invested:{gold:0,yuanbao:0},credit:{gold:0,yuanbao:0}};s.instances.push(instance);return instance.instanceId});
   s.experienceMilli=1000000000;s.revision++;localStorage.setItem(key,JSON.stringify(s));return{key,weapon:items[0],outfit:items[1],validFixture:true,source:'existing production catalog; no runtime rules changed'};})()`);
  await tab.reload();await wait('window.__demoReady&&window.__project');await click('BottomNav-character');await wait('__project.game.popups.phase==="ready"');await frame();
  const initial=await run('(()=>{let g=__project.game,c=g.popups.character;return{stats:c.snapshot(),level:g.battle.progression.level,xp:g.battle.progression.experience,required:g.battle.progression.requiredExperience,progress:g.battle.progression.progress,weapon:g.weaponId,outfit:g.outfitId}})()');
  check(initial.stats.identity==='战士 · Lv.'+initial.level&&initial.level>1,'Actual saved level not reflected');
  check(initial.stats.experience==='经验 '+initial.xp+' / '+initial.required&&initial.stats.progress===initial.progress&&initial.progress>0,'Actual experience text/fill not reflected');
  await click('BottomNav-equipment');await click('InventoryItem-'+fixture.weapon);await click('EquipAction-weapon');
  await wait('__project.game.weaponId==="tianlong-sword-411-shortchain-r4-a2-20261028"');await click('BottomNav-character');await frame();
  const weapon=await run('(()=>{let g=__project.game,c=g.popups.character;return{shown:c.snapshot().attack,actual:g.battle.characterAttributes.attackRange.join("–"),weapon:g.weaponId,preview:c.preview.weapon,rows:c.rows.map(r=>({key:r.key,y:r.value.node.position.y,font:r.value.fontSize,width:r.value.node.getComponent("cc.UITransform").width}))}})()');
  check(weapon.shown===weapon.actual&&weapon.shown!==initial.stats.attack&&weapon.weapon===weapon.preview,'Real equipment action did not update avatar and actual attack');
  await click('BottomNav-equipment');await click('Category-outfit');await click('InventoryItem-'+fixture.outfit);await click('EquipAction-outfit');
  await wait('__project.game.outfitId==="tianlong-holy-robe-male-20261028"');await click('BottomNav-character');await frame();
  const outfit=await run('(()=>{let g=__project.game,c=g.popups.character;return{stats:c.snapshot(),outfit:g.outfitId,preview:c.preview.outfit,native:c.preview.skeleton.skeletonData===g.skeletons.hero,levelLabel:c.identity.string,back:!!c.preview.back,scale:c.preview.root.scale.x,actual:g.battle.characterAttributes.attackRange.join("–")}})()');
  check(outfit.levelLabel==='Lv.'+initial.level,'Actual LV-only label is wrong');
  check(outfit.outfit===outfit.preview&&outfit.native&&outfit.back,'Real clothing action did not update native outfit/back accessory');
  check(outfit.stats.attack===outfit.actual,'Large actual attack value was replaced with a mock');
  await fs.writeFile(report+'/actual-equipment-and-experience-390.png',await tab.screenshot({fullPage:false}));
  await viewport.set({width:640,height:1136});await tab.reload();await wait('window.__demoReady&&window.__project');await click('BottomNav-character');await wait('__project.game.popups.phase==="ready"');await frame();
  const reloaded=await run('(()=>{let g=__project.game,c=g.popups.character,r=document.querySelector("canvas").getBoundingClientRect(),ratio=r.width/g.hud.getComponent("cc.UITransform").width;return{stats:c.snapshot(),outfit:g.outfitId,weapon:g.weaponId,fonts:c.root.getComponentsInChildren("cc.Label").filter(l=>l.node.activeInHierarchy).map(l=>({name:l.node.name,css:Math.min(l.actualFontSize||l.fontSize,l.fontSize)*Math.abs(l.node.worldScale.x)*ratio}))}})()');
  check(reloaded.weapon==='tianlong-sword-411-shortchain-r4-a2-20261028'&&reloaded.outfit===outfit.preview,'Equipment did not survive save/reload');
  check(reloaded.stats.attack===outfit.stats.attack&&reloaded.stats.identity===outfit.stats.identity,'Actual stats did not survive save/reload');
  check(Math.min(...reloaded.fonts.map(l=>l.css))>=13.9,'Long actual values shrink below 14 CSS px');
  await fs.writeFile(report+'/actual-equipment-and-experience-320.png',await tab.screenshot({fullPage:false}));
  // Pause ownership is exercised with a separate pre-existing pause owner.
  await run('__project.pause.set("character-qa-extra",true)');await click('BottomNav-character');check(await run('__project.game.paused'),'Closing released another pause owner');
  await run('__project.pause.set("character-qa-extra",false)');check(!await run('__project.game.paused'),'Final owner did not restore pause state');
  proof={fixture,initial,weapon,outfit,reloaded,nestedPause:true,storageRestored:false};
 }finally{
  await run('localStorage.clear();'+Object.entries(original).map(([k,v])=>'localStorage.setItem('+JSON.stringify(k)+','+JSON.stringify(v)+');').join(''));
  check(JSON.stringify(Object.entries(await run('({...localStorage})')).sort())===JSON.stringify(Object.entries(original).sort()),'Full isolated fixture storage restore failed');
  await tab.reload();await wait('window.__demoReady&&window.__project');
 }
 proof.storageRestored=true;await fs.writeFile(report+'/live-changes-validation.json',JSON.stringify(proof,null,2));
 return{level:proof.initial.level,experience:proof.initial.stats.experience,attackBefore:proof.initial.stats.attack,attackAfter:proof.weapon.shown,nativeOutfitAndBack:proof.outfit.native&&proof.outfit.back,minCssFont:Math.min(...proof.reloaded.fonts.map(l=>l.css)),storageRestored:true};
}
