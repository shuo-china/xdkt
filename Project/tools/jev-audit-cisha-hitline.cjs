/** Measure actual bright-wave pixels against the Battle strike centerline. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),revision='cisha-hitline-20261101',report=path.join(root,'reports',revision),registration=JSON.parse(fs.readFileSync(path.join(root,'art-source/skills',revision,'wave-center-registration.json'),'utf8'));
const mode=process.argv[2]||'after',angles=[0,23,45,90,135,180,-135,-90,-45,-113];
(async()=>{const results=[];for(const channel of mode==='before'?['chrome']:['chrome','msedge']){const browser=await chromium.launch({channel,headless:true});try{
 const p=await browser.newPage({viewport:{width:720,height:1280}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 if(process.env.VFX_BASELINE==='1')await p.route('**/assets/main/index.js',route=>route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(__dirname,'../reports/jev-monster-audit-20261116/build-before/index.js'))}));
 await p.goto('http://127.0.0.1:9400/?test=1&weapon=bronze-sword-192-width16-smooth-20261028&monster=mixed&spawn=all');await p.waitForFunction(()=>window.__demoReady);
 await p.evaluate(registration=>{
  const g=window.__project.game;g.paused=true;g.hud.active=false;document.querySelector('#project-debug').style.display='none';
  window.__hitlineSample=(deg,frame,weapon)=>{
   g.clearGongshaFx();g.clearLiehuoFx();g.clearSwordFx();if(weapon)g.setWeapon(weapon);
   const h=g.battle.hero,P=1280/26,a=deg*Math.PI/180,dir={x:Math.cos(a),y:Math.sin(a)},hero=g.actors.get(0),s=hero.skeleton;
   h.x=h.y=0;h.hp=h.maxHp;h.state='attack';h.facing=dir.x<0?-1:1;
   let i=0;for(const u of g.battle.units.slice(1)){const v=g.actors.get(u.id);v.root.active=u.kind==='redSnake';if(u.kind==='redSnake'){const distance=i++===0?.8:2;u.x=dir.x*distance;u.y=dir.y*distance;u.hp=u.maxHp;u.state='idle'}}
   g.updateWorld(1);g.world.setPosition(0,0);g.world.setScale(2.2,2.2,1);hero.root.setPosition(0,0);g.face(h,hero);
   s.paused=false;s.clearTracks();s.setToSetupPose();hero.animation='';s.timeScale=1;g.play(h,'attack',false);g.spawnGongshaFx(h,dir,false,true);
   const advance=t=>{for(let x=0;x<t;x+=1/120)s.updateAnimation(Math.min(1/120,t-x));s.updateRenderData()};advance(.25);g.lockReleasedSwordFx();const age=(frame+3+.5)*.085;advance(age-.25);s.timeScale=0;for(const actor of g.actors.values())actor.skeleton.timeScale=0;
   const f=g.gongshaFx[0];f.age=age;g.updateGongshaFx(0);g.syncGongshaFx();const e=f.extension,n=e.node,t=n.getComponent('cc.UITransform'),r=registration.frames[frame],left=e.direction===6,cx=left?724-r.core[0]:r.core[0],cy=r.core[1];
   // Transform measured core pixels through the real Sprite/UITransform, including its actual anchor.
   const lx=(cx/724-t.anchorX)*t.width*n.scale.x,ly=(1-cy/724-t.anchorY)*t.height*n.scale.y,rotation=n.angle*Math.PI/180;
   const core={x:n.position.x+lx*Math.cos(rotation)-ly*Math.sin(rotation),y:n.position.y+lx*Math.sin(rotation)+ly*Math.cos(rotation)},castHeight=27*g.actorDisplayScale('hero')/.6;
   const offset={x:core.x-h.x*P,y:core.y-h.y*P-castHeight},side=offset.x*dir.y-offset.y*dir.x,along=offset.x*dir.x+offset.y*dir.y;
   const heroUi=g.overlay.getComponent('cc.UITransform'),point=(x,y)=>{const w=heroUi.convertToWorldSpaceAR({x,y,z:0}),r=document.getElementById('GameCanvas').getBoundingClientRect(),c=g.canvas.getComponent('cc.Canvas').cameraComponent,H=c.orthoHeight*2,W=H*c.camera.aspect;return {x:r.x+(w.x-g.canvas.worldPosition.x+W/2)*r.width/W,y:r.y+(g.canvas.worldPosition.y+H/2-w.y)*r.height/H}};
   window.__hitlineOverlay={origin:point(0,castHeight),end:point(dir.x*3.8*P,dir.y*3.8*P+castHeight),core:point(core.x,core.y),targets:[.8,2].map(d=>point(dir.x*d*P,dir.y*d*P+castHeight))};
   return {deg,frame,age,core,side,along,castHeight,anchor:[t.anchorX,t.anchorY],angle:n.angle,scale:[n.scale.x,n.scale.y],size:[t.width,t.height],left,weapon:g.weaponId};
  };
 },registration);
 let rows=[];const weapons=await p.evaluate(()=>window.__project.game.weapons.filter(w=>['bronze-sword-192-width16-smooth-20261028','wood-sword-192-width2-20261028'].includes(w.id)||w.name.includes('井中月')).map(w=>w.id));assert.equal(weapons.length,3);
 for(const weapon of weapons)for(const deg of angles)for(let frame=0;frame<3;frame++)rows.push(await p.evaluate(({deg,frame,weapon})=>window.__hitlineSample(deg,frame,weapon),{deg,frame,weapon}));
 const maxSideError=Math.max(...rows.map(r=>Math.abs(r.side)));console.log(JSON.stringify({test:'hitline',baseline:process.env.VFX_BASELINE==='1',channel,maxSideError}));return;
 if(channel==='chrome')for(const deg of [-113,0,90,180])for(const frame of [0,2]){
  await p.evaluate(({deg,frame})=>window.__hitlineSample(deg,frame,'bronze-sword-192-width16-smooth-20261028'),{deg,frame});await p.waitForTimeout(60);await p.screenshot({path:path.join(report,`${mode}-${deg}-f${frame}.png`)});
  await p.evaluate(()=>{const d=window.__hitlineOverlay,e=document.createElement('div');e.id='hitline-proof';e.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:1000';e.innerHTML=`<svg width="100%" height="100%"><line x1="${d.origin.x}" y1="${d.origin.y}" x2="${d.end.x}" y2="${d.end.y}" stroke="#ffe294" stroke-width="2" stroke-dasharray="8 6"/>${d.targets.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="9" stroke="#ffe294" fill="none" stroke-width="2"/>`).join('')}<circle cx="${d.core.x}" cy="${d.core.y}" r="5" fill="#f58ef1"/></svg><div style="position:absolute;left:12px;bottom:16px;background:#14281ddb;padding:8px 12px;color:white;font:16px sans-serif">黄虚线：实际命中中线；黄圈：怪物受击中心；粉点：剑气亮弧中心</div>`;document.body.append(e)});
  await p.screenshot({path:path.join(report,`${mode}-${deg}-f${frame}-proof.png`)});await p.evaluate(()=>document.getElementById('hitline-proof').remove());
 }
 assert.deepEqual(errors,[]);results.push({channel,cases:rows.length,maxSideError,rows,errors});console.log(`${mode} ${channel}: ${rows.length} measured bright-core poses; max side offset ${maxSideError}`);
 }finally{await browser.close()}}fs.writeFileSync(path.join(report,mode+'-validation.json'),JSON.stringify(results,null,2));})().catch(e=>{console.error(e);process.exitCode=1});
