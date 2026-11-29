import {Color,director,Director,Font,Label,Layers,Node,resources,Sprite,SpriteFrame,UIOpacity,UITransform} from 'cc';

/** Read directly from ItemDropSlotFalse_clip's streamed cubic coefficients. */
export function originalPickupPose(age:number){
    if(age<0||age>=1.25)return {y:0,alpha:0};
    if(age<.05)return {y:(-960000*age+72000)*age*age,alpha:(-16000*age+1200)*age*age};
    if(age<.8500000238418579)return {y:60,alpha:1};
    const t=age-.8500000238418579;
    return {y:60,alpha:age>=1.1166666746139526?0:Math.max(0,(105.4687728881836*t-42.18750762939453)*t*t+1)};
}

/** Read-only original resource reference; never participates in actual reward collection. */
export class OriginalPickupPreview {
    readonly root:Node;
    readonly rows:{slot:Node;item:Node;opacity:UIOpacity;label:Label}[]=[];
    time=.3;
    playing=false;
    private align:()=>void;
    static async create(parent:Node){
        const load=<T>(p:string,t:new(...args:any[])=>T)=>new Promise<T>((resolve,reject)=>resources.load(p,t as any,(e,a)=>e?reject(e):resolve(a as T)));
        const [back,sword,exp,coin,font]=await Promise.all([
            ...['background','sword','experience','gold'].map(n=>load('art/pickup-original/'+n+'/spriteFrame',SpriteFrame)),
            load('art/pickup-original/font',Font)]);
        return new OriginalPickupPreview(parent,back as SpriteFrame,[sword,exp,coin] as SpriteFrame[],font as Font);
    }
    private constructor(private parent:Node,back:SpriteFrame,icons:SpriteFrame[],font:Font){
        this.root=this.node('OriginalPickupPreview',parent,0,0,300,495);this.root.getComponent(UITransform).setAnchorPoint(0,1);
        for(let index=0;index<3;index++){
            const slot=this.node('AlarmDropItem-'+index,this.root,0,0,220,60);slot.getComponent(UITransform).setAnchorPoint(0,0);
            const item=this.node('Item',slot,0,30,80,80);item.getComponent(UITransform).setAnchorPoint(0,.5);
            const bg=this.image('DropItemBack',item,back,109.42999267578125,0,238.86000061035156,70);bg.color=new Color(0,0,0,100);
            this.image('iconDropItem',item,icons[index],40,0,61,61);
            const labelNode=this.node('txtDropItem',item,86.19999694824219,0,136.61000061035156,61);labelNode.getComponent(UITransform).setAnchorPoint(0,.5);
            const label=labelNode.addComponent(Label);label.font=font;label.useSystemFont=false;label.fontSize=35;label.lineHeight=42;
            label.color=new Color(248,255,0);label.horizontalAlign=Label.HorizontalAlign.LEFT;label.verticalAlign=Label.VerticalAlign.CENTER;
            label.overflow=Label.Overflow.SHRINK;label.spacingX=-1.75;label.string=['+1','+3,800','+4,000'][index];
            this.rows.push({slot,item,label,opacity:item.addComponent(UIOpacity)});
        }
        this.align=()=>{const frame=parent.getComponent(UITransform),scale=frame.width/1080;
            this.root.setScale(scale,scale,1);this.root.setPosition(-frame.width/2,frame.height/2-633*scale);};
        this.align();director.on(Director.EVENT_BEFORE_DRAW,this.align);this.root.active=false;
    }
    open(){this.time=.3;this.playing=false;this.root.active=true;this.draw();}
    close(){this.root.active=false;this.playing=false;}
    replay(){this.time=0;this.playing=true;this.draw();}
    toggle(){this.playing=!this.playing;if(!this.playing)this.time=.3;this.draw();}
    update(dt:number,hidden=false){if(!this.root.active)return;if(hidden){this.close();return;}
        if(this.playing)this.time=(this.time+dt)%2.2;this.draw();}
    private draw(){
        // Original ShowDropItemsIE dequeues one per frame, SetAsLastSibling puts newest below.
        const latest=Math.min(2,Math.floor(this.time*60));
        this.rows.forEach((r,i)=>{const age=this.time-i/60,pose=originalPickupPose(age),rank=latest-i;
            r.slot.active=age>=0&&age<1.25;if(!r.slot.active)return;
            r.slot.setPosition(0,-495+rank*75+pose.y);r.item.setScale(.9-rank*.05,.9-rank*.05,1);r.opacity.opacity=255*pose.alpha;
        });
    }
    destroy(){director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
    private node(name:string,parent:Node,x:number,y:number,w:number,h:number){const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.addComponent(UITransform).setContentSize(w,h);n.setPosition(x,y);return n;}
    private image(name:string,parent:Node,frame:SpriteFrame,x:number,y:number,w:number,h:number){const n=this.node(name,parent,x,y,w,h),s=n.addComponent(Sprite);s.spriteFrame=frame;s.trim=false;s.sizeMode=Sprite.SizeMode.CUSTOM;n.getComponent(UITransform).setContentSize(w,h);return s;}
}
