import { BlockInputEvents, Color, director, Director, isValid, Label, Node, Rect, Size, Sprite,
    SpriteFrame, Texture2D, UITransform, Vec2, Widget } from 'cc';
import { hitArea, tap, uiNode, uiTextureRect } from './UiControls';
import type { PopupPage } from './ProjectUIState';

const NAV_WIDTH=1207, NAV_HEIGHT=160;
const STRIP_HEIGHT=207, WOOD_TOP=15, ART_SCALE=.8;

const ICON_HEIGHT=103, ICON_BOTTOM=77;
// The standalone helmet has no upgrade badge; keep its registered height and position.
const EQUIPMENT_ICON_RECT=new Rect(756,397,291,299);
const EQUIPMENT_ICON_SCALE=.4667*ICON_HEIGHT/145;
const iconRects={
    character:new Rect(17,3,139,139),
    skills:new Rect(166,2,279,278),
};
const printedCaptions={
    character:new Rect(2,163,103,53),
    equipment:new Rect(454,163,105,53),
    shop:new Rect(951,163,107,53),
};

const pages=['character','skills','equipment','shop'] as const;
export type NavigationPage=typeof pages[number];

export function isNavigationPage(page:PopupPage|null):page is NavigationPage {
    return pages.some(tab=>tab===page);
}

/** Owns the bottom controls and replaces the active tab with its close button. */
export class BottomNavigation {
    readonly root:Node;
    readonly buttons:Node[]=[];
    private frames:SpriteFrame[]=[];
    private normalArt:Node[]=[];
    private overrideArt:Node;
    private override:{page:NavigationPage;close:()=>void}|null=null;
    private alignToScreen:()=>void;

