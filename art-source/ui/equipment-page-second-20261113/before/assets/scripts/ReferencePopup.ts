import { BlockInputEvents, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { popupBounds, popupCenter, PopupPresentation } from './PopupPresentation';
import { uiNode } from './UiControls';

// Coordinates in the supplied artwork, measured from its top-left corner.
const BODY_TOP=39, BODY_BOTTOM=1067, BODY_HEIGHT=BODY_BOTTOM-BODY_TOP;

export class ReferencePopup {
    readonly root:Node;readonly content:Node;
    private width:number;private height:number;
    constructor(parent:Node,frame:SpriteFrame){
        this.width=frame.originalSize.width;this.height=frame.originalSize.height;
        this.root=uiNode('MainPopup',parent,0,0,this.width,this.height);
        this.root.addComponent(BlockInputEvents);
        const sprite=this.root.addComponent(Sprite);
        sprite.spriteFrame=frame;sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        this.root.getComponent(UITransform).setContentSize(this.width,this.height);
        const clip=uiNode('ReferenceContentViewport',this.root,0,this.height/2-BODY_TOP-BODY_HEIGHT/2,this.width,BODY_HEIGHT);
        clip.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('Content',clip,0,BODY_HEIGHT/2);
    }
    layout(screenWidth:number,screenHeight:number,equipment:boolean,presentation:PopupPresentation){
        const area=popupBounds(screenHeight,presentation);
        const scale=Math.min(screenWidth/this.width,area.height/this.height);
        this.root.setScale(scale,scale,1);
        const height=this.height*scale;
        this.root.setPosition(0,popupCenter(presentation.anchor||'center',area.top,area.bottom,height));
        // Lists already scroll. Give the equipment preview, filters and first inventory row
        // their required space together; scale that page only to fit the original paper.
        const contentScale=Math.min(this.width/720,equipment?BODY_HEIGHT/800:Infinity);
        this.content.setScale(contentScale,contentScale,1);
        return BODY_HEIGHT/contentScale;
    }
}
