export type PopupAnchor='top'|'center'|'bottom';
export type PopupEntry='top'|'bottom'|'fade'|'none';
export type PopupOrigin='navigation'|'npc'|'scene';
/** Top measured on the membership card, bottom on the recycle card. */
export const MODAL_CONTENT_PADDING = { horizontal: 76, top: 172, bottom: 92 } as const;
// Straight inner gold lines in the 991 x 1469 sliced card.
export const MODAL_PAPER = {top:165/991, bottom:59/991, side:35/991} as const;
export interface FooterButtonSize {buttonWidth:number;buttonHeight:number;buttonFont:number;hitWidth?:number;hitHeight?:number;}
export const SYSTEM_FOOTER_BUTTON:FooterButtonSize={buttonWidth:482,buttonHeight:115,buttonFont:52};
export const RECYCLE_LAYOUT = {width:1024,height:1636,bodyWidth:884,buttonWidth:426,buttonHeight:102,
    buttonFont:46,hitWidth:448,hitHeight:107,resourceGap:29.5,buttonGap:24} as const;
export const MODAL_MIN_ACTION_HIT=44.5;
export const RESOURCE_HEADING_WIDTH=686;
const MEMBERSHIP_CARD_WIDTH=817;

/** Physical CSS pixels shared by all presentations, including the full-width world map. */
export function modalReferenceMetrics(viewportWidth:number,viewportHeight:number){
    const width=Math.min(viewportWidth,viewportHeight*720/1280);
    const membership=modalCloseMetrics(width,viewportHeight,1).referenceScale;
    const recycle=modalAssemblyLayout(RECYCLE_LAYOUT.width,RECYCLE_LAYOUT.height,width,viewportHeight).scale;
    return {
        membershipCardWidth:MEMBERSHIP_CARD_WIDTH*membership,
        topGap:(MODAL_CONTENT_PADDING.top-MEMBERSHIP_CARD_WIDTH*MODAL_PAPER.top)*membership,
        bottomGap:(MODAL_CONTENT_PADDING.bottom-RECYCLE_LAYOUT.width*MODAL_PAPER.bottom)*recycle,
        unit:recycle*modalContentWidth(RECYCLE_LAYOUT.width)/RECYCLE_LAYOUT.bodyWidth,
    };
}
export function modalPadding(width:number,cssScale=1,reference?:ReturnType<typeof modalReferenceMetrics>):{horizontal:number;top:number;bottom:number}{
    return {horizontal:MODAL_CONTENT_PADDING.horizontal,
        top:reference?width*MODAL_PAPER.top+reference.topGap/cssScale:width*MODAL_CONTENT_PADDING.top/MEMBERSHIP_CARD_WIDTH,
        bottom:reference?width*MODAL_PAPER.bottom+reference.bottomGap/cssScale:width*MODAL_CONTENT_PADDING.bottom/RECYCLE_LAYOUT.width};
}
export function footerActionLayout(count:number,width:number,unit:number,minHit:number,keepRow=false,button:FooterButtonSize=RECYCLE_LAYOUT){
    const columns=keepRow?Math.max(1,count):1;
    const touchWidth=button.hitWidth??button.buttonWidth;
    const gapSize=RECYCLE_LAYOUT.buttonGap;
    const scale=Math.min(unit,width/(columns*touchWidth+(columns-1)*gapSize)),hitWidth=touchWidth*scale;
    const faceWidth=button.buttonWidth*scale,faceHeight=button.buttonHeight*scale;
    const gap=gapSize*scale;
    const hitHeight=Math.max((button.hitHeight??button.buttonHeight)*scale,minHit);
    const stacked=!keepRow&&count>1&&count*hitWidth+(count-1)*gap>width;
    return {scale,faceWidth,faceHeight,hitWidth,hitHeight,gap,stacked,height:count?faceHeight+(stacked?(count-1)*(hitHeight+gap):0):0};
}

export function modalContentWidth(panelWidth:number){
    return Math.max(1,panelWidth-2*MODAL_CONTENT_PADDING.horizontal);
}

