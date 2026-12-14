const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../..'),scratch=path.join(root,'temp/world-map-level-badges-20261204');
const src=path.join(root,'art-source/ui/world-map-seven-installed-20261204/runtime/assets/resources/art/world-map-seven-installed-20261204/overview.png');
const regions=require(path.join(root,'art-source/ui/world-map-seven-installed-20261204/runtime/assets/resources/data/mengzhong-world-map.json')).regions.filter(r=>r.visible).sort((a,b)=>a.levelCenter[1]-b.levelCenter[1]);
fs.mkdirSync(scratch,{recursive:true});
const url=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});try{
 const page=await browser.newPage();
 const result=await page.evaluate(async({src,regions})=>{
  const img=new Image();img.src=src;await img.decode();
  const s=document.createElement('canvas');s.width=840;s.height=800;const c=s.getContext('2d');
  c.fillStyle='#35404b';c.fillRect(0,0,s.width,s.height);
  const cw=408,ch=188,gap=8;const boxes=[];
  for(let i=0;i<7;i++){
    const [lx,ly]=regions[i].levelCenter,cx=Math.round(lx*720/853),cy=Math.round(ly*1455/1724);
    const ox=Math.max(0,Math.min(720-340,cx-170)),oy=cy-91;const dx=gap+(i%2)*(cw+gap),dy=gap+Math.floor(i/2)*(ch+gap);
    c.drawImage(img,ox,oy,340,ch/1.2,dx,dy,cw,ch);
    boxes.push({id:regions[i].id,cx,cy,ox,oy,dx,dy});
  }
  return {boxes,png:s.toDataURL('image/png').split(',')[1]};
 },{src:url(src),regions});fs.writeFileSync(path.join(scratch,'reference.png'),Buffer.from(result.png,'base64'));fs.writeFileSync(path.join(scratch,'boxes.json'),JSON.stringify(result.boxes,null,2));console.log(result.boxes);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
