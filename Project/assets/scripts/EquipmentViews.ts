import { previewPixelDensity } from './DisplaySettings';
import { equipmentIconLayout, equipmentTier } from './EquipmentPresentation';
import { PARALYSIS_RING_ID } from './core/ParalysisRing';
import { Color, Label, Mask, Node, ScrollView, sp, Sprite, UITransform, Vec2 } from 'cc';
import { detailEnhancementLevel, hasExceptionalAttributes, weaponAffixCount } from './core/EquipmentDetailModel';
import { EquipmentItem, EquipmentStore, ItemKind } from './core/ProjectUIState';
import { PopupSkin, tap, uiNode, uiText } from './PopupSkin';
import { OutfitBackAccessory } from './OutfitBackAccessory';
import { createOutfitSkeleton, replaceOutfitSkeleton } from './HeroAppearance';
import { backpackColumnX, backpackEquipmentIconLayout, BACKPACK_GRID_COLUMNS, BACKPACK_GRID_CELL, BACKPACK_GRID_STEP, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';

export const ITEM_KINDS:ItemKind[]=['weapon','outfit','bracelet','ring','necklace'];
export const KIND_NAMES:Record<ItemKind,string>={weapon:'武器',outfit:'衣服',bracelet:'手镯',ring:'戒指',necklace:'项链',bloodstone:'回血石'};


export function bindEquipmentArt(skin:PopupSkin,frame:Node,icon:Node,item:EquipmentItem,size:number,fitVisibleSubject=true){
    const key=(item.catalogId??item.id)===PARALYSIS_RING_ID?'gear-paralysis':'gear-'+equipmentTier(item).frame;
    frame.getComponent(Sprite).spriteFrame=skin.frames[key];
    bindEquipmentIcon(skin,icon,item,size,fitVisibleSubject);
}

export function bindEquipmentIcon(skin:PopupSkin,icon:Node,item:EquipmentItem,size:number,fitVisibleSubject=true){
    const sprite=icon.getComponent(Sprite);skin.itemIcons.bind(sprite,item);sprite.trim=false;
    const layout=fitVisibleSubject?backpackEquipmentIconLayout:equipmentIconLayout;
    const geometry=layout(item,skin.equipmentDisplay,size);
    icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);
    icon.setPosition(geometry.x,geometry.y);icon.angle=geometry.rotation;
}

export class EquipmentBadges {
    private lock:Node;
    private worn:Node;
    private level:Label;
    private affixDots:Node[]=[];
    constructor(private skin:PopupSkin,private parent:Node,private size:number){
        this.lock=skin.icon('EquipmentLocked',parent,'gear-lock',-size*.313,size*.317,size*.207);
        this.worn=skin.icon('EquipmentWorn',parent,'gear-worn',-size*.32,-size*.317,size*.222);
        const levelSize=size*.19*1.08;
        this.level=uiText('EnhancementLevel',parent,'',size*.42,size*.416,levelSize,size*.58,Color.WHITE);
        const bounds=this.level.node.getComponent(UITransform);
        bounds.setAnchorPoint(1,1);bounds.height=levelSize;
        this.level.isBold=true;this.level.enableOutline=true;this.level.outlineWidth=1.5;this.level.outlineColor=new Color(64,37,20);this.level.lineHeight=levelSize;
        this.level.enableWrapText=false;this.level.horizontalAlign=Label.HorizontalAlign.RIGHT;
        this.level.verticalAlign=Label.VerticalAlign.TOP;
        this.bind(null,false,0);
    }
    bind(item:EquipmentItem|null,equipped:boolean,level:number|null=item?detailEnhancementLevel(item):0,showLock=true){
        this.lock.active=showLock&&!!item?.locked;
        this.worn.active=!!item&&equipped;
        this.level.node.active=!!item&&level>0;
        this.level.string=this.level.node.active?'+'+level:'';
        const count=weaponAffixCount(item)||(hasExceptionalAttributes(item)?1:0);
        // Start at the original right-hand anchor; additional dots extend to the left.
        const step=Math.min(.166,.48/Math.max(1,count-1)),scale=step/.166;
        while(this.affixDots.length<count){
            const index=this.affixDots.length;
            this.affixDots.push(this.skin.icon('EquipmentAffixDot-'+index,this.parent,'gear-affix-dot',0,0,this.size*.15));
        }
        this.affixDots.forEach((dot,index)=>{
            dot.active=index<count;
            if(dot.active){
                dot.setPosition(this.size*(.332-index*step),-this.size*.349);
                dot.setScale(scale,scale,1);
            }
        });
    }
}

