export type PopupAnchor='top'|'center'|'bottom';
export type PopupEntry='top'|'bottom'|'fade'|'none';
export interface PopupPresentation {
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
