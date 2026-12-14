const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const [width,height] of [[320,568],[390,844],[1280,900]]){
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:2,isMobile:width<700});
  try{
   await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
   await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady&&__project.ui.phase==='ready',null,{timeout:75000});
   const data=await p.evaluate(()=>{
    const {game,ui}=__project,e=game.economy;
    for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}
    e.transaction(s=>{s.gold=3000000;s.yuanbao=40000;s.vip=8;s.stone=7;s.experienceMilli=100000000000;s.instances.find(x=>x.instanceId===s.equipped.weapon).enhancement=7;});
    const f=(n,key)=>n.activeInHierarchy&&(n.name===key?n:n.children.map(c=>f(c,key)).find(Boolean));
    const get=name=>{const n=f(game.canvas,name);if(!n)throw Error('Missing '+name);return n;};
    const w=n=>n.getComponent('cc.UITransform').width;
    const row=(an,bn,at=an+'Value',bt=bn+'Value')=>{
     const [a,b,x,y]=[an+'Frame',bn+'Frame',at,bt].map(get);
     return {gap:b.position.x-w(b)/2-x.position.x-w(x)/2,
       inner:x.position.x-w(x)/2-a.position.x-w(a)/2,
       frame:w(a),scale:a.worldScale.x,
       right:y.position.x+w(y)/2};
    };
    const r={};
    ui.open('skills');ui.skills.toggle('zhuri');
    r.skill=row('SkillGold-zhuri','SkillYuanbao-zhuri');ui.close();
    ui.openTownFunction('membership');r.member=row('MembershipGold','MembershipYuanbao');ui.close();
    ui.openTownFunction('bloodstone');r.stone=row('BloodstoneGold','BloodstoneYuanbao','GoldCost','YuanbaoCost');ui.close();
    ui.openTownFunction('strengthen');ui.enhancementPanel.select(e.equipped.weapon);r.enhance=row('EnhancementGold','EnhancementYuanbao');ui.close();
    const m=game.worldMap;m.open();m.select('fire-dragon');r.travel=row('TravelGold','TravelYuanbao');m.close();
    ui.openTownFunction('weapon-luck');ui.enhancementPanel.select(e.equipped.weapon);r.luck=row('LuckGold','LuckDiamond');
    return r;
   });
   for(const [name,v] of Object.entries(data)){
    assert.ok(Math.abs(v.gap-44)<.02,name+JSON.stringify(v));
    assert.ok(Math.abs(v.inner-16)<.02,name+JSON.stringify(v));
   }
   if(width===390){
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    await p.screenshot({path:path.join(process.argv[2],'prayer-cost-spacing.png')});
   }
   console.log('PASS',width,JSON.stringify(data));
  }finally{await p.close();}
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
