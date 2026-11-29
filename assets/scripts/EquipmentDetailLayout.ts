import { FooterButtonSize, MODAL_CONTENT_PADDING, MODAL_MIN_ACTION_HIT, MODAL_PAPER, RECYCLE_LAYOUT, SYSTEM_FOOTER_BUTTON, footerActionLayout, modalCloseMetrics, modalPadding, modalReferenceMetrics } from './PopupPresentation';

/** Coordinates measured from the user's 541 x 740 detail reference. */
export const DETAIL_REFERENCE={width:541,height:740,bodyWidth:489,bodyTop:58-46*.9,attributeTop:253,rowStep:66,rowHeight:54,basicHeading:278,basicRow:342,additionalHeading:428,additionalRow:492,footerAfterRows:140,maxCanvasWidth:.72} as const;
export function equipmentDetailWidth(){return DETAIL_REFERENCE.bodyWidth+2*MODAL_CONTENT_PADDING.horizontal;}

const PAIRED_ACTION_BUTTON:FooterButtonSize={...RECYCLE_LAYOUT,buttonWidth:254,buttonHeight:94,hitWidth:268};

export function equipmentDetailFooterButton(actionCount:number,shopPurchase=false):FooterButtonSize{
    if(shopPurchase)return SYSTEM_FOOTER_BUTTON;
    return actionCount===2?PAIRED_ACTION_BUTTON:RECYCLE_LAYOUT;
}

export function equipmentDetailContentLayout(basicCount:number,additionalCount:number,notice=false,actions:boolean|number=true){
    const basic=Math.max(1,Math.floor(basicCount)),additional=Math.max(0,Math.floor(additionalCount));
    const extraBasic=(basic-1)*DETAIL_REFERENCE.rowStep;
    const lastRow=additional?DETAIL_REFERENCE.additionalRow+extraBasic+(additional-1)*DETAIL_REFERENCE.rowStep:DETAIL_REFERENCE.basicRow+extraBasic;
    const attributeHeight=lastRow+DETAIL_REFERENCE.rowHeight/2-DETAIL_REFERENCE.attributeTop;
    const count=Number(actions),footerHeight=count?DETAIL_REFERENCE.footerAfterRows:0,noticeHeight=notice?24*1.8:0;
    const {top,bottom,horizontal}=modalPadding(equipmentDetailWidth());
    return {actions:count,padding:{top,bottom,left:horizontal,right:horizontal},additionalVisible:additional>0,additionalHeading:DETAIL_REFERENCE.additionalHeading+extraBasic,
        additionalRow:DETAIL_REFERENCE.additionalRow+extraBasic,attributeHeight,footerHeight,noticeHeight,
        naturalHeight:lastRow+DETAIL_REFERENCE.rowHeight/2-DETAIL_REFERENCE.bodyTop+footerHeight+noticeHeight};
}

/** Grow with real rows; overflow scrolls at the chosen smaller width instead of shrinking the text again. */
export function equipmentDetailModalLayout(screenWidth:number,screenHeight:number,cssPerWorld:number,content:ReturnType<typeof equipmentDetailContentLayout>,viewportHeight=screenHeight,button=equipmentDetailFooterButton(content.actions),costRowHeight=0){
    const {naturalHeight,footerHeight,noticeHeight,actions}=content;
    const panelWidth=equipmentDetailWidth(),bodyWidth=DETAIL_REFERENCE.bodyWidth;
    const density=Math.max(.001,cssPerWorld),ref=modalReferenceMetrics(screenWidth*density,viewportHeight*density);
    const {artwork,hit}=modalCloseMetrics(screenWidth,viewportHeight,density);
    const bottom=-screenHeight/2+(24+14)/density+hit,top=screenHeight/2-24/density;
    const preferred=screenWidth*density*DETAIL_REFERENCE.maxCanvasWidth/panelWidth;
    const paper=MODAL_PAPER.top+MODAL_PAPER.bottom;
    const available=(top-bottom)*density-ref.topGap-ref.bottomGap-(actions?(button.hitHeight??button.buttonHeight)*ref.unit:0);
    const heightFit=available/(371+costRowHeight+panelWidth*paper);
    const pixels=Math.max(.01,Math.min(preferred,heightFit));
    const scale=pixels/density,padding=modalPadding(panelWidth,pixels,ref),verticalPadding=padding.top+padding.bottom;
    const closeSize=hit/scale;
    const buttons=footerActionLayout(actions,bodyWidth,ref.unit/pixels,MODAL_MIN_ACTION_HIT/pixels,actions===2,button);
    const actionHeight=buttons.height+buttons.hitHeight-buttons.faceHeight;
    const usedFooter=footerHeight?Math.max(footerHeight,actionHeight+12)+costRowHeight:0;
    const maxHeight=Math.max(1,(top-bottom)/scale),height=Math.min(naturalHeight-footerHeight+usedFooter+verticalPadding,maxHeight);
    const innerHeight=height-verticalPadding;
    const attributeTop=DETAIL_REFERENCE.attributeTop-DETAIL_REFERENCE.bodyTop;
    const attributeViewportHeight=Math.max(1,innerHeight-attributeTop-usedFooter-noticeHeight);
    const centerY=(14/density+hit)/2,closeCenterY=centerY-height*scale/2-14/density-hit/2;
    return {scale,height,panelWidth,bodyWidth,padding,closeSize,closeArtworkSize:artwork/scale,attributeViewportHeight,centerY,closeCenterY,
        actionHeight,bodyHeight:innerHeight,usedFooter};
}
