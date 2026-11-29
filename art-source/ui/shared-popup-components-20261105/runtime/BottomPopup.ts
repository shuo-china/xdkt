import { Node, tween, Tween, Vec3 } from 'cc';
import { BOTTOM_NAVIGATION } from './BottomNavigation';

/** Shared geometry for the five navigation pages, above the fixed bottom bar. */
export function popupPageLayout(viewportHeight:number){
    const top=viewportHeight/2-146,bottom=-viewportHeight/2+BOTTOM_NAVIGATION.height;
    return {width:704,height:top-bottom,centerY:(top+bottom)/2};
}

export function bottomPopupCenter(viewportHeight:number,visibleHeight:number){
    return -viewportHeight/2+BOTTOM_NAVIGATION.height+visibleHeight/2;
}

/** One entry lifecycle for standard shells and panels with their own painted skin. */
export class BottomPopupMotion {
    private pending=false;private moving=false;
    private geometry:{viewport:number;height:number;y:number}|null=null;
    constructor(private panel:Node){}
    show(){this.stop();this.pending=true;}
    layout(viewportHeight:number,visibleHeight:number,targetY:number){
        const same=this.geometry?.viewport===viewportHeight&&this.geometry.height===visibleHeight&&this.geometry.y===targetY;
        this.geometry={viewport:viewportHeight,height:visibleHeight,y:targetY};
        // Refresh/layout may run repeatedly during entry; do not cut the slide short.
        if(this.moving&&same&&!this.pending)return;
        Tween.stopAllByTarget(this.panel);this.moving=false;
        if(this.pending){
            this.pending=false;this.moving=true;
            this.panel.setPosition(0,-viewportHeight/2-visibleHeight/2-12);
            tween(this.panel).to(.2,{position:new Vec3(0,targetY,0)},{easing:'sineOut'})
                .call(()=>{this.moving=false;}).start();
        }else this.panel.setPosition(0,targetY);
    }
    stop(){Tween.stopAllByTarget(this.panel);this.pending=false;this.moving=false;}
}
