import { POPUP_THEME } from './PopupTheme';
import { BlockInputEvents, Color, director, Director, game, Graphics, JsonAsset, Label, Mask, Node, Rect, screen, Size, Sprite, SpriteFrame, UITransform, view, tween, Tween, Vec3 } from 'cc';
import { ActionFrames, currentActionSize, loadActionFrames, loadUI, sizeActionFace, tap, uiNode, uiText } from './PopupSkin';
import { FooterButtonSize, footerActionLayout, MODAL_PAPER, MODAL_MIN_ACTION_HIT, RECYCLE_LAYOUT, modalPadding, modalReferenceMetrics, modalContentWidth, modalAssemblyLayout, popupBounds, popupCenter, PopupPresentation, ENHANCEMENT_LIST_CARD, modalTitleCssSize } from './PopupPresentation';
import { isImeViewportLocked } from './ImeViewportGuard';

export const MODAL_TEMPLATE_REVISION='scene-modal-template-topheroes-20261113';
export const NPC_MODAL_CARD_REVISION='npc-modal-reference-card-20261115';

export function popupCanvasSize(): { width: number; height: number } {
    const bounds = game.canvas?.getBoundingClientRect?.();
    if (bounds && bounds.width > 0 && bounds.height > 0) return bounds;
    const size = screen.windowSize;
    const ratio = screen.devicePixelRatio || 1;
    return { width: size.width / ratio, height: size.height / ratio };
}

export function layoutDockedPanel(panel:Node,screenWidth:number,screenHeight:number,presentation:PopupPresentation){
    const {width,height}=panel.getComponent(UITransform);
    const area=popupBounds(screenHeight,presentation),scale=Math.min(screenWidth/width,area.height/height);
    panel.setScale(scale,scale,1);
    panel.setPosition(0,popupCenter(presentation.anchor??'bottom',area.top,area.bottom,height*scale));
}

