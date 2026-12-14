import { previewPixelDensity } from './DisplaySettings';
import { equipmentIconLayout, equipmentTier } from './EquipmentPresentation';
import { Color, Label, Mask, Node, ScrollView, sp, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import { Slot } from './Equipment';
import { EquipmentItem, EquipmentStore, ItemKind } from './ProjectUIState';
import { PopupSkin, tap, uiNode, uiText } from './PopupSkin';
import { OutfitBackAccessory } from './OutfitBackAccessory';

export const ITEM_KINDS:ItemKind[]=['weapon','outfit','bracelet','ring','necklace'];
export const KIND_NAMES:Record<ItemKind,string>={weapon:'武器',outfit:'衣服',bracelet:'手镯',ring:'戒指',necklace:'项链',bloodstone:'回血石'};

export interface EquipmentCellArt {frames:Record<string,SpriteFrame>;inventory?:boolean;}

export class EquipmentCell {
    readonly root:Node;private icon:Node;private selected:Node;private placeholder:Node;
    item:EquipmentItem|null=null;private tier:Label;private quantity:Label;private worn:Node;
    constructor(parent:Node,private skin:PopupSkin,name:string,readonly size:number,private select:()=>void,private art?:EquipmentCellArt){
        this.root=skin.image(name,parent,'empty',0,0,size,size);tap(this.root,()=>this.select());
        this.icon=uiNode('EquipmentIcon',this.root);this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.selected=skin.image('Selected',this.root,'selection',0,0,size,size);this.selected.active=false;
        this.placeholder=uiNode('Placeholder',this.root);
        if(art?.inventory){
            this.tier=uiText('EquipmentTier',this.root,'',-size*.19,size*.32,size*.15,size*.54,new Color(255,246,223));
            this.tier.horizontalAlign=Label.HorizontalAlign.LEFT;this.tier.enableOutline=true;this.tier.outlineWidth=2;this.tier.outlineColor=new Color(89,51,28);
            this.quantity=uiText('EquipmentQuantity',this.root,'',size*.30,-size*.32,size*.18,size*.30,new Color(255,246,223));
            this.quantity.enableOutline=true;this.quantity.outlineWidth=2;this.quantity.outlineColor=new Color(89,51,28);
            this.worn=uiNode('EquipmentWorn',this.root,0,-size*.34,size*.76,size*.24);
            const ribbon=this.worn.addComponent(Sprite);ribbon.spriteFrame=art.frames.equippedRibbon;ribbon.sizeMode=Sprite.SizeMode.CUSTOM;ribbon.trim=false;
            this.worn.getComponent(UITransform).setContentSize(size*.76,size*.24);
            uiText('EquipmentWornLabel',this.worn,'已穿戴',0,1,size*.13,size*.68,new Color(255,250,223));
        }
    }
    bind(item:EquipmentItem|null,equipped=false,selected=false,emptyKind?:ItemKind,locked=false){
        const frames=this.art?.frames||this.skin.frames;
        this.item=item;this.root.getComponent(Sprite).spriteFrame=frames[item?equipmentTier(item).frame:'empty'];
        this.selected.getComponent(Sprite).spriteFrame=frames.selection;
        this.icon.active=!!item;this.selected.active=selected;
        if(this.art?.inventory){this.tier.string=item?.tier||'';this.quantity.string=item&&!equipped?'1':'';this.worn.active=!!item&&equipped;}
        // Placeholder children are stable after initial construction; items only update the icon.
        this.placeholder.active=!item;
        if(!item&&!this.placeholder.children.length){
            if(locked)this.skin.icon('Lock',this.placeholder,'lock',0,4,this.size*.38);
            else if(emptyKind){
                this.skin.icon('EmptyType',this.placeholder,emptyKind,0,0,this.size*.42);
            }
            if(locked)uiText('LockedLabel',this.placeholder,'未开放',0,-this.size*.30,17,this.size-10,new Color(255,241,209));
        }
        if(item){
            const sprite=this.icon.getComponent(Sprite);sprite.spriteFrame=this.skin.icons[item.catalogId||item.id];sprite.trim=false;
            const geometry=equipmentIconLayout(item,this.skin.equipmentDisplay,this.size);
            this.icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);
            this.icon.setPosition(geometry.x,geometry.y);this.icon.angle=geometry.rotation;
        }
    }
    setSelected(value:boolean){this.selected.active=value;}
}

