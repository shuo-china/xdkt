const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const out=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname),'panorama');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});const checks=[],errors=[];
 try{
  const p=await browser.newPage({viewport:{width:2224,height:2810}});
  p.on('pageerror',e=>errors.push(String(e)));p.on('requestfailed',r=>errors.push(r.url()));
  await p.goto(pathToFileURL(path.join(out,'index.html')).href);
  const decode=()=>p.evaluate(async()=>Promise.all(Array.from(document.images,i=>i.decode())));
  await decode();
  await p.evaluate(()=>{
   const box=document.createElement('section');
   box.id='holder';box.style='width:2224px;background:#21171a;color:#f4dfca;padding:0 32px 32px';
   for(const [key,name]of [['before','优化前'],['after','优化后']]){
     const title=document.createElement('div');
     title.style='font-size:38px;font-weight:600;line-height:88px;color:'+(key==='before'?'#efdfd1':'#ffcd8f');
     title.textContent='火龙峡谷　·　'+name;
     const img=new Image();img.src=key+'.jpg';img.style='display:block;width:2160px;height:1296px';
     box.append(title,img);
   }
   document.body.prepend(box);
  });
  await decode();await p.locator('#holder').screenshot({path:path.join(out,'comparison.jpg'),quality:96});
  for(const [width,height] of [[1440,950],[390,844],[320,568]]){
    await p.setViewportSize({width,height});await p.reload();await decode();
    const size=await p.locator('#map').boundingBox();
    const mw=await p.evaluate(()=>document.documentElement.scrollWidth);assert(mw<=width);
    const drag=async(a,b)=>{
      await p.mouse.move(size.x+size.width*a,size.y+size.height/2);await p.mouse.down();await p.mouse.move(size.x+size.width*b,size.y+size.height/2,{steps:4});await p.mouse.up()
    }
    await drag(.5,.73);assert(Math.abs(Number(await p.locator('#split').getAttribute('aria-valuenow'))-73)<=1);
    for(let i=1;i<=5;i++){
      await p.click('[data-loc="'+i+'"]');
      const photos=await p.evaluate(()=>Array.from(document.images,i=>i.getBoundingClientRect().toJSON()));
      assert.deepEqual(photos[0],photos[1]);assert(photos[0].width>4*size.width);
    }
    await p.click('[data-loc="1"]');
    await drag(.5,.25);assert(Math.abs(Number(await p.locator('#split').getAttribute('aria-valuenow'))-25)<=1);
    const pos=await p.locator('#new img').boundingBox();await drag(.8,.6);assert((await p.locator('#new img').boundingBox()).x<pos.x);
    await p.click('#reset');assert.equal(await p.locator('#level').innerText(),'1×');
    if(width===1440)await p.screenshot({path:path.join(out,'viewer.jpg'),quality:92});
    checks.push([width,height,'OK']);
  }
  for(const ver of ['before','after']){
   const dims=await p.evaluate(async n=>{const i=new Image();i.src=n+'-hd.jpg';await i.decode();return [i.naturalWidth,i.naturalHeight]},ver);
   assert.deepEqual(dims,[11520,6912]);checks.push([ver,dims]);
  }
  console.log(checks,errors);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify({checks,errors},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
