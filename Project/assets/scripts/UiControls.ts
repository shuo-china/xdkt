import { UI_FONT } from './UiTypography';
import { BlockInputEvents, Color, EventTouch, Label, Layers, Node, Rect, Sprite, SpriteFrame, Texture2D, UITransform, Vec2 } from 'cc';

/** The editor and original-art review use the full source sheet. */
export function uiTextureRect(path:string,texture:Texture2D,source:Rect):Rect {
    const layouts=(window as Window & {__uiTextureLayouts?:Record<string,{size:number[];regions:number[][]}>}).__uiTextureLayouts;
    const layout=layouts?.[path];
    if(!layout || texture.width!==layout.size[0] || texture.height!==layout.size[1])return source;
    const region=layout.regions.find(([x,y,w,h])=>x===source.x && y===source.y && w===source.width && h===source.height);
    if(!region)throw new Error('Missing packed UI region in '+path);
    return new Rect(region[4],region[5],source.width,source.height);
}

export function uiNode(name:string,parent:Node,x=0,y=0,w=0,h=0){
    const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);n.addComponent(UITransform).setContentSize(w,h);return n;
}
export function hitArea(name:string,parent:Node,x:number,y:number,w:number,h:number){const n=uiNode(name,parent,x,y,w,h);n.addComponent(BlockInputEvents);return n;}
export const FIELD_ACTION_SCALE=720/750*.8;
/** The illustrated controls just above the bottom navigation share a caption baseline. */
export function fieldActionArt(root:Node,frame:SpriteFrame,caption:string,labelWidth:number){
    const scale=FIELD_ACTION_SCALE,height=82*scale,width=height*frame.originalSize.width/frame.originalSize.height;
    const icon=uiNode(root.name+'Icon',root,0,15*scale,width,height).addComponent(Sprite);
    icon.spriteFrame=frame;icon.sizeMode=Sprite.SizeMode.CUSTOM;icon.trim=false;
    icon.node.getComponent(UITransform).setContentSize(width,height);
    const label=uiNode(root.name+'Label',root,0,-46*scale,labelWidth*scale,40*scale).addComponent(Label);
    label.string=caption;label.fontSize=27*scale;label.lineHeight=35*scale;
    label.fontFamily=UI_FONT;label.isBold=true;label.color=new Color(255,249,216);
    label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;
    label.overflow=Label.Overflow.SHRINK;label.enableOutline=true;
    label.outlineColor=new Color(96,57,27);label.outlineWidth=2;
    return {icon,label};
}
export function tap(n:Node,fn:(point:Vec2)=>void,repeat?:{delayMs:number;intervalMs:number;enabled:()=>boolean},onPress?:(pressed:boolean)=>void){
    let press:{id:number;start:Vec2;repeated:boolean}|null=null;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const contains=(point:Vec2)=>n.getComponent(UITransform).getBoundingBoxToWorld().contains(point);
    const cancel=()=>{
        const wasPressed=press!==null;
        press=null;
        clearTimeout(timer);
        timer=undefined;
        if(repeat||onPress)window.removeEventListener('blur',cancel);
        if(wasPressed)onPress?.(false);
    };
    const tick=()=>{
        if(!press||!n.activeInHierarchy||!repeat.enabled())return;
        press.repeated=true;
        fn(press.start);
        if(press&&repeat.enabled())timer=setTimeout(tick,repeat.intervalMs);
    };
    n.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{
        if(press)return;
        press={id:e.getID(),start:e.getUILocation().clone(),repeated:false};
        if(repeat||onPress)window.addEventListener('blur',cancel);
        onPress?.(true);
        if(repeat?.enabled())timer=setTimeout(tick,repeat.delayMs);
    });
    n.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{
        if(!press||press.id!==e.getID())return;
        const point=e.getUILocation();
        if(Vec2.distance(press.start,point)>=12||((repeat||onPress)&&!contains(point)))cancel();
    });
    n.on(Node.EventType.TOUCH_CANCEL,(e:EventTouch)=>{if(press?.id===e.getID())cancel();});
    n.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
        if(!press||press.id!==e.getID())return;
        const end=e.getUILocation();
        const valid=!press.repeated&&Vec2.distance(press.start,end)<12&&contains(end);
        cancel();
        if(valid)fn(end);
    });
    if(repeat||onPress)n.once(Node.EventType.NODE_DESTROYED,cancel);
    return cancel;
}
