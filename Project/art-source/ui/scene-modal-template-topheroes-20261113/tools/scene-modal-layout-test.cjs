const assert=require('node:assert/strict');
const {modalAssemblyLayout,popupBounds,popupCenter}=require('../assets/scripts/PopupPresentation.ts');
let checked=0;
for(const [cssWidth,cssHeight]of [[1280,900],[390,844],[320,844],[320,568]]){
    const hudWidth=720,hudHeight=720*cssHeight/Math.min(cssWidth,cssHeight*720/1280),density=cssHeight/hudHeight;
    for(const [width,height]of [[616,780],[664,620],[1207,789],[1207,1644],[1039,1514],[1093,1439],[1091,1442],[1161,1110],[1024,1536]]){
        const p=modalAssemblyLayout(width,height,hudWidth,hudHeight,density);
        assert(p.scale>0&&Number.isFinite(p.scale));assert(width*p.scale<=hudWidth-32+1e-8);
        assert(p.totalHeight<=hudHeight-48+1e-8);assert(p.closeSize*p.scale*density>=44-1e-8);
        const top=p.centerY+height*p.scale/2,bottom=p.centerY-height*p.scale/2-(p.closeSize+18)*p.scale;
        assert(top<=hudHeight/2-24+1e-8&&bottom>=-hudHeight/2+24-1e-8);checked++;
    }
}
// Existing navigation geometry remains independent of the new assembly fitter.
assert.deepEqual(popupBounds(1280,{anchor:'bottom',topInset:100,bottomInset:96}),{bottom:-544,top:540,height:1084});
assert.equal(popupCenter('bottom',540,-544,1000),-44);
console.log('PASS modal assemblies: '+checked+' viewport/content pairs, safe bounds and 44 CSS px close targets');
