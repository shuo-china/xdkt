const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:7}}).outputText,f);
const {formatCurrencyAmount:fmt}=require('../assets/scripts/CurrencyFormat.ts');
const {resourceDisplay}=require('../assets/scripts/PopupTheme.ts');
assert.deepEqual([999,1000,1001,1500,9999,10000,10499,10500,24999,25000,38225,38999,999999,1000000].map(fmt),['999','1000','1001','1500','9999','1W','1W','1W','2.4W','2.5W','3.8W','3.8W','99.9W','100W']);
assert.deepEqual(resourceDisplay({kind:'cost',amount:1001,owned:1000}),{text:'1001',insufficient:true});
assert.deepEqual(resourceDisplay({kind:'cost',amount:1001,owned:1001}),{text:'1001',insufficient:false});
assert.equal(resourceDisplay({kind:'cost',amount:null,owned:1001}).text,'\u2014');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const goto=async map=>{
   await p.goto('http://127.0.0.1:9400/?test=1&map='+map);await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
   await p.evaluate(()=>{for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}});
  };
  const draw=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const shot=async name=>{if(process.argv[2]){await draw();await p.screenshot({path:path.join(process.argv[2],name+'.png')});}};
  await goto('mengzhong');
  const cost=await p.evaluate(()=>{
   const {game:g,ui}=__project,e=g.economy;
   e.transaction(s=>{s.gold=0;s.yuanbao=0;s.experienceMilli=100000000000;s.vip=8;s.stone=7;});
   const find=(n,name)=>n.activeInHierarchy&&(n.name===name?n:n.children.map(c=>find(c,name)).find(Boolean));
   const label=(name,root=g.canvas)=>find(root,name)?.getComponent('cc.Label');
   const txt=(name,root)=>label(name,root)?.string;
   const amount=l=>({text:l.string,r:l.color.r});
   const out={};
   ui.open('skills');ui.skills.toggle('cisha');
   const s=e.nextSkill('cisha');
   out.skill=[amount(label('SkillGold-cishaValue')),s.gold];ui.close();
   ui.openTownFunction('strengthen');ui.enhancementPanel.select(e.equipped.weapon);
   const q=e.enhancementQuote(e.equipped.weapon);
   out.enhance=[amount(label('EnhancementGoldValue')),q.gold];ui.close();
   ui.openTownFunction('bloodstone');out.stone=[amount(label('GoldCost')),e.nextStone.gold];ui.close();
   ui.openTownFunction('membership');out.member=[amount(label('MembershipGoldValue')),e.nextMembership.gold];ui.close();
   ui.openEquipmentShop('weapon');const item=ui.equipmentShop.items[0],price=e.shopQuote(item.id);
   out.shop=[amount(label('ShopPrice-goldValue')),price.gold];ui.showShopDetail(item);
   out.confirm=[amount(label('ShopPrice-goldValue',ui.detail.root)),price.gold];ui.close();
   const m=g.worldMap;m.open();m.select('fire-dragon');
   const d=m.destination;
   out.travel=[amount(label('TravelGoldValue')),d.cost];d.close();m.close();
   g.topHud.setValues({gold:1500,yuanbao:1000000});
   out.hud=[g.topHud.goldLabel.string,g.topHud.yuanbaoLabel.string];
   out.wallet=e.wallet;
   ui.open('skills');ui.skills.toggle('cisha');
   return out;
  });
  for(const name of ['skill','enhance','stone','member','shop','confirm','travel']){
   const [{text,r},value]=cost[name];assert.ok(value>0,name);assert.equal(text,fmt(value),name);assert.equal(r,176,name);
  }
  assert.deepEqual(cost.hud,['1500','100W']);assert.deepEqual(cost.wallet,{gold:0,yuanbao:0});
  await shot('skill-cost-only');
  const prayer=await p.evaluate(()=>{
   const {game:g,ui}=__project,e=g.economy;ui.close();
   e.transaction(s=>{s.gold=2000;s.yuanbao=25;});
   ui.openTownFunction('weapon-luck');ui.enhancementPanel.select(e.equipped.weapon);
   const outcomes=[];
   const old=e.random;
   try{
    for(const r of [.7,.7,.01]){
     e.random=()=>r;ui.luckPanel.improve();
     outcomes.push({text:ui.messages.textFor(ui.luckPanel),clover:ui.messages.clover.activeInHierarchy,old:ui.messages.icon.node.active});
    }
   }finally{e.random=old;}
   return outcomes;
  });
  assert.deepEqual(prayer,['\u6b66\u5668\u5e78\u8fd0 +1','\u7948\u798f\u65e0\u6548','\u6b66\u5668\u5e78\u8fd0 -1'].map(text=>({text,clover:true,old:false})));
  await shot('prayer-clover-toast');
  assert.deepEqual(await p.evaluate(()=>{
   const {ui}=__project;ui.messages.show(ui,'test',{icon:'hammer'});return [ui.messages.clover.active,ui.messages.icon.node.active];
  }),[false,true]);
  await goto('centipedeCave');
  const field=await p.evaluate(async ()=>{
   const {game:g}=__project,e=g.economy;
   e.transaction(s=>{s.gold=29;s.yuanbao=0;});
   await g.randomScroll.activate();
   const l=g.randomScroll.cost.label;const scroll=[l.string,l.color.r];
   g.randomScroll.close();g.deathRecovery.show();const r=g.deathRecovery.cost;
   return {scroll,revival:[r.string,r.color.r],wallet:e.wallet};
  });
  assert.deepEqual(field.scroll,['30',176]);assert.deepEqual(field.revival,['65',176]);assert.deepEqual(field.wallet,{gold:29,yuanbao:0});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({cost,prayer,field}));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
