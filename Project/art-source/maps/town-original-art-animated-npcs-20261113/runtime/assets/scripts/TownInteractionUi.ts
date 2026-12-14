import { Node, UITransform, Layers, Sprite, SpriteFrame, Label, Color, EventTouch, Vec2, resources } from 'cc';

export type TownFrames = Record<string, SpriteFrame>;
let pending:Promise<TownFrames>|null=null;
/** Shared artwork and input helpers for town entry points and panels. */
export function loadTownFrames():Promise<TownFrames> {
    if(!pending)pending=Promise.all(['panel','close','bubble','strengthen','bloodstone','membership','berserk','recycle','portal-frame','portal'].map(key=>
        new Promise<[string,SpriteFrame]>((resolve,reject)=>resources.load((['panel','close','bubble','recycle'].indexOf(key)>=0?'maps/mengzhong-original-art/ui-'+key:'art/'+(['strengthen','bloodstone','membership','berserk','portal'].indexOf(key)>=0?'mengzhong-square-icons':'town-interaction-ui')+'/'+key)+'/spriteFrame',SpriteFrame,
            (err,asset)=>err?reject(err):resolve([key,asset]))))).then(entries=>{
                const frames:TownFrames={};for(const [key,frame]of entries)frames[key]=frame;return frames;
            }).catch(err=>{pending=null;throw err;});
    return pending;
}
export function townNode(name:string,parent:Node,x=0,y=0,w=0,h=0){
    const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);
    n.addComponent(UITransform).setContentSize(w,h);return n;
}
export function townImage(frames:TownFrames,key:string,name:string,parent:Node,x:number,y:number,w:number,h:number){
    const n=townNode(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.spriteFrame=frames[key];
    s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;n.getComponent(UITransform).setContentSize(w,h);return s;
}
export function townLabel(name:string,parent:Node,value:string,x:number,y:number,size:number,w:number,h:number){
    const n=townNode(name,parent,x,y,w,h),l=n.addComponent(Label);l.string=value;l.fontSize=size;l.lineHeight=size*1.3;
    l.fontFamily='Microsoft YaHei';l.isBold=true;l.color=new Color(255,249,216);
    l.horizontalAlign=Label.HorizontalAlign.CENTER;l.verticalAlign=Label.VerticalAlign.CENTER;l.overflow=Label.Overflow.SHRINK;
    l.enableOutline=true;l.outlineColor=new Color(96,57,27);l.outlineWidth=2;return l;
}
export function townContains(node:Node,p:{x:number;y:number}){
    if(!node.activeInHierarchy)return false;const b=node.getComponent(UITransform).getBoundingBoxToWorld();
    return p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;
}
export function townTap(node:Node,action:()=>void){
    let start:Vec2|null=null,cancelled=false;
    node.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{start=e.getUILocation().clone();cancelled=false;e.propagationStopped=true;});
    node.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{if(start&&Vec2.distance(start,e.getUILocation())>=14)cancelled=true;e.propagationStopped=true;});
    node.on(Node.EventType.TOUCH_CANCEL,()=>start=null);
    node.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
        const valid=start&&!cancelled&&Vec2.distance(start,e.getUILocation())<14&&townContains(node,e.getUILocation());
        start=null;e.propagationStopped=true;if(valid)action();
    });
}
/** Compact cream bubble; generated RGBA cutout retains a transparent edge guard. */
export function townNpcBubble(frames:TownFrames,parent:Node,id:string,icon:string,y:number,label?:string){
    const bubble=townNode('NpcFunctionBubble-'+id,parent,0,y,76,89);
    townImage(frames,'bubble','NpcBubbleBackground',bubble,0,0,76,89);
    if(label){const title=townLabel('NpcFunctionLabel',bubble,label,0,7,21,68,34);title.color=new Color(83,58,28);}
    else townImage(frames,icon,'NpcFunctionIcon',bubble,0,7,48,48);
    return bubble;
}
/** Thick outlined green ring and attached triangle, with the generated portal sprite. */
export function townWorldBadge(frames:TownFrames,parent:Node,y:number){
    const size=frames['portal-frame'].originalSize,height=92*size.height/size.width;
    const badge=townNode('TeleportStoneBubble',parent,0,y,92,height);
    townImage(frames,'portal-frame','WorldEntryFrame',badge,0,0,92,height);
    townImage(frames,'portal','WorldEntryPortal',badge,0,11,46,46);
    const title=townLabel('TeleportStoneLabel',badge,'传送',0,-26,18,84,26);
    title.outlineColor=new Color(22,25,20);
    return badge;
}
