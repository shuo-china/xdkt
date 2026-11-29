import {Color,director,Director,Graphics,Label,Layers,Node,Rect,Size,Sprite,SpriteFrame,UIOpacity,UITransform} from 'cc';
import {EquipmentItem} from './ProjectUIState';
import {equipmentIconLayout,equipmentTier} from './EquipmentPresentation';
import {PICKUP_FEED,PickupFeedModel,PickupReward,pickupOpacity,pickupQuantity} from './PickupFeedModel';

type Row={root:Node;icon:Sprite;label:Label;opacity:UIOpacity;serial:number};
export const PICKUP_ART={experience:'art/pickup-original/experience/spriteFrame',
    gold:'art/pickup-original/gold/spriteFrame',yuanbao:'art/pickup-original/yuanbao/spriteFrame'} as const;
// Let's Go Legends uses a 61-high pickup icon on its 1080-wide UI. Both feeds
// apply the same .9 newest-row scale, so only convert our 720-wide UI units.
const RESOURCE_ICON_HEIGHT=61*720/1080;
// Keep EXP unchanged. Fit the original coin and diamond to its visible height,
// retaining each silhouette's aspect ratio and leaving the source PNGs intact.
const RESOURCE_VISIBLE_HEIGHT=RESOURCE_ICON_HEIGHT*58/64;
const RESOURCE_ICON_HEIGHTS={experience:RESOURCE_ICON_HEIGHT,gold:RESOURCE_VISIBLE_HEIGHT,yuanbao:RESOURCE_VISIBLE_HEIGHT} as const;
const RESOURCE_ICON_RECTS={experience:[0,0,64,64],gold:[6,7,115,113],yuanbao:[4,17,115,94]} as const;
const RESOURCE_ICON_LEFT=10;
const RESOURCE_LABEL_LEFT=RESOURCE_ICON_LEFT+Math.max(...(Object.keys(RESOURCE_ICON_RECTS) as (keyof typeof RESOURCE_ICON_RECTS)[]).map(kind=>{
    const r=RESOURCE_ICON_RECTS[kind];return r[2]/r[3]*RESOURCE_ICON_HEIGHTS[kind];
}))+14;

/** Passive screen-space feed; no input listeners or BlockInputEvents. */
export class PickupFeed {
    readonly root:Node;
    readonly model=new PickupFeedModel();
    private previewModel=new PickupFeedModel();
    private rows:Row[]=[];
    private previewRewards:PickupReward[]=[];
    private previewClock=0;
    private previewSerial=0;
    previewPaused=false;
    private disposed=false;
    private suspended=false;
    private align:()=>void;

