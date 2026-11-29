import { BlockInputEvents, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { popupBounds, popupCenter, PopupPresentation } from './PopupPresentation';
import { uiNode } from './UiControls';
import { ModalTemplate, ModalTemplateAssets, MODAL_TOP, MODAL_BOTTOM, MODAL_SIDE } from './ModalTemplate';

// Coordinates in the supplied artwork, measured from its top-left corner.
const BODY_TOP=39, BODY_BOTTOM=1067, BODY_HEIGHT=BODY_BOTTOM-BODY_TOP;

export class ReferencePopup {
    readonly root:Node;readonly content:Node;
    private width:number;private height:number;
    private frame:SpriteFrame;
    private modal:ModalTemplate;
    private modalEnabled=false;
    get usableWidth(){return this.width-(this.modalEnabled?2*MODAL_SIDE:0);}
    setModalTemplate(assets:ModalTemplateAssets|null,title:string,onClose:()=>void){
        if(assets&&!this.modal)this.modal=new ModalTemplate(this.root,assets,title,onClose);
        this.modalEnabled=!!assets;this.root.getComponent(Sprite).enabled=!assets;
        if(this.modal){this.modal.root.active=!!assets;this.modal.heading.string=title;}
    }
    constructor(parent:Node,frame:SpriteFrame){
        this.width=frame.originalSize.width;this.height=frame.originalSize.height;
        this.root=uiNode('MainPopup',parent,0,0,this.width,this.height);
        this.root.addComponent(BlockInputEvents);
        const sprite=this.root.addComponent(Sprite);
        this.frame=frame.clone();this.frame.insetTop=BODY_TOP;this.frame.insetBottom=this.height-BODY_BOTTOM;
        sprite.spriteFrame=this.frame;sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        this.root.once(Node.EventType.NODE_DESTROYED,()=>this.frame.destroy());
        this.root.getComponent(UITransform).setContentSize(this.width,this.height);
        const clip=uiNode('ReferenceContentViewport',this.root,0,this.height/2-BODY_TOP-BODY_HEIGHT/2,this.width,BODY_HEIGHT);
        clip.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('Content',clip,0,BODY_HEIGHT/2);
    }
    layout(screenWidth:number,screenHeight:number,equipment:boolean,presentation:PopupPresentation){
        const area=popupBounds(screenHeight,presentation);
        if(this.modalEnabled){
            const panelHeight=this.height*(equipment?1.5:this.modal.heading.string==='商店'?.72:1);
            const bodyHeight=panelHeight-MODAL_TOP-MODAL_BOTTOM;
            this.root.getComponent(UITransform).setContentSize(this.width,panelHeight);
            this.modal.resize(this.width,panelHeight);this.modal.layout(screenWidth,screenHeight);
            const clip=this.content.parent;clip.setPosition(0,panelHeight/2-MODAL_TOP-bodyHeight/2);
            clip.getComponent(UITransform).setContentSize(this.usableWidth,bodyHeight);this.content.setPosition(0,bodyHeight/2);
            const contentScale=Math.min(this.usableWidth/720,equipment?BODY_HEIGHT/800:Infinity);
            this.content.setScale(contentScale,contentScale,1);return bodyHeight/contentScale;
        }
        const panelHeight=this.height*(equipment?1.5:1),bodyHeight=BODY_HEIGHT+panelHeight-this.height;
        const scale=Math.min(screenWidth/this.width,area.height/panelHeight);
        this.root.getComponent(UITransform).setContentSize(this.width,panelHeight);
        this.root.getComponent(Sprite).type=equipment?Sprite.Type.SLICED:Sprite.Type.SIMPLE;
        this.root.setScale(scale,scale,1);
        const height=panelHeight*scale;
        this.root.setPosition(0,popupCenter(presentation.anchor||'center',area.top,area.bottom,height));
        const clip=this.content.parent;
        clip.setPosition(0,panelHeight/2-BODY_TOP-bodyHeight/2);
        clip.getComponent(UITransform).setContentSize(this.width,bodyHeight);
        this.content.setPosition(0,bodyHeight/2);
        // Lists already scroll. Give the equipment preview, filters and first inventory row
        // their required space together; scale that page only to fit the original paper.
        const contentScale=Math.min(this.width/720,equipment?BODY_HEIGHT/800:Infinity);
        this.content.setScale(contentScale,contentScale,1);
        return bodyHeight/contentScale;
    }
}
