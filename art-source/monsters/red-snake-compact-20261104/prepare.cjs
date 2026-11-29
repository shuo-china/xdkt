const fs=require('fs'),path=require('path'),{chromium}=require('E:/game/Project/node_modules/@playwright/test');
const R=__dirname,P='E:/game/Project',O=path.join(R,'native-spine');fs.mkdirSync(O,{recursive:true});
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true}),page=await browser.newPage();
 const result=await page.evaluate(async src=>{const im=new Image();im.src=src;await im.decode();const raw=document.createElement('canvas');raw.width=im.width;raw.height=im.height;const r=raw.getContext('2d');r.drawImage(im,0,0);const pix=r.getImageData(0,0,im.width,im.height).data;
  const x0=Math.floor(im.width*.532);let l=im.width,t=im.height,rr=0,b=0;for(let y=0;y<im.height;y++)for(let x=x0;x<im.width;x++)if(pix[(y*im.width+x)*4+3]>12){l=Math.min(l,x);t=Math.min(t,y);rr=Math.max(rr,x+1);b=Math.max(b,y+1)}
  const c=document.createElement('canvas');c.width=1936;c.height=1024;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.save();ctx.beginPath();ctx.rect(4,8,1044,1012);ctx.clip();ctx.drawImage(im,0,0,1936,1024);ctx.restore();
  const factor=Math.min(708/(rr-l),492/(b-t)),w=(rr-l)*factor,h=(b-t)*factor;ctx.save();ctx.beginPath();ctx.rect(1052,528,708,492);ctx.clip();ctx.drawImage(im,l,t,rr-l,b-t,1052+(708-w)/2,528+(492-h)/2,w,h);ctx.restore();
  return{png:c.toDataURL(),headSourceBounds:[l,t,rr,b],sourceSize:[im.width,im.height],registeredHead:[1052+(708-w)/2,528+(492-h)/2,w,h]};
 },'data:image/png;base64,'+fs.readFileSync(path.join(R,'atlas-generated.png')).toString('base64'));
 fs.writeFileSync(path.join(O,'RedSnakeCompact.png'),Buffer.from(result.png.split(',')[1],'base64'));delete result.png;fs.writeFileSync(path.join(R,'atlas-registration.json'),JSON.stringify(result,null,2));
 let atlas=fs.readFileSync(path.join(P,'assets/resources/spine/red-snake/RedSnakePixels.atlas'),'utf8').replace('RedSnake.png','RedSnakeCompact.png');atlas=atlas.replace(/^(size: )484,256$/m,'$11936,1024').replace(/^(  (?:xy|size|orig|offset): )(\d+), (\d+)$/gm,(_,prefix,x,y)=>prefix+(+x*4)+', '+(+y*4));fs.writeFileSync(path.join(O,'RedSnakeCompactPixels.atlas'),atlas);
 fs.copyFileSync(path.join(P,'assets/resources/spine/red-snake/RedSnakePixels.skel'),path.join(O,'RedSnakeCompactPixels.skel'));await browser.close();console.log(result);
})().catch(e=>{console.error(e);process.exit(1)});
