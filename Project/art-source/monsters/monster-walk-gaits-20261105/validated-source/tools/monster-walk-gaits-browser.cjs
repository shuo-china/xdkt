// Reuse the full current five-action matrix with separate evidence for this amendment.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
let source=fs.readFileSync(path.join(__dirname,'monster-five-actions-browser.cjs'),'utf8');
source=source.replace('{R,A,P,REV,ACTIONS,read,save}','{R,A,ACTIONS,read,save}');
source=source.replace("const plan=read(","const {P,REV}=require('./monster-walk-gaits.cjs');\nconst plan=read(");
source=source.replace("selectOption('hurt');await page.getByRole('button',{name:'适应窗口'","selectOption('move');await page.getByRole('button',{name:'适应窗口'");
source=source.replace("s.setAnimation(0,'hurt',false);s.updateAnimation(1/15)","s.setAnimation(0,'move',false);s.updateAnimation(.35)");
source=source.replace('-hurt.png','-move.png');
source=source.replace("const attackProtected=s.getCurrent(0).animation.name;",`const attackProtected=s.getCurrent(0).animation.name;
     const transitions=[];if(['wolf','bloodZombie','hongmoPigGuard','demonDragonBruiser','zumaGuardian','zumaStatue','womaLeader'].includes(u.kind)){
      for(const next of ['idle','attack','hurt','die']){v.animation='';g.play(u,'move',false);s.updateAnimation(.2);const during=Array.from(s._skeleton.ikConstraints,c=>c.mix);v.animation='';g.play(u,next,false);s.updateAnimation(.15);transitions.push({next,clip:s.getCurrent(0).animation.name,during,after:Array.from(s._skeleton.ikConstraints,c=>c.mix)});}
     }`);
source=source.replace('attackProtected,death});','attackProtected,death,transitions});');
source=source.replace("assert.equal(t.death,'die',t.id);", "assert.equal(t.death,'die',t.id);for(const transition of t.transitions){assert.equal(transition.clip,transition.next,t.id);assert(transition.after.every(mix=>Math.abs(mix-1)<1e-5),t.id+' constraint restoration '+transition.next);}");
const m=new Module(__filename,module);m.filename=__filename;m.paths=module.paths;m._compile(source,__filename);
