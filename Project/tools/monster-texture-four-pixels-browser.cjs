// Reuse the complete actor/UI regression matrix without overwriting its historical evidence.
const fs=require('fs'),path=require('path'),Module=require('module');
let src=fs.readFileSync(path.join(__dirname,'monster-catalog-4x-browser.cjs'),'utf8');
src=src.replace("{R,A,P,REV,read,save}","{R,A,read,save}");
src=src.replace("const phase=process.argv[2]||'after'","const REV='monster-texture-four-pixels-20261105',P=path.join(R,'reports',REV),pixelphase=process.argv[2]||'after';const phase='after'");
src=src.replace('path.join(P,phase)','path.join(P,pixelphase)').replace("phase==='before'?[['chrome',390,844]]","pixelphase==='before'?[['chrome',390,844]]").replace("phase+'-browser-validation.json'","pixelphase+'-browser-validation.json'");
const receipts=JSON.parse(fs.readFileSync(path.join(__dirname,'../art-source/monsters/monster-texture-four-pixels-20261105/registration.json'),'utf8')).receipts;
src=src.replace("const expected=",`const textureReceipts=${JSON.stringify(receipts)};const expected=`);
src=src.replace('return{pixels:g.monsterPixels','return{textureSize:[v.skeleton.skeletonData.textures[0].width,v.skeleton.skeletonData.textures[0].height],pixels:g.monsterPixels');
src=src.replace('assert.deepEqual(live.pixels',"assert.deepEqual(live.textureSize,textureReceipts.find(t=>t.id===m.id)[pixelphase==='before'?'logicalAtlasSize':'size']);assert.deepEqual(live.pixels");
src=src.replace('monsters.push({id:m.id,','monsters.push({textureSize:live.textureSize,id:m.id,');
const m=new Module(__filename,module);m.filename=__filename;m.paths=module.paths;m._compile(src,__filename);
