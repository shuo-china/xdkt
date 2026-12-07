const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
  await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
  const draw=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await p.evaluate(()=>{for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}});
  const tap=async name=>{
   await p.waitForFunction(n=>{
    const find=x=>x.activeInHierarchy&&(x.name===n||x.children.some(find));
    return find(__project.game.canvas);
   },name,{timeout:12000});
   const xy=await p.evaluate(n=>{
    const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
    const f=x=>x.activeInHierarchy&&(x.name===n?x:x.children.map(f).find(Boolean));
    const q=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(f(g.canvas).worldPosition);
    return [r.left+q.x*r.width/c.width,r.bottom-q.y*r.height/c.height];
   },name);await p.touchscreen.tap(...xy);await draw();
  };

  const ids=await p.evaluate(()=>{
   const e=__project.game.economy;
   return e.transaction(s=>{
    s.experienceMilli=100000000000;s.gold=100000;s.yuanbao=1000;
    const add=name=>e.addInstance(s,e.catalog.find(i=>i.name===name).id);
    const w=add('天龙圣剑');w.weaponLuck=7;
    return {weapon:w.instanceId,one:add('王者项链').instanceId,two:add('天龙项链').instanceId};
   });
  });
  const uiArt=async(name,id)=>{
   await p.waitForFunction(name=>{
    const f=x=>x.activeInHierarchy&&(x.name===name?x:x.children.map(f).find(Boolean));
    return !!f(__project.game.canvas)?.getChildByName('EquipmentIcon')?.getComponent('cc.Sprite')?.spriteFrame;
   },name);
   await draw();await p.screenshot({path:path.join(process.argv[2],id+'.png')});
  };
  await tap('BottomNav-equipment');await tap('Category-necklace');await tap('InventoryItem-'+ids.two);
  const necklace=await p.evaluate(()=>__project.ui.snapshot().detailView.sections);
  assert.deepEqual(necklace.basic.map(r=>[r.key,r.value]),[['attack','3-10'],['luck','+2']]);
  await uiArt('DetailItem','luck-necklace-detail');
  await p.keyboard.press('Escape');await draw();
  await tap('Category-weapon');await tap('InventoryItem-'+ids.weapon);
  const weapon=await p.evaluate(()=>__project.ui.snapshot().detailView.sections);
  assert.deepEqual(weapon.basic.map(r=>[r.key,r.value]),[['attack','8-52'],['luck','+7']]);
  await uiArt('DetailItem','luck-weapon-detail');
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');await draw();
  await tap('NpcFunctionBubble-recycle');await tap('EnhancementItem-'+ids.weapon);
  await p.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.luck===7);
  await uiArt('LuckCurrentWeapon','luck-weapon-prayer');
  await p.goto('http://127.0.0.1:9400/?map=centipedeCave&test=1');
  await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.game.battle.map.id==='centipedeCave',null,{timeout:75000});
  const report=await p.evaluate(async ({weapon,one,two})=>{
   const {game,store}=__project,e=game.economy,b=game.battle,h=b.hero;
   await store.equip('weapon',weapon);
   const counts=[],N=20000,lo=20,hi=60,armour=10;
   for(let luck=1;luck<=9;luck++){
    const weaponLuck=Math.min(luck,7),necklace=luck<=7?null:luck===8?one:two;
    await store.equip('necklace',necklace);
    const row=e.transaction(s=>{s.instances.find(x=>x.instanceId===weapon).weaponLuck=weaponLuck;return s.equipped.necklace??null;});
    if(row!==necklace||e.equippedAttackLuck!==luck)throw Error('loadout luck mismatch');
    b.applyAttributes({...b.characterAttributes,attackRange:[lo,hi],criticalRateBps:0,monsterDamageBonusBps:0});
    b.gongshaEnabled=false;b.cishaEnabled=false;b.enabled.liehuo=b.enabled.zhuri=b.enabled.kaitian=false;
    const src=b.units.find(u=>u.kind!=='hero');
    const target={...src,id:987654,x:h.x+1,y:h.y,defenseRange:[armour,armour],hp:1000,maxHp:1000};
    let seed=(615373+luck*104729)>>>0;
    const random=b.random;
    let cap=0,minimum=Infinity,maximum=-Infinity,sum=0;
    try {
     b.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
     for(let n=0;n<N;n++){
      target.hp=1000;h.nextAttackAt=undefined;h.lastAttackAt=undefined;
      b.startAttack(h,target);
      const roll=h.castAttack;
      if(!(roll>=lo&&roll<=hi))throw Error('out of range '+roll);
      b.hit({source:h.id,sword:b.swordStrike,attack:roll,modifiers:h.castModifiers,meta:{dmg:10000}},target);
      const hit=1000-target.hp;
      if(hit!==roll-armour)throw Error('incorrect HP loss '+hit+' != '+roll+' - '+armour);
      if(roll===hi)cap++;
      minimum=Math.min(minimum,hit);maximum=Math.max(maximum,hit);sum+=hit;
      b.events.length=0;
     }
    }finally{b.random=random;}
    counts.push({luck,weaponLuck,cap,minimum,maximum,mean:sum/N});
   }
   return {N,lo,hi,armour,profile:b.attributeProfile,counts};
  },ids);
  assert.equal(report.profile,'legacy');
  const {N,lo,hi,armour}=report;
  for(const r of report.counts){
   const force=1/(10-r.luck),expected=force+(1-force)/(hi-lo+1);
   const sigma=Math.sqrt(expected*(1-expected)/N);
   assert.ok(Math.abs(r.cap/N-expected)<=5*sigma,'cap frequency wrong '+JSON.stringify(r));
   assert.equal(r.minimum,r.luck===9?hi-armour:lo-armour);
   assert.equal(r.maximum,hi-armour);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({weapon,necklace,report}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
