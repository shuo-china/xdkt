const {chromium}=require('E:/game/Demo/node_modules/playwright');const fs=require('fs'),path=require('path'),assert=require('assert');
const root=__dirname,report={revision:'magic-dragon-lord-lgl-20261105',groups:[]};
(async()=>{
for(const channel of ['chrome','msedge']){
 const browser=await chromium.launch({headless:true,channel});
 for(const viewport of [{width:1440,height:1100},{width:390,height:844}]){
  const page=await browser.newPage({viewport}),errors=[],warnings=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
  await page.goto('file:///'+root.replaceAll('\\','/')+'/index.html');await page.waitForFunction(()=>window.__ready);assert.equal(await page.locator('.card').count(),6);
  await page.locator('#play').click();assert.equal(await page.evaluate(()=>preview.status.playing),false);
  await page.locator('#seek').evaluate(el=>{el.value='.59';el.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await page.evaluate(()=>preview.status.phase),.59);
  await page.locator('#mirror').click();assert.equal(await page.evaluate(()=>preview.status.mirrored),true);
  await page.locator('#bones').click();assert.equal(await page.evaluate(()=>preview.status.bones),true);
  await page.locator('#speed').selectOption('0.5');assert.equal(await page.evaluate(()=>preview.status.speed),.5);
  await page.screenshot({path:path.join(root,'qa',`${channel}-${viewport.width}-controls.png`),fullPage:true});
  await page.locator('#bones').click();await page.locator('#mirror').click();await page.locator('#reset').click();assert.equal(await page.evaluate(()=>preview.status.playing),true);
  await page.evaluate(()=>preview.setPhase(.36));await page.screenshot({path:path.join(root,'qa',`${channel}-${viewport.width}-actions.png`),fullPage:true});
  const results=await page.evaluate(()=>{
   preview.pause();const c=document.createElement('canvas');c.width=1000;c.height=750;const frames=[],failures=[];let maxGrip=0,maxLoop=0;
   for(const a of preview.rig.actions){
    const samples=61;for(const flip of [false,true])for(let i=0;i<samples;i++){
     const phase=i/(samples-1),s=preview.sample(a.id,phase);maxGrip=Math.max(maxGrip,s.gripError);
     preview.draw(c,a.id,phase,{transparent:true,showBones:false,flip});const gl=c.getContext('webgl'),pixels=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     let x0=c.width,y0=c.height,x1=-1,y1=-1,count=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(pixels[(y*c.width+x)*4+3]>8){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);count++;}
     if(!count||x0<3||x1>c.width-4||y0<3||y1>c.height-4)failures.push({action:a.id,flip,phase,box:[x0,y0,x1,y1]});
     if(!Object.values(s.joints).flat(2).every(Number.isFinite))failures.push({action:a.id,phase,nonFinite:true});
     if(i%15===0)frames.push({action:a.id,flip,phase,box:[x0,c.height-1-y1,x1,c.height-1-y0]});
    }
    if(a.id!=='die'){const g0=preview.geometry(a.id,0),g1=preview.geometry(a.id,1);for(const part of preview.rig.parts)for(const q of [[0,0],part.anchor,part.size]){const A=g0.transforms[part.id](q),B=g1.transforms[part.id](q);maxLoop=Math.max(maxLoop,Math.hypot(A[0]-B[0],A[1]-B[1]));}}
   }
   return {sampleCount:6*2*61,maxGripError:maxGrip,maxEndpointDelta:maxLoop,failures,frames,horizontalOverflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.equal(results.failures.length,0,JSON.stringify(results.failures.slice(0,5)));assert(results.maxGripError<1e-6);assert(results.maxEndpointDelta<1e-6);assert.equal(results.horizontalOverflow,false);assert.equal(errors.length,0,errors.join('\n'));
  report.groups.push({browser:channel,viewport,errors,warnings,...results});console.log(channel,viewport.width,'passed',results.sampleCount,'samples');await page.close();
 }
 await browser.close();
}
report.passed=true;fs.writeFileSync(path.join(root,'qa','verification.json'),JSON.stringify(report,null,2));console.log('All groups passed');
})().catch(e=>{report.passed=false;report.error=String(e.stack||e);fs.writeFileSync(path.join(root,'qa','verification.json'),JSON.stringify(report,null,2));console.error(e);process.exit(1);});