/** GScroll-style visible-row reuse with a native Cocos scrolling/masking viewport. */
export class EquipmentGrid {
    readonly root:Node;readonly scroll:ScrollView;readonly content:Node;
    readonly cells:EquipmentCell[]=[];
    private items:EquipmentItem[]=[];private height=300;private offset=0;
    private selectedId:string|null=null;
    private readonly cellSize:number;private readonly step:number;private readonly gridWidth:number;
    constructor(parent:Node,private skin:PopupSkin,private store:EquipmentStore,private onItem:(item:EquipmentItem)=>void,private art?:EquipmentCellArt){
        this.cellSize=art?104:112;this.step=art?121:126;this.gridWidth=art?588:616;
        this.root=uiNode('EquipmentGrid',parent,0,0,this.gridWidth,300);this.root.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EquipmentGridContent',this.root,0,150,this.gridWidth,300);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.root.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.inertia=true;this.scroll.brake=.65;this.scroll.elastic=false;
        this.root.on(ScrollView.EventType.SCROLLING,()=>this.refresh());
    }
    layout(centerY:number,height:number){
        const offset=this.scroll.getScrollOffset().y;this.height=height;
        this.root.setPosition(0,centerY);this.root.getComponent(UITransform).setContentSize(this.gridWidth,height);
        this.content.setPosition(0,height/2);this.resizeContent();this.setOffset(offset);
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.height,Math.ceil(this.items.length/5)*this.step-(this.step-this.cellSize));}
    setItems(items:EquipmentItem[],offset=0){this.scroll.stopAutoScroll();this.items=items;this.resizeContent();this.setOffset(offset);}
    setOffset(offset:number){this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.refresh();}
    getOffset(){return Math.max(0,this.scroll.getScrollOffset().y);}
    refresh(){
        const startRow=Math.max(0,Math.floor(this.getOffset()/this.step)-1),count=Math.min(this.items.length,(Math.ceil(this.height/this.step)+2)*5);
        while(this.cells.length<count){const i=this.cells.length;const c=new EquipmentCell(this.content,this.skin,'InventoryCell-'+i,this.cellSize,()=>{if(c.item)this.onItem(c.item);},this.art);this.cells.push(c);}
        this.offset=startRow*5;
        this.cells.forEach((cell,i)=>{
            const index=this.offset+i,item=this.items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.setPosition(-2*this.step+(index%5)*this.step,-this.cellSize/2-Math.floor(index/5)*this.step);
            cell.root.name='InventoryItem-'+item.id;cell.bind(item,this.store.equippedSlots(item.id).length>0,item.id===this.selectedId);
        });
    }
    stop(){this.scroll.stopAutoScroll();}
    setSelected(id:string|null){this.selectedId=id;this.refresh();}
}

/** A separate avatar, equivalent in responsibility to PartWorldPlayerImage. */
export class CharacterPreview {
    readonly root:Node;readonly body:Node;readonly skeleton:sp.Skeleton;
    private outfit='';private weapon='';private back:Node|null=null;
    // Calibrated once against all 18 weapons x 8 outfits, including the largest wings.
    readonly scale=previewPixelDensity();
    constructor(parent:Node,private game:any){
        this.root=uiNode('CharacterPreview',parent,-14,-430,400,340);
        const shadow=uiNode('Shadow',this.root,0,-2,160,35),sprite=shadow.addComponent(Sprite);sprite.spriteFrame=game.sprites.shadow;sprite.sizeMode=Sprite.SizeMode.CUSTOM;shadow.getComponent(UITransform).setContentSize(160,35);
        this.body=uiNode('PreviewSpine',this.root);this.body.setScale(this.scale,this.scale,1);
        this.skeleton=this.body.addComponent(sp.Skeleton);this.skeleton.premultipliedAlpha=true;this.refresh();
    }
    refresh(){
        if(this.outfit!==this.game.outfitId){
            this.outfit=this.game.outfitId;this.skeleton.skeletonData=this.game.skeletons.hero;
            this.skeleton.setAnimation(0,'idle',true);this.skeleton.paused=false;
            if(this.back){this.back.active=false;this.back.destroy();this.back=null;}
            if(this.game.outfitBack){
                this.back=uiNode('PreviewBackAccessory',this.root);this.back.setSiblingIndex(this.body.getSiblingIndex());
                this.back.addComponent(OutfitBackAccessory).configure(this.body,this.skeleton,this.game.sprites['outfit-back'],this.game.outfitBack);
            }
            this.weapon='';
        }
        if(this.weapon!==this.game.weaponId){this.weapon=this.game.weaponId;this.skeleton.setSlotTexture('archer24',this.game.weaponTextures[this.weapon],true);}
    }
    destroy(){this.root.destroy();}
}
