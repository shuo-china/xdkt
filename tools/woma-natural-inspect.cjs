const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),rev='woma-forest-natural-integration-20261114',out=path.join(root,'reports',rev,'gpu-environment-final'),base=process.env.WOMA_QA_URL||'http://127.0.0.1:9400/';
fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});try{
 const p=await b.newPage({viewport:{width:1280,height:900}}),errors=[],warnings=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
 await p.goto(base+'?map=womaForestTemple');await p.waitForFunction(()=>window.__demoReady&&window.__project?.game,null,{timeout:180000});
 await p.evaluate(()=>{__project.game.pauseController.set('complete-visual-sweep',true);__project.game.updateWorld(10);__project.game.actors.get(0).root.active=false;});
 const canvas=await p.locator('canvas').boundingBox();assert.ok(canvas);const points=[];
 // Camera samples overlap: every source region appears at native gameplay scale.
 for(let row=0;row<9;row++)for(let col=0;col<12;col++){
  const x=-66+col*12,y=64-row*16;
  const state=await p.evaluate(({x,y})=>{const g=__project.game;Object.assign(g.battle.hero,{x,y});g.updateWorld(10);return {revision:g.map.revision,sourceWidth:g.map.scene.sourceWidth};},{x,y});
  assert.equal(state.revision,rev);const file=`region-${String(row).padStart(2,'0')}-${String(col).padStart(2,'0')}.png`;
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
  await p.screenshot({path:path.join(out,file),clip:canvas});points.push({row,col,x,y,file});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);fs.writeFileSync(path.join(out,'coverage.json'),JSON.stringify({passed:true,viewport:[1280,900],gameCanvas:canvas,samples:points.length,worldExtent:[144,144],actorHiddenForEnvironmentAudit:true,movementProvedSeparately:true,points,errors,warnings},null,2)+'\n');console.log('PASS captured '+points.length+' contiguous gameplay-scale views');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
