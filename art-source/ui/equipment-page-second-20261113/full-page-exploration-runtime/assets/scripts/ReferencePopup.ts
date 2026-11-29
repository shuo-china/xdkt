import { BlockInputEvents, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { popupBounds, popupCenter, PopupPresentation } from './PopupPresentation';
import { uiNode } from './UiControls';

// Coordinates in the supplied artwork, measured from its top-left corner.
const BODY_TOP=39, BODY_BOTTOM=1067, BODY_HEIGHT=BODY_BOTTOM-BODY_TOP;

export class ReferencePopup {
    readonly root:Node;readonly content:Node;
    private width:number;private height:number;private clip:Node;private frame:SpriteFrame;
    constructor(parent:Node,frame:SpriteFrame){
        this.width=frame.originalSize.width;this.height=frame.originalSize.height;
        this.root=uiNode('MainPopup',parent,0,0,this.width,this.height);
        this.root.addComponent(BlockInputEvents);
        const sprite=this.root.addComponent(Sprite);
        this.frame=frame.clone();this.frame.insetTop=this.frame.insetBottom=20;
        this.frame.insetLeft=this.frame.insetRight=0;
        sprite.spriteFrame=this.frame;sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.type=Sprite.Type.SLICED;
        this.root.getComponent(UITransform).setContentSize(this.width,this.height);
        const clip=this.clip=uiNode('ReferenceContentViewport',this.root,0,this.height/2-BODY_TOP-BODY_HEIGHT/2,this.width,BODY_HEIGHT);
        clip.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('Content',clip,0,BODY_HEIGHT/2);
    }
    layout(screenWidth:number,screenHeight:number,equipment:boolean,presentation:PopupPresentation){
        const area=popupBounds(screenHeight,presentation);
        // The selected equipment composition has a taller page and fills the paper width.
        // Nine-slicing preserves the original 20px copper rods when that page grows.
        const nativeHeight=equipment?1440:this.height;
        const bodyHeight=equipment?nativeHeight-BODY_TOP-(this.height-BODY_BOTTOM):BODY_HEIGHT;
        const scale=Math.min(screenWidth/this.width,area.height/nativeHeight);
        this.root.getComponent(UITransform).setContentSize(this.width,nativeHeight);
        this.root.setScale(scale,scale,1);
        const height=nativeHeight*scale;
        this.root.setPosition(0,popupCenter(presentation.anchor||'center',area.top,area.bottom,height));
        this.clip.setPosition(0,nativeHeight/2-BODY_TOP-bodyHeight/2);
        this.clip.getComponent(UITransform).setContentSize(this.width,bodyHeight);
        this.content.setPosition(0,bodyHeight/2);
        const contentScale=this.width/720;
        this.content.setScale(contentScale,contentScale,1);
        return bodyHeight/contentScale;
    }
    destroy(){this.frame.destroy();}
}
