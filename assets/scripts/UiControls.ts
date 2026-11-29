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
    const scale=FIELD_ACTION_SCALE,size=82*scale;
    const icon=uiNode(root.name+'Icon',root,0,15*scale,size,size).addComponent(Sprite);
    icon.spriteFrame=frame;icon.sizeMode=Sprite.SizeMode.CUSTOM;icon.trim=false;
    icon.node.getComponent(UITransform).setContentSize(size,size);
    const label=uiNode(root.name+'Label',root,0,-46*scale,labelWidth*scale,40*scale).addComponent(Label);
    label.string=caption;label.fontSize=27*scale;label.lineHeight=35*scale;
    label.fontFamily='Microsoft YaHei';label.isBold=true;label.color=new Color(255,249,216);
    label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;
    label.overflow=Label.Overflow.SHRINK;label.enableOutline=true;
    label.outlineColor=new Color(96,57,27);label.outlineWidth=2;
    return {icon,label};
}
export function tap(n:Node,fn:(point:Vec2)=>void){
    let start:Vec2|null=null,cancelled=false;
    n.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{start=e.getUILocation().clone();cancelled=false;});
    n.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{if(start&&Vec2.distance(start,e.getUILocation())>=12)cancelled=true;});
    n.on(Node.EventType.TOUCH_CANCEL,()=>{start=null;cancelled=true;});
    n.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
        const end=e.getUILocation(),bounds=n.getComponent(UITransform).getBoundingBoxToWorld();
        const valid=start&&!cancelled&&Vec2.distance(start,end)<12&&bounds.contains(end);start=null;if(valid)fn(end);
    });
}
