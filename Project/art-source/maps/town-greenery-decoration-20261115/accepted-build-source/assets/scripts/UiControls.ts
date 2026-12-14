import { BlockInputEvents, EventTouch, Layers, Node, UITransform, Vec2 } from 'cc';

export function uiNode(name:string,parent:Node,x=0,y=0,w=0,h=0){
    const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);n.addComponent(UITransform).setContentSize(w,h);return n;
}
export function hitArea(name:string,parent:Node,x:number,y:number,w:number,h:number){const n=uiNode(name,parent,x,y,w,h);n.addComponent(BlockInputEvents);return n;}
export function tap(n:Node,fn:()=>void){
    let start:Vec2|null=null,cancelled=false;
    n.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{start=e.getUILocation().clone();cancelled=false;});
    n.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>{if(start&&Vec2.distance(start,e.getUILocation())>=12)cancelled=true;});
    n.on(Node.EventType.TOUCH_CANCEL,()=>{start=null;cancelled=true;});
    n.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
        const end=e.getUILocation(),bounds=n.getComponent(UITransform).getBoundingBoxToWorld();
        const valid=start&&!cancelled&&Vec2.distance(start,end)<12&&bounds.contains(end);start=null;if(valid)fn();
    });
}
