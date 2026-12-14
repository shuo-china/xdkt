const assert=require('node:assert/strict');
const {modalAssemblyLayout,modalContentWidth,modalPadding,RECYCLE_LAYOUT,RESOURCE_HEADING_WIDTH,MODAL_MIN_ACTION_HIT,actionButtonMetrics,travelModalLayout,popupBounds,popupCenter}=require('../assets/scripts/PopupPresentation.ts');
let checked=0;
for(const [cssWidth,cssHeight]of [[1280,900],[390,844],[320,844],[320,568]]){
    const hudWidth=720,hudHeight=720*cssHeight/Math.min(cssWidth,cssHeight*720/1280),density=cssHeight/hudHeight;
    for(const [width,height]of [[616,780],[664,620],[1207,789],[1207,1644],[1039,1514],[1093,1439],[1091,1442],[1161,1110],[1024,1536]]){
        const p=modalAssemblyLayout(width,height,hudWidth,hudHeight,density);
        const membershipArt=108*Math.min(hudWidth/852,hudHeight/1846)*density;
        for(const sized of [p,modalAssemblyLayout(width,height,hudWidth,hudHeight,density,96,.92)]){
            assert(Math.abs(sized.closeArtworkSize*sized.scale*density-membershipArt)<1e-8);
            assert(Math.abs(sized.closeSize*sized.scale*density-Math.max(membershipArt,44.5))<1e-8);
        }
        assert(p.scale>0&&Number.isFinite(p.scale));assert(width*p.scale<=hudWidth-32/density+1e-8);
        assert(p.totalHeight<=hudHeight-48/density+1e-8);assert(p.closeSize*p.scale*density>=44-1e-8);
        const top=p.centerY+height*p.scale/2,bottom=p.closeCenterY-p.closeSize*p.scale/2;
        assert(Math.abs((p.centerY-height*p.scale/2-p.closeCenterY-p.closeSize*p.scale/2)*density-14)<1e-8);
        assert(p.centerY-height*p.scale/2>=p.closeCenterY+p.closeSize*p.scale/2);
        assert(top<=hudHeight/2-24/density+1e-8&&bottom>=-hudHeight/2+24/density-1e-8);checked++;
    }
}
// Existing navigation geometry remains independent of the new assembly fitter.
assert.deepEqual(popupBounds(1280,{anchor:'bottom',topInset:100,bottomInset:96}),{bottom:-544,top:540,height:1084});
assert.equal(popupCenter('bottom',540,-544,1000),-44);
console.log('PASS modal assemblies: '+checked+' viewport/content pairs, safe bounds and 44 CSS px close targets');

// Exercise the tall-window case where the travel card reaches its width cap long before the viewport does.
const cardWidth=928, resourceHeading=62, resourceRow=92+2*24;
// Touch-target to card width ratios measured on both membership and bloodstone panels.
const npcHitRatios={'320x568':.494,'390x844':.414,'1280x900':.514};
for(const [width,height] of [[320,568],[390,844],[771,1571],[800,1280],[1280,900],[1280,1280],[1440,2560],[844,320]]){
    for(const upper of [328,434,560])for(const cost of [0,resourceHeading]){
        const rowHeight=cost?resourceRow*Math.min(width,height*720/1280,510)/1148:0;
        const {scale,bodyHeight,hitBottom,reference,closeSize,closeGap}=travelModalLayout(cardWidth,upper,cost,width,height,rowHeight);
        const bodyWidth=modalContentWidth(cardWidth)*scale;
        const {top,bottom}=modalPadding(cardWidth,scale,reference);
        const faceWidth=RECYCLE_LAYOUT.buttonWidth*reference.unit;
        assert(scale>0 && bodyHeight>=upper && reference.unit>0);
        assert(faceWidth<bodyWidth*.68,`Oversized travel button at ${width}x${height}`);
        const hitRatio=npcHitRatios[width+'x'+height];
        if(hitRatio){
            const expected=hitRatio*RECYCLE_LAYOUT.buttonWidth/RECYCLE_LAYOUT.hitWidth;
            assert(Math.abs(faceWidth/(cardWidth*scale)-expected)<.008,`Travel/NPC proportion at ${width}x${height}`);
        }
        if(cost)assert(RESOURCE_HEADING_WIDTH*reference.unit<=bodyWidth+.01,`Travel dividers outside the card at ${width}x${height}`);
        const faceHeight=actionButtonMetrics(Math.min(width,height*720/1280)).height;
        const touchHeight=Math.max(RECYCLE_LAYOUT.hitHeight*reference.unit,MODAL_MIN_ACTION_HIT,faceHeight);
        const faceBottom=hitBottom*scale-touchHeight+faceHeight;
        assert(faceBottom<=bodyHeight*scale+.01,`Travel action extends into the card padding at ${width}x${height}`);
        const assembly=(top+bodyHeight+bottom)*scale+closeSize+closeGap;
        assert(assembly<=height+.1,`Travel card or close clipped at ${width}x${height}`);
    }
}
console.log('PASS travel footer fits capped portrait cards, small phones and short landscape windows');
