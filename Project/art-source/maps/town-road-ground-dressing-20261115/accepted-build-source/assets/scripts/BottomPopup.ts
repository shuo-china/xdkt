import { popupCenter } from './PopupPresentation';

export function popupPageLayout(viewportHeight:number,bottomInset=96){
    const top=viewportHeight/2-146,bottom=-viewportHeight/2+bottomInset;
    return {width:704,height:top-bottom,centerY:(top+bottom)/2};
}

export function bottomPopupCenter(viewportHeight:number,visibleHeight:number,bottomInset:number){
    return popupCenter('bottom',viewportHeight/2,-viewportHeight/2+bottomInset,visibleHeight);
}
