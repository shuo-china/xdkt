const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),REV='npc-modal-reference-card-20261115';
const OUT=process.env.NPC_CARD_REPORT||path.join(ROOT,'reports',REV),base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
fs.mkdirSync(OUT,{recursive:true});
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const ready=p=>p.waitForFunction(()=>window.__demoReady&&window.__project?.game.economyReady&&window.__project?.game.npcDialogue,null,{timeout:120000});
const saved=p=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function geometry(p){return p.evaluate(()=>{
 const g=__project.game,c=document.getElementById('GameCanvas'),r=c.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
 const bounds=n=>{const t=n.getComponent('cc.UITransform'),b=t.getBoundingBoxToWorld(),a=cam.worldToScreen({x:b.x,y:b.y,z:0}),z=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});return{x:r.x+a.x/c.width*r.width,y:r.y+(1-z.y/c.height)*r.height,w:(z.x-a.x)/c.width*r.width,h:(z.y-a.y)/c.height*r.height};};
 const cards=[],closes=[],titles=[],panels=[],corners=[];
 const walk=n=>{if(!n.activeInHierarchy)return;
  if(n.name==='ReferenceCardPixels'){const s=n.getComponent('cc.Sprite'),f=s.spriteFrame;cards.push({bounds:bounds(n),rect:[f.rect.x,f.rect.y,f.rect.width,f.rect.height],texture:[f.texture.width,f.texture.height],insets:[f.insetLeft,f.insetRight,f.insetTop,f.insetBottom],scale:[n.scale.x,n.scale.y],type:s.type});}
  if(n.name==='ModalClose')closes.push(bounds(n));
  if(['MatchingBottomLeft','MatchingBottomRight'].includes(n.name)){const f=n.getComponent('cc.Sprite').spriteFrame;corners.push({name:n.name,rect:[f.rect.x,f.rect.y,f.rect.width,f.rect.height],scale:[n.scale.x,n.scale.y]});}
  if(n.name==='ModalTitle'){const l=n.getComponent('cc.Label');titles.push({text:l.string,bounds:bounds(n),fontSize:l.fontSize,color:l.color.toHEX(),outline:l.enableOutline});}
  if(['MainPopup','EquipmentDetailPopup','BloodstoneUpgradePanel','MembershipUpgradePanel','EquipmentEnhancementPanel','EquipmentRecyclePanel'].includes(n.name))panels.push(n.name);
  for(const x of n.children)walk(x);
 };walk(g.hud);return{cards,closes,titles,panels,corners,paused:g.paused,depth:__project.ui.snapshot().depth};
});}
async function point(p,name){return p.evaluate(name=>{
 const g=__project.game,find=n=>{if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}return null;},n=find(g.canvas);
 if(!n)throw Error('Missing active node '+name);
 const c=document.getElementById('GameCanvas'),r=c.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,s=cam.worldToScreen(n.worldPosition);
 return{x:r.x+s.x/c.width*r.width,y:r.y+(1-s.y/c.height)*r.height};
},name);}
async function click(p,name,touch){const a=await point(p,name),v=p.viewportSize();assert(a.x>=0&&a.x<=v.width&&a.y>=0&&a.y<=v.height,JSON.stringify({name,a,v}));if(touch)await p.touchscreen.tap(a.x,a.y);else await p.mouse.click(a.x,a.y);await frame(p);}
async function openNpc(p,id,touch){
 await p.evaluate(id=>{const g=__project.game,t=g.npcDialogue.targets.find(t=>t.npc.id===id);g.battle.hero.x=t.avatar.position.x/(1280/26);g.battle.hero.y=t.avatar.position.y/(1280/26);g.updateWorld(10);},id);await frame(p);
 await click(p,'NpcFunctionBubble-'+id,touch);
 await p.waitForFunction(()=>__project.ui.phase==='ready'&&!__project.ui.enhancementLoading&&!__project.ui.recycleLoading);
 await p.waitForFunction(()=>__project.game.paused);await frame(p);
}
function check(s,width,height,expectedCard=true){
 assert(s.paused);assert.equal(s.closes.length,1,'one visible close');
 const c=s.closes[0];if(expectedCard)assert(Math.abs(c.w-52)<.1&&Math.abs(c.h-52)<.1,'52 CSSpx shared close');else assert(c.w>=44.49&&c.h>=44.49,'existing membership close');assert(c.y>=0&&c.y+c.h<=height+.1);
 assert.equal(s.cards.length,expectedCard?1:0,'one shared card or existing membership art');
 assert.equal(s.corners.length,0,'single continuous edited card; no corner patch seams');
 const cornerRects={MatchingBottomLeft:[28,1263,265,220],MatchingBottomRight:[754,1263,265,220]};
 for(const corner of s.corners){assert.deepEqual(corner.rect,cornerRects[corner.name]);assert(corner.scale[0]>0);assert.equal(corner.scale[0],corner.scale[1]);}
 for(const card of s.cards){assert.deepEqual(card.rect,[28,14,991,1469]);assert.deepEqual(card.texture,[1047,1503]);assert.deepEqual(card.insets,[270,270,220,220]);assert.equal(card.scale[0],card.scale[1]);assert.equal(card.type,1);
  const b=card.bounds;assert(b.x>=-.1&&b.x+b.w<=width+.1&&b.y>=0&&b.y+b.h<c.y);
 }
 for(const t of s.titles){assert(t.text);assert.equal(t.color,'643011');assert.equal(t.outline,false);}
}
async function run(browser,width,height,dpr){
 const touch=width<720,ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:touch,isMobile:touch}),p=await ctx.newPage(),errors=[],warnings=[],rows=[];
 p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 try{
  await p.goto(base+'?map=mengzhong');await ready(p);await p.evaluate(()=>localStorage.setItem('npc-card-sentinel','preserve'));const initial=await saved(p);
  for(const [i,id]of ['north','west','east','south','tailor','jeweller','weapons'].entries()){
   await openNpc(p,id,touch);const g=await geometry(p);check(g,width,height,id!=='east');
   await p.screenshot({path:path.join(OUT,`${width}x${height}-${id}.png`)});
   if(i%3===0)await click(p,'ModalClose',touch);
   else if(i%3===1)await p.keyboard.press('Escape');
   else {const a=await p.evaluate(()=>{const r=document.getElementById('GameCanvas').getBoundingClientRect();return{x:r.x+3,y:r.y+3};});if(touch)await p.touchscreen.tap(a.x,a.y);else await p.mouse.click(a.x,a.y);}
   if(id==='east'){
    await frame(p);const parent=await geometry(p);assert(parent.paused&&parent.panels.includes('MainPopup'),'existing membership returns to shop');check(parent,width,height);await p.screenshot({path:path.join(OUT,`${width}x${height}-membership-return-shop.png`)});await click(p,'ModalClose',touch);
   }
   await p.waitForFunction(()=>!__project.game.paused);assert.equal(await saved(p),initial);rows.push({id,...g});
  }
  await openNpc(p,'north',touch);await p.setViewportSize({width:width===320?390:320,height:height===568?844:568});await p.waitForTimeout(450);await frame(p);
  check(await geometry(p),p.viewportSize().width,p.viewportSize().height);await p.screenshot({path:path.join(OUT,`resize-from-${width}x${height}.png`)});await p.setViewportSize({width,height});await p.waitForTimeout(450);await frame(p);check(await geometry(p),width,height);await click(p,'ModalClose',touch);await p.waitForFunction(()=>!__project.game.paused);
  // Reopening and reload must retain the complete original storage state.
  await openNpc(p,'west',touch);check(await geometry(p),width,height);await click(p,'ModalClose',touch);await p.waitForFunction(()=>!__project.game.paused);
  assert.equal(await saved(p),initial);await p.reload();await ready(p);assert.equal(await saved(p),initial);
  assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
  const result={width,height,dpr,touch,rows,allStoragePreserved:true,errors,warnings};fs.writeFileSync(path.join(OUT,`browser-${width}x${height}.json`),JSON.stringify(result,null,2));console.log('PASS shared card',width,height,'DPR',dpr,'seven real NPC bubble clicks');return result;
 }catch(e){await p.screenshot({path:path.join(OUT,`failure-${width}x${height}.png`)}).catch(()=>{});fs.writeFileSync(path.join(OUT,'failure.json'),JSON.stringify({width,height,message:e.stack,geometry:await geometry(p).catch(()=>null),errors,warnings},null,2));throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{const results=[];for(const s of JSON.parse(process.env.NPC_CARD_SIZES||'[[390,844,2],[320,568,3],[390,1000,1],[1280,900,1]]'))results.push(await run(browser,...s));fs.writeFileSync(path.join(OUT,'browser.json'),JSON.stringify({status:'pass',base,results},null,2));}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
