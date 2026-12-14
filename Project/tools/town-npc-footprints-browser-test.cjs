const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
 await p.waitForFunction(()=>window.__demoReady&&__project.game.economyReady,null,{timeout:70000});
 const report=await p.evaluate(()=>{
    for(const id of ['project-debug','project-map-selection']){const n=document.getElementById(id);if(n)n.style.display='none';}
    const game=__project.game,b=game.battle,start={x:b.hero.x,y:b.hero.y},r=b.hero.radius;
    const obs=b.map.obstacles.filter(o=>o.kind.startsWith('town-npc:'));
    const base=[[1,0],[0,1],[.707,.707],[.707,-.707],[-1,0],[0,-1],[-.707,-.707],[-.707,.707]];
    const result=obs.map(o=>{
        const min=r+o.radius,reach=min+1.25;
        const at=(d,t)=>({x:o.x+d[0]*t,y:o.y+d[1]*t});
        const can=q=>b.canOccupy(q.x,q.y,r);
        const d=base.find(d=>can(at(d,-reach))&&can(at(d,-min-.08)));
        if(!d)throw Error('no approach '+o.kind);const from=at(d,-reach);
        b.restart(from);b.setInput(d[0],d[1]);for(let t=0;t<48;t++)b.step();b.setInput(0,0);
        const end=Math.hypot(b.hero.x-o.x,b.hero.y-o.y);
        return {id:o.kind,end,min,centerBlocked:!b.canOccupy(o.x,o.y,0),advanced:Math.hypot(b.hero.x-from.x,b.hero.y-from.y)};
    });
    b.restart(start);return result;
 });
 assert.equal(report.length,8);assert.ok(report.every(v=>v.centerBlocked&&v.advanced>.75&&v.end>=v.min-1e-6&&v.end<=v.min+.14),JSON.stringify(report));
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 async function tap(name){
  const xy=await p.evaluate(n=>{
   const g=__project.game,c=document.querySelector('#GameCanvas'),r=c.getBoundingClientRect();
   const f=x=>x.activeInHierarchy&&(x.name===n?x:x.children.map(f).find(Boolean));const node=f(g.canvas);
   const a=g.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(node.worldPosition);
   return [r.left+a.x*r.width/c.width,r.bottom-a.y*r.height/c.height];
  },name);await p.touchscreen.tap(...xy);
 }
 await tap('NpcFunctionBubble-west');await p.waitForFunction(()=>__project.ui.snapshot().bloodstoneUpgrade?.open);
 await p.keyboard.press('Escape');
 await tap('NpcFunctionBubble-recycle');await p.waitForFunction(()=>__project.ui.snapshot().weaponLuckList?.view==='grid');
 await tap('EnhancementItem-eq-1');await p.waitForFunction(()=>__project.ui.snapshot().weaponLuck?.itemId==='eq-1');
 const titles=await p.evaluate(()=>{
   const f=(x,n)=>x.activeInHierarchy&&(x.name===n?x:x.children.map(c=>f(c,n)).find(Boolean));
   const card=f(__project.game.canvas,'WeaponLuckPanel');
   return [f(card,'Text').getComponent('cc.Label').string,f(card,'ModalTitle').getComponent('cc.Label').string];
 });
 assert.deepEqual(titles.map(title=>title.replace(/\s/g,'')),['祈福','提升幸运']);
 assert.deepEqual(errors,[]);console.log('PASS: 8 live NPC physical stops, true tap/bubble routes, prayer caption '+report.map(x=>x.id).join(' '));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
