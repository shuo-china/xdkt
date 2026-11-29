import { BlockInputEvents, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { BottomPopupMotion, bottomPopupCenter, NAV_TOP, SHELL_WIDTH, shellScale } from './BottomPopup';
import { uiNode } from './PopupSkin';

// Coordinates in the supplied artwork, measured from its top-left corner.
const BODY_TOP=39, BODY_BOTTOM=1067, BODY_HEIGHT=BODY_BOTTOM-BODY_TOP;

export class ReferencePopup {
    readonly root:Node;readonly content:Node;
    private motion:BottomPopupMotion;
    constructor(parent:Node,frame:SpriteFrame){
        this.root=uiNode('MainPopup',parent,0,0,SHELL_WIDTH,NAV_TOP);
        this.root.addComponent(BlockInputEvents);
        const sprite=this.root.addComponent(Sprite);
        sprite.spriteFrame=frame;sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        this.root.getComponent(UITransform).setContentSize(SHELL_WIDTH,NAV_TOP);
        const clip=uiNode('ReferenceContentViewport',this.root,0,NAV_TOP/2-BODY_TOP-BODY_HEIGHT/2,SHELL_WIDTH,BODY_HEIGHT);
        clip.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('Content',clip,0,BODY_HEIGHT/2);
        this.motion=new BottomPopupMotion(this.root);
    }
    show(){this.motion.show();}
    stop(){this.motion.stop();}
    layout(screenWidth:number,screenHeight:number,equipment:boolean){
        const scale=shellScale(screenWidth,screenHeight);
        this.root.setScale(scale,scale,1);
        const height=NAV_TOP*scale;
        this.motion.layout(screenHeight,height,bottomPopupCenter(screenHeight,height,screenWidth));
        // Lists already scroll. Give the equipment preview, filters and first inventory row
        // their required space together; scale that page only to fit the original paper.
        const contentScale=Math.min(SHELL_WIDTH/720,equipment?BODY_HEIGHT/800:Infinity);
        this.content.setScale(contentScale,contentScale,1);
        return BODY_HEIGHT/contentScale;
    }
}
