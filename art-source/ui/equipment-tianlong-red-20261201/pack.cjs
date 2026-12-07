// Extend the approved equipment atlas with a warm red variant of its purple slot.
const fs = require('node:fs');
const path = require('node:path');
const {PNG} = require('playwright-core/lib/utilsBundle');
const original = PNG.sync.read(fs.readFileSync(path.join(__dirname,'../equipment-frame-reference-20261201/equipment-slot-art.png')));
const atlas = new PNG({width:original.width,height:600});
original.data.copy(atlas.data);
for(let y=0;y<192;y++){
    for(let x=0;x<192;x++){
        const from=((202+y)*original.width+2+x)*4;
        const to=((402+y)*atlas.width+402+x)*4;
        const [r,g,b,a]=original.data.subarray(from,from+4);
        // Retain the original dark outline, ivory glints, alpha and bevel shading.
        if(r>g && b>g){
            const light=Math.max(r,b),chroma=light-g;
            atlas.data.set([light,Math.max(0,Math.round(g-.04*chroma)),Math.max(0,Math.round(g-.09*chroma)),a],to);
        }else{
            original.data.copy(atlas.data,to,from,from+4);
        }
    }
}
fs.writeFileSync(path.join(__dirname,'equipment-slot-art.png'),PNG.sync.write(atlas));