    constructor(parent:Node,strip:Texture2D,icons:Texture2D,cleanIcons:Texture2D,shopIcon:SpriteFrame,open:(page:NavigationPage)=>void){
        this.root=uiNode('BottomNavigation',parent);
        const transform=this.root.getComponent(UITransform);
        transform.setAnchorPoint(.5,0);
        this.root.addComponent(BlockInputEvents);
        const widget=this.root.addComponent(Widget);
        widget.target=parent;widget.isAlignBottom=true;widget.isAlignHorizontalCenter=true;
        widget.bottom=0;widget.horizontalCenter=0;widget.alignMode=Widget.AlignMode.ON_WINDOW_RESIZE;
        const art=uiNode('ReferenceNavigation',this.root);
        const copper=this.cut(strip,692,WOOD_TOP,61,STRIP_HEIGHT-WOOD_TOP);
        this.image('BottomNavigationBackground',art,copper,0,NAV_HEIGHT/2,NAV_WIDTH,NAV_HEIGHT);
        const rimHeight=WOOD_TOP*ART_SCALE;
        const rim=this.cut(strip,692,0,61,WOOD_TOP);
        this.image('BottomNavigationTopRim',art,rim,0,NAV_HEIGHT-rimHeight/2,NAV_WIDTH,rimHeight);
        const slotWidth=NAV_WIDTH/pages.length;
        pages.forEach((page,index)=>{
            const x=(index+.5)*slotWidth-NAV_WIDTH/2;
            const group=uiNode('BottomNavArt-'+page,art,x,0);
            group.setScale(ART_SCALE,ART_SCALE,1);
            if(page==='equipment'){
                const r=uiTextureRect('art/bottom-navigation',cleanIcons,EQUIPMENT_ICON_RECT);
                const icon=this.cut(cleanIcons,r.x,r.y,r.width,r.height);
                this.image('BottomNavIcon-'+page,group,icon,5.273,ICON_BOTTOM+ICON_HEIGHT/2-1.604,
                    r.width*EQUIPMENT_ICON_SCALE,r.height*EQUIPMENT_ICON_SCALE);
            }else if(page==='shop'){
                this.image('BottomNavIcon-'+page,group,shopIcon,0,ICON_BOTTOM+ICON_HEIGHT/2,ICON_HEIGHT,ICON_HEIGHT);
            }else{
                const r=iconRects[page],icon=this.cut(icons,r.x,r.y,r.width,r.height);
                this.image('BottomNavIcon-'+page,group,icon,0,ICON_BOTTOM+ICON_HEIGHT/2,
                    ICON_HEIGHT*r.width/r.height,ICON_HEIGHT);
            }
            if(page==='skills'){
                const label=uiNode('BottomNavLabel-'+page,group,0,36,178,68).addComponent(Label);
                label.string='技能';
                label.fontFamily='Microsoft YaHei';label.isBold=true;label.fontSize=41;label.lineHeight=52;
                label.color=new Color(255,238,196);label.enableOutline=true;label.outlineWidth=4;
                label.enableShadow=true;label.shadowColor=new Color(92,48,20);label.shadowOffset=new Vec2(0,-3);label.shadowBlur=1;
                label.outlineColor=new Color(105,59,25);label.horizontalAlign=Label.HorizontalAlign.CENTER;
                label.verticalAlign=Label.VerticalAlign.CENTER;label.overflow=Label.Overflow.SHRINK;
            }else{
                const caption=printedCaptions[page];
                const frame=this.cut(icons,caption.x,caption.y,caption.width,caption.height);
                this.image('BottomNavLabel-'+page,group,frame,0,35.5,caption.width,caption.height);
            }
            this.normalArt.push(group);
            const button=hitArea('BottomNav-'+page,art,x,NAV_HEIGHT/2,slotWidth,NAV_HEIGHT);
            this.buttons.push(button);
            tap(button,()=>{if(this.override?.page===page)this.override.close();else open(page);});
        });
        // The close socket occupies a fixed rectangle in the copper source artwork.
        const close=this.cut(strip,260,0,226,200);
        const {width:closeWidth,height:closeHeight}=close.rect;
        this.overrideArt=uiNode('PopupNavigationClose',art,0,0,closeWidth,closeHeight);
        this.overrideArt.getComponent(UITransform).setAnchorPoint(.5,0);
        this.overrideArt.setScale(ART_SCALE,ART_SCALE,1);
        this.image('CloseSocket',this.overrideArt,close,0,closeHeight/2,closeWidth,closeHeight);
        this.overrideArt.active=false;
        let lastWidth=0,lastHeight=0;
        this.alignToScreen=()=>{
            if(this.override)this.bringToFront();
            const {width,height}=parent.getComponent(UITransform);
            if(Math.abs(lastWidth-width)<.01&&Math.abs(lastHeight-height)<.01)return;
            lastWidth=width;lastHeight=height;
            const scale=width/NAV_WIDTH;
            transform.setContentSize(NAV_WIDTH*scale,NAV_HEIGHT*scale);
            art.setScale(scale,scale,1);widget.updateAlignment();
        };
        this.alignToScreen();director.on(Director.EVENT_BEFORE_DRAW,this.alignToScreen);
    }

    setOverride(page:PopupPage|null,close:(()=>void)|null){
        if(!isValid(this.root,true))return;
        this.override=isNavigationPage(page)&&close?{page,close}:null;
        pages.forEach((tab,i)=>{
            const group=this.normalArt[i],selected=tab===this.override?.page;
            group.active=!selected;
            if(selected)this.overrideArt.setPosition(group.position);
        });
        this.overrideArt.active=!!this.override;
    }
    get height(){return this.root.getComponent(UITransform).height;}
    private bringToFront(){
        const last=this.root.parent.children.length-1;
        if(this.root.getSiblingIndex()!==last)this.root.setSiblingIndex(last);
    }
    contains(point:{x:number;y:number}){
        if(!this.root.activeInHierarchy)return false;
        const b=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return point.x>=b.x&&point.x<=b.x+b.width&&point.y>=b.y&&point.y<=b.y+b.height;
    }
    private cut(texture:Texture2D,x:number,y:number,width:number,height:number){
        const frame=new SpriteFrame();
        frame.reset({texture,rect:new Rect(x,y,width,height),originalSize:new Size(width,height)});
        frame.packable=false;this.frames.push(frame);return frame;
    }
    private image(name:string,parent:Node,frame:SpriteFrame,x:number,y:number,width:number,height:number){
        const node=uiNode(name,parent,x,y,width,height),sprite=node.addComponent(Sprite);
        sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;sprite.spriteFrame=frame;
        return node;
    }
    destroy(){
        director.off(Director.EVENT_BEFORE_DRAW,this.alignToScreen);this.root.destroy();
        for(const frame of this.frames)frame.destroy();
    }
}
