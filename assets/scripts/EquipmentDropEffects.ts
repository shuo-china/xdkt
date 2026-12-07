import { loadUI } from './PopupSkin';
import { AssetScope } from './AssetScope';
import { EquipmentIcons } from './EquipmentIcons';
import { dropEquipmentPixelDensity, dropEffectPixelDensity, PILLAR_LOCAL_SIZE, relativeSceneScale } from './DisplaySettings';
import { Node, UITransform, Layers, Sprite, SpriteFrame, Color, UIOpacity,
    Texture2D, Rect, Size, Vec2, Vec4, Material, EffectAsset, gfx, JsonAsset } from 'cc';
import type { EquipmentItem } from './ProjectUIState';
import { EquipmentDropSequence, equipmentTier, mixEquipmentColor } from './EquipmentPresentation';
import { lootMotion, LootPoint, pillarMotes, LOOT_TIMING } from './EquipmentDropModel';
import { PickupFeed, PICKUP_ART } from './PickupFeed';
import { OriginalPickupPreview } from './OriginalPickupPreview';

interface Host {field:boolean;hero:()=>LootPoint;scale:()=>number;rollDrops?:(id:number)=>string[];spawned?:(id:number)=>void;resetLoot?:()=>void}
type Part={node:Node;sprite:Sprite;opacity:UIOpacity};
type Drop={root:Node;tag:Node;icon:Node;column:Part|null;burst:Part|null;field:Node|null;particles:Part[];flow:Material|null;
    age:number;item:EquipmentItem;start:LootPoint;end:LootPoint;hold:boolean;preview:boolean;onRecycled?:()=>void};
// Independent equipment/effect tuning preserves the approved Project geometry.
const ICON_SHIFT=10,ICON_LIFT=31;
// Shared optical centre from the approved Demo layout; per-image corrections stay in source pixels.
const DROP_VISUAL_CENTER=[1.5104895104895104,5.387755102040816] as const;
const PIVOTS=[[613/1254,933/1254],[262/512,245/512],[270/512,252/512]];

/** World presentation only; equipment ownership, stats and rewards are unchanged. */
export class EquipmentDropEffects {
    private dropLayer:Node;
    readonly active:Drop[]=[];
    readonly pickups:{id:string;tier:string}[]=[];
    private frames:SpriteFrame[]=[];
    private sequence:EquipmentDropSequence;
    feed:PickupFeed;
    originalPreview:OriginalPickupPreview;
    private pickupSerial=0;
    private effect:EffectAsset;
    private art=new AssetScope();
    private dropArt:Promise<void>;
    private originalLoad:Promise<OriginalPickupPreview>;
    private clearRevision=0;
    private previewRevision=0;
    private disposed=false;
    private items:EquipmentItem[]=[];

