import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, Rect, Size, Sprite, SpriteFrame, UITransform } from 'cc';
import { loadUI, tap, uiNode, uiText } from './PopupSkin';
import { modalAssemblyLayout } from './PopupPresentation';

export const MODAL_TEMPLATE_REVISION='scene-modal-template-topheroes-20261113';
export const MODAL_TOP=160,MODAL_BOTTOM=80,MODAL_SIDE=64;

/** Own the derived frames; the resource cache's imported frames are never edited. */
export class ModalTemplateAssets {
    panel:SpriteFrame;close:SpriteFrame;membership:SpriteFrame;approved:SpriteFrame;header:SpriteFrame;body:SpriteFrame;button:SpriteFrame;
    static async load(){
        const kit=new ModalTemplateAssets();
        try{
            const [panel,close,membership]=await Promise.all([...['panel','close'].map(key=>loadUI('art/'+MODAL_TEMPLATE_REVISION+'/'+key+'/spriteFrame',SpriteFrame)),loadUI('art/mengzhong-square-icons/membership/spriteFrame',SpriteFrame)]);
            kit.membership=membership;
            kit.approved=await loadUI('art/npc-modal-approved-20261114/approved/spriteFrame',SpriteFrame);
            kit.header=modalSlice(kit.approved,[48,109,928,124]);
            kit.body=modalSlice(kit.approved,[48,233,928,1071]);
            [kit.body.insetLeft,kit.body.insetRight,kit.body.insetTop,kit.body.insetBottom]=[42,42,40,64];
            kit.button=modalSlice(kit.approved,[450,1347,125,132]);
            kit.panel=modalSlice(panel,[19,38,984,1467]);
            [kit.panel.insetLeft,kit.panel.insetRight,kit.panel.insetTop,kit.panel.insetBottom]=[64,64,160,80];
            kit.close=modalSlice(close,[169,161,906,934]);return kit;
        }catch(error){kit.destroy();throw error;}
    }
    destroy(){this.panel?.destroy();this.close?.destroy();this.header?.destroy();this.body?.destroy();this.button?.destroy();}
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

/** Vector skin sized by the actual panel: never recolors or covers the old paper PNG. */
export const NPC_MODAL_PAPER='#efe3d5';
function buildApprovedSurface(parent:Node,assets:ModalTemplateAssets){
    const body=uiNode('ApprovedBody',parent,0,0,928,1071),frameMask=body.addComponent(Mask);frameMask.type=Mask.Type.GRAPHICS_STENCIL;
    image('OriginalBodyFramePixels',body,assets.body,928,1071).getComponent(Sprite).type=Sprite.Type.SLICED;
    const header=uiNode('ApprovedHeader',parent,0,0,928,124),mask=header.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
    const g=mask.subComp as Graphics;g.clear();
    // Clip away the design-sheet background, preserving the original crest and corner artwork.
    g.moveTo(-464,-62);g.lineTo(-464,27);g.quadraticCurveTo(-464,51,-443,51);g.lineTo(-198,51);
    g.bezierCurveTo(-184,52,-186,62,-161,62);g.lineTo(161,62);g.bezierCurveTo(186,62,184,52,198,51);
    g.lineTo(443,51);g.quadraticCurveTo(464,51,464,27);g.lineTo(464,-62);g.close();g.fill();
    image('OriginalHeaderPixels',header,assets.header,928,124);
    const paper=uiNode('PurePaper',parent);paper.addComponent(Graphics);
}
function sizeApprovedSurface(parent:Node,w:number,h:number){
    const q=w/928,l=-w/2,b=-h/2,t=h/2,head=124*q;
    const header=parent.getChildByName('ApprovedHeader');header.setScale(q,q,1);header.setPosition(0,t-head/2);
    const body=parent.getChildByName('ApprovedBody');body.getComponent(UITransform).setContentSize(w,h-head);body.setPosition(0,b+(h-head)/2);
    body.getChildByName('OriginalBodyFramePixels').getComponent(UITransform).setContentSize(w,h-head);
    // Keep only the original outer frame. The card margin reveals the shaded scene below.
    const frame=body.getComponent(Mask).subComp as Graphics,fb=-(h-head)/2;frame.clear();
    frame.rect(l,fb,16*q,h-head);frame.rect(w/2-16*q,fb,16*q,h-head);frame.rect(l,fb,w,21*q);
    for(const side of [-1,1]){
        const x=(u:number)=>side*(w/2-u*q);
        frame.moveTo(x(0),fb);frame.lineTo(x(54),fb);frame.lineTo(x(54),fb+18*q);
        frame.lineTo(x(40),fb+18*q);frame.lineTo(x(22),fb+36*q);frame.lineTo(x(22),fb+55*q);
        frame.lineTo(x(14),fb+56*q);frame.lineTo(x(0),fb+56*q);frame.close();
    }
    frame.fill();
    const g=parent.getChildByName('PurePaper').getComponent(Graphics);g.clear();
    // Deliberate exception to literal pixel matching: the approved requirement is solid #efe3d5.
    g.fillColor=new Color(239,227,213);g.roundRect(l+36*q,b+40*q,w-72*q,h-head-64*q,22*q);g.fill();
    g.strokeColor=new Color(224,188,157);g.lineWidth=3*q;
    g.roundRect(l+51*q,b+59*q,w-102*q,h-head-100*q,30*q);g.stroke();
}

/** One continuous golden surface. New features can mount their controls in content. */
export class ModalTemplate {
    readonly root:Node;readonly content:Node;readonly close:Node;readonly heading:Label;
    private surface:Node;private width=0;private height=0;
    constructor(readonly panel:Node,assets:ModalTemplateAssets,title:string,onClose:()=>void){
        this.root=uiNode('ModalTemplate',panel);this.root.setSiblingIndex(0);
        this.root.addComponent(BlockInputEvents);
        this.surface=uiNode('ModalSurface',this.root);buildApprovedSurface(this.surface,assets);
        this.content=uiNode('ModalContent',this.root);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.heading=uiText('ModalTitle',this.root,title,0,0,52,800,new Color(255,245,212));
        this.heading.enableWrapText=false;this.heading.enableOutline=true;this.heading.outlineColor=new Color(119,64,28);this.heading.outlineWidth=3;
        this.close=uiNode('ModalClose',this.root);this.close.addComponent(BlockInputEvents);tap(this.close,onClose);
        const closeArt=uiNode('ModalCloseArtwork',this.close,0,0,122,128),mask=closeArt.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_ELLIPSE;mask.segments=96;
        image('OriginalClosePixels',closeArt,assets.button,125,132);
    }
    resize(width:number,height:number){
        if(this.width!==width||this.height!==height)sizeApprovedSurface(this.surface,width,height);
        this.width=width;this.height=height;
        for(const n of [this.root,this.surface])n.getComponent(UITransform).setContentSize(width,height);
        this.content.setPosition(0,height/2-MODAL_TOP-12);
        this.content.getComponent(UITransform).setContentSize(width-2*MODAL_SIDE-24,height-MODAL_TOP-MODAL_BOTTOM-24);
        this.heading.node.setPosition(0,height/2-52*width/928);this.heading.fontSize=Math.min(60,width*.058);
        this.heading.lineHeight=this.heading.fontSize*1.25;this.heading.node.getComponent(UITransform).setContentSize(width-160,86);
    }
    /** Fit the whole assembly, including the detached close button, in the viewport. */
    layout(screenWidth:number,screenHeight:number){
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const cssPerWorld=canvas?Math.min(canvas.width/screenWidth,canvas.height/screenHeight):1;
        const {scale,closeSize,centerY,closeLocalY}=modalAssemblyLayout(this.width,this.height,screenWidth,screenHeight,cssPerWorld);
        this.panel.setScale(scale,scale,1);this.panel.setPosition(0,centerY);
        this.close.getComponent(UITransform).setContentSize(closeSize,closeSize);
        const art=this.close.getChildByName('ModalCloseArtwork');art.setScale(closeSize/132,closeSize/132,1);
        this.close.setPosition(0,closeLocalY);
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
