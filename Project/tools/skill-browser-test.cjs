const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const reports=process.env.MOBILE_QA_OUTPUT||path.resolve(__dirname,'../reports');
fs.mkdirSync(reports,{recursive:true});
(async()=>{const results=[];
for(const channel of ['chrome','msedge']){
 const browser=await chromium.launch({channel,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:720,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(new URL('?test=1&map=monsterShowcase',process.env.QA_URL||'http://127.0.0.1:9400/').href);await page.waitForFunction(()=>window.__demoReady);
  await page.evaluate(()=>__project.game.economy.transaction(save=>{
   for(const id of Object.keys(save.skills))save.skills[id]=4;
  }));
  let checks=0;
  for(const ability of ['gongsha','cisha','liehuo','kaitian','zhuri'])for(const direction of [1,-1]){
   await page.evaluate(({ability,direction})=>{
    const g=window.__project.game;g.paused=true;g.restart();g.setWeapon(g.weapons.find(w=>w.name.includes('井中月')).id);
    const b=g.battle;b.hero.hp=b.hero.maxHp=100000;b.hero.x=b.hero.y=0;b.hero.target=1;b.attackRange=[40,40];
    for(const u of b.units.slice(1)){u.hp=u.id===1?100000:0;u.maxHp=100000;u.speed=0;u.alert=0;u.target=-1;u.x=direction;u.y=0;g.actors.get(u.id).root.active=u.id===1;}
    b.enabled={kaitian:ability==='kaitian',zhuri:ability==='zhuri',liehuo:ability==='liehuo'};b.gongshaEnabled=ability==='gongsha';b.cishaEnabled=ability==='cisha';
    for(const actor of g.actors.values())actor.skeleton.paused=false;
    g.paused=false;
   },{ability,direction});
   await page.waitForFunction(()=>window.__project.game.battle.time>=200);
   const state=await page.evaluate(()=>{
    const g=window.__project.game;g.paused=true;for(const v of g.actors.values())v.skeleton.paused=true;
    const fx=[...g.gongshaFx,...g.liehuoFx,...g.swordFx];
    return {fx:fx.length,finite:fx.every(f=>Number.isFinite(f.node.position.x)&&Number.isFinite(f.node.position.y)&&Number.isFinite(f.node.scale.x)),facing:g.battle.hero.facing,pose:g.actors.get(0).animation};
   });
   assert.ok(state.fx>0&&state.finite,JSON.stringify({ability,direction,state}));assert.equal(state.facing,direction);assert.equal(state.pose,'basic_attack_right');
   await page.screenshot({path:path.join(reports,`${channel}-${ability}-${direction}.png`)});checks++;
  }
  assert.deepEqual(errors,[]);results.push({channel,checks,weapon:'井中月',skills:5,directions:2,errors});
 }finally{await browser.close();}
}
fs.writeFileSync(path.join(reports,'skill-browser-validation.json'),JSON.stringify(results,null,2));console.log('PASS',JSON.stringify(results));
})().catch(e=>{console.error(e);process.exitCode=1});