    static async create(objects:Node,overlay:Node,hud:Node,host:Host,icons:EquipmentIcons){
        const [catalog,experience,gold,yuanbao]=await Promise.all([loadUI('data/backpack-catalog',JsonAsset),
            loadUI(PICKUP_ART.experience,SpriteFrame),loadUI(PICKUP_ART.gold,SpriteFrame),loadUI(PICKUP_ART.yuanbao,SpriteFrame)]);
        const result=new EquipmentDropEffects(objects,overlay,hud,host,icons);
        result.items=catalog.json.items;result.sequence=new EquipmentDropSequence(result.items);
        if(host.field)await result.prepareDropArt();
        result.feed=new PickupFeed(hud,{experience,gold,yuanbao},result.items,result.icons);
        if(new URLSearchParams(window.location.search).get('test')==='1')await result.prepareOriginal();
        return result;
    }
    prepareOriginal(){
        if(!this.originalLoad)this.originalLoad=OriginalPickupPreview.create(this.hud).then(preview=>{
            if(this.disposed){preview.destroy();throw new Error('Preview closed');}
            return this.originalPreview=preview;
        }).catch(error=>{this.originalLoad=null;throw error;});
        return this.originalLoad;
    }
    private prepareDropArt(){
        if(!this.dropArt)this.dropArt=Promise.all([this.art.load('art/equipment-drop-pillar-topheroes/texture',Texture2D),
            this.art.load('art/equipment-drop-selected-pillar/texture',Texture2D),this.art.load('art/equipment-drop-flow',EffectAsset)]).then(([atlas,selected,effect])=>{
            if(this.disposed)return;
            this.effect=effect;
            for(const [texture,rect] of [[selected,new Rect(0,0,1254,1254)],[atlas,new Rect(512,512,512,512)],[atlas,new Rect(1024,512,512,512)]] as [Texture2D,Rect][]){
                const frame=new SpriteFrame();frame.reset({texture,rect,originalSize:new Size(rect.width,rect.height),offset:new Vec2(0,0)});
                frame.packable=false;this.frames.push(frame);
            }
        }).catch(error=>{this.dropArt=null;throw error;});
        return this.dropArt;
    }
    private constructor(objects:Node,private overlay:Node,private hud:Node,private host:Host,private icons:EquipmentIcons){
        // World-space drops render after all depth-sorted actors, below nameplates and HUD.
        this.dropLayer=this.node('EquipmentDrops',objects.parent);
        this.dropLayer.setSiblingIndex(objects.getSiblingIndex()+1);
    }
    private node(name:string,parent:Node,x=0,y=0,w=0,h=0){const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);n.addComponent(UITransform).setContentSize(w,h);return n;}
    private part(parent:Node,index:number,name:string,size:number){
        const n=this.node(name,parent,0,0,size,size),pivot=PIVOTS[index];n.getComponent(UITransform).setAnchorPoint(pivot[0],1-pivot[1]);
        const s=n.addComponent(Sprite);s.spriteFrame=this.frames[index];s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;n.getComponent(UITransform).setContentSize(size,size);
        const blend=s as Sprite&{_srcBlendFactor:gfx.BlendFactor;_dstBlendFactor:gfx.BlendFactor;_updateBlendFunc:()=>void};
        blend._srcBlendFactor=gfx.BlendFactor.SRC_ALPHA;blend._dstBlendFactor=index===0?gfx.BlendFactor.ONE_MINUS_SRC_ALPHA:gfx.BlendFactor.ONE;blend._updateBlendFunc();
        return {node:n,sprite:s,opacity:n.addComponent(UIOpacity)};
    }
    public enemySpawned(id:number){this.sequence.spawned(id);this.host.spawned?.(id);}
    public enemyDied(id:number,point:LootPoint){
        if(this.host.rollDrops){this.spawnRewards(this.host.rollDrops(id),point);return;}
        const item=this.sequence.died(id);if(item)this.spawn(item.id,point);
    }
    public preview(itemId:string,hold=true){
        this.closePreview();const h=this.host.hero(),factor=this.host.scale();
        return this.spawn(itemId,{x:h.x+125*factor,y:h.y+12*factor},hold,true);
    }
    public closePreview(){this.previewRevision++;for(const d of [...this.active])if(d.preview)this.remove(d);}
    public spawnRewards(ids:readonly string[],origin:LootPoint,recycled:readonly string[]=[],onRecycled?:()=>void){
        const all=[...ids,...recycled];
        if(!all.length)return;
        let remaining=recycled.length;
        const finishRecycle=()=>{if(--remaining===0)onRecycled?.();};
        const columns=Math.ceil(Math.sqrt(all.length)),rows=Math.ceil(all.length/columns);
        const scale=this.host.scale();
        all.forEach((id,index)=>{
            const row=Math.floor(index/columns),rowSize=Math.min(columns,all.length-row*columns);
            const landing={x:origin.x+(index%columns-(rowSize-1)/2)*82*scale,
                y:origin.y+((rows-1)/2-row)*55*scale};
            this.spawn(id,landing,false,false,origin,index>=ids.length?finishRecycle:undefined);
        });
    }
    public spawn(itemId:string,point:LootPoint,hold=false,preview=false,origin=point,onRecycled?:()=>void){
        const item=this.items.find(i=>i.id===itemId);if(!item)return null;
        if(!this.frames.length){
            const revision=this.clearRevision,request=this.previewRevision;
            void this.prepareDropArt().then(()=>{
                if(!this.disposed&&this.clearRevision===revision&&(!preview||this.previewRevision===request))this.spawn(itemId,point,hold,preview,origin,onRecycled);
            }).catch(error=>{if(!this.disposed)console.warn('Drop art unavailable',error);});
            return null;
        }
        if(this.active.length>=24)this.remove(this.active[0]);
        const root=this.node('EquipmentDrop-'+item.id,this.dropLayer,point.x,point.y),tier=equipmentTier(item);
        const icon=this.node('LootEquipmentIcon',root),sprite=icon.addComponent(Sprite);this.icons.bind(sprite,item);sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        // Apply the independent world-drop multiplier, never the inventory-only 112/400 fit.
        const equipmentDensity=dropEquipmentPixelDensity(item.kind)*(item.dropIconScale??1),effectDensity=dropEffectPixelDensity();
        const offset=item.displayOffset??[0,0];
        const geometry={width:item.width*equipmentDensity,height:item.height*equipmentDensity,rotation:item.displayRotation||0,x:DROP_VISUAL_CENTER[0]+offset[0]*equipmentDensity,y:DROP_VISUAL_CENTER[1]+offset[1]*equipmentDensity};icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);icon.angle=geometry.rotation;icon.setPosition(geometry.x+ICON_SHIFT,geometry.y+ICON_LIFT);
        let column:Part=null,burst:Part=null,field:Node=null,flow:Material=null;
        if(tier.effect){
            const light=mixEquipmentColor(tier.color,tier.rim,.42);
            const [rimR,rimG,rimB]=tier.rim;
            const effects=this.node('LootEffects',root);effects.setSiblingIndex(0);effects.setScale(effectDensity,effectDensity,1);
            column=this.part(effects,0,'LootColumn',PILLAR_LOCAL_SIZE);column.sprite.color=new Color(...light);
            flow=new Material();flow.initialize({effectAsset:this.effect,defines:{USE_TEXTURE:true}});column.sprite.customMaterial=flow;
            flow.setProperty('flowHighlight',new Vec4(rimR/255,rimG/255,rimB/255,.62));
            field=this.node('LootParticleField',effects);field.addComponent(UIOpacity);
            burst=this.part(effects,2,'LootPickupBurst',175);burst.sprite.color=new Color(...mixEquipmentColor(light,tier.rim,.35));
        }
        // The pickup feed displays the name. Keep the overlay anchor for existing scene consumers.
        const tag=this.node('LootNameplate-'+item.id,this.overlay);
        tag.active=false;
        const factor=this.host.scale();
        const drop:Drop={root,tag,icon,column,burst,field,flow,particles:[],age:0,item,start:{x:origin.x-18*factor,y:origin.y+14*factor},end:{...point},hold,preview,onRecycled};
        if(onRecycled)root.addComponent(UIOpacity);
        this.active.push(drop);this.draw(drop);return drop;
    }
    private draw(d:Drop){
        const factor=this.host.scale(),h=this.host.hero();
        const target=d.onRecycled?{x:d.end.x,y:d.end.y+14*factor}:{x:h.x,y:h.y+68*factor};
        const pose=lootMotion(d.age,d.hold,d.start,d.end,target,relativeSceneScale(factor));
        if(d.onRecycled&&pose.phase==='collect')d.root.getComponent(UIOpacity).opacity=255*Math.max(0,1-(d.age-LOOT_TIMING.collectStart)/LOOT_TIMING.collect);
        d.root.setPosition(pose.x,pose.y);d.root.setScale(factor*pose.scale,factor*pose.scale,1);
        if(d.column){
            const effectDensity=dropEffectPixelDensity();
            d.column.node.active=pose.phase==='ground';d.flow.setProperty('flowParams',new Vec4(Math.max(0,d.age-LOOT_TIMING.land),.5/1254,6,0));
            const collect=pose.phase==='collect'?Math.min(1,(d.age-LOOT_TIMING.collectStart)/LOOT_TIMING.collect):0;
            d.field.active=pose.phase!=='fall';d.field.setPosition((d.end.x-pose.x)/(factor*pose.scale*effectDensity),(d.end.y-pose.y)/(factor*pose.scale*effectDensity));d.field.setScale(1/pose.scale,1/pose.scale,1);d.field.getComponent(UIOpacity).opacity=255*(1-collect);
            const visible=pillarMotes(d.age-LOOT_TIMING.land,d.hold?Infinity:LOOT_TIMING.wait);
            while(d.particles.length<visible.length){
                const particle=this.part(d.field,1,'LootEmittedParticle-'+d.particles.length,40);
                particle.sprite.color=d.burst.sprite.color;
                d.particles.push(particle);
            }
            d.particles.forEach((part,i)=>{const p=visible[i];part.node.active=!!p&&p.alpha>.003;if(!part.node.active)return;
                part.node.setPosition(p.x,p.y);part.node.getComponent(UITransform).setContentSize(p.width*.7,p.height*.7);part.opacity.opacity=p.alpha*255;
            });
            d.burst.node.active=pose.phase==='collect';d.burst.opacity.opacity=170*(1-collect);
        }
        return pose;
    }
    public update(dt:number,paused=false,hidden=false){
        for(const d of [...this.active]){
            if(paused&&!d.preview)continue;d.age+=dt;const pose=this.draw(d);if(!pose.done)continue;
            if(!d.preview){
                this.pickups.push({id:d.item.id,tier:d.item.tier});if(this.pickups.length>50)this.pickups.shift();
                this.feed.notifyRewards('equipment-pickup-'+this.pickupSerial++,[{kind:'equipment',itemId:d.item.id,amount:1}]);
                d.onRecycled?.();
            }
            this.remove(d);
        }
        this.feed.update(dt,paused,hidden||!!this.originalPreview?.root.active);
        this.originalPreview?.update(dt,hidden);
    }
    private remove(d:Drop){const index=this.active.indexOf(d);if(index<0)return;this.active.splice(index,1);d.root.active=false;d.tag.active=false;d.root.destroy();d.tag.destroy();d.flow?.destroy();}
    public clear(){this.clearRevision++;for(const d of [...this.active])this.remove(d);this.sequence.clear();this.host.resetLoot?.();this.pickups.length=0;this.pickupSerial=0;this.feed.clear();this.originalPreview?.close();}
    public destroy(){this.disposed=true;this.clear();this.dropLayer.destroy();for(const f of this.frames)f.destroy();this.frames=[];this.feed.destroy();this.originalPreview?.destroy();this.art.close();}
}
