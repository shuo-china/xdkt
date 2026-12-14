import { BlockInputEvents, Mask, Node, Sprite, UITransform } from 'cc';
import { MODAL_PAPER, modalContentWidth, PopupPresentation } from './PopupPresentation';
import { PopupSkin } from './PopupSkin';
import { uiNode } from './UiControls';
import { layoutDockedPanel, ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import type { PopupPage } from './core/ProjectUIState';

// Fit three full inventory rows below the showcase and category bar.
const EQUIPMENT_DOCKED_HEIGHT=1768;
const EQUIPMENT_MODAL_HEIGHT=1802;

export class ReferencePopup {
    readonly root:Node;readonly content:Node;readonly modal:ModalTemplate;
    private readonly width:number;private readonly height:number;
    private readonly paper:Sprite;
    get usableWidth(){return this.modal.root.active?modalContentWidth(this.width):this.width;}
    constructor(parent:Node,skin:PopupSkin,assets:ModalTemplateAssets,onClose:()=>void){
        this.width=skin.navigationPaper.originalSize.width;
        this.height=skin.navigationPaper.originalSize.height;
        this.root=uiNode('MainPopup',parent,0,0,this.width,this.height);this.root.addComponent(BlockInputEvents);
        this.paper=skin.attachNavigationPaper(this.root);
        this.modal=new ModalTemplate(this.root,assets,'',onClose);
        const clip=uiNode('ReferenceContentViewport',this.root);clip.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('Content',clip);
    }
    layout(screenWidth:number,screenHeight:number,page:PopupPage,presentation:PopupPresentation={},logicalHeight?:number,catalog=false){
        const docked=presentation.origin==='navigation';
        const warehouse=page==='warehouse'||page==='warehouse-preview';
        const equipment=page==='equipment',skills=page==='skills',shop=page==='shop'&&!catalog,recycle=page==='recycle';
        this.paper.enabled=docked;
        this.modal.root.active=!docked;
        this.modal.close.active=!docked;
        const {insetTop,insetBottom}=this.paper.spriteFrame;
        let top=0,bottom=0;
        let panelHeight=shop?1080:this.height*(skills?1.12:catalog?1.35:1);
        if(docked){
            top=skills?28:insetTop;
            bottom=insetBottom;
            panelHeight=shop?1040:this.height;
            if(skills)panelHeight=Math.max(600*this.width/720,logicalHeight*this.width/720+top+bottom);
            this.paper.type=equipment||shop||skills||recycle?Sprite.Type.SLICED:Sprite.Type.SIMPLE;
        }
        if(recycle&&logicalHeight!==undefined)panelHeight=top+bottom+logicalHeight*this.usableWidth/720;
        if(equipment)panelHeight=docked?EQUIPMENT_DOCKED_HEIGHT:EQUIPMENT_MODAL_HEIGHT;
        const contentScale=Math.min(this.usableWidth/720,equipment?1028/800:Infinity);
        // Warehouse measures equal insets from the gold lines, not from the outer frame.
        if(warehouse&&!docked&&logicalHeight!==undefined){
            const gap=this.width*.045;
            top=this.width*MODAL_PAPER.top+gap;
            bottom=this.width*MODAL_PAPER.bottom+gap;
            panelHeight=top+logicalHeight*contentScale+bottom;
        }
        this.root.getComponent(UITransform).setContentSize(this.width,panelHeight);
        if(docked){
            layoutDockedPanel(this.root,screenWidth,screenHeight,presentation);
        }else{
            this.modal.resize(this.width,panelHeight);
            if(warehouse&&logicalHeight!==undefined)this.modal.layout(screenWidth,screenHeight);
            else{
                this.modal.layout(screenWidth,screenHeight,1,logicalHeight===undefined?undefined:Math.max(1,logicalHeight)*contentScale,shop||warehouse?Infinity:panelHeight);
                panelHeight=this.root.getComponent(UITransform).height;
                ({top,bottom}=this.modal.padding);
            }
        }
        const bodyHeight=panelHeight-top-bottom;
        const clip=this.content.parent;
        clip.setParent(docked?this.root:this.modal.content);
        clip.setPosition(0,docked?panelHeight/2-top-bodyHeight/2:this.modal.padding.top-top-bodyHeight/2);
        clip.getComponent(UITransform).setContentSize(this.usableWidth,bodyHeight);this.content.setPosition(0,bodyHeight/2);
        this.content.setScale(contentScale,contentScale,1);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.content.getComponent(UITransform).setContentSize(this.usableWidth/contentScale,bodyHeight/contentScale);
        return bodyHeight/contentScale;
    }
}