/** Fit the travel card in CSS pixels, using the same footer proportions as the NPC body. */
export function travelModalLayout(panelWidth:number,upperHeight:number,resourceHeight:number,viewportWidth:number,viewportHeight:number){
    const reference=modalReferenceMetrics(viewportWidth,viewportHeight),closeSize=52,closeGap=14;
    reference.bottomGap=Math.min(reference.bottomGap,6);
    const footerUnit=Math.min(panelWidth*reference.unit/Math.max(.001,reference.membershipCardWidth),
        modalContentWidth(panelWidth)/RESOURCE_HEADING_WIDTH);
    const bodyAboveAction=upperHeight+(RECYCLE_LAYOUT.resourceGap+resourceHeight)*footerUnit;
    const touchHeight=RECYCLE_LAYOUT.hitHeight*footerUnit;
    const aboveAction=bodyAboveAction+panelWidth*(MODAL_PAPER.top+MODAL_PAPER.bottom);
    const available=viewportHeight-48-closeSize-closeGap-reference.topGap-reference.bottomGap;
    // Reserve the whole touch target, also in landscape.
    const scale=Math.max(.01,Math.min(viewportWidth*.76/panelWidth,360/panelWidth,
        available/(aboveAction+touchHeight),(available-MODAL_MIN_ACTION_HIT)/aboveAction));
    const hitBottom=bodyAboveAction+Math.max(touchHeight,MODAL_MIN_ACTION_HIT/scale);
    // The invisible lower part of the touch target can use the card's bottom padding.
    const bottomPadding=panelWidth*MODAL_PAPER.bottom+reference.bottomGap/scale;
    const bodyHeight=Math.max(bodyAboveAction+RECYCLE_LAYOUT.buttonHeight*footerUnit,hitBottom-bottomPadding);
    return {scale,bodyHeight,hitBottom,reference:{...reference,unit:footerUnit*scale},closeSize,closeGap};
}

export interface PopupPresentation {
    /** Inherited by child panels; positioning does not identify the opening source. */
    origin?:PopupOrigin;
    anchor?:PopupAnchor;
    /** @deprecated Entry hints from older callers are ignored. Popups appear at their anchor immediately. */
    enterFrom?:PopupEntry;
    topInset?:number;
    bottomInset?:number|(()=>number);
}
export function popupBounds(height:number,presentation:PopupPresentation){
    const inset=presentation.bottomInset;
    const bottom=-height/2+(typeof inset==='function'?inset():inset||0);
    const top=height/2-(presentation.topInset||0);
    return {bottom,top,height:Math.max(1,top-bottom)};
}
export function popupCenter(anchor:PopupAnchor,top:number,bottom:number,panelHeight:number){
    if(anchor==='top')return top-panelHeight/2;
    if(anchor==='bottom')return bottom+panelHeight/2;
    return (top+bottom)/2;
}
export const MEMBERSHIP_REFERENCE_WIDTH=852;
/** The membership atlas has a 108-unit close in an 852 × 1846 reference viewport. */
export function modalCloseMetrics(screenWidth:number,screenHeight:number,cssPerWorld:number){
    const referenceScale=Math.min(screenWidth/MEMBERSHIP_REFERENCE_WIDTH,screenHeight/1846);
    const artwork=108*referenceScale;
    return {referenceScale,artwork,hit:Math.max(artwork,44.5/cssPerWorld)};
}
/** Size the close against the full viewport, then fit the assembly above the footer. */
export function modalAssemblyLayout(width:number,height:number,screenWidth:number,screenHeight:number,cssPerWorld=1,footer=0,scaleFactor=1){
    const density=Math.max(.01,cssPerWorld);
    const {artwork,hit:closeWorld}=modalCloseMetrics(screenWidth,screenHeight,density);
    const gap=14/density,margin=24/density;
    const scale=Math.max(.01,Math.min((screenWidth-32/density)/width,(screenHeight-footer-2*margin-gap-closeWorld)/height))*scaleFactor;
    const totalHeight=height*scale+gap+closeWorld;
    const centerY=(gap+closeWorld)/2,closeCenterY=centerY-height*scale/2-gap-closeWorld/2;
    const closeSize=closeWorld/scale;
    return {scale,closeSize,closeArtworkSize:artwork/scale,centerY,closeCenterY,closeLocalY:(closeCenterY-centerY)/scale,totalHeight};
}
