import { BlockInputEvents, Canvas, Color, director, Director, isValid, Label, Node, Rect, Size, Sprite,
    SpriteFrame, Texture2D, UITransform, Widget } from 'cc';
import { NAV_HEIGHT, NAV_TOP, SHELL_WIDTH, shellScale } from './BottomPopup';
import { hitArea, tap, uiNode } from './PopupSkin';

const slots = [
    {page:'character',left:0,right:260,center:146},
    {page:'skills',left:260,right:486,center:373},
    {page:'equipment',left:486,right:725,center:606},
    {page:'backpack',left:725,right:959,center:842},
    {page:'shop',left:959,right:SHELL_WIDTH,center:1074},
] as const;
export type NavigationPage = typeof slots[number]['page'];

/** Owns the reference art and the five stationary controls in both gameplay and popup states. */
export class BottomNavigation {
    readonly root:Node;
    readonly buttons:Node[]=[];
    readonly panelFrame:SpriteFrame;
    private frames:SpriteFrame[]=[];
    private normalArt:Node[]=[];
    private overrideArt:Node;
    private override:{page:NavigationPage;close:()=>void}|null=null;
    private alignToScreen:()=>void;

    constructor(parent:Node,canvas:Node,shell:Texture2D,icons:Texture2D,open:(page:NavigationPage)=>void){
        this.root=uiNode('BottomNavigation',parent);
        const transform=this.root.getComponent(UITransform);
        transform.setAnchorPoint(.5,0);
        this.root.addComponent(BlockInputEvents);
        const widget=this.root.addComponent(Widget);
        widget.target=parent;widget.isAlignBottom=true;widget.isAlignHorizontalCenter=true;
        widget.bottom=0;widget.horizontalCenter=0;widget.alignMode=Widget.AlignMode.ON_WINDOW_RESIZE;
        const art=uiNode('ReferenceNavigation',this.root);
        this.panelFrame=this.cut(shell,0,0,SHELL_WIDTH,NAV_TOP);
        const copper=this.cut(shell,18,NAV_TOP,46,NAV_HEIGHT);
        this.image('BottomNavigationBackground',art,copper,0,NAV_HEIGHT/2,SHELL_WIDTH,NAV_HEIGHT);
        for(const slot of slots){
            const {page,left,right,center}=slot;
            const width=right-left,x=(left+right-SHELL_WIDTH)/2;
            const group=uiNode('BottomNavArt-'+page,art);
            if(page==='skills'||page==='backpack'){
                const icon=page==='skills'?this.cut(icons,406,412,279,278):this.cut(icons,1118,401,295,289);
                const scale=132/Math.max(icon.rect.width,icon.rect.height);
                this.image('BottomNavIcon-'+page,group,icon,center-SHELL_WIDTH/2,125,icon.rect.width*scale,icon.rect.height*scale);
                const label=uiNode('BottomNavLabel-'+page,group,center-SHELL_WIDTH/2,43,178,68).addComponent(Label);
                label.string=page==='skills'?'技能':'背包';
                label.fontFamily='Microsoft YaHei';label.isBold=true;label.fontSize=43;label.lineHeight=52;
                label.color=new Color(255,238,196);label.enableOutline=true;label.outlineWidth=6;
                label.outlineColor=new Color(105,59,25);label.horizontalAlign=Label.HorizontalAlign.CENTER;
                label.verticalAlign=Label.VerticalAlign.CENTER;label.overflow=Label.Overflow.SHRINK;
            }else{
                const frame=this.cut(shell,left,NAV_TOP,width,NAV_HEIGHT);
                this.image('BottomNavIcon-'+page,group,frame,x,NAV_HEIGHT/2,width,NAV_HEIGHT);
            }
            this.normalArt.push(group);
            const button=hitArea('BottomNav-'+page,art,x,NAV_HEIGHT/2,width,NAV_HEIGHT);
            this.buttons.push(button);
            tap(button,()=>{if(this.override?.page===page)this.override.close();else open(page);});
        }
        const closeSlot=slots[1],closeWidth=closeSlot.right-closeSlot.left;
        const close=this.cut(shell,closeSlot.left,NAV_TOP,closeWidth,NAV_HEIGHT);
        this.overrideArt=this.image('PopupNavigationClose',art,close,0,NAV_HEIGHT/2,closeWidth,NAV_HEIGHT);
        this.overrideArt.active=false;
        let lastWidth=0,lastHeight=0;
        this.alignToScreen=()=>{
            const camera=canvas.getComponent(Canvas).cameraComponent;if(!camera.camera)return;
            const height=camera.orthoHeight*2,width=height*camera.camera.aspect;
            if(Math.abs(lastWidth-width)<.01&&Math.abs(lastHeight-height)<.01)return;
            lastWidth=width;lastHeight=height;
            parent.getComponent(UITransform).setContentSize(width,height);
            const scale=shellScale(width,height);
            transform.setContentSize(SHELL_WIDTH*scale,NAV_HEIGHT*scale);
            art.setScale(scale,scale,1);widget.updateAlignment();
        };
        this.alignToScreen();director.on(Director.EVENT_BEFORE_DRAW,this.alignToScreen);
    }

    setOverride(page:NavigationPage|null,close:(()=>void)|null){
        if(!isValid(this.root,true))return;
        this.override=page&&close?{page,close}:null;
        slots.forEach((slot,i)=>{
            this.normalArt[i].active=slot.page!==page;
            if(slot.page===page)this.overrideArt.setPosition(slot.center-SHELL_WIDTH/2,NAV_HEIGHT/2);
        });
        this.overrideArt.active=!!this.override;
    }
    bringToFront(){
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
