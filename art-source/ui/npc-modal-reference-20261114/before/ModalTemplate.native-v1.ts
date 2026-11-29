import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, Rect, Size, Sprite, SpriteFrame, UITransform } from 'cc';
import { loadUI, tap, uiNode, uiText } from './PopupSkin';
import { modalAssemblyLayout } from './PopupPresentation';

export const MODAL_TEMPLATE_REVISION='scene-modal-template-topheroes-20261113';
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

/** Vector skin sized by the actual panel: never recolors or covers the old paper PNG. */
export const NPC_MODAL_PAPER='#efe3d5';
function drawModalSurface(g:Graphics,w:number,h:number){
    g.clear();const l=-w/2,b=-h/2,t=h/2;
    const box=(x:number,y:number,width:number,height:number,r:number,fill:Color,stroke?:Color,line=2)=>{g.fillColor=fill;g.roundRect(x,y,width,height,r);g.fill();if(stroke){g.strokeColor=stroke;g.lineWidth=line;g.roundRect(x,y,width,height,r);g.stroke();}};
    box(l,b-5,w,h-15,24,new Color(57,39,29));
    box(l+3,b,w-6,h-20,22,new Color(180,104,60),new Color(103,62,39),5);
    // Shallow raised central title crest, retained even when heading text is empty.
    g.fillColor=new Color(180,104,60);g.strokeColor=new Color(223,151,88);g.lineWidth=4;
    g.moveTo(l+18,t-20);g.lineTo(-w*.14,t-20);g.bezierCurveTo(-w*.08,t+3,w*.08,t+3,w*.14,t-20);g.lineTo(w/2-18,t-20);g.stroke();
    g.lineTo(w/2-18,t-126);g.lineTo(l+18,t-126);g.close();g.fill();
    // Restrained diamond pattern in the header only; the content remains a single solid color.
    g.strokeColor=new Color(190,117,69);g.lineWidth=2;
    for(let x=l+48;x<w/2-20;x+=95){g.moveTo(x,t-37);g.lineTo(x+31,t-77);g.lineTo(x,t-117);g.lineTo(x-31,t-77);g.close();g.stroke();}
    box(l+14,b+14,w-28,h-147,20,new Color(216,192,168));
    box(l+24,b+24,w-48,h-168,18,new Color(239,227,213),new Color(228,208,185),3);
    // Reference inset contour: spacing remains inside the pure cream paper.
    g.strokeColor=new Color(219,199,176);g.lineWidth=2;
    g.roundRect(l+38,b+38,w-76,h-196,16);g.stroke();
    // Broader corner arcs overlap the small contour, like the supplied equipment panel.
    g.strokeColor=new Color(225,205,184);g.lineWidth=2;
    g.roundRect(l+38,b+38,w-76,h-196,60);g.stroke();
    // Small warm metal corner tabs, independent of the stretchable body.
    for(const sign of [-1,1]){const x=sign*(w/2-30);g.fillColor=new Color(221,144,66);g.strokeColor=new Color(158,89,35);g.lineWidth=3;g.roundRect(x-19,t-68,38,46,10);g.fill();g.stroke();}
}
function drawModalClose(g:Graphics){
    g.fillColor=new Color(111,47,25);g.circle(0,-4,62);g.fill();
    g.fillColor=new Color(231,72,54);g.strokeColor=new Color(157,53,34);g.lineWidth=4;g.circle(0,1,59);g.fill();g.stroke();
    g.strokeColor=new Color(255,125,89);g.lineWidth=2;g.arc(0,1,54,.1,Math.PI-.1,false);g.stroke();
    for(const [color,width]of [[new Color(118,53,28),23],[new Color(255,246,213),16]] as [Color,number][]){g.strokeColor=color;g.lineWidth=width;g.moveTo(-19,-18);g.lineTo(19,20);g.moveTo(-19,20);g.lineTo(19,-18);g.stroke();}
}

/** One continuous golden surface. New features can mount their controls in content. */
export class ModalTemplate {
    readonly root:Node;readonly content:Node;readonly close:Node;readonly heading:Label;
    private surface:Node;private width=0;private height=0;
    constructor(readonly panel:Node,assets:ModalTemplateAssets,title:string,onClose:()=>void){
        this.root=uiNode('ModalTemplate',panel);this.root.setSiblingIndex(0);
        this.root.addComponent(BlockInputEvents);
        this.surface=uiNode('ModalSurface',this.root);this.surface.addComponent(Graphics);
        this.content=uiNode('ModalContent',this.root);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.heading=uiText('ModalTitle',this.root,title,0,0,52,800,new Color(255,245,212));
        this.heading.enableWrapText=false;this.heading.enableOutline=true;this.heading.outlineColor=new Color(119,64,28);this.heading.outlineWidth=3;
        this.close=uiNode('ModalClose',this.root);this.close.addComponent(BlockInputEvents);tap(this.close,onClose);
        const closeArt=uiNode('ModalCloseArtwork',this.close,0,0,132,132);drawModalClose(closeArt.addComponent(Graphics));
    }
    resize(width:number,height:number){
        if(this.width!==width||this.height!==height)drawModalSurface(this.surface.getComponent(Graphics),width,height);
        this.width=width;this.height=height;
        for(const n of [this.root,this.surface])n.getComponent(UITransform).setContentSize(width,height);
        this.content.setPosition(0,height/2-MODAL_TOP-12);
        this.content.getComponent(UITransform).setContentSize(width-2*MODAL_SIDE-24,height-MODAL_TOP-MODAL_BOTTOM-24);
        this.heading.node.setPosition(0,height/2-78);this.heading.fontSize=Math.min(60,width*.058);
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