    constructor(private parent:Node,private frames:Record<'experience'|'gold'|'yuanbao',SpriteFrame>,private items:EquipmentItem[],private icons:Record<string,SpriteFrame>){
        this.frames={...frames};
        for(const kind of Object.keys(RESOURCE_ICON_RECTS) as (keyof typeof RESOURCE_ICON_RECTS)[]){
            const [x,y,w,h]=RESOURCE_ICON_RECTS[kind],frame=new SpriteFrame();
            frame.reset({texture:frames[kind].texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
            frame.packable=false;this.frames[kind]=frame;
        }
        this.root=this.node('PickupFeed',parent,0,0,244,300);
        for(let i=0;i<PICKUP_FEED.slots;i++){
            const root=this.node('PickupRow-'+i,this.root,0,0,244,58);
            root.getComponent(UITransform).setAnchorPoint(0,.5);
            // A faint transparent wash, no wood, rim or opaque plate. Fade into the scene.
            this.node('PickupBackground',root,0,0,244,48).addComponent(Graphics);
            const icon=this.node('PickupIcon',root,33,0,46,46).addComponent(Sprite);icon.sizeMode=Sprite.SizeMode.CUSTOM;icon.trim=false;
            const label=this.node('PickupAmount',root,156,0,146,44).addComponent(Label);
            label.fontFamily='Microsoft YaHei';label.fontSize=29;label.lineHeight=36;label.isBold=true;
            label.color=new Color(255,239,190);label.enableOutline=true;label.outlineWidth=2;label.outlineColor=new Color(57,29,15);
            label.horizontalAlign=Label.HorizontalAlign.LEFT;label.verticalAlign=Label.VerticalAlign.CENTER;label.overflow=Label.Overflow.SHRINK;
            label.enableWrapText=false;
            this.rows.push({root,icon,label,opacity:root.addComponent(UIOpacity),serial:-1});root.active=false;
        }
        // Newest row near the left middle, matching AlarmDropItemTf's bottom-aligned list.
        this.align=()=>{const size=parent.getComponent(UITransform);this.root.setPosition(-size.width/2+6,size.height/2-size.width*1038/1080);};
        this.align();director.on(Director.EVENT_BEFORE_DRAW,this.align);
    }
    get previewing(){return this.previewRewards.length>0;}
    /** Public integration point for a future reward service; eventId deduplicates one award batch. */
    notifyRewards(eventId:string,rewards:readonly PickupReward[]){
        if(this.disposed)return false;
        return this.model.enqueue(eventId,rewards.filter(r=>r.kind!=='equipment'||this.items.some(i=>i.id===r.itemId)));
    }
    preview(itemId:string){
        if(this.disposed)return;
        this.previewRewards=[...(this.items.some(i=>i.id===itemId)?[{kind:'equipment' as const,itemId,amount:1}]:[]),
            {kind:'experience',amount:3800},{kind:'gold',amount:4000},{kind:'yuanbao',amount:20}];
        this.replayPreview();
    }
    replayPreview(){
        if(!this.previewing)return;
        this.previewModel.clear();this.previewClock=0;this.previewSerial=0;
        this.previewPaused=false;
        this.previewModel.enqueue('preview-'+this.previewSerial++,this.previewRewards);
        this.invalidate();this.draw();
    }
    closePreview(){this.previewRewards=[];this.previewModel.clear();this.invalidate();this.draw();}
    togglePreview(){
        if(!this.previewing)return;
        if(this.previewPaused){this.previewPaused=false;return;}
        this.replayPreview();this.previewModel.update(.55);this.previewClock=.55;this.previewPaused=true;this.draw();
    }
    update(dt:number,paused:boolean,hidden=false){
        this.suspended=hidden;this.root.active=!hidden;
        if(hidden)return;
        if(this.previewing&&!this.previewPaused){
            this.previewClock+=dt;
            if(this.previewClock>=2.2){this.previewClock%=2.2;this.previewModel.enqueue('preview-'+this.previewSerial++,this.previewRewards);}
            this.previewModel.update(dt);
        }else if(!this.previewing&&!paused)this.model.update(dt);
        this.draw();
    }
    private draw(){
        const model=this.previewing?this.previewModel:this.model;
        this.root.active=!this.suspended;
        this.rows.forEach((row,index)=>{
            const entry=model.visible[index];row.root.active=!!entry;if(!entry)return;
            const age=model.time-entry.born,scale=PICKUP_FEED.scales[index];
            row.root.setScale(scale,scale,1);row.root.setPosition(0,index*60+Math.min(1,age/.05)*6);
            row.opacity.opacity=255*pickupOpacity(age);
            if(row.serial===entry.serial)return;row.serial=entry.serial;
            row.label.string=pickupQuantity(entry.reward.amount);
            const reward=entry.reward,icon=row.icon;
            row.label.fontSize=reward.kind==='equipment'?25:29;
            let width=244,labelLeft=83,tint=new Color(10,17,9);
            if(reward.kind==='equipment'){
                const item=this.items.find(i=>i.id===reward.itemId)!;
                const layout=equipmentIconLayout(item,{baseWidth:400,baseHeight:400},58);
                icon.spriteFrame=this.icons[item.id];icon.node.angle=layout.rotation;icon.node.setPosition(33+layout.x,layout.y);
                icon.node.getComponent(UITransform).setContentSize(layout.width,layout.height);
                // Names replace the equipment count; retain quantity text for resources.
                const color=equipmentTier(item).color;
                row.label.string=item.name;row.label.color=new Color(...color);
                tint=new Color(...color);
                width=Math.min(this.parent.getComponent(UITransform).width-12,Math.max(244,98+Array.from(item.name).length*29));
            }else{
                icon.spriteFrame=this.frames[reward.kind];icon.node.angle=0;
                const r=this.frames[reward.kind].rect,iconHeight=RESOURCE_ICON_HEIGHTS[reward.kind],fit=iconHeight/r.height,iconWidth=r.width*fit;
                icon.node.getComponent(UITransform).setContentSize(iconWidth,iconHeight);
                icon.node.setPosition(RESOURCE_ICON_LEFT+iconWidth/2,0);
                labelLeft=RESOURCE_LABEL_LEFT;width+=labelLeft-83;
                row.label.color=reward.kind==='experience'?new Color(185,255,125):new Color(255,221,112);
            }
            row.root.getComponent(UITransform).setContentSize(width,58);
            const labelWidth=width-labelLeft-15;
            row.label.node.getComponent(UITransform).setContentSize(labelWidth,44);
            row.label.node.setPosition(labelLeft+labelWidth/2,0);
            const background=row.root.getChildByName('PickupBackground'),wash=background.getComponent(Graphics);
            background.getComponent(UITransform).setContentSize(width,48);wash.clear();
            for(let x=0;x<width;x+=4){wash.fillColor=new Color(tint.r,tint.g,tint.b,Math.round(54*Math.sin(Math.PI*x/width)));wash.rect(x,-24,Math.min(4,width-x),48);wash.fill();}
        });
    }
    private invalidate(){for(const row of this.rows)row.serial=-1;}
    clear(){this.model.clear();this.previewModel.clear();this.previewRewards=[];this.invalidate();this.draw();}
    destroy(){this.clear();this.disposed=true;director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();for(const frame of Object.values(this.frames))frame.destroy();}
    private node(name:string,parent:Node,x:number,y:number,w:number,h:number){
        const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.addComponent(UITransform).setContentSize(w,h);n.setPosition(x,y);return n;
    }
}