/** Own the derived frames; the resource cache's imported frames are never edited. */
export class ModalTemplateAssets {
    close:SpriteFrame;card:SpriteFrame;actions:ActionFrames;soundSwitch:SpriteFrame;soundSwitchOn:SpriteFrame;
    static async load(){
        const kit=new ModalTemplateAssets();
        try{
            const [card,close,actions,soundSwitch,legacyArt,legacyManifest]=await Promise.all([loadUI(POPUP_THEME.card,SpriteFrame),
                loadUI(POPUP_THEME.close,SpriteFrame),loadActionFrames(),loadUI(POPUP_THEME.soundSwitch,SpriteFrame),
                loadUI('art/popup-skin/spriteFrame',SpriteFrame),loadUI('data/popup-skin',JsonAsset)]);
            kit.actions=actions;
            kit.soundSwitch=soundSwitch.clone();kit.soundSwitch.packable=false;
            [kit.soundSwitch.insetLeft,kit.soundSwitch.insetRight,kit.soundSwitch.insetTop,kit.soundSwitch.insetBottom]=[12,12,12,16];
            const legacy=legacyManifest.json.frames.action;
            kit.soundSwitchOn=modalSlice(legacyArt,legacy.rect);
            [kit.soundSwitchOn.insetLeft,kit.soundSwitchOn.insetRight,kit.soundSwitchOn.insetTop,kit.soundSwitchOn.insetBottom]=legacy.insets;
            kit.card=modalSlice(card,[28,14,991,1469]);
            [kit.card.insetLeft,kit.card.insetRight,kit.card.insetTop,kit.card.insetBottom]=[270,270,220,220];
            kit.close=close;return kit;
        }catch(error){kit.destroy();throw error;}
    }
    destroy(){this.card?.destroy();this.soundSwitch?.destroy();this.soundSwitchOn?.destroy();}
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
export function modalCloseButton(parent:Node,frame:SpriteFrame,onClose:()=>void,name='ModalClose'){
    const close=uiNode(name,parent);close.addComponent(BlockInputEvents);tap(close,onClose);
    const art=uiNode('ModalCloseArtwork',close,0,0,108,108),mask=art.addComponent(Mask);
    mask.type=Mask.Type.GRAPHICS_ELLIPSE;mask.segments=128;
    image('OriginalClosePixels',art,frame,108,108);
    close.on(Node.EventType.TOUCH_START,()=>{
        Tween.stopAllByTarget(art);tween(art).to(.08,{scale:new Vec3(.9,.9,1)}).start();
    });
    const release=()=>{Tween.stopAllByTarget(art);art.setScale(1,1,1);};
    close.on(Node.EventType.TOUCH_END,release);
    close.on(Node.EventType.TOUCH_CANCEL,release);
    return close;
}
export function sizeModalClose(close:Node,hitSize:number,artworkSize=hitSize){
    close.getComponent(UITransform).setContentSize(hitSize,hitSize);
    const art=close.getChildByName('ModalCloseArtwork');art.getComponent(UITransform).setContentSize(artworkSize,artworkSize);
    art.getChildByName('OriginalClosePixels').getComponent(UITransform).setContentSize(artworkSize,artworkSize);
}
/** Keep the UI camera's render size in step with the displayed canvas when a dialog is open. */
export function watchModalCanvas(root:Node,onResize?:()=>void){
    let previous='';
    const align=()=>{
        if(!root.activeInHierarchy||isImeViewportLocked())return;
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas') as HTMLCanvasElement:null;
        if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===previous&&bufferMatches)return;
        const first=!previous;previous=key;if(first&&bufferMatches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');
        onResize?.();
    };
    director.on(Director.EVENT_BEFORE_DRAW,align);
    root.once(Node.EventType.NODE_DESTROYED,()=>director.off(Director.EVENT_BEFORE_DRAW,align));
}
function matches(root:Node,pattern:string):Node[]{
    const found:Node[]=[],prefix=pattern.endsWith('*')?pattern.slice(0,-1):null;
    const visit=(n:Node)=>{if(prefix!==null?n.name.startsWith(prefix):n.name===pattern)found.push(n);for(const child of n.children)visit(child);};
    visit(root);return found;
}

/** Original generated card pixels; feature content remains owned by each live panel. */
export const NPC_MODAL_PAPER=POPUP_THEME.paper;
function buildApprovedSurface(parent:Node,assets:ModalTemplateAssets){
    image('ReferenceCardPixels',parent,assets.card,991,1469).getComponent(Sprite).type=Sprite.Type.SLICED;
}
function sizeApprovedSurface(parent:Node,w:number,h:number){
    const card=parent.getChildByName('ReferenceCardPixels'),q=w/991;
    // Work in source-width coordinates, preserving the header and corner proportions.
    // Only the undecorated middle strip changes height with the feature panel.
    card.setScale(q,q,1);card.getComponent(UITransform).setContentSize(991,h/q);
}

/** Apply the shared title size without altering the panel or the title's position. */
export function sizeModalHeading(label:Label,pixelsPerUnit:number){
    const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
    const size=canvas?.width&&canvas.height
        ?modalTitleCssSize(canvas.width,canvas.height)/Math.max(.001,pixelsPerUnit)
        :ENHANCEMENT_LIST_CARD.titleSize;
    label.fontSize=size;
    label.lineHeight=size*1.25;
    label.node.getComponent(UITransform).height=Math.max(86,size*1.5);
}

/** One continuous golden surface. New features can mount their controls in content. */
export class ModalTemplate {
    readonly root:Node;readonly content:Node;readonly close:Node;readonly heading:Label;
    private surface:Node;private width=0;private height=0;
    private pixelScale=1;
    private reference:ReturnType<typeof modalReferenceMetrics>;
    private wrapped:{node:Node;width:number;top:number;height:number}|null=null;
    get padding(){return modalPadding(this.width,this.pixelScale,this.reference);}
    /** CSS pixels per card unit, also valid for panels with their own camera or scale. */
    setPixelScale(scale:number,reference=modalReferenceMetrics(window.innerWidth,window.innerHeight)){
        this.pixelScale=Math.max(.001,scale);
        this.reference=reference;
    }
    footerMetricsIn(parent:Node){
        const pixels=this.pixelScale*Math.abs(parent.worldScale.x/this.panel.worldScale.x);
        return {unit:this.reference.unit/pixels,minHit:MODAL_MIN_ACTION_HIT/pixels,pixels};
    }
    layoutActions(actions:Node[],width:number,bottom:number,keepRow=false,faceAlign:'top'|'bottom'='bottom',button=this.footerButton){
        if(!actions.length)return;
        const {unit,minHit,pixels}=this.footerMetricsIn(actions[0].parent);
        const a=footerActionLayout(actions.length,width,unit,minHit,keepRow,button);
        const size=button.faceSize??(actions.length>1&&!a.stacked?'compact':'regular');
        const target=currentActionSize(size);
        const columns=a.stacked?1:actions.length;
        const faceWidth=Math.min(target.width/pixels,(width-(columns-1)*a.gap)/columns);
        const faceHeight=target.height/pixels;
        const hitWidth=Math.max(a.hitWidth,faceWidth),hitHeight=Math.max(a.hitHeight,faceHeight);
        actions.forEach((node,i)=>{
            const t=node.getComponent(UITransform);
            const faceCenter=faceAlign==='top'?hitHeight-faceHeight/2:faceHeight/2;
            t.setContentSize(hitWidth/a.scale,hitHeight/a.scale);t.setAnchorPoint(.5,faceCenter/hitHeight);
            node.setScale(a.scale,a.scale,1);
            const x=a.stacked?0:(i-(actions.length-1)/2)*(hitWidth+a.gap);
            const y=bottom+faceCenter+(a.stacked?(actions.length-1-i)*(hitHeight+a.gap):0);
            node.setPosition(x,y);
            sizeActionFace(node,faceWidth/a.scale,faceHeight/a.scale,size);
        });
    }
    constructor(readonly panel:Node,assets:ModalTemplateAssets,title:string,onClose:()=>void,readonly footerButton:FooterButtonSize=RECYCLE_LAYOUT){
        this.root=uiNode('ModalTemplate',panel);this.root.setSiblingIndex(0);
        this.root.addComponent(BlockInputEvents);
        this.surface=uiNode('ModalSurface',this.root);buildApprovedSurface(this.surface,assets);
        this.content=uiNode('ModalContent',this.root);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.heading=uiText('ModalTitle',this.root,title,0,0,ENHANCEMENT_LIST_CARD.titleSize,800,new Color().fromHEX(POPUP_THEME.title),true);
        this.heading.enableWrapText=false;this.heading.enableOutline=false;
        this.close=modalCloseButton(this.root,assets.close,onClose);
        watchModalCanvas(this.root);
    }
    resize(width:number,height:number,contentWidth=modalContentWidth(width)){
        if(this.width!==width||this.height!==height)sizeApprovedSurface(this.surface,width,height);
        this.width=width;this.height=height;
        for(const n of [this.root,this.surface])n.getComponent(UITransform).setContentSize(width,height);
        const {top,bottom}=this.padding;
        this.content.setPosition(0,height/2-top);
        this.content.getComponent(UITransform).setContentSize(contentWidth,Math.max(1,height-top-bottom));
        this.heading.node.setPosition(0,height/2-65*width/928);
        this.heading.node.getComponent(UITransform).width=width*.48;
        sizeModalHeading(this.heading,this.pixelScale);
    }
    /** Available width in a row or grid's own coordinate system, including its parent scales. */
    contentWidthIn(node:Node){
        const width=this.content.getComponent(UITransform).width;
        return width*Math.abs(this.content.worldScale.x/node.worldScale.x);
    }
    /** Fill the body in the feature's coordinates, returning the bottom edge for its footer or scroll view. */
    fillContent(node:Node,designWidth:number,topY=0,centerX=0){
        const area=this.content.getComponent(UITransform);
        const scale=area.width/designWidth,height=area.height/scale;
        node.setParent(this.content);
        node.setScale(scale,scale,1);
        node.setPosition(-centerX*scale,-topY*scale);
        const bounds=node.getComponent(UITransform);
        bounds.setContentSize(designWidth,height);
        bounds.setAnchorPoint(.5-centerX/designWidth,1-topY/height);
        return topY-height;
    }
    /** Wrap a comparison and its footer together when their display scales differ. */
    fitFooterContent(node:Node,designWidth:number,topY:number,lastEdge:number,resourceHeight:number,centerX=0){
        const {top,bottom}=this.padding;
        const base=(topY-lastEdge)*modalContentWidth(this.width)/designWidth;
        const {unit,pixels}=this.footerMetricsIn(this.content);
        const nominalHeight=(this.footerButton.hitHeight??this.footerButton.buttonHeight)*unit;
        const buttonHeight=Math.max(nominalHeight,currentActionSize().height/pixels);
        const footer=(RECYCLE_LAYOUT.resourceGap+resourceHeight)*unit+buttonHeight;
        const height=top+base+footer+bottom;
        this.panel.getComponent(UITransform).height=height;
        this.resize(this.width,height);
        return this.fillContent(node,designWidth,topY,centerX);
    }
    /** Size a compact card to its first and last controls, using the same padding as a scrolling card. */
    wrapContent(node:Node,designWidth:number,topY:number,bottomY:number){
        const width=this.panel.getComponent(UITransform).width;
        const {top,bottom}=modalPadding(width,this.pixelScale,this.reference);
        const bodyHeight=(topY-bottomY)*modalContentWidth(width)/designWidth;
        this.wrapped={node,width:designWidth,top:topY,height:bodyHeight};
        const height=top+bodyHeight+bottom;
        this.panel.getComponent(UITransform).height=height;
        this.resize(width,height);
        this.fillContent(node,designWidth,topY);
    }
    sizeClose(hitSize:number,artworkSize=hitSize){
        sizeModalClose(this.close,hitSize,artworkSize);
    }
    /** Fit the whole assembly, including the detached close button, in the viewport. */
    layout(screenWidth:number,screenHeight:number,scaleFactor=1,naturalBodyHeight?:number,maxHeight=this.height){
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const cssPerWorld=canvas?Math.min(canvas.width/screenWidth,canvas.height/screenHeight):1;
        // PopupLayer is deliberately below the persistent navigation. Keep its detached
        // close above that rail, including the wider rail used by desktop viewports.
        const nav=this.panel.parent?.name==='PopupLayer'?this.panel.parent.parent?.getChildByName('BottomNavigation'):null;
        const footer=nav?.activeInHierarchy?Math.max(0,nav.getComponent(UITransform).height-20/cssPerWorld):0;
        const natural=this.wrapped?.height??naturalBodyHeight;
        let height=this.height;
        if(natural!==undefined){
            const reference=modalReferenceMetrics(window.innerWidth,window.innerHeight);
            const fixedGap=(reference.topGap+reference.bottomGap)/cssPerWorld;
            const fit=modalAssemblyLayout(this.width,natural+this.width*(MODAL_PAPER.top+MODAL_PAPER.bottom),screenWidth,screenHeight,cssPerWorld,footer+fixedGap);
            const inset=modalPadding(this.width,fit.scale*cssPerWorld,reference);
            height=Math.min(this.wrapped?Infinity:maxHeight,natural+inset.top+inset.bottom);
            this.panel.getComponent(UITransform).height=height;
        }
        const {scale,closeSize,closeArtworkSize,centerY,closeLocalY}=modalAssemblyLayout(this.width,height,screenWidth,screenHeight,cssPerWorld,footer,scaleFactor);
        this.panel.setScale(scale,scale,1);this.panel.setPosition(0,centerY+footer/2);
        this.setPixelScale(scale*cssPerWorld);
        this.resize(this.width,height);
        if(this.wrapped)this.fillContent(this.wrapped.node,this.wrapped.width,this.wrapped.top);
        this.sizeClose(closeSize,closeArtworkSize);
        this.close.setPosition(0,closeLocalY);
        return scale;
    }
}

export interface ModalArtRegion {source:SpriteFrame;rect:number[];target?:number[];radius?:number;}
export interface ModalPanelOptions {
    width:number;height:number;title:string;onClose:()=>void;
    body?:Node;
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
            const body=this.options.body;
            if(body){body.setParent(this.panel);body.setScale(1,1,1);body.setPosition(0,0);}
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
    layout(width:number,height:number,scaleFactor=1){this.sync();return this.template.layout(width,height,scaleFactor);}
}
export function modalTextColor(color:Color){
    if(color.g>color.r*1.3&&color.g>color.b*1.1)return new Color(34,109,20,color.a);
    if(color.b>color.r*1.4&&color.b>color.g*1.1)return new Color(0,82,149,color.a);
    return new Color(91,49,19,color.a);
}
