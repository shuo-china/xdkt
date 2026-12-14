import { BlockInputEvents, Color, director, Director, EventTouch, Label, Layers, Node,
    Sprite, SpriteFrame, UITransform, Vec2, Widget } from 'cc';

/** Original Top Heroes city control, adapted to Project's screen-sized HUD. */
export class ReturnToTown {
    readonly root:Node;
    private returning=false;
    private alignToScreen:()=>void;

    constructor(parent:Node,frame:SpriteFrame,canReturn:()=>boolean,returnHome:()=>void,bottomInset:()=>number){
        const scale=720/750*.8,width=118*scale,height=122*scale;
        this.root=this.node('ReturnToTown',parent,width,height);
        this.root.addComponent(BlockInputEvents);
        const sprite=this.node('ReturnToTownIcon',this.root,width,width).addComponent(Sprite);
        sprite.spriteFrame=frame;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        sprite.node.getComponent(UITransform).setContentSize(width,width);
        const label=this.node('ReturnToTownLabel',this.root,100*scale,40*scale).addComponent(Label);
        label.node.setPosition(0,-34*scale);label.string='回城';label.fontSize=30*scale;label.lineHeight=39*scale;
        label.fontFamily='Microsoft YaHei';label.isBold=true;label.color=new Color(255,249,216);
        label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;
        label.overflow=Label.Overflow.SHRINK;label.enableOutline=true;
        label.outlineColor=new Color(96,57,27);label.outlineWidth=2;

        // Keep the original proportions, with the requested smaller/lower-right placement.
        const widget=this.root.addComponent(Widget);widget.target=parent;
        widget.isAlignRight=widget.isAlignBottom=true;
        widget.right=4;
        widget.alignMode=Widget.AlignMode.ON_WINDOW_RESIZE;
        let lastWidth=0,lastHeight=0;
        this.alignToScreen=()=>{
            this.root.active=canReturn();
            const ui=parent.getComponent(UITransform);
            if(Math.abs(ui.width-lastWidth)<.01&&Math.abs(ui.height-lastHeight)<.01)return;
            lastWidth=ui.width;lastHeight=ui.height;
            widget.bottom=bottomInset()+16;widget.updateAlignment();
        };
        this.alignToScreen();director.on(Director.EVENT_BEFORE_DRAW,this.alignToScreen);

        let start:Vec2|null=null,moved=false;
        this.root.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{
            start=e.getUILocation().clone();moved=false;e.propagationStopped=true;
        });
        this.root.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{
            if(start&&Vec2.distance(start,e.getUILocation())>=14)moved=true;
            e.propagationStopped=true;
        });
        this.root.on(Node.EventType.TOUCH_CANCEL,()=>{start=null;});
        this.root.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
            const valid=start&&!moved&&Vec2.distance(start,e.getUILocation())<14&&this.contains(e.getUILocation());
            start=null;e.propagationStopped=true;
            if(!valid||this.returning||!canReturn())return;
            this.returning=true;
            try{returnHome();}catch(error){this.returning=false;throw error;}
        });
    }

    private node(name:string,parent:Node,width:number,height:number){
        const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);
        n.addComponent(UITransform).setContentSize(width,height);return n;
    }
    contains(p:{x:number;y:number}){
        if(!this.root.activeInHierarchy)return false;
        const b=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;
    }
    destroy(){director.off(Director.EVENT_BEFORE_DRAW,this.alignToScreen);this.root.destroy();}
}
