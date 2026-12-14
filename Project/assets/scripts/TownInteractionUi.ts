import { UI_FONT } from './UiTypography';
import { loadUI } from './PopupSkin';
import { Node, UITransform, Layers, Sprite, SpriteFrame, Label, Color, EventTouch, Vec2 } from 'cc';

export type TownFrames = Record<string, SpriteFrame>;
// Top Heroes' forge badge uses 1.1 × 0.8 on its artwork. Both town markers share that scale.
const badgeArtScale=0.88;
/** Imported frames belong to their current town scene. */
export async function loadTownFrames(keys=['panel','close','bubble','portal-frame','strengthen','bloodstone','membership','recycle','portal','armor','accessory','weapon','bestiary','blessing-oil','warehouse','boss-home']):Promise<TownFrames> {
    const frames:TownFrames={};
    await Promise.all(keys.map(async key=>{
        const path=key==='panel'
            ? 'maps/mengzhong-original-art/ui-panel'
            : key==='close'||key==='bubble' ? 'art/clarity-unified-20261207/ui-'+key
            : key==='portal-frame' ? 'art/clarity-unified-20261207/portal-frame'
            : key==='bloodstone' ? 'art/mengzhong-approved-service-icons-20261205/bloodstone-native'
            : 'art/mengzhong-approved-service-icons-20261205/'+key;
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
    l.fontFamily=UI_FONT;l.isBold=true;l.color=new Color(255,249,216);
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
// The full texture includes its tail. Fit the visible body to a circle at the original height.
function roundBubbleWidth(frame:SpriteFrame, height:number, bodyAspect:number){
    const source=frame.originalSize;
    return height * (source.width / source.height) / bodyAspect;
}

// Measured at alpha > 86 on the approved icon PNGs: [center X, center Y, farthest ink radius].
const townIconInk:Record<string,readonly [number,number,number]>={
    armor:[0.49688,0.49688,0.51387],
    weapon:[0.5,0.5,0.67617],
    accessory:[0.5,0.50313,0.5354],
    strengthen:[0.5,0.5,0.58063],
    membership:[0.5,0.5,0.552],
    bloodstone:[0.5,0.5,0.54653],
    recycle:[0.5,0.5,0.62414],
    bestiary:[0.5,0.5,0.62795],
    portal:[0.5,0.5,0.66328],
    'blessing-oil':[0.5,0.5,0.57],
    warehouse:[0.5,0.5,0.60],
    ranking:[0.5,0.5,0.6232],
    'boss-home':[0.496875,0.496875,0.527376],
};
const townIconRimGutter=8.5;

function townBubbleIcon(frames:TownFrames,key:string,name:string,parent:Node,y:number,innerRadius:number,gutter=townIconRimGutter){
    const [inkX,inkY,inkRadius]=townIconInk[key]??[.5,.5,.60];
    // Fit the visible silhouette into the safe circle without stretching tall or diagonal shapes.
    const size=(innerRadius-gutter)/inkRadius;
    return townImage(frames,key,name,parent,(.5-inkX)*size,y+(inkY-.5)*size,size,size);
}

export function townNpcBubble(frames:TownFrames,parent:Node,id:string,icon:string,centerAboveTop=51){
    const width=76,height=89;
    const body=parent.getComponent(UITransform);
    const y=body.height*(1-body.anchorY)+centerAboveTop;
    const bubble=townNode('NpcFunctionBubble-'+id,parent,0,y,width,height);
    // Shrink about the tail so it stays above the same spot within the tap target.
    const artHeight=height*badgeArtScale;
    const centerY=(artHeight-height)/2;
    const artWidth=roundBubbleWidth(frames.bubble,artHeight,92/97);
    townImage(frames,'bubble','NpcBubbleBackground',bubble,0,centerY,artWidth,artHeight);
    const innerRadius=Math.min(artWidth*92/98,artHeight*97/115)*.5;
    const iconCenterY=centerY+artHeight*(.5-50.5/115);
    townBubbleIcon(frames,icon,'NpcFunctionIcon',bubble,iconCenterY,innerRadius);
    return bubble;
}
/** World travel keeps its own green ring and dark background. The tail is not part of the circle. */
export function townWorldBadge(frames:TownFrames,parent:Node,y:number){
    const width=92,height=106;
    const badge=townNode('TeleportStoneBubble',parent,0,y,width,height);
    const frame=frames['portal-frame'];
    const artHeight=height*badgeArtScale;
    const centerY=(artHeight-height)/2;
    // Measured outer circular ring: 940 px across and 960 px high; source includes a centered tail.
    const artWidth=roundBubbleWidth(frame,artHeight,940/960);
    townImage(frames,'portal-frame','WorldEntryFrame',badge,0,centerY,artWidth,artHeight);
    const iconCenterY=centerY+artHeight*(.5-483/1083);
    const innerRadius=Math.min(artWidth*734/940,artHeight*752/1083)*.5;
    townBubbleIcon(frames,'portal','WorldEntryPortal',badge,iconCenterY,innerRadius,6.5);
    return badge;
}