export class EquipmentCell {
    readonly root:Node;private icon:Node;private selected:Node;private placeholder:Node;private badges:EquipmentBadges;
    item:EquipmentItem|null=null;
    constructor(parent:Node,private skin:PopupSkin,name:string,readonly size:number,private select:(point?:Vec2)=>void,private fitVisibleSubject=true,relativeScale:number|null=1){
        this.root=skin.image(name,parent,'gear-empty',0,0,size,size);tap(this.root,point=>this.select(point));
        // A grid that scales its viewport already sets the visible size of every cell.
        if(relativeScale!==null)skin.registerEquipmentFrame(this.root,size,relativeScale);
        this.icon=uiNode('EquipmentIcon',this.root);this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.selected=uiNode('Selected',this.root,0,0,size,size);this.selected.active=false;
        // The selected draft uses the original 80px gold ornament on a 350px slot.
        // Mirror that ornament at each corner without tinting the tier frame or icon.
        for(const [name,x,y] of [['TopLeft',-1,1],['TopRight',1,1],['BottomLeft',-1,-1],['BottomRight',1,-1]] as const){
            const corner=skin.icon('Selection'+name,this.selected,'gear-selection-corner',0,0,size*80/350);
            const {width,height}=corner.getComponent(UITransform);
            corner.setPosition(x*(size-width)/2,y*(size-height)/2);
            corner.setScale(-x,y,1);
        }
        this.placeholder=uiNode('Placeholder',this.root);
        this.badges=new EquipmentBadges(skin,this.root,size);
    }
    bind(item:EquipmentItem|null,equipped=false,selected=false,emptyKind?:ItemKind,locked=false,level=item?detailEnhancementLevel(item):0){
        this.item=item;
        if(!item){this.root.getComponent(Sprite).spriteFrame=this.skin.frames['gear-empty'];this.skin.itemIcons.clear(this.icon.getComponent(Sprite));}
        this.icon.active=!!item;this.selected.active=selected;
        this.badges.bind(item,equipped,level);
        // Keep the empty-slot artwork stable when an item is equipped or removed.
        this.placeholder.active=!item;
        if(!item&&!this.placeholder.children.length){
            if(locked)this.skin.icon('Lock',this.placeholder,'lock',0,4,this.size*.38);
            else if(emptyKind){
                this.skin.icon('EmptyType',this.placeholder,emptyKind,0,0,this.size*.42);
            }
            if(locked)uiText('LockedLabel',this.placeholder,'未开放',0,-this.size*.30,17,this.size-10,new Color(255,241,209));
        }
        if(item)bindEquipmentArt(this.skin,this.root,this.icon,item,this.size,this.fitVisibleSubject);
    }
    setSelected(value:boolean){this.selected.active=value;}
}

