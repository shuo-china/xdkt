import { actionButtonMetrics, FooterButtonSize, MODAL_MIN_ACTION_HIT, MODAL_PAPER, RECYCLE_LAYOUT, SYSTEM_FOOTER_BUTTON, footerActionLayout, modalCloseMetrics, modalPadding, modalReferenceMetrics } from './PopupPresentation';

/** Body coordinates are measured down from the content origin inside the shared modal. */
export const DETAIL_REFERENCE={
    width:809,height:1050,bodyWidth:550,bodyTop:44,maxCanvasWidth:.78,
    hero:{x:-210,size:256,y:164,weaponRatio:.62},
    identity:{left:-36,width:374,nameY:82,nameSize:68,kindY:177,levelY:244,metadataSize:43},
    dividerY:321,attributeWidth:676,attributeTop:345,
    rowStep:92,rowHeight:79,basicHeading:385,basicRow:474,
    additionalHeading:577,additionalRow:668,footerAfterRows:180,
} as const;
export function equipmentDetailWidth(){return DETAIL_REFERENCE.width;}

const PAIRED_ACTION_BUTTON:FooterButtonSize={...RECYCLE_LAYOUT,buttonWidth:254,buttonHeight:94,hitWidth:268};
const ACTION_TOP_GAP=75;
const EXCEPTIONAL_ACTION_TOP_GAP=55;
// The approved two-button and three-button strips have different proportions.
const OWNED_FOOTER_PAIR={gap:27,lockShare:.344};
const OWNED_FOOTER_HANDS={gap:21,lockShare:.304};
const OWNED_DETAIL_REFERENCE={...DETAIL_REFERENCE,bodyWidth:660};

export function equipmentDetailFooterButton(actionCount:number,shopPurchase=false):FooterButtonSize{
    if(shopPurchase)return SYSTEM_FOOTER_BUTTON;
    return actionCount===2?PAIRED_ACTION_BUTTON:RECYCLE_LAYOUT;
}

export function equipmentDetailContentLayout(basicCount:number,additionalCount:number,notice=false,actions:boolean|number=true,hasLock=false){
    const reference=hasLock?OWNED_DETAIL_REFERENCE:DETAIL_REFERENCE;
    const basic=Math.max(1,Math.floor(basicCount)),additional=Math.max(0,Math.floor(additionalCount));
    const extraBasic=(basic-1)*reference.rowStep;
    const lastRow=additional?reference.additionalRow+extraBasic+(additional-1)*reference.rowStep:reference.basicRow+extraBasic;
    const attributeHeight=lastRow+reference.rowHeight/2-reference.attributeTop;
    const count=Number(actions),footerHeight=count?reference.footerAfterRows:0,noticeHeight=notice?24*1.8:0;
    const {top,bottom,horizontal}=modalPadding(equipmentDetailWidth());
    return {actions:count,hasLock,reference,padding:{top,bottom,left:horizontal,right:horizontal},additionalVisible:additional>0,additionalHeading:reference.additionalHeading+extraBasic,
        additionalRow:reference.additionalRow+extraBasic,attributeHeight,footerHeight,noticeHeight,
        naturalHeight:lastRow+reference.rowHeight/2-reference.bodyTop+footerHeight+noticeHeight};
}

/** Grow with real rows; overflow scrolls at the chosen smaller width instead of shrinking the text again. */
export function equipmentDetailModalLayout(screenWidth:number,screenHeight:number,cssPerWorld:number,content:ReturnType<typeof equipmentDetailContentLayout>,viewportHeight=screenHeight,button=equipmentDetailFooterButton(content.actions),costCssHeight=0){
    const {naturalHeight,footerHeight,noticeHeight,actions,hasLock,reference}=content;
    const panelWidth=equipmentDetailWidth(),bodyWidth=reference.bodyWidth;
    const density=Math.max(.001,cssPerWorld),ref=modalReferenceMetrics(screenWidth*density,viewportHeight*density);
    const {artwork,hit}=modalCloseMetrics(screenWidth,viewportHeight,density);
    const bottom=-screenHeight/2+(24+14)/density+hit,top=screenHeight/2-24/density;
    const preferred=screenWidth*density*reference.maxCanvasWidth/panelWidth;
    const paper=MODAL_PAPER.top+MODAL_PAPER.bottom;
    const actionFaceHeight=actionButtonMetrics(screenWidth*density,button.faceSize).height;
    const footerFace=actions?actionFaceHeight:0;
    const available=(top-bottom)*density-ref.topGap-ref.bottomGap-footerFace-costCssHeight;
    const firstVisibleRowsBottom=(content.additionalVisible?reference.additionalRow:reference.basicRow)+reference.rowHeight/2-reference.bodyTop;
    const actionTopGap=content.additionalVisible?EXCEPTIONAL_ACTION_TOP_GAP:ACTION_TOP_GAP;
    const heightFit=available/(firstVisibleRowsBottom+panelWidth*paper+(actions&&!costCssHeight?actionTopGap:0));
    const pixels=Math.max(.01,Math.min(preferred,heightFit));
    const scale=pixels/density,padding=modalPadding(panelWidth,pixels,ref),verticalPadding=padding.top+padding.bottom;
    const closeSize=hit/scale;
    const buttons=footerActionLayout(actions,bodyWidth,ref.unit/pixels,MODAL_MIN_ACTION_HIT/pixels,actions===2,button);
    const {gap,lockShare}=actions===2?OWNED_FOOTER_HANDS:OWNED_FOOTER_PAIR;
    const faceHeight=actionFaceHeight/pixels;
    const lockFooter=hasLock?{gap,faceHeight,
        hitHeight:Math.max(faceHeight,MODAL_MIN_ACTION_HIT/pixels),
        lockWidth:(bodyWidth-actions*gap)*lockShare}:null;
    const actionHeight=lockFooter?.hitHeight??(buttons.height+buttons.hitHeight-buttons.faceHeight);
    // Leave room above the painted button and keep its full tap target clear of the previous row.
    const usedFooter=footerHeight?(costCssHeight?Math.max(actionHeight,faceHeight+costCssHeight/pixels)
        : Math.max(faceHeight+actionTopGap,actionHeight+12)):0;
    const maxHeight=Math.max(1,(top-bottom)/scale),height=Math.min(naturalHeight-footerHeight+usedFooter+verticalPadding,maxHeight);
    const innerHeight=height-verticalPadding;
    const attributeTop=reference.attributeTop-reference.bodyTop;
    const attributeViewportHeight=Math.max(1,innerHeight-attributeTop-usedFooter-noticeHeight);
    const centerY=(14/density+hit)/2,closeCenterY=centerY-height*scale/2-14/density-hit/2;
    return {scale,height,panelWidth,bodyWidth,padding,closeSize,closeArtworkSize:artwork/scale,attributeViewportHeight,centerY,closeCenterY,
        actionHeight,bodyHeight:innerHeight,usedFooter,lockFooter};
}
