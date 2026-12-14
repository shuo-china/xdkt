const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const src=path.resolve(__dirname,'..'),revision=path.basename(src),P=path.resolve(src,'../../..'),out=path.resolve(P,'../outputs',revision);
const sharp=require('../../boss-home-four-crypts-20261213/tools/node_modules/sharp');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const original=path.join(src,'originals/footing.png');
(async()=>{
 const m=await sharp(original).metadata();assert(m.hasAlpha&&m.width===2172&&m.height===724);
 const result={source:'originals/footing.png',sha256:sha(original),frame:[m.width,m.height],pieces:[]};
 for(const [name,left,width] of [['west',134,592],['east',1480,550]]){
  const file=path.join(out,name+'.png'),box={left,top:326,width,height:110};
  const packed=await sharp(original).extract(box).resize({width:Math.round(width/2)}).png({compressionLevel:9}).toFile(file);
  assert.equal(packed.channels,4);result.pieces.push({name,box,frame:[packed.width,packed.height],sha256:sha(file),bytes:packed.size});
 }
 const dust=path.join(src,'originals/dust.png'),file=path.join(out,'dust.png'),box={left:174,top:283,width:1844,height:188};
 const dim=await sharp(dust).extract(box).resize({width:650}).png({compressionLevel:9}).toFile(file);
 assert.equal(dim.channels,4);
 result.dust={source:'originals/dust.png',sourceSha256:sha(dust),name:'dust',box,frame:[dim.width,dim.height],sha256:sha(file),bytes:dim.size};
 fs.writeFileSync(path.join(out,'packing.json'),JSON.stringify(result,null,2)+'\n');console.log(result);
})().catch(e=>{console.error(e);process.exitCode=1});
