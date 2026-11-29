import { loadUI } from './PopupSkin';
import { Node, UITransform, Layers, Sprite, SpriteFrame, Label, Color, EventTouch, Vec2 } from 'cc';

export type TownFrames = Record<string, SpriteFrame>;
// Top Heroes' forge badge uses 1.1 × 0.8 on its artwork. Both town markers share that scale.
const badgeArtScale=0.88;
/** Imported frames belong to their current town scene. */
export async function loadTownFrames():Promise<TownFrames> {
    const keys=['panel','close','bubble','strengthen','bloodstone','membership','berserk','recycle','portal-frame','portal','armor','accessory','weapon'];
    const frames:TownFrames={};
    await Promise.all(keys.map(async key=>{
        let path='art/town-interaction-ui/'+key;
        if(key==='portal')path='art/teleport-gateway-20261115';
        else if(['armor','accessory','weapon'].includes(key))path='art/town-bubble-icons-20261113/'+key;
        else if(['panel','close','bubble','recycle'].includes(key))path='maps/mengzhong-original-art/ui-'+key;
        else if(['strengthen','bloodstone','membership','berserk'].includes(key))path='art/mengzhong-square-icons/'+key;
        frames[key]=await loadUI(path+'/spriteFrame',SpriteFrame);
    }));
    return frames;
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
export function townNpcBubble(frames:TownFrames,parent:Node,id:string,icon:string,y:number){
    const width=76,height=89;
    const bubble=townNode('NpcFunctionBubble-'+id,parent,0,y,width,height);
    // Shrink about the tail so it stays above the same spot within the tap target.
    const centerY=(height*badgeArtScale-height)/2;
    townImage(frames,'bubble','NpcBubbleBackground',bubble,0,centerY,width*badgeArtScale,height*badgeArtScale);
    const iconSize=48*badgeArtScale;
    townImage(frames,icon,'NpcFunctionIcon',bubble,0,centerY+7*badgeArtScale,iconSize,iconSize);
    return bubble;
}
/** Thick outlined green ring and attached triangle, with the generated portal sprite. */
export function townWorldBadge(frames:TownFrames,parent:Node,y:number){
    const size=frames['portal-frame'].originalSize,width=92,height=width*size.height/size.width;
    const badge=townNode('TeleportStoneBubble',parent,0,y,width,height);
    const centerY=(height*badgeArtScale-height)/2;
    townImage(frames,'portal-frame','WorldEntryFrame',badge,0,centerY,width*badgeArtScale,height*badgeArtScale);
    const iconSize=46*badgeArtScale;
    townImage(frames,'portal','WorldEntryPortal',badge,0,centerY+11*badgeArtScale,iconSize,iconSize);
    return badge;
}
