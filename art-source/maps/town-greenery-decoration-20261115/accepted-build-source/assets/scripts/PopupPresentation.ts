export type PopupAnchor='top'|'center'|'bottom';
export type PopupEntry='top'|'bottom'|'fade'|'none';
export type PopupOrigin='navigation'|'npc'|'scene';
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
/** Adaptive panel in the usable area; close is anchored to the viewport, not panel height. */
export function modalAssemblyLayout(width:number,height:number,screenWidth:number,screenHeight:number,cssPerWorld=1){
    const density=Math.max(.01,cssPerWorld);
    const closeWorld=52/density,closeCenterY=-screenHeight/2+60/density;
    const bottom=closeCenterY+closeWorld/2+20/density,top=screenHeight/2-24/density;
    const scale=Math.max(.01,Math.min((screenWidth-32)/width,(top-bottom)/height));
    const centerY=(top+bottom)/2,closeSize=closeWorld/scale;
    return {scale,closeSize,centerY,closeCenterY,closeLocalY:(closeCenterY-centerY)/scale,totalHeight:height*scale+closeWorld+20/density};
}
