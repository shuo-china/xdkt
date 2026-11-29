const fs=require('fs'),path=require('path');
const {chromium}=require('E:/game/Demo/node_modules/playwright');
const R=__dirname,save=(n,v)=>fs.writeFileSync(path.join(R,n),JSON.stringify(v,null,2));
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'}),page=await browser.newPage();
 const raw={};for(const n of ['parts-generated-v1','full-ratio-generated'])raw[n]='data:image/png;base64,'+fs.readFileSync(path.join(R,n+'.png')).toString('base64');
 const result=await page.evaluate(async raw=>{
  const imgs={};for(const[k,v]of Object.entries(raw)){const im=new Image();im.src=v;await im.decode();imgs[k]=im;}
  function crop(im,box){const c=document.createElement('canvas');c.width=box[2]-box[0];c.height=box[3]-box[1];const ctx=c.getContext('2d');ctx.drawImage(im,-box[0],-box[1]);const d=ctx.getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=0,y1=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>8){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);}x0=Math.max(0,x0-2);y0=Math.max(0,y0-2);x1=Math.min(c.width,x1+2);y1=Math.min(c.height,y1+2);const out=document.createElement('canvas');out.width=x1-x0;out.height=y1-y0;out.getContext('2d').drawImage(c,x0,y0,out.width,out.height,0,0,out.width,out.height);return{crop:[box[0]+x0,box[1]+y0,box[0]+x1,box[1]+y1],size:[out.width,out.height],data:out.toDataURL()};}
  const a=imgs['parts-generated-v1'];const parts=[['body',[0,0,988,675]],['head',[988,0,1536,650]],['jaw',[0,675,990,1024]],['tongue',[990,675,1536,1024]]].map(([id,box])=>({id,...crop(a,box)}));
  const im=imgs['full-ratio-generated'],full=crop(im,[0,0,im.width,im.height]),ratio=full.size[0]/full.size[1];
  // Uniform scaling balances width and height relative errors; never distorts artwork.
  const h=Math.round(2/(ratio/386+1/193)),w=Math.round(h*ratio),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(im,...full.crop.slice(0,2),...full.size,0,0,w,h);
  return{parts,master:{sourceBounds:full.crop,size:[w,h],data:c.toDataURL()}};
 },raw);
 fs.mkdirSync(path.join(R,'parts'),{recursive:true});for(const p of result.parts){p.file='parts/'+p.id+'.png';fs.writeFileSync(path.join(R,p.file),Buffer.from(p.data.split(',')[1],'base64'));}
 fs.writeFileSync(path.join(R,'red-snake.png'),Buffer.from(result.master.data.split(',')[1],'base64'));
 const chain=[[967,501],[902,520],[810,534],[724,528],[670,490],[665,438],[696,379],[735,312],[741,244],[710,179],[660,130],[595,103],[527,115],[475,153],[446,210],[453,273],[485,334],[505,394],[492,456],[459,511],[401,546],[334,562],[266,551],[209,526],[169,484],[164,434],[185,380],[214,328],[234,271],[220,212],[190,159],[148,116],[100,87]];
 const scale=.31;const restChain=chain.map(([x,y])=>[115+x*scale*1.22,93+y*scale]);
 const actions=[['idle','待机',1.6,'M1007 Idle / 4 frames'],['walk','游动',.9,'M1007 Move / 6 frames; continuous traveling body wave'],['attack','扑咬',.8,'M1007 Attack / 8 frames; anticipate, rise, bite, recover'],['hit','受击',.55,'M1007 Hit / 1 frame; authored recoil and recovery'],['die','死亡',1.4,'Authored collapse; M1007 DeathMotion=false']].map(([id,label,duration,basis])=>({id,label,duration,basis}));
 const rig={version:'red-snake-20261103',source:'M1007 sprite reference; reconstructed continuous chain, not extracted native bones',canvas:[640,420],bodyScale:scale,sourceChain:chain,restChain,headScale:.16,headPivot:[1350,270],headAnchor:chain.at(-1),jawScale:.13,jawPivot:[620,790],jawOffset:[-6,7],tongueScale:.075,tonguePivot:[1318,806],tongueOffset:[-46,13],actions,jointCoverage:'One continuous shared-vertex body mesh; rounded neck root overlaps under head; padded jaw hinge; tongue root inside mouth. Whole-character mirror only.',partCount:4};
 save('rig.json',rig);save('parts-crops.json',result.parts.map(({data,...p})=>p));
 const refs=[];for(const action of ['Idle','Move','Attack','Hit'])for(const f of fs.readdirSync(path.join(R,'reference')).filter(f=>f.startsWith('1007_'+action+'_')).sort((a,b)=>+a.split('_')[2]-b.split('_')[2]))refs.push({action,frame:+f.split('_')[2],data:'data:image/png;base64,'+fs.readFileSync(path.join(R,'reference',f)).toString('base64')});
 fs.writeFileSync(path.join(R,'data.js'),'window.DATA='+JSON.stringify({rig,parts:result.parts,refs,master:result.master.data})+';');
 const m=JSON.parse(fs.readFileSync(path.join(R,'measurement.json'),'utf8'));m.masterSize=result.master.size;m.masterSourceBounds=result.master.sourceBounds;save('measurement.json',m);
 await browser.close();console.log(JSON.stringify({parts:result.parts.map(({data,...p})=>p),master:result.master.size}));
})().catch(e=>{console.error(e);process.exit(1)});
