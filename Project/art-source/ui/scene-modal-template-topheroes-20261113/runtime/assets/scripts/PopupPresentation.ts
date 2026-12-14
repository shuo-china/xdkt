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
/** Fit the surface plus its detached close target, in actual HUD and CSS units. */
export function modalAssemblyLayout(width:number,height:number,screenWidth:number,screenHeight:number,cssPerWorld=1){
    const minimumClose=44/cssPerWorld;
    const designClose=width*.145;
    const scale=Math.max(.01,Math.min((screenWidth-32)/width,(screenHeight-48)/(height+designClose+18),(screenHeight-48-minimumClose)/(height+18)));
    const closeSize=Math.max(designClose,minimumClose/scale),extra=(closeSize+18)*scale;
    return {scale,closeSize,centerY:extra/2,totalHeight:height*scale+extra};
}
