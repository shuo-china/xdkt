import { isValid, BlockInputEvents, Canvas, Color, director, Director, EventTouch, Label, Layers, Node, Rect, Size, Sprite,
    SpriteFrame, Texture2D, UITransform, Vec2, Widget } from 'cc';

export type NavigationPage = 'character' | 'skills' | 'equipment' | 'backpack' | 'shop';
export const BOTTOM_NAVIGATION = {
    width: 720, height: 96, touchHeight: 104,
    resource: 'art/bottom-navigation/texture', sourceWidth: 1536, sourceHeight: 1024,
    slots: ['character', 'skills', 'equipment', 'backpack', 'shop'] as const,
};
/** Original generated RGBA is sliced; these are pixel rectangles, not painted replacements. */
export const NAVIGATION_FRAMES:Record<string,[number,number,number,number]> = {
    base:[34,196,427,186], normal:[500,145,310,269], active:[881,142,331,274],
    reserved:[1270,156,218,265], skills:[34,546,362,360], equipment:[422,539,339,351],
    shop:[800,554,367,327], close:[1204,553,300,339],
};

/** Screen-space navigation with shared popup override and an independent skin. */
export class BottomNavigation {
    readonly root:Node;
    readonly buttons:Node[]=[];
    private frames:Record<string,SpriteFrame>={};
    private bays:Node[]=[];
    private alignToScreen:()=>void;
    private override:{page:NavigationPage;close:()=>void}|null=null;
    private overrideArt:Node;

