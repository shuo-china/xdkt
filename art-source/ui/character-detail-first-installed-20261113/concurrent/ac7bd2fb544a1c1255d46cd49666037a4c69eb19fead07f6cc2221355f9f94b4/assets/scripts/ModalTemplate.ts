import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, Rect, Size, Sprite, SpriteFrame, UITransform } from 'cc';
import { loadUI, tap, uiNode, uiText } from './PopupSkin';
import { modalAssemblyLayout } from './PopupPresentation';

export const MODAL_TEMPLATE_REVISION='scene-modal-template-topheroes-20261113';
export const MODAL_PAPER_COLOR='#f7dfce';
export const MODAL_TOP=160,MODAL_BOTTOM=80,MODAL_SIDE=64;

/** Own the derived frames; the resource cache's imported frames are never edited. */
export class ModalTemplateAssets {
    panel:SpriteFrame;close:SpriteFrame;membership:SpriteFrame;
    static async load(){
        const kit=new ModalTemplateAssets();
        try{
            const [panel,close,membership]=await Promise.all([...['panel','close'].map(key=>loadUI('art/'+MODAL_TEMPLATE_REVISION+'/'+key+'/spriteFrame',SpriteFrame)),loadUI('art/mengzhong-square-icons/membership/spriteFrame',SpriteFrame)]);
            kit.membership=membership;
            kit.panel=modalSlice(panel,[19,38,984,1467]);
            [kit.panel.insetLeft,kit.panel.insetRight,kit.panel.insetTop,kit.panel.insetBottom]=[64,64,160,80];
            kit.close=modalSlice(close,[169,161,906,934]);return kit;
        }catch(error){kit.destroy();throw error;}
    }
    destroy(){this.panel?.destroy();this.close?.destroy();}
}

/** Atlas slicing only: preserve every source pixel and its original proportions. */
export function modalSlice(source:SpriteFrame,rect:number[]){
    const [x,y,w,h]=rect,frame=new SpriteFrame();
    frame.reset({texture:source.texture,rect:new Rect(source.rect.x+x,source.rect.y+y,w,h),originalSize:new Size(w,h)});
    frame.packable=false;return frame;
}

function image(name:string,parent:Node,frame:SpriteFrame,w:number,h:number){
    const n=uiNode(name,parent,0,0,w,h),sprite=n.addComponent(Sprite);
    sprite.spriteFrame=frame;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
    n.getComponent(UITransform).setContentSize(w,h);return n;
}
function matches(root:Node,pattern:string):Node[]{
    const found:Node[]=[],prefix=pattern.endsWith('*')?pattern.slice(0,-1):null;
    const visit=(n:Node)=>{if(prefix!==null?n.name.startsWith(prefix):n.name===pattern)found.push(n);for(const child of n.children)visit(child);};
    visit(root);return found;
}

/** Public frame with a single paper fill. Features mount their controls in content. */
export class ModalTemplate {
    readonly root:Node;readonly content:Node;readonly close:Node;readonly heading:Label;
    private surface:Node;private paper:Graphics;private width=0;private height=0;
    constructor(readonly panel:Node,assets:ModalTemplateAssets,title:string,onClose:()=>void){
        this.root=uiNode('ModalTemplate',panel);this.root.setSiblingIndex(0);
        this.root.addComponent(BlockInputEvents);
        this.surface=image('ModalSurface',this.root,assets.panel,1,1);
        this.surface.getComponent(Sprite).type=Sprite.Type.SLICED;
        this.paper=uiNode('ModalPaper',this.surface).addComponent(Graphics);
        this.content=uiNode('ModalContent',this.root);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.heading=uiText('ModalTitle',this.root,title,0,0,52,800,new Color(91,49,19));
        this.heading.enableWrapText=false;
        this.close=uiNode('ModalClose',this.root);this.close.addComponent(BlockInputEvents);tap(this.close,onClose);
        image('ModalCloseArtwork',this.close,assets.close,132*906/934,132);
    }
    resize(width:number,height:number){
        this.width=width;this.height=height;
        for(const n of [this.root,this.surface])n.getComponent(UITransform).setContentSize(width,height);
        const paperWidth=Math.max(1,width-20),paperHeight=Math.max(1,height-20);
        this.paper.node.getComponent(UITransform).setContentSize(paperWidth,paperHeight);
        this.paper.clear();this.paper.fillColor=new Color(247,223,206);
        this.paper.roundRect(-paperWidth/2,-paperHeight/2,paperWidth,paperHeight,Math.min(24,paperWidth/2,paperHeight/2));this.paper.fill();
        this.content.setPosition(0,height/2-MODAL_TOP-12);
        this.content.getComponent(UITransform).setContentSize(width-2*MODAL_SIDE-24,height-MODAL_TOP-MODAL_BOTTOM-24);
        this.heading.node.setPosition(0,height/2-78);this.heading.fontSize=Math.min(60,width*.058);
        this.heading.lineHeight=this.heading.fontSize*1.25;this.heading.node.getComponent(UITransform).setContentSize(width-160,86);
    }
    /** Fit the whole assembly, including the detached close button, in the viewport. */
    layout(screenWidth:number,screenHeight:number){
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const cssPerWorld=canvas?Math.min(canvas.width/screenWidth,canvas.height/screenHeight):1;
        const {scale,closeSize,centerY}=modalAssemblyLayout(this.width,this.height,screenWidth,screenHeight,cssPerWorld);
        this.panel.setScale(scale,scale,1);this.panel.setPosition(0,centerY);
        this.close.getComponent(UITransform).setContentSize(closeSize,closeSize);
        const art=this.close.getChildByName('ModalCloseArtwork');art.setScale(closeSize/132,closeSize/132,1);
        this.close.setPosition(0,-this.height/2-18-closeSize/2);
        return scale;
    }
}

