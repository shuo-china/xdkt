const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),url=require('node:url');
const {chromium}=require('playwright');
const dest=path.resolve(__dirname,'../../../../outputs',path.basename(__dirname),'comparison');
const positions=require(path.join(dest,'positions.json'));
const sizes=[[390,844],[320,568],[1280,900]],report={pairs:0,screens:0,variants:[],heroExceptions:[],gallery:[]};
const output=path.resolve(dest,'../sheets');
fs.mkdirSync(output,{recursive:true});
for(const [width,height]of sizes){
 const audits=['before','after'].map(key=>require(path.join(dest,'audit-'+width+'-'+key+'.json')));
 const [b,a]=audits;
 for(const {data,samples,errors,warnings}of audits){
   assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
   assert.deepEqual(Object.keys(samples),Object.keys(positions));
   assert.equal(data.monsters,89);
   for(const s of Object.values(samples)){
     assert(s.ready);
     const f=fs.readFileSync(path.join(dest,'frames',s.file));
     assert.equal(crypto.createHash('sha256').update(f).digest('hex'),s.sha256);
     assert.equal(f.readUInt32BE(16),width*(width<500?2:1));
     assert.equal(f.readUInt32BE(20),height*(width<500?2:1));report.screens++;
   }
 }
 for(const key of Object.keys(positions)){
    const x=b.samples[key],y=a.samples[key];for(const item of ['hero','camera','visible'])assert.deepEqual(x[item],y[item]);
    assert.notEqual(x.sha256,y.sha256);report.pairs++;
 }
 report.variants.push({width,height,before:b.data.release,after:a.data.release});
}
assert.equal(report.pairs,66);assert.equal(report.screens,132);
const file=url.pathToFileURL(path.join(dest,'index.html')).href;
async function start(){
 const browser=await chromium.launch({channel:'chrome'});
 const errors=[];
 try{
 const page=await browser.newPage({viewport:{width:1500,height:950},deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(String(e)));page.on('requestfailed',e=>errors.push(e.url()));
 await page.goto(file);
 await page.evaluate(()=>{for(const i of document.images)i.loading='eager'});
 const ready=()=>page.evaluate(async()=>{await Promise.all(Array.from(document.images,i=>i.decode()))});
 async function tap(selector){
    const box=await page.locator(selector).boundingBox();
    await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 }
 await ready();
 for(const [w,h]of [[1500,950],[390,844],[320,568]]){
    await page.setViewportSize({width:w,height:h});
    await page.evaluate(()=>window.scrollTo(0,0));
    assert.equal(await page.locator('article').count(),22);
    if(w===1500)await page.screenshot({path:path.join(output,'gallery.jpg'),quality:90});
    await page.selectOption('#jump','west-link');
    assert(await page.locator('#west-link').evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('nav').getBoundingClientRect().bottom-1));
    await tap('[data-mode="slide"]');
    const bb=await page.locator('#west-link .pair').boundingBox();
    await page.mouse.move(bb.x+bb.width*.5,bb.y+95);
    await page.mouse.down();await page.mouse.move(bb.x+bb.width*.74,bb.y+95,{steps:3});await page.mouse.up();
    const measured=await page.locator('#west-link .pair').getAttribute('aria-valuenow');
    assert(Math.abs(Number(measured)-74)<=1,JSON.stringify({bb,measured,w}));
    await tap('[data-mode="pair"]');
    const dims=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);
    assert(dims[0]<=dims[1],JSON.stringify(dims));
    report.gallery.push({width:w,dragPercent:measured,overflow:dims[0]-dims[1]});
 }
 for(const [w,h]of sizes){
    await page.click('button[data-width="'+w+'"]');await ready();
    const count=await page.evaluate(x=>Array.from(document.images).filter(i=>i.naturalWidth===x&&i.parentElement.href===i.src).length,w*(w<500?2:1));
    assert.equal(count,44);
 }
 await page.setViewportSize({width:1500,height:1850});
 await page.click('button[data-width="390"]');await ready();
 await page.evaluate(()=>{
  const cards=[...document.querySelectorAll('article')];
  const pairs=document.createElement('div');
  const arrange=(item)=>{
   for(const a of item.querySelectorAll('.links span'))a.remove();
   for(const a of item.querySelectorAll('.links a'))a.textContent=a.textContent.trim();
   item.querySelector('small')?.remove();
   return item;
  };
  for(let i=0;i<6;i++){
    const section=document.createElement('section');section.className='sheet';
    for(const a of cards.slice(i*4,i*4+4))section.append(arrange(a.cloneNode(true)));
    if(i===5){
      const desk=arrange(cards[4].cloneNode(true));desk.className='desk';
      desk.querySelector('h2').innerHTML='<b>宽屏</b>西侧岩岸 · 1280 × 900';
      for(const img of desk.querySelectorAll('img')){
        img.src=img.src.replace('/390-west-','/1280-west-');img.width=1280;img.height=900;
      }
      section.append(desk);
    }
    pairs.append(section);
  }
  document.body.replaceChildren(pairs);
  window.scrollTo(0,0);
 });
 await page.addStyleTag({content:'.sheet{width:1500px;display:grid;grid-template-columns:1fr 1fr;padding:24px 25px 25px;gap:32px 42px;background:#21161a}.sheet article{min-width:0}.sheet h2{font-size:29px;line-height:1.3;margin:0 0 10px;gap:13px}.sheet h2 b{font-size:24px;letter-spacing:.03em;color:#f0ad70}.sheet .links{margin-bottom:8px}.sheet .links a{font-size:24px;line-height:1.3}.sheet .pair,.sheet .links{gap:12px}.sheet .pair img{width:100%;display:block}.sheet .desk{grid-column:1/-1}.sheet .desk .pair,.sheet .desk .links{gap:42px}'});await ready();
 for(let i=0;i<6;i++){
   const el=page.locator('.sheet').nth(i);
   await el.screenshot({type:'jpeg',quality:95,path:path.join(output,'0'+(i+1)+'.jpg'),timeout:12000});
 }
 await page.evaluate(()=>{document.querySelectorAll('.sheet').forEach(n=>{n.style.display='none'})});
 assert.deepEqual(errors,[]);report.errors=errors;fs.writeFileSync(path.join(dest,'audit.json'),JSON.stringify(report,null,2));console.log(report)
 }finally{await browser.close()}
}
start().catch(e=>{console.error(e);process.exitCode=1})
