const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sharp=require('../../boss-home-four-crypts-20261213/tools/node_modules/sharp');
const src=path.resolve(__dirname,'..'),id=path.basename(src),P=path.resolve(__dirname,'../../../..'),out=path.resolve(P,'../outputs',id);
const art=path.join(src,'originals/timber.png'),file=path.join(out,'gate.png');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async()=>{
 const {data,info:{width:w,height:h,channels}}=await sharp(art).raw().toBuffer({resolveWithObject:true});
 assert.equal(channels,4);let left=w,top=h,right=-1,bottom=-1,clear=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const a=data[(y*w+x)*4+3];
  if(a<=16){clear++;continue}
  left=Math.min(x,left);top=Math.min(y,top);right=Math.max(right,x);bottom=Math.max(bottom,y)
 }
 assert(clear>w*h*.1);
 const crop={left,top,width:right-left+1,height:bottom-top+1};
 const frame={width:960,height:Math.round(crop.height*960/crop.width)};
 assert(Math.abs(crop.width/crop.height/(frame.width/frame.height)-1)<.05);
 await sharp(art).extract(crop).resize({...frame,fit:'fill',kernel:'lanczos3'}).png({compressionLevel:9}).toFile(file);
 const meta=await sharp(file).metadata();assert(meta.hasAlpha&&meta.width===frame.width&&meta.height===frame.height);
 const record={source:[w,h],sourceSha256:sha(art),crop,frame,sha256:sha(file),alpha:meta.hasAlpha,bytes:fs.statSync(file).size};
 fs.writeFileSync(path.join(out,'packing.json'),JSON.stringify(record,null,2)+'\n');
 console.log(record)
})().catch(e=>{console.error(e);process.exitCode=1})
