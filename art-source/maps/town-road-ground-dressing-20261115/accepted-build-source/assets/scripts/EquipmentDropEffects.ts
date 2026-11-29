import { dropEquipmentPixelDensity, dropEffectPixelDensity, PILLAR_LOCAL_SIZE, relativeSceneScale } from './DisplaySettings';
import { Node, UITransform, Layers, Sprite, SpriteFrame, Label, Color, UIOpacity,
    Texture2D, Rect, Size, Vec2, Vec4, Material, EffectAsset, gfx, resources, JsonAsset, Canvas } from 'cc';
import type { EquipmentItem } from './ProjectUIState';
import { EquipmentDropSequence, equipmentTier } from './EquipmentPresentation';
import { lootMotion, LootPoint, pillarMotes, LOOT_TIMING } from './EquipmentDropModel';
import { PickupFeed, PICKUP_ART } from './PickupFeed';
import { OriginalPickupPreview } from './OriginalPickupPreview';

interface Host {hero:()=>LootPoint;scale:()=>number;rollDrops?:(id:number)=>string[];spawned?:(id:number)=>void;resetLoot?:()=>void}
type Part={node:Node;sprite:Sprite;opacity:UIOpacity};
type Drop={root:Node;tag:Node;icon:Node;column:Part|null;burst:Part|null;field:Node|null;particles:Part[];flow:Material|null;
    age:number;item:EquipmentItem;start:LootPoint;end:LootPoint;hold:boolean;preview:boolean;tagOffset:number};
// Independent equipment/effect tuning preserves the approved Project geometry.
const ICON_SHIFT=10,ICON_LIFT=31;
// User's 640x360 reference: 24px text and a 156px minimum strip, in CSS pixels.
const NAMEPLATE_FONT_SIZE=24,NAMEPLATE_HEIGHT=38;
const NAMEPLATE_SCALE=5/6; // User's follow-up: 20px text; shrink the entire strip together.
// Shared optical centre from the approved Demo layout; per-image corrections stay in source pixels.
const DROP_VISUAL_CENTER=[1.5104895104895104,5.387755102040816] as const;
const PIVOTS=[[613/1254,933/1254],[262/512,245/512],[270/512,252/512]];

/** World presentation only; equipment ownership, stats and rewards are unchanged. */
export class EquipmentDropEffects {
    private dropLayer:Node;
    readonly active:Drop[]=[];
    readonly pickups:{id:string;tier:string}[]=[];
    private frames:SpriteFrame[]=[];
    private icons:Record<string,SpriteFrame>={};
    private nameplateFrame:SpriteFrame;
    private sequence:EquipmentDropSequence;
    feed:PickupFeed;
    originalPreview:OriginalPickupPreview;
    private pickupSerial=0;
    private layoutScale=0;
    private canvas:Canvas;
    private effect:EffectAsset;
    private items:EquipmentItem[]=[];

