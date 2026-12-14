/** Coordinates measured from the user's 541 x 740 detail reference. */
export const DETAIL_REFERENCE={width:541,height:740,attributeTop:253,rowStep:66,rowHeight:54,basicHeading:278,basicRow:342,additionalHeading:428,additionalRow:492,footerAfterRows:140,shellBottomAllowance:14,maxCanvasWidth:.72} as const;
export const DETAIL_PADDING={top:100,right:28,bottom:28,left:28} as const;
export const DETAIL_OUTER_WIDTH=DETAIL_REFERENCE.width+DETAIL_PADDING.left+DETAIL_PADDING.right;

export function equipmentDetailContentLayout(basicCount:number,additionalCount:number,notice=false){
    const basic=Math.max(1,Math.floor(basicCount)),additional=Math.max(0,Math.floor(additionalCount));
    const extraBasic=(basic-1)*DETAIL_REFERENCE.rowStep;
    const lastRow=additional?DETAIL_REFERENCE.additionalRow+extraBasic+(additional-1)*DETAIL_REFERENCE.rowStep:DETAIL_REFERENCE.basicRow+extraBasic;
    const attributeHeight=lastRow+DETAIL_REFERENCE.rowHeight/2-DETAIL_REFERENCE.attributeTop;
    return {additionalVisible:additional>0,additionalHeading:DETAIL_REFERENCE.additionalHeading+extraBasic,
        additionalRow:DETAIL_REFERENCE.additionalRow+extraBasic,attributeHeight,
        naturalHeight:lastRow+DETAIL_REFERENCE.rowHeight/2+DETAIL_REFERENCE.footerAfterRows+DETAIL_REFERENCE.shellBottomAllowance+(notice?30:0)};
}

/** Grow with real rows; overflow scrolls at the chosen smaller width instead of shrinking the text again. */
export function equipmentDetailModalLayout(screenWidth:number,screenHeight:number,cssPerWorld:number,naturalHeight:number){
    const verticalPadding=DETAIL_PADDING.top+DETAIL_PADDING.bottom;
    const density=Math.max(.001,cssPerWorld),closeMinimum=52/density,minimumHeight=511+verticalPadding;
    const closeCenterY=-screenHeight/2+60/density,bottom=closeCenterY+closeMinimum/2+20/density,top=screenHeight/2-24/density;
    const scale=Math.max(.01,Math.min(screenWidth*DETAIL_REFERENCE.maxCanvasWidth/DETAIL_OUTER_WIDTH,(top-bottom)/minimumHeight));
    const closeSize=closeMinimum/scale;
    const maxHeight=Math.max(1,(top-bottom)/scale),height=Math.min(naturalHeight+verticalPadding,maxHeight);
    const innerHeight=height-verticalPadding;
    const attributeViewportHeight=Math.max(1,innerHeight-DETAIL_REFERENCE.attributeTop-DETAIL_REFERENCE.footerAfterRows-DETAIL_REFERENCE.shellBottomAllowance);
    return {scale,height,closeSize,attributeViewportHeight,centerY:(top+bottom)/2,closeCenterY,
        actionHeight:Math.max(96,44/(Math.max(.001,cssPerWorld)*scale)),actionY:innerHeight-58-DETAIL_REFERENCE.shellBottomAllowance};
}