    constructor(parent:Node,canvas:Node,texture:Texture2D,open:(page:NavigationPage)=>void,characterTexture:Texture2D,backpackTexture:Texture2D){
        const {width,height,touchHeight}=BOTTOM_NAVIGATION;
        this.root=this.node('BottomNavigation',parent,0,-640,width,touchHeight);
        this.root.getComponent(UITransform).setAnchorPoint(.5,0);
        this.root.addComponent(BlockInputEvents);
        const widget=this.root.addComponent(Widget);widget.target=parent;
        widget.isAlignBottom=widget.isAlignLeft=widget.isAlignRight=true;
        widget.bottom=widget.left=widget.right=0;widget.alignMode=Widget.AlignMode.ON_WINDOW_RESIZE;widget.updateAlignment();
        let lastWidth=0,lastHeight=0;
        this.alignToScreen=()=>{
            const camera=canvas.getComponent(Canvas).cameraComponent;if(!camera.camera)return;
            const visibleHeight=camera.orthoHeight*2,visibleWidth=visibleHeight*camera.camera.aspect;
            if(Math.abs(lastWidth-visibleWidth)<.01&&Math.abs(lastHeight-visibleHeight)<.01)return;
            lastWidth=visibleWidth;lastHeight=visibleHeight;
            parent.getComponent(UITransform).setContentSize(visibleWidth,visibleHeight);widget.updateAlignment();
        };
        this.alignToScreen();director.on(Director.EVENT_BEFORE_DRAW,this.alignToScreen);
        for(const [key,[x,y,w,h]] of Object.entries(NAVIGATION_FRAMES)){
            const f=new SpriteFrame();f.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});f.packable=false;
            if(['base','normal','active'].includes(key))f.insetLeft=f.insetRight=f.insetTop=f.insetBottom=54;
            this.frames[key]=f;
        }
        this.image('BottomNavigationBackground',this.root,'base',0,height/2,width,height,true);
        const character=new SpriteFrame();character.reset({texture:characterTexture,rect:new Rect(0,0,characterTexture.width,characterTexture.height),originalSize:new Size(characterTexture.width,characterTexture.height)});character.packable=false;
        this.frames.character=character;
        const backpack=new SpriteFrame();backpack.reset({texture:backpackTexture,rect:new Rect(0,0,backpackTexture.width,backpackTexture.height),originalSize:new Size(backpackTexture.width,backpackTexture.height)});backpack.packable=false;
        this.frames.backpack=backpack;
        BOTTOM_NAVIGATION.slots.forEach((id,index)=>{
            const x=(index-2)*144,reserved=id.startsWith('reserved');
            this.bays.push(this.image('BottomNavBay-'+id,this.root,'normal',x,48,132,84,true));
            const art=this.node('BottomNavArt-'+id,this.root,x,48,132,84);
            this.icon('BottomNavIcon-'+id,art,reserved?'reserved':id,0,reserved?2:14,reserved?46:82,reserved?46:60);
            if(!reserved){
                const n=this.node('BottomNavLabel-'+id,art,0,-29,120,27),label=n.addComponent(Label);
                label.string={character:'人物',skills:'技能',equipment:'装备',backpack:'背包',shop:'商店'}[id];label.fontFamily='Microsoft YaHei';
                label.fontSize=20;label.lineHeight=24;label.isBold=true;label.color=new Color(255,244,211);
                label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;
                label.overflow=Label.Overflow.SHRINK;label.enableOutline=true;label.outlineColor=new Color(66,32,16);label.outlineWidth=2;
            }
            const button=this.node('BottomNav-'+id,this.root,x,touchHeight/2,144,touchHeight);this.buttons.push(button);
            if(reserved)return;
            let start:Vec2|null=null,cancelled=false;
            button.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{start=e.getUILocation().clone();cancelled=false;});
            button.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{if(start&&Vec2.distance(start,e.getUILocation())>=12)cancelled=true;});
            button.on(Node.EventType.TOUCH_CANCEL,()=>{start=null;cancelled=true;});
            button.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
                const end=e.getUILocation(),inside=button.getComponent(UITransform).getBoundingBoxToWorld().contains(end);
                if(start&&!cancelled&&inside&&Vec2.distance(start,end)<12){if(this.override?.page===id)this.override.close();else open(id as NavigationPage);}
                start=null;
            });
        });
        this.overrideArt=this.icon('PopupNavigationClose',this.root,'close',0,48,88,82);this.overrideArt.active=false;
    }

    /** The navbar owns its new shield skin; the popup still owns close behavior. */
    setOverride(page:NavigationPage|null,_popupFrame:SpriteFrame|null,close:(()=>void)|null){
        if(!isValid(this.root,true))return;
        this.root.getChildByName('BottomNavigationBackground').active=true;this.bays.forEach(b=>b.active=true);
        BOTTOM_NAVIGATION.slots.forEach((id,i)=>{
            this.root.getChildByName('BottomNavArt-'+id).active=true;
            this.bays[i].getComponent(Sprite).spriteFrame=this.frames.normal;
        });
        this.overrideArt.active=false;this.override=page&&close?{page,close}:null;
        if(!this.override)return;
        const index=BOTTOM_NAVIGATION.slots.indexOf(page);
        this.root.getChildByName('BottomNavArt-'+page).active=false;
        this.bays[index].getComponent(Sprite).spriteFrame=this.frames.active;
        this.overrideArt.setPosition((index-2)*144,48);this.overrideArt.active=true;
    }
    contains(point:{x:number;y:number}){
        const b=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return point.x>=b.x&&point.x<=b.x+b.width&&point.y>=b.y&&point.y<=b.y+b.height;
    }
    private node(name:string,parent:Node,x:number,y:number,width:number,height:number){
        const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.addComponent(UITransform).setContentSize(width,height);n.setPosition(x,y);return n;
    }
    private image(name:string,parent:Node,key:string,x:number,y:number,width:number,height:number,sliced=false){
        // Nine-slice borders have a common density; icons never use this stretching path.
        const density=sliced ? .4 : 1,n=this.node(name,parent,x,y,width/density,height/density),sprite=n.addComponent(Sprite);
        sprite.spriteFrame=this.frames[key];sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        if(sliced)sprite.type=Sprite.Type.SLICED;
        n.getComponent(UITransform).setContentSize(width/density,height/density);n.setScale(density,density,1);return n;
    }
    private icon(name:string,parent:Node,key:string,x:number,y:number,maxWidth:number,maxHeight:number){
        const f=this.frames[key],scale=Math.min(maxWidth/f.rect.width,maxHeight/f.rect.height);
        return this.image(name,parent,key,x,y,f.rect.width*scale,f.rect.height*scale);
    }
    destroy(){
        director.off(Director.EVENT_BEFORE_DRAW,this.alignToScreen);this.root.destroy();
        for(const f of Object.values(this.frames))f.destroy();this.frames={};
    }
}
