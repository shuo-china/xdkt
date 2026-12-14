const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const origin=process.env.PROJECT_TEST_ORIGIN||'http://127.0.0.1:9400';
const output=process.env.PROJECT_TEST_SCREENSHOTS;
const draw=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function verify(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<720,isMobile:w<720,deviceScaleFactor:w===390?2:1});
 try{
  const p=await ctx.newPage(),issues=[];
  p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(m.type()==='error')issues.push(m.text());});
  const ready=()=>p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready'&&document.querySelector('#game-loading')?.hidden!==false,null,{timeout:90000});
  const tap=async name=>{
   await draw(p);
   const [x,y]=await p.evaluate(name=>{
    const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
    const node=g.canvas.getComponentsInChildren('cc.UITransform').find(t=>t.node.name===name&&t.node.activeInHierarchy)?.node;
    if(!node)throw Error('Missing '+name);
    const v=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(node.worldPosition);
    return [r.left+v.x/c.width*r.width,r.bottom-v.y/c.height*r.height];
   },name);
   if(w<720)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
   await draw(p);
  };
  const shot=async name=>{if(output&&w===390){await draw(p);await p.screenshot({path:path.join(output,name+'.png')});}};
  await p.goto(origin+'/?test=1&map=mengzhong');await ready();
  const ids=await p.evaluate(()=>{
   const e=__project.game.economy;
   return e.transaction(s=>{
    const base=e.catalog.find(i=>i.name==='天龙圣剑');
    s.experienceMilli=25066667000;s.gold=1000000;s.yuanbao=100000;
    return [[],[{stat:'attack',value:[1,3]}],[{stat:'attack',value:[1,3]},{stat:'defense',value:[0,5]}],
      [{stat:'attack',value:[1,3]},{stat:'defense',value:[0,6]},{stat:'criticalRateBps',value:300}],
      [{stat:'attack',value:[1,3]},{stat:'attack',value:[2,3]}]].map(lines=>{
     const item=e.addInstance(s,base.id);item.dropAffixesV5=lines;return item.instanceId;
    });
   });
  });
  await p.reload();await ready();
  await tap('BottomNav-equipment');await tap('Category-weapon');
  const inspect=async names=>p.evaluate(names=>{
   const {canvas}=__project.game, {skin}=__project.ui;
   return names.map(name=>{
    const n=canvas.getComponentsInChildren('cc.UITransform').find(t=>t.node.name===name&&t.node.activeInHierarchy)?.node;
    if(!n)throw Error('Missing '+name);
    const dots=n.children.filter(d=>d.name.startsWith('EquipmentAffixDot-')&&d.activeInHierarchy);
    const size=n.getComponent('cc.UITransform').width;
    return {count:dots.length,frame:dots.every(d=>d.getComponent('cc.Sprite').spriteFrame===skin.frames['gear-affix-dot']),
      inCorner:dots.every((d,i)=>Math.abs(d.position.y/size+.349)<.0001&&
      Math.abs(d.position.x/size-(.332-i*.166))<.0001)};
   });
  },names);
  const verifyDots=async(names,expected)=>assert.deepEqual(await inspect(names),expected.map(count=>({count,frame:true,inCorner:true})));
  await verifyDots(ids.map(id=>'InventoryItem-'+id),[0,1,2,3,2]);await shot('01-inventory-green-dots');
  for(let n=0;n<ids.length;n++){
   await tap('InventoryItem-'+ids[n]);
   await p.waitForFunction(id=>__project.ui.state.detail?.itemId===id,ids[n]);
   const {caption,rows,left,basic,additional,marker}=await p.evaluate(()=>{
    const detail=__project.ui.detail;
    const caption=detail.attributeContent.getChildByName('DetailSectionHeading-additional')?.getComponent('cc.Label').string??null;
    const content=detail.attributeContent;
    const heading=id=>content.getChildByName('DetailSectionHeading-'+id)?.getComponent('cc.UITransform').getBoundingBoxToWorld().xMin;
    const bounds=content.children.find(i=>i.name.startsWith('DetailRow-basic-')).getComponent('cc.UITransform').getBoundingBoxToWorld();
    return {caption,rows:detail.snapshot().sections.additional,left:bounds.xMin,basic:heading('basic'),additional:heading('additional'),marker:!!content.getChildByName('DetailAffixHeadingMarker')};
   });
   const count=n===4?2:n;
   assert.equal(caption,n?'附加属性':null);assert.equal(rows.length,count);assert.equal(marker,false);
   assert(Math.abs(basic-left)<.1);if(n)assert(Math.abs(additional-left)<.1);
   if(n===2)assert.deepEqual(rows.map(i=>i.value),['1-3','0-5']);
   await verifyDots(['DetailItem'],[count]);
   if(n===1)await shot('02-detail-one-affix');
   if(n===2)await shot('03-detail-two-affixes');
   if(n===3)assert.deepEqual(rows.map(i=>i.value),['1-3','0-6','3.0%']);
   if(n===4){
    assert.deepEqual(rows.map(i=>[i.key,i.value]),[['attack','1-3'],['attack','2-3']]);
    await shot('07-detail-same-affixes');
   }
   await tap('ModalClose');
   await p.waitForFunction(()=>!__project.ui.state.detail);
  }
  await tap('BottomNav-recycle');
  await p.waitForFunction(()=>__project.ui.recyclePanel.active);
  const record=await p.evaluate(()=>__project.ui.recyclePanel.snapshot());
  ids.forEach(id=>assert.ok(record.availableIds.includes(id)));
  await tap('RecycleTier-天龙');
  const picked=await p.evaluate(()=>__project.ui.recyclePanel.snapshot().selectedIds);
  ids.forEach(id=>assert.ok(picked.includes(id),'manual tier selection must include '+id));
  const offsets=await p.evaluate(ids=>__project.ui.recyclePanel.cells.filter(
    ({cell,check})=>ids.includes(cell.item?.id)&&check.activeInHierarchy
  ).map(({cell,check})=>{
    const from=cell.root.worldPosition, mark=check.getChildByName('RecycleItemCheck').worldPosition;
    return [mark.x-from.x,mark.y-from.y];
  }),ids);
  assert.equal(offsets.length,ids.length);
  assert.ok(offsets.flat().every(d=>Math.abs(d)<.001));
  await shot('04-manual-recycle');
  await tap('RecycleTier-天龙');
  await tap('RecycleOpenSettings');
  const newWarning=await p.evaluate(()=>__project.ui.recyclePanel.settings.getComponentsInChildren('cc.Label').find(l=>l.node.name==='AutoProtectionText').string);
  assert.equal(newWarning,'穿戴、锁定、已强化或有幸运的装备不会自动回收');
  await shot('05-auto-recycle-protection');
  await p.evaluate(()=>__project.ui.openTownFunction('strengthen'));
  await p.waitForFunction(()=>__project.ui.enhancementPanel.active);
  await tap('EnhancementItem-'+ids[2]);
  const geometry=await p.evaluate(()=>{
   const panel=__project.ui.enhancementPanel, body=panel.detailBody;
   const n=name=>body.getChildByName(name);
   const left=name=>n(name).position.x-n(name).getComponent('cc.UITransform').width/2;
   const right=name=>n(name).position.x+n(name).getComponent('cc.UITransform').width/2;
   return {heading:panel.additionalHeading.string, left:[left('EnhancementBefore-attack'),
    left('EnhancementAdditionalHeading'),left('EnhancementAffixName-0'),left('EnhancementAffixName-1')],
    right:[right('EnhancementAfter-attack'),right('EnhancementAffixRule'),right('EnhancementAffixValue-0'),right('EnhancementAffixValue-1')],
    arrow:n('EnhancementAttributeArrow-attack').position.x};
  });
  assert.equal(geometry.heading,'附加属性');
  assert.deepEqual(geometry.left,Array(4).fill(-312.5));
  assert.deepEqual(geometry.right,Array(4).fill(312.5));
  assert.equal(geometry.arrow,0);await shot('06-enhancement');
  await p.evaluate(ids=>{
   const {ui,game}=__project;
   game.economy.transaction(s=>{
    const get=id=>s.instances.find(i=>i.instanceId===id);
    get(ids[2]).locked=true;
    get(ids[3]).enhancement=1;
    s.equipped.weapon=ids[4];
   });
   ui.open('recycle');
  },ids);
  await p.waitForFunction(()=>__project.ui.recyclePanel.active);
  await tap('RecycleOpenSettings');
  await tap('AutoRecycleSwitch');
  await tap('AutoTier-天龙');
  assert.equal(await p.evaluate(()=>__project.ui.recyclePanel.snapshot().draft.keepExceptional),true);
  const expected=await p.evaluate(ids=>{
   const {ui,game}=__project,e=game.economy,s=e.snapshot;
   const selectedTiers=ui.recyclePanel.draft.tiers;
   const worn=new Set(Object.values(s.equipped));
   const selected=s.instances.filter(i=>{
    const base=e.catalog.find(b=>b.id===i.catalogId);
    return base.kind!=='bloodstone'&&selectedTiers.includes(base.tier)&&!worn.has(i.instanceId)&&!i.locked&&!i.enhancement;
   }).map(i=>i.instanceId);
   if(!ids.slice(0,2).every(id=>selected.includes(id))||ids.slice(2).some(id=>selected.includes(id)))
    throw Error('Test fixture selection does not match expected protections');
   const quote=e.recycleQuote(selected);
   return {gold:e.wallet.gold+quote.gold,yuanbao:e.wallet.yuanbao+quote.yuanbao};
  },ids);
  const saveSettings=async()=>{
   await tap('AutoRecycleSave');
   await p.waitForFunction(()=>!__project.ui.recyclePanel.settingsOpen);
   return p.evaluate(ids=>{
    const e=__project.game.economy;
    return {exists:ids.map(id=>!!e.ownedItem(id)),wallet:e.wallet,settings:e.autoRecycle};
   },ids);
  };
  const protectedGear=await saveSettings();
  assert.deepEqual(protectedGear.exists,[false,true,true,true,true]);
  assert.equal(protectedGear.settings.keepExceptional,true);
  await tap('RecycleOpenSettings');
  await tap('KeepExceptionalToggle');
  const saved=await saveSettings();
  assert.equal(saved.settings.keepExceptional,false);
  assert.deepEqual(saved.exists,[false,false,true,true,true]);
  assert.deepEqual(saved.wallet,expected);
  assert.equal(saved.settings.enabled,true);assert(saved.settings.tiers.includes('天龙'));
  assert.deepEqual(issues,[]);
  console.log('PASS in-game',w,h);
 }finally{await ctx.close();}
}
(async()=>{
 if(output)fs.mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
 try{for(const [w,h] of [[390,844],[320,568],[1280,900]])await verify(browser,w,h);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

