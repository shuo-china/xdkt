import { director, Director, EventTouch, Node, SpriteFrame, UITransform, Vec2, Widget } from 'cc';

import { TopMessageToast } from './TopMessageToast';
import { FIELD_ACTION_SCALE, fieldActionArt, hitArea } from './UiControls';

/** Return control aligned above the bottom navigation. */
export class ReturnToTown {
    readonly root:Node;
    private returning=false;
    private alignToScreen:()=>void;

    constructor(parent:Node,frame:SpriteFrame,canReturn:()=>boolean,returnHome:()=>Promise<void>,bottomInset:()=>number,private messages:TopMessageToast,keepVisible=()=>false){
        this.root=hitArea('ReturnToTown',parent,0,0,118*FIELD_ACTION_SCALE,122*FIELD_ACTION_SCALE);
        const {label}=fieldActionArt(this.root,frame,'回城',100);

        // Keep the original proportions, with the requested smaller/lower-right placement.
        const widget=this.root.addComponent(Widget);widget.target=parent;
        widget.isAlignRight=widget.isAlignBottom=true;
        widget.right=4;
        widget.alignMode=Widget.AlignMode.ON_WINDOW_RESIZE;
        let lastWidth=0,lastHeight=0;
        this.alignToScreen=()=>{
            this.root.active=canReturn()||keepVisible();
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
        this.root.on(Node.EventType.TOUCH_END,async (e:EventTouch)=>{
            const valid=start&&!moved&&Vec2.distance(start,e.getUILocation())<14&&this.contains(e.getUILocation());
            start=null;e.propagationStopped=true;
            if(!valid||this.returning||!canReturn())return;
            this.returning=true;label.string='回城中';
            try{await returnHome();}catch(error){this.returning=false;if(this.root.isValid){label.string='回城';this.messages.show(this,'回城失败，请重试',{icon:'warning'});}console.error('回城失败',error);}
        });
    }

    contains(p:{x:number;y:number}){
        if(!this.root.activeInHierarchy)return false;
        const b=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;
    }
    destroy(){this.messages.dismiss(this);director.off(Director.EVENT_BEFORE_DRAW,this.alignToScreen);this.root.destroy();}
}
