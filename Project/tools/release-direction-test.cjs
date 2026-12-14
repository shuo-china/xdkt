const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
(async()=>{const report=[];
for(const channel of ['chrome','msedge']){
 const browser=await chromium.launch({channel,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:720,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(new URL('?map=attributeTrial&test=1',process.env.QA_URL||'http://127.0.0.1:9400/').href);await page.waitForFunction(()=>window.__demoReady);
  const checks=await page.evaluate(()=>{
   const g=window.__project.game;g.paused=true;
   const nodes=()=>[...g.gongshaFx.flatMap(f=>[f.node,f.extension.node]),...g.liehuoFx.map(f=>f.node),...g.swordFx.map(f=>f.node)];
   const mapTransform = g.world.getComponent('cc.UITransform');
   const mapPosition = node => mapTransform.convertToNodeSpaceAR(node.worldPosition);
   const checkDepth = () => {
    const hero = g.battle.hero;
    const target = g.battle.units[1];
    const monster = g.actors.get(target.id).root;
    const drawIndex = node => {
     while (node && node.parent !== monster.parent) node = node.parent;
     if (!node) throw Error('Sword light is outside the actor depth layer');
     return node.getSiblingIndex();
    };
    const initialHeroY = hero.y, initialTargetY = target.y;
    for (const [heroOffset, monsterOffset] of [[0,-.25], [0,0], [0,.25], [.5,.25], [.25,.25]]) {
     hero.y = initialHeroY + heroOffset;
     target.y = initialHeroY + monsterOffset;
     g.updateWorld(0);
     const index = monster.getSiblingIndex();
     const heroInFront = drawIndex(g.actors.get(hero.id).root) > index;
     if (hero.y !== target.y && heroInFront !== (hero.y < target.y)) throw Error('Actors did not swap depth');
     for (const node of nodes()) {
      if ((drawIndex(node) > index) !== heroInFront) throw Error(node.name+' drew on the wrong side of the monster');
     }
    }
    hero.y = initialHeroY;
    target.y = initialTargetY;
    g.updateWorld(0);
   };
   // Only independently emitted effects keep their release pose.
   const transforms = () => [
    ...g.gongshaFx.filter(f => f.cisha).map(f => f.extension.node),
    ...g.liehuoFx.map(f => f.node),
    ...g.swordFx.filter(f => f.layer !== 'kaitian-long-blade').map(f => f.node),
   ].map(node => {
    const {x, y} = mapPosition(node);
    return {p:[x.toFixed(3), y.toFixed(3)], s:[node.scale.x, node.scale.y], angle:node.angle};
   });
   const setup=(ability,dir,weapon)=>{
    g.restart();g.setWeapon(weapon.id);g.battle.hero.target=1;g.battle.hero.x=g.battle.hero.y=0;g.battle.hero.hp=100000;
    g.battle.attackRange=[40,40];g.battle.enabled={kaitian:ability==='kaitian',zhuri:ability==='zhuri',liehuo:ability==='liehuo'};
    g.battle.gongshaEnabled=ability==='gongsha'||ability==='cisha';g.battle.cishaEnabled=ability==='cisha';
    for(const u of g.battle.units.slice(1)){u.hp=u.id===1?100000:0;u.maxHp=100000;u.speed=0;u.alert=0;u.x=dir;u.y=0;g.actors.get(u.id).root.active=u.id===1;}
    for(const v of g.actors.values())v.skeleton.paused=true;
   };
   const step=()=>{g.battle.step();g.consumeEvents();g.updateWorld(.05);g.syncGongshaFx();};
   let checks=0;
   for(const weapon of g.weapons.filter(w=>['木剑','井中月','王者','开天'].some(n=>w.name.includes(n))))for(const ability of ['gongsha','cisha','liehuo','kaitian','zhuri'])for(const dir of [1,-1]){
    setup(ability,dir,weapon);step();g.battle.setInput(-dir,0);step();
    if(g.battle.hero.x!==0||g.battle.hero.facing!==dir||g.battle.hero.castPhase!=='windup')throw Error('Movement interrupted the swing: '+ability);
    const wave=g.swordFx.find(f=>f.layer==='kaitian-long-wave');
    if(ability==='kaitian'&&(!wave||wave.node.active))throw Error('Kaitian ground light appeared inside its first five empty slots');
    for(let i=0;i<30&&g.battle.hero.castPhase==='windup';i++)step();
    if(g.battle.hero.castPhase!=='reload')throw Error('Attack did not release: '+ability);
    const cooldown=JSON.stringify(g.battle.cooldowns),hp=g.battle.units[1].hp;
    if(!nodes().length)throw Error('Missing effect: '+ability);
    checkDepth();
    if(ability==='gongsha'){
     const light=g.gongshaFx.find(f=>f.gongsha),n=light.node,ui=n.getComponent('cc.UITransform');
     const v=g.actors.get(0),rig=v.skeleton,tr=rig.getCurrent(0),initial=v.root.position.clone();
     const marks=[[290,257,331,190],[280,228,182,101],[180,151,316,192],[216,151,421,215],[335,253,465,234],[343,254,426,259]];
     tr.timeScale=dir<0?.75:1.4;
     for(const [i,at] of [.045,.125,.215,.295,.375,.46].entries()){
       v.root.setPosition(initial.x+i*9,initial.y-i*4);
       rig.paused=false;rig.updateAnimation((at-tr.trackTime)/tr.timeScale);rig.paused=true;
       g.syncWeaponLights();rig.updateRenderData();
       const pose=g.captureWeaponFxPose(),angle=n.angle*Math.PI/180,origin=mapPosition(n);
       if(!n.active||light.frame!==i)throw Error('Gongsha cel mistimed: '+[weapon.name,dir,i]);
       const [ax,ay,bx,by]=marks[i];
       for(const [x,y,reach] of [[ax,ay,.28],[bx,by,1]]){
         const localX=(((dir<0?512-x:x)/512)-ui.anchorX)*ui.width*n.scale.x;
         const localY=(1-y/512-ui.anchorY)*ui.height*n.scale.y;
         const dx=origin.x+localX*Math.cos(angle)-localY*Math.sin(angle)-pose.gx-reach*pose.tipDX;
         const dy=origin.y+localX*Math.sin(angle)+localY*Math.cos(angle)-pose.gy-reach*pose.tipDY;
         if(Math.hypot(dx,dy)>.01)throw Error('Gongsha light left blade: '+[weapon.name,dir,i,dx,dy]);
       }
     }
     v.root.setPosition(initial);
    }
    if(ability==='kaitian'){
     const blade=g.swordFx.find(f=>f.layer==='kaitian-long-blade');
     if(!blade||wave.node.position.x!==0||wave.node.position.y!==0)throw Error('Kaitian ground wave left its casting origin');
     if(wave.node.active!==(wave.age+1e-9>=.425))throw Error('Incorrect catalog wave slot');
     const v=g.actors.get(0),rig=v.skeleton,initial=v.root.position.clone();
     // Measure the registered light from its rendered atlas coordinates. The caster
     // moves here to catch an effect that only follows angle or sticks to its spawn.
     const points=[[168,177,28,28],[150,117,24,66],[224,65,14,13],[53,164,169,179],[36,21,163,42]];
     const times=[.07,.13,.18,.239,.27],track=rig.getCurrent(0);
     let lastAngle;
     for(const [i,t] of times.entries()){
       v.root.setPosition(initial.x+i*7,initial.y-i*3);
       rig.paused=false;rig.updateAnimation((t-track.trackTime)/track.timeScale);rig.paused=true;
       g.syncKaitianBlade();
       const pose=g.captureWeaponFxPose(),n=blade.node,ui=n.getComponent('cc.UITransform'),[gx,gy,tx,ty]=points[i];
       const origin=mapPosition(n);
       if(!n.active||blade.frame!==i+1||Math.hypot(origin.x-pose.gx,origin.y-pose.gy)>.01)throw Error('Kaitian grip or swing phase drifted');
       if(Math.abs(ui.anchorX*ui.width-gx)>.01||Math.abs((1-ui.anchorY)*ui.height-gy)>.01)throw Error('Wrong blade cel pivot');
       const angle=n.angle*Math.PI/180+Math.atan2((gy-ty)*n.scale.y,(tx-gx)*n.scale.x);
       const delta=angle-Math.atan2(pose.dy,pose.dx);
       if(Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))>.001)throw Error('Kaitian blade angle drifted: '+dir+' '+t);
       if(i===3&&Math.abs(angle-lastAngle)<.1)throw Error('Weapon did not swing between samples');
       lastAngle=angle;
     }
     v.root.setPosition(initial);
    }
    for(const f of g.gongshaFx)if(!f.weaponPose)throw Error('Release not captured');
    // Compare equal VFX frames: advancing the frame may legitimately change its registration.
    // Changing the caster pose, location, equipment or facing alone must not change emitted VFX.
    for(let i=0;i<3;i++){
     g.updateGongshaFx(.04);g.updateLiehuoFx(.04);g.updateSwordFx(.04);g.syncGongshaFx();const expected=JSON.stringify(transforms());
     g.battle.setInput(i%2?-dir:dir,i%2?1:-1);g.battle.step();g.consumeEvents();
     const v=g.actors.get(0);v.root.setPosition(v.root.position.x+80,v.root.position.y-40);g.face(g.battle.hero,v);
     g.play(g.battle.hero,'run',true);g.setWeapon(g.weapons[(i+1)%g.weapons.length].id);g.syncWeaponLights();
     if(JSON.stringify(transforms())!==expected)throw Error('Released effect followed actor: '+weapon.name+' '+ability+' '+dir);
    }
    if(JSON.stringify(g.battle.cooldowns)!==cooldown||g.battle.units[1].hp!==hp)throw Error('Movement changed release result');
    g.updateGongshaFx(2);g.updateLiehuoFx(2);g.updateSwordFx(2);if(nodes().length)throw Error('Effect did not expire');
    g.restart();if(nodes().length)throw Error('Effect survived reset');checks++;
   }
   return checks;
  });
  assert.equal(checks,40);assert.deepEqual(errors,[]);report.push({channel,checks,errors});
 }finally{await browser.close();}
}
const reports=process.env.MOBILE_QA_OUTPUT||path.resolve(__dirname,'../reports');fs.mkdirSync(reports,{recursive:true});
fs.writeFileSync(path.join(reports,'release-direction-validation.json'),JSON.stringify(report,null,2));console.log('PASS',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1});
