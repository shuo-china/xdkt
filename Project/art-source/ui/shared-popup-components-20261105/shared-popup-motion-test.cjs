const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const active=new Map();let starts=0;
class Vec3{constructor(x,y,z){Object.assign(this,{x,y,z});}}
class Panel{setPosition(x,y){this.position={x,y,z:0};}}
const cc={Vec3,Tween:{stopAllByTarget:n=>active.delete(n)},tween:n=>{
    const job={target:null,done:null};
    const chain={to:(duration,props,options)=>{job.target=props.position;assert.equal(duration,.2);assert.equal(options.easing,'sineOut');return chain;},call:fn=>{job.done=fn;return chain;},start:()=>{starts++;active.set(n,job);return chain;}};
    return chain;
}};
const output={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('assets/scripts/BottomPopup.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:output.exports,require:name=>name==='cc'?cc:{BOTTOM_NAVIGATION:{height:96}}});
const {BottomPopupMotion,popupPageLayout,bottomPopupCenter}=output.exports;
const finish=n=>{const job=active.get(n);if(job){n.position=job.target;active.delete(n);job.done();}};
const panel=new Panel(),motion=new BottomPopupMotion(panel);
const page=popupPageLayout(1280);
assert.equal(page.centerY-page.height/2,-640+96);
motion.show();motion.layout(1280,800,bottomPopupCenter(1280,800));
assert.ok(panel.position.y+400<-640,'Panel must start fully below screen');
const begun=starts;
motion.layout(1280,800,bottomPopupCenter(1280,800));
assert.equal(starts,begun);assert.ok(active.has(panel),'Repeated layout must not truncate entry');
finish(panel);assert.equal(panel.position.y-400,-640+96);
motion.show();motion.layout(1280,800,-144);motion.stop();
const stopped=JSON.stringify(panel.position);finish(panel);assert.equal(JSON.stringify(panel.position),stopped,'Close cancels pending motion');
motion.show();motion.layout(1280,800,-144);finish(panel);assert.equal(panel.position.y,-144,'Reopen after interrupted entry reaches correct anchor');
motion.show();motion.layout(1280,800,-144);motion.layout(960,620,bottomPopupCenter(960,620));
assert.equal(active.has(panel),false);assert.equal(panel.position.y-310,-480+96,'Resize during entry places panel at new bottom');
for(const h of [960,1280,1558]){const p=popupPageLayout(h);assert.equal(p.width,704);assert.equal(p.centerY-p.height/2,-h/2+96);}
console.log('PASS: shared bottom placement, repeat layout, interrupted close/reopen and resize during entry');