export interface ModalArtRegion {source:SpriteFrame;rect:number[];target?:number[];radius?:number;}
export interface ModalPanelOptions {
    width:number;height:number;title:string;onClose:()=>void;
    contentHeight?:number;
    hide?:string[];lightText?:string[];regions?:ModalArtRegion[];
}

/** Reversible adapter for existing live feature panels. Layout/data/actions stay with the feature. */
export class ModalPanelSkin {
    readonly template:ModalTemplate;enabled=false;
    private sprite:Sprite|null;private spriteEnabled=true;
    private hidden=new Map<Node,boolean>();private colors=new Map<Label,{original:Color;themed:Color;outline:boolean}>();
    private frames:SpriteFrame[]=[];
    constructor(readonly panel:Node,assets:ModalTemplateAssets,private options:ModalPanelOptions){
        this.sprite=panel.getComponent(Sprite);this.spriteEnabled=this.sprite?.enabled??true;
        this.template=new ModalTemplate(panel,assets,options.title,options.onClose);
        this.template.resize(options.width,options.height);
        for(const region of options.regions||[]){
            const f=modalSlice(region.source,region.rect);this.frames.push(f);
            const [x,y,w,h]=region.target||region.rect,clip=uiNode('ModalRetainedContent',this.template.root,0,0,w,h);
            clip.setPosition(x+w/2-options.width/2,(options.contentHeight||options.height)/2-y-h/2);clip.setSiblingIndex(1);
            const mask=clip.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
            const graphics=mask.subComp as Graphics;graphics.clear();graphics.roundRect(-w/2,-h/2,w,h,region.radius??Math.min(26,h*.16));graphics.fill();
            image('ModalRetainedArtwork',clip,f,w,h);
        }
        this.template.root.active=false;
        const align=()=>{if(this.enabled&&panel.activeInHierarchy)this.sync();};
        director.on(Director.EVENT_BEFORE_DRAW,align);
        panel.once(Node.EventType.NODE_DESTROYED,()=>{director.off(Director.EVENT_BEFORE_DRAW,align);this.frames.forEach(f=>f.destroy());});
    }
    setEnabled(enabled:boolean){
        if(enabled===this.enabled){if(enabled)this.sync();return;}
        this.enabled=enabled;this.template.root.active=enabled;
        if(this.sprite)this.sprite.enabled=enabled?false:this.spriteEnabled;
        if(enabled){
            for(const name of this.options.hide||[])for(const n of matches(this.panel,name)){this.hidden.set(n,n.active);n.active=false;}
            this.sync();
        }else{
            for(const [n,active]of this.hidden)if(n.isValid)n.active=active;this.hidden.clear();
            for(const [label,c]of this.colors)if(label.isValid){label.color=c.original;label.enableOutline=c.outline;}this.colors.clear();
        }
    }
    sync(){
        if(!this.enabled)return;
        for(const name of this.options.lightText||[])for(const n of matches(this.panel,name)){
            const label=n.getComponent(Label);if(!label)continue;
            const prior=this.colors.get(label);
            if(prior&&label.color.equals(prior.themed))continue;
            const original=label.color.clone(),themed=modalTextColor(original),outline=prior?.outline??label.enableOutline;
            this.colors.set(label,{original,themed,outline});label.color=themed;label.enableOutline=false;
        }
    }
    layout(width:number,height:number){this.sync();return this.template.layout(width,height);}
}
export function modalTextColor(color:Color){
    if(color.g>color.r*1.3&&color.g>color.b*1.1)return new Color(34,109,20,color.a);
    if(color.b>color.r*1.4&&color.b>color.g*1.1)return new Color(0,82,149,color.a);
    return new Color(91,49,19,color.a);
}
