const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
let source=fs.readFileSync(path.join(__dirname,'monster-five-moves-restored-browser.cjs'),'utf8').replace("require('./monster-five-moves-restored.cjs')","require('./monster-three-walk-strides.cjs')");
source=source.replace('five restorations and two retained boss walks','three revised moves and five retained restorations');
source=source.replace('monsters.push({id:r.id,',`const transitions=r.revised?await page.evaluate(()=>{
 const s=__project.monsterTest.skeleton,results=[];s.paused=false;
 for(const name of ['idle','attack','hurt','die']){
  s.clearTracks();s.setToSetupPose();s.setAnimation(0,'move',true);s.updateAnimation(.3);let t=s.setAnimation(0,name,false);s.updateAnimation(t.animation.duration*.4);
  const actual=Array.from(s._skeleton.bones,b=>[b.worldX,b.worldY,b.a,b.b,b.c,b.d]);
  s.clearTracks();s.setToSetupPose();t=s.setAnimation(0,name,false);s.updateAnimation(t.animation.duration*.4);
  const expected=Array.from(s._skeleton.bones,b=>[b.worldX,b.worldY,b.a,b.b,b.c,b.d]);let error=0;for(let i=0;i<actual.length;i++)for(let k=0;k<6;k++)error=Math.max(error,Math.abs(actual[i][k]-expected[i][k]));results.push({name,error});
 }s.paused=true;return results;
 }):[];assert(transitions.every(t=>t.error<.002),r.id+' movement-state leakage '+JSON.stringify(transitions));monsters.push({id:r.id,revised:!!r.revised,transitions,`);
const m=new Module(__filename,module);m.filename=__filename;m.paths=module.paths;m._compile(source,__filename);
