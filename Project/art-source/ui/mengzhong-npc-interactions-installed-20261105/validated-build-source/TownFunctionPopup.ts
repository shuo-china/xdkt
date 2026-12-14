import { Node, Graphics, Color, BlockInputEvents, Sprite, UITransform } from 'cc';
import { TownFrames, townImage, townLabel, townNode, townTap } from './TownInteractionUi';

/** Reusable empty bottom sheet. Feature modules can mount their UI in content. */
export class TownFunctionPopup {
    readonly root:Node;
    readonly content:Node;
    private title:ReturnType<typeof townLabel>;
    constructor(parent:Node,frames:TownFrames,onClose:()=>void){
        this.root=townNode('TownFunctionPopup',parent,0,0,720,1280);
        const mask=this.root.addComponent(Graphics);mask.fillColor=new Color(0,0,0,140);
        mask.rect(-360,-640,720,1280);mask.fill();this.root.addComponent(BlockInputEvents);
        townTap(this.root,onClose);
        // BuildingUpgradePanel's original bg_panel1_new: top=152, bottom=160.
        const panel=townImage(frames,'panel','TownFunctionWindow',this.root,0,-270,664,620);
        panel.type=Sprite.Type.SLICED;panel.spriteFrame.insetTop=152;panel.spriteFrame.insetBottom=160;
        panel.node.addComponent(BlockInputEvents);
        this.title=townLabel('TownFunctionTitle',panel.node,'',0,268,34,480,58);
        const close=townNode('TownFunctionClose',panel.node,291,262,72,72);
        townImage(frames,'close','TownFunctionCloseIcon',close,0,0,43,43);townTap(close,onClose);
        this.content=townNode('TownFunctionContent',panel.node,0,-45,612,452);
        this.content.addComponent(BlockInputEvents);this.root.active=false;
    }
    show(title:string){
        const {width,height}=this.root.parent.getComponent(UITransform);
        this.root.getComponent(UITransform).setContentSize(width,height);
        const mask=this.root.getComponent(Graphics);mask.clear();mask.rect(-width/2,-height/2,width,height);mask.fill();
        const panel=this.root.getChildByName('TownFunctionWindow'),scale=Math.min(1,(width-24)/664,(height-48)/620);
        panel.setScale(scale,scale,1);panel.setPosition(0,-height/2+60+310*scale);
        this.title.string=title;this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
    }
    hide(){this.root.active=false;}
    destroy(){this.root.destroy();}
}
