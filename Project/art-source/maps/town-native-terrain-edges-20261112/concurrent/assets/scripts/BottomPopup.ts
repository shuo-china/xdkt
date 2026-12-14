import { Node, tween, Tween, Vec3 } from 'cc';

// Both pieces use the same source pixels and scale, so their shared edge stays aligned.
export const SHELL_WIDTH=1207, SHELL_HEIGHT=1303, NAV_TOP=1096, NAV_HEIGHT=SHELL_HEIGHT-NAV_TOP;
export function shellScale(width:number,height:number){
    return Math.min(width/SHELL_WIDTH,(height-100)/SHELL_HEIGHT);
}
export function navigationHeight(width:number,height:number){
    return NAV_HEIGHT*shellScale(width,height);
}

/** Shared geometry for the five navigation pages, above the fixed bottom bar. */
export function popupPageLayout(viewportHeight:number){
    const top=viewportHeight/2-146,bottom=-viewportHeight/2+navigationHeight(720,viewportHeight);
    return {width:704,height:top-bottom,centerY:(top+bottom)/2};
}

export function bottomPopupCenter(viewportHeight:number,visibleHeight:number,viewportWidth:number){
    return -viewportHeight/2+navigationHeight(viewportWidth,viewportHeight)+visibleHeight/2;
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
