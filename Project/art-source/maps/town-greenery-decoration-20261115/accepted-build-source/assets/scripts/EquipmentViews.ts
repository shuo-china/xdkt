import { previewPixelDensity } from './DisplaySettings';
import { equipmentIconLayout, equipmentTier } from './EquipmentPresentation';
import { Color, Mask, Node, ScrollView, sp, Sprite, UITransform, Vec2 } from 'cc';
import { Slot } from './Equipment';
import { EquipmentItem, EquipmentStore, ItemKind } from './ProjectUIState';
import { PopupSkin, tap, uiNode, uiText } from './PopupSkin';
import { OutfitBackAccessory } from './OutfitBackAccessory';
import { backpackEquipmentIconLayout, BACKPACK_GRID_COLUMNS, BACKPACK_GRID_CELL, BACKPACK_GRID_STEP, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';

export const ITEM_KINDS:ItemKind[]=['weapon','outfit','bracelet','ring','necklace'];
export const KIND_NAMES:Record<ItemKind,string>={weapon:'武器',outfit:'衣服',bracelet:'手镯',ring:'戒指',necklace:'项链',bloodstone:'回血石'};


export class EquipmentCell {
    readonly root:Node;private icon:Node;private selected:Node;private placeholder:Node;
    item:EquipmentItem|null=null;
    constructor(parent:Node,private skin:PopupSkin,name:string,readonly size:number,private select:()=>void,private fitVisibleSubject=true){
        this.root=skin.image(name,parent,'empty',0,0,size,size);tap(this.root,()=>this.select());
        skin.registerEquipmentFrame(this.root,size);
        this.icon=uiNode('EquipmentIcon',this.root);this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.selected=skin.image('Selected',this.root,'selection',0,0,size,size);this.selected.active=false;
        this.placeholder=uiNode('Placeholder',this.root);
    }
    bind(item:EquipmentItem|null,_equipped=false,selected=false,emptyKind?:ItemKind,locked=false){
        this.item=item;this.root.getComponent(Sprite).spriteFrame=this.skin.frames[item?equipmentTier(item).frame:'empty'];
        this.icon.active=!!item;this.selected.active=selected;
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
            const geometry=this.fitVisibleSubject?backpackEquipmentIconLayout(item,this.skin.equipmentDisplay,this.size):equipmentIconLayout(item,this.skin.equipmentDisplay,this.size);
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
    constructor(parent:Node,private skin:PopupSkin,private store:EquipmentStore,private onItem:(item:EquipmentItem)=>void){
        this.root=uiNode('EquipmentGrid',parent,0,0,BACKPACK_GRID_WIDTH,300);this.root.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EquipmentGridContent',this.root,0,150,BACKPACK_GRID_WIDTH,300);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.root.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.inertia=true;this.scroll.brake=.65;this.scroll.elastic=false;
        this.root.on(ScrollView.EventType.SCROLLING,()=>this.refresh());
    }
    layout(centerY:number,height:number){
        const offset=this.scroll.getScrollOffset().y;this.height=height;
        this.root.setPosition(0,centerY);this.root.getComponent(UITransform).setContentSize(BACKPACK_GRID_WIDTH,height);
        this.content.setPosition(0,height/2);this.resizeContent();this.setOffset(offset);
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.height,Math.ceil(this.items.length/BACKPACK_GRID_COLUMNS)*BACKPACK_GRID_STEP-(BACKPACK_GRID_STEP-BACKPACK_GRID_CELL));}
    setItems(items:EquipmentItem[],offset=0){this.scroll.stopAutoScroll();this.items=items;this.resizeContent();this.setOffset(offset);}
    setOffset(offset:number){this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.refresh();}
    getOffset(){return Math.max(0,this.scroll.getScrollOffset().y);}
    refresh(){
        const startRow=Math.max(0,Math.floor(this.getOffset()/BACKPACK_GRID_STEP)-1),count=Math.min(this.items.length,(Math.ceil(this.height/BACKPACK_GRID_STEP)+2)*BACKPACK_GRID_COLUMNS);
        while(this.cells.length<count){const i=this.cells.length;const c=new EquipmentCell(this.content,this.skin,'InventoryCell-'+i,BACKPACK_GRID_CELL,()=>{if(c.item)this.onItem(c.item);},true);this.cells.push(c);}
        this.offset=startRow*BACKPACK_GRID_COLUMNS;
        this.cells.forEach((cell,i)=>{
            const index=this.offset+i,item=this.items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.setPosition(-BACKPACK_GRID_WIDTH/2+BACKPACK_GRID_CELL/2+(index%BACKPACK_GRID_COLUMNS)*BACKPACK_GRID_STEP,-BACKPACK_GRID_CELL/2-Math.floor(index/BACKPACK_GRID_COLUMNS)*BACKPACK_GRID_STEP);
            cell.root.name='InventoryItem-'+item.id;cell.bind(item,this.store.equippedSlots(item.id).length>0,item.id===this.selectedId);
        });
    }
    stop(){this.scroll.stopAutoScroll();}
    setSelected(id:string|null){this.selectedId=id;this.refresh();}
}

// Appearance extents from the approved 432 GPU pose samples; keep in sync with actor art.
const PREVIEW_WEAPON_EXTENT:Readonly<Record<string,number>>={
    "wood-sword-192-width2-20261028": 100.9,
    "bronze-sword-192-width16-smooth-20261028": 112.3,
    "iron-sword-238-width14-20261028": 121.1,
    "bronze-axe-210-width16-broad-root-20261029": 116.4,
    "bahuang-283-width125-coaxial-20261028": 134.6,
    "lingfeng-332-width14-20261028": 161.9,
    "zhanmadao-326-width13-coaxial-v8-20261028": 151.8,
    "shura-262-width14-wide-socket-grip12-20261029": 132.7,
    "frost-sword-305-width128-20261028": 146.5,
    "lianyu-270-width12-shorttail-20261029": 131.7,
    "crimson-magic-sword-405-width15-20261028": 184.3,
    "fate-blade-360-width13-revised-20261028": 158.9,
    "jingzhongyue-308-stateitem-ratio-v5-20261028": 144.8,
    "judgement-rod-192-width13-nocord-20261028": 173.0,
    "dragon-slayer-378-width12-20261029": 192.9,
    "kaitian-423-width125-edge-20261029": 198.1,
    "king-blade-381-width12-v2-20261028": 190.1,
    "tianlong-sword-411-shortchain-r4-a2-20261028": 200.3
};
const PREVIEW_OUTFIT_EXTENT:Readonly<Record<string,number>>={
    "cloth-male-r2-20261028": 0.0,
    "light-armor-male-20261028": 0.0,
    "war-god-male-r2-20261028": 105.8,
    "tianmo-male-r3-20261029": 135.0,
    "thunder-male-r2-20261028": 199.5,
    "fengtian-armor-male-20261028": 98.2,
    "wangzhe-armor-male-20261028": 147.8,
    "tianlong-holy-robe-male-20261028": 176.3
};

/** A separate avatar, equivalent in responsibility to PartWorldPlayerImage. */
export class CharacterPreview {
    readonly root:Node;readonly body:Node;readonly skeleton:sp.Skeleton;
    private outfit='';private weapon='';private back:Node|null=null;
    private availableHalfWidth=200;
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
        this.fitToWidth(this.availableHalfWidth*2);
    }
    fitToWidth(width:number){
        this.availableHalfWidth=Math.max(1,width/2);
        const extent=Math.max(120,PREVIEW_WEAPON_EXTENT[this.game.weaponId]??201,PREVIEW_OUTFIT_EXTENT[this.game.outfitId]??201);
        const fit=Math.min(1,this.availableHalfWidth/extent);
        this.root.setScale(fit,fit,1);this.root.setPosition(-14*fit,-240);
    }
    destroy(){this.root.destroy();}
}