/** GScroll-style visible-row reuse with a native Cocos scrolling/masking viewport. */
export class EquipmentGrid {
    readonly root:Node;readonly scroll:ScrollView;readonly content:Node;
    readonly cells:EquipmentCell[]=[];
    private backdrop:Node;private emptyCells:Node[]=[];
    private items:EquipmentItem[]=[];private height=300;private offset=0;
    private selectedId:string|null=null;
    constructor(parent:Node,private skin:PopupSkin,private store:EquipmentStore,private onItem:(item:EquipmentItem)=>void){
        this.root=uiNode('EquipmentGrid',parent,0,0,BACKPACK_GRID_WIDTH,300);this.root.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EquipmentGridContent',this.root,0,150,BACKPACK_GRID_WIDTH,300);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.backdrop=uiNode('EmptyEquipmentCells',this.content);
        this.scroll=this.root.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.inertia=true;this.scroll.brake=.65;this.scroll.elastic=false;
        this.root.on(ScrollView.EventType.SCROLLING,()=>this.refresh());
    }
    layout(centerY:number,height:number,width=BACKPACK_GRID_WIDTH){
        const offset=this.scroll.getScrollOffset().y;this.height=height;
        this.root.setPosition(0,centerY);this.root.getComponent(UITransform).setContentSize(width,height);
        this.content.getComponent(UITransform).width=width;
        this.content.setPosition(0,height/2);this.resizeContent();this.setOffset(offset);
    }
    private resizeContent(){
        this.content.getComponent(UITransform).height=Math.max(this.height,Math.ceil(this.items.length/BACKPACK_GRID_COLUMNS)*BACKPACK_GRID_STEP-(BACKPACK_GRID_STEP-BACKPACK_GRID_CELL));
        const count=Math.max(Math.ceil(this.height/BACKPACK_GRID_STEP),Math.ceil(this.items.length/BACKPACK_GRID_COLUMNS))*BACKPACK_GRID_COLUMNS;
        while(this.emptyCells.length<count){const n=this.skin.image('EmptyInventoryCell',this.backdrop,'gear-empty',0,0,BACKPACK_GRID_CELL,BACKPACK_GRID_CELL);this.skin.registerEquipmentFrame(n,BACKPACK_GRID_CELL);this.emptyCells.push(n);}
        const width=this.content.getComponent(UITransform).width;
        this.emptyCells.forEach((n,i)=>{n.active=i<count;if(n.active)n.setPosition(backpackColumnX(i,width),-BACKPACK_GRID_CELL/2-Math.floor(i/BACKPACK_GRID_COLUMNS)*BACKPACK_GRID_STEP);});
    }
    setItems(items:EquipmentItem[],offset=0){this.scroll.stopAutoScroll();this.items=items;this.resizeContent();this.setOffset(offset);}
    setOffset(offset:number){this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.refresh();}
    getOffset(){return Math.max(0,this.scroll.getScrollOffset().y);}
    refresh(){
        const startRow=Math.max(0,Math.floor(this.getOffset()/BACKPACK_GRID_STEP)-1),count=Math.min(this.items.length,(Math.ceil(this.height/BACKPACK_GRID_STEP)+2)*BACKPACK_GRID_COLUMNS);
        while(this.cells.length<count){const i=this.cells.length;const c=new EquipmentCell(this.content,this.skin,'InventoryCell-'+i,BACKPACK_GRID_CELL,()=>{if(c.item)this.onItem(c.item);},true);this.cells.push(c);}
        this.offset=startRow*BACKPACK_GRID_COLUMNS;
        this.cells.forEach((cell,i)=>{
            const index=this.offset+i,item=this.items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.setPosition(backpackColumnX(index,this.content.getComponent(UITransform).width),-BACKPACK_GRID_CELL/2-Math.floor(index/BACKPACK_GRID_COLUMNS)*BACKPACK_GRID_STEP);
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
    readonly root:Node;body:Node;skeleton:sp.Skeleton;
    private weapon:string|null=null;private back:Node|null=null;
    private availableHalfWidth=200;
    private previewX=-14;private previewY=-240;
    // Calibrated once against all 18 weapons x 8 outfits, including the largest wings.
    readonly scale=previewPixelDensity();
    constructor(parent:Node,private game:any,private readonly magnification=1){
        this.root=uiNode('CharacterPreview',parent,-14,-430,400,340);
        const shadow=uiNode('Shadow',this.root,0,-2,160,35),sprite=shadow.addComponent(Sprite);sprite.spriteFrame=game.sprites.shadow;sprite.sizeMode=Sprite.SizeMode.CUSTOM;shadow.getComponent(UITransform).setContentSize(160,35);
        this.refresh();
    }
    refresh(){
        if(!this.root.activeInHierarchy)return;
        const data=this.game.skeletons.hero;
        if(this.skeleton?.skeletonData!==data){
            if(this.back){this.back.active=false;this.back.destroy();this.back=null;}
            this.skeleton=this.skeleton?replaceOutfitSkeleton(this.skeleton,data)
                :createOutfitSkeleton(uiNode('PreviewSpine',this.root),data);
            this.body=this.skeleton.node;this.body.setScale(this.scale,this.scale,1);
            this.skeleton.setAnimation(0,'idle',true);
            if(this.game.outfitBack){
                this.back=uiNode('PreviewBackAccessory',this.root);this.back.setSiblingIndex(this.body.getSiblingIndex());
                this.back.addComponent(OutfitBackAccessory).configure(this.body,this.skeleton,this.game.sprites['outfit-back'],this.game.outfitBack);
            }
            this.weapon=null;
        }
        if(this.weapon!==this.game.weaponId){this.weapon=this.game.weaponId;this.game.applyWeapon(this.skeleton);}
        this.fitToWidth(this.availableHalfWidth*2);
    }
    fitToWidth(width:number){
        this.availableHalfWidth=Math.max(1,width/2);
        const extent=Math.max(120,this.game.weaponId?(PREVIEW_WEAPON_EXTENT[this.game.weaponId]??201):0,PREVIEW_OUTFIT_EXTENT[this.game.outfitId]??201);
        const fit=Math.min(1,this.availableHalfWidth/extent)*this.magnification;
        this.root.setScale(fit,fit,1);this.root.setPosition(this.previewX,this.previewY);
    }
    setPlacement(x:number,y:number){this.previewX=x;this.previewY=y;this.root.setPosition(x,y);}
    destroy(){this.root.destroy();}
}