    static async create(objects:Node,overlay:Node,hud:Node,host:Host){
        const load=<T>(path:string,type:new(...args:any[])=>T):Promise<T>=>new Promise((resolve,reject)=>resources.load(path,type as any,(e,a)=>e?reject(e):resolve(a as T)));
        const [atlas,selected,catalog,effect,experience,gold,yuanbao,nameplate]=await Promise.all([load('art/equipment-drop-pillar-topheroes/texture',Texture2D),
            load('art/equipment-drop-selected-pillar/texture',Texture2D),load('data/backpack-catalog',JsonAsset),load('art/equipment-drop-flow',EffectAsset),
            load(PICKUP_ART.experience,SpriteFrame),load(PICKUP_ART.gold,SpriteFrame),load(PICKUP_ART.yuanbao,SpriteFrame),load('art/ground-nameplate-gradation/spriteFrame',SpriteFrame)]);
        const result=new EquipmentDropEffects(objects,overlay,hud,host);
        result.items=catalog.json.items;result.effect=effect;
        result.nameplateFrame=nameplate;
        result.sequence=new EquipmentDropSequence(result.items);
        for(const [texture,rect] of [[selected,new Rect(0,0,1254,1254)],[atlas,new Rect(512,512,512,512)],[atlas,new Rect(1024,512,512,512)]] as [Texture2D,Rect][]){
            const f=new SpriteFrame();f.reset({texture,rect,originalSize:new Size(rect.width,rect.height),offset:new Vec2(0,0)});f.packable=false;result.frames.push(f);
        }
        await Promise.all(result.items.map(async item=>result.icons[item.id]=await load(item.texture+'/spriteFrame',SpriteFrame)));
        result.feed=new PickupFeed(hud,{experience,gold,yuanbao},result.items,result.icons);
        result.originalPreview=await OriginalPickupPreview.create(hud);
        return result;
    }
    private constructor(objects:Node,private overlay:Node,hud:Node,private host:Host){
        // World-space drops render after all depth-sorted actors, below nameplates and HUD.
        this.dropLayer=this.node('EquipmentDrops',objects.parent);
        this.dropLayer.setSiblingIndex(objects.getSiblingIndex()+1);
        this.canvas=hud.parent.getComponent(Canvas);
    }
    private node(name:string,parent:Node,x=0,y=0,w=0,h=0){const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);n.addComponent(UITransform).setContentSize(w,h);return n;}
    private text(name:string,parent:Node,value:string,x:number,y:number,size:number,width:number,color:Color){
        const n=this.node(name,parent,x,y,width,size*1.8),label=n.addComponent(Label);label.string=value;label.fontFamily='Microsoft YaHei';label.fontSize=size;label.lineHeight=size*1.3;
        label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;label.color=color;label.enableOutline=true;label.outlineWidth=2;label.outlineColor=new Color(29,30,22,225);return label;
    }
    private color(item:EquipmentItem){return new Color(...equipmentTier(item).color);}
    private part(parent:Node,index:number,name:string,size:number){
        const n=this.node(name,parent,0,0,size,size),pivot=PIVOTS[index];n.getComponent(UITransform).setAnchorPoint(pivot[0],1-pivot[1]);
        const s=n.addComponent(Sprite);s.spriteFrame=this.frames[index];s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;n.getComponent(UITransform).setContentSize(size,size);
        const blend=s as Sprite&{_srcBlendFactor:gfx.BlendFactor;_dstBlendFactor:gfx.BlendFactor;_updateBlendFunc:()=>void};
        blend._srcBlendFactor=gfx.BlendFactor.SRC_ALPHA;blend._dstBlendFactor=index===0?gfx.BlendFactor.ONE_MINUS_SRC_ALPHA:gfx.BlendFactor.ONE;blend._updateBlendFunc();
        return {node:n,sprite:s,opacity:n.addComponent(UIOpacity)};
    }
    public enemySpawned(id:number){this.sequence.spawned(id);this.host.spawned?.(id);}
    public enemyDied(id:number,point:LootPoint){
        if(this.host.rollDrops){for(const itemId of this.host.rollDrops(id))this.spawn(itemId,point);return;}
        const item=this.sequence.died(id);if(item)this.spawn(item.id,point);
    }
    public preview(itemId:string,hold=true){
        this.closePreview();const h=this.host.hero(),factor=this.host.scale();
        return this.spawn(itemId,{x:h.x+125*factor,y:h.y+12*factor},hold,true);
    }
    public closePreview(){for(const d of [...this.active])if(d.preview)this.remove(d);}
    public spawn(itemId:string,point:LootPoint,hold=false,preview=false){
        const item=this.items.find(i=>i.id===itemId);if(!item)return null;
        if(this.active.length>=24)this.remove(this.active[0]);
        const root=this.node('EquipmentDrop-'+item.id,this.dropLayer,point.x,point.y),color=this.color(item),tier=equipmentTier(item);
        const icon=this.node('LootEquipmentIcon',root),sprite=icon.addComponent(Sprite);sprite.spriteFrame=this.icons[item.id];sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        // Apply the independent world-drop multiplier, never the inventory-only 112/400 fit.
        const equipmentDensity=dropEquipmentPixelDensity(item.kind)*(item.dropIconScale??1),effectDensity=dropEffectPixelDensity();
        const offset=item.displayOffset??[0,0];
        const geometry={width:item.width*equipmentDensity,height:item.height*equipmentDensity,rotation:item.displayRotation||0,x:DROP_VISUAL_CENTER[0]+offset[0]*equipmentDensity,y:DROP_VISUAL_CENTER[1]+offset[1]*equipmentDensity};icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);icon.angle=geometry.rotation;icon.setPosition(geometry.x+ICON_SHIFT,geometry.y+ICON_LIFT);
        let column:Part=null,burst:Part=null,field:Node=null,flow:Material=null;
        if(tier.effect){
            const effects=this.node('LootEffects',root);effects.setSiblingIndex(0);effects.setScale(effectDensity,effectDensity,1);
            column=this.part(effects,0,'LootColumn',PILLAR_LOCAL_SIZE);column.sprite.color=tier.effect==='gold'?Color.WHITE:color;
            flow=new Material();flow.initialize({effectAsset:this.effect,defines:{USE_TEXTURE:true}});column.sprite.customMaterial=flow;
            field=this.node('LootParticleField',effects);field.addComponent(UIOpacity);
            burst=this.part(effects,2,'LootPickupBurst',175);burst.sprite.color=color;
        }
        const width=Math.max(156,Array.from(item.name).length*NAMEPLATE_FONT_SIZE+44),tag=this.node('LootNameplate-'+item.id,this.overlay,0,0,width,NAMEPLATE_HEIGHT);
        // Original Gradation_Long asset: translucent field and two fading horizontal rules.
        // Use the existing Project tier palette, with warm raised lettering to match the HUD.
        const strip=(name:string,y:number,height:number,tint:Color)=>{
            const n=this.node(name,tag,0,y,width,height),s=n.addComponent(Sprite);
            s.spriteFrame=this.nameplateFrame;s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;s.color=tint;
            n.getComponent(UITransform).setContentSize(width,height);
        };
        strip('NameplateBackground',0,36,new Color(Math.round(color.r*.20),Math.round(color.g*.18),Math.round(color.b*.18),204));
        strip('NameplateUpperLine',17,2.6,new Color(color.r,color.g,color.b,230));
        strip('NameplateLowerLine',-17,2.6,new Color(color.r,color.g,color.b,190));
        const ink=new Color(Math.round(color.r*.8+255*.2),Math.round(color.g*.8+240*.2),Math.round(color.b*.8+211*.2));
        const label=this.text('LootName',tag,item.name,0,0,NAMEPLATE_FONT_SIZE,width-24,ink);
        label.isBold=true;label.enableWrapText=false;label.overflow=Label.Overflow.SHRINK;label.outlineColor=new Color(35,25,20,235);
        const factor=this.host.scale();
        const drop:Drop={root,tag,icon,column,burst,field,flow,particles:[],age:0,item,start:{x:point.x-18*factor,y:point.y+14*factor},end:{...point},hold,preview,tagOffset:0};
        this.placeNameplate(drop);
        this.active.push(drop);this.draw(drop);return drop;
    }
    private nameplateScale(){
        // Cancel screen adaptation and world zoom, retaining the reference's visible size.
        const height=document.getElementById('GameCanvas').getBoundingClientRect().height;
        const cssPerUnit=height/(this.canvas.cameraComponent.orthoHeight*2);
        return NAMEPLATE_SCALE/(cssPerUnit*Math.abs(this.overlay.worldScale.y));
    }
    private nameplateBase(d:Drop){
        const factor=this.host.scale(),scale=this.nameplateScale();
        const r=d.icon.angle*Math.PI/180,size=d.icon.getComponent(UITransform).contentSize;
        const bottom=(d.icon.position.y-(Math.abs(size.width*Math.sin(r))+Math.abs(size.height*Math.cos(r)))/2)*factor;
        // Preserve the approved centre below the complete icon while reducing the strip.
        return {x:d.end.x,y:d.end.y+bottom-(NAMEPLATE_HEIGHT/2+4)*scale/NAMEPLATE_SCALE,scale};
    }
    private placeNameplate(d:Drop,others=this.active){
        const base=this.nameplateBase(d),width=d.tag.getComponent(UITransform).width*base.scale,height=NAMEPLATE_HEIGHT*base.scale,gap=6*base.scale;
        let y=base.y;
        // Reserve falling items too. Allocate once so earlier names do not jump when a neighbour is picked up.
        for(let pass=0;pass<=others.length;pass++){
            let next=y;
            for(const other of others){
                if(!other.hold&&other.age>=LOOT_TIMING.collectStart)continue;
                const b=this.nameplateBase(other),w=other.tag.getComponent(UITransform).width*b.scale,h=NAMEPLATE_HEIGHT*b.scale,oy=b.y+other.tagOffset;
                if(Math.abs(base.x-b.x)<(width+w)/2+gap&&Math.abs(y-oy)<(height+h)/2+gap)
                    next=Math.min(next,oy-(height+h)/2-gap);
            }
            if(next===y)break;y=next;
        }
        d.tagOffset=y-base.y;
    }
    private draw(d:Drop){
        const factor=this.host.scale(),h=this.host.hero(),pose=lootMotion(d.age,d.hold,d.start,d.end,{x:h.x,y:h.y+68*factor},relativeSceneScale(factor)),tier=equipmentTier(d.item);
        d.root.setPosition(pose.x,pose.y);d.root.setScale(factor*pose.scale,factor*pose.scale,1);
        const tagBase=this.nameplateBase(d);
        d.tag.setScale(tagBase.scale,tagBase.scale,1);d.tag.setPosition(tagBase.x,tagBase.y+d.tagOffset);
        // Equipment identification now appears in the left pickup feed after collection.
        d.tag.active=false;
        if(d.column){
            const effectDensity=dropEffectPixelDensity();
            d.column.node.active=pose.phase==='ground';d.flow.setProperty('flowParams',new Vec4(Math.max(0,d.age-LOOT_TIMING.land),.5/1254,6,tier.effect==='gold'?1:0));
            const collect=pose.phase==='collect'?Math.min(1,(d.age-LOOT_TIMING.collectStart)/LOOT_TIMING.collect):0;
            d.field.active=pose.phase!=='fall';d.field.setPosition((d.end.x-pose.x)/(factor*pose.scale*effectDensity),(d.end.y-pose.y)/(factor*pose.scale*effectDensity));d.field.setScale(1/pose.scale,1/pose.scale,1);d.field.getComponent(UIOpacity).opacity=255*(1-collect);
            const visible=pillarMotes(d.age-LOOT_TIMING.land,d.hold?Infinity:LOOT_TIMING.wait);
            while(d.particles.length<visible.length)d.particles.push(this.part(d.field,1,'LootEmittedParticle-'+d.particles.length,40));
            d.particles.forEach((part,i)=>{const p=visible[i];part.node.active=!!p&&p.alpha>.003;if(!part.node.active)return;
                part.node.setPosition(p.x,p.y);part.node.getComponent(UITransform).setContentSize(p.width*.7,p.height*.7);part.sprite.color=this.color(d.item);part.opacity.opacity=p.alpha*255;
            });
            d.burst.node.active=pose.phase==='collect';d.burst.opacity.opacity=170*(1-collect);
        }
        return pose;
    }
    public update(dt:number,paused=false,hidden=false){
        const scale=this.nameplateScale();
        if(Math.abs(scale-this.layoutScale)>1e-6){
            // Reflow only on screen/zoom changes; ordinary pickups retain stable positions.
            this.active.forEach((d,i)=>this.placeNameplate(d,this.active.slice(0,i)));this.layoutScale=scale;
        }
        for(const d of [...this.active]){
            if(paused&&!d.preview)continue;d.age+=dt;const pose=this.draw(d);if(!pose.done)continue;
            if(!d.preview){
                this.pickups.push({id:d.item.id,tier:d.item.tier});if(this.pickups.length>50)this.pickups.shift();
                this.feed.notifyRewards('equipment-pickup-'+this.pickupSerial++,[{kind:'equipment',itemId:d.item.id,amount:1}]);
            }
            this.remove(d);
        }
        this.feed.update(dt,paused,hidden||this.originalPreview.root.active);
        this.originalPreview.update(dt,hidden);
    }
    private remove(d:Drop){const index=this.active.indexOf(d);if(index<0)return;this.active.splice(index,1);d.root.active=false;d.tag.active=false;d.root.destroy();d.tag.destroy();d.flow?.destroy();}
    public clear(){for(const d of [...this.active])this.remove(d);this.sequence.clear();this.host.resetLoot?.();this.pickups.length=0;this.pickupSerial=0;this.feed.clear();this.originalPreview.close();}
    public destroy(){this.clear();this.dropLayer.destroy();for(const f of this.frames)f.destroy();this.frames=[];this.feed.destroy();this.originalPreview.destroy();}
}
