const fs=require('fs'),path=require('path'),{chromium}=require('E:/game/Demo/node_modules/@playwright/test');
const R=__dirname;
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage({viewport:{width:1280,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('file:///'+path.join(R,'index.html').replaceAll('\\','/'));await page.waitForFunction(()=>window.MONSTER_READY);
const durations=await page.evaluate(()=>Object.fromEntries(monsterViewer.names.map(n=>[n,monsterViewer.data.findAnimation(n).duration])));
const put=async(file,n,t,opts)=>{const url=await page.evaluate(([n,t,o])=>monsterViewer.render(n,t,o),[n,t,opts]);fs.writeFileSync(path.join(R,file),Buffer.from(url.split(',')[1],'base64'));};
await put('qa/body-measure.png','idle',0,{bodyOnly:true,width:1000,height:900,camera:[0,170,500,450]});await put('assembled-idle.png','idle',0,{width:1000,height:900,camera:[0,170,500,450]});
const cameras={};for(const[n,d]of Object.entries(durations)){
const bounds=JSON.parse(fs.readFileSync(path.join(R,'qa/camera.json'))).perAction[n];
const size=Math.max((bounds[2]-bounds[0])/2,(bounds[3]-bounds[1])/2)+18;const camera=[(bounds[0]+bounds[2])/2,(bounds[1]+bounds[3])/2,size,size];cameras[n]=camera;
for(let k=0;k<6;k++)await put('qa/'+n+'-phase-'+k+'.png',n,d*k/5,{width:620,height:620,camera});
}
await page.screenshot({path:path.join(R,'qa/chrome-desktop.jpg'),fullPage:true});
fs.writeFileSync(path.join(R,'qa/capture.json'),JSON.stringify({durations,cameras,errors},null,2));await browser.close();console.log({errors,cameras});})().catch(e=>{console.error(e);process.exitCode=1;});
