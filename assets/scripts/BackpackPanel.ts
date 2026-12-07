import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { EquipmentStore } from './ProjectUIState';
import { bindEquipmentArt, EquipmentBadges } from './EquipmentViews';
import { equipmentTier, equipmentTierInk } from './EquipmentPresentation';
import { backpackColumnX, BACKPACK_GRID_COLUMNS as COLUMNS, BACKPACK_GRID_STEP as STEP, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';
import { InventoryItem, InventoryStack, InventoryStore } from './InventoryStore';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';

interface BagCell {root:Node;icon:Node;fallback:Label;quantity:Label;badges:EquipmentBadges;stack:InventoryStack|null;}

/** Displays owned non-equipment items. */
export class BackpackPanel {
    readonly root:Node;readonly grid:Node;readonly scroll:ScrollView;readonly content:Node;
    private cells:BagCell[]=[];private stacks:InventoryStack[]=[];private height=300;
    private countLabel:Label;private empty:Node;
    private detailRoot:Node;private detailShade:Node;private detail:ModalTemplate;
    private detailName:Label;private detailCount:Label;private detailDescription:Label;
    private detailCell:BagCell;private selectedId:string|null=null;
    private unsubscribe:()=>void;
    constructor(parent:Node,hud:Node,private skin:PopupSkin,readonly store:InventoryStore,private equipment:EquipmentStore,private back:()=>void,assets:ModalTemplateAssets){
        this.root=uiNode('BackpackPage',parent);
        this.grid=uiNode('BackpackGrid',this.root,0,0,BACKPACK_GRID_WIDTH,300);this.grid.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('BackpackContent',this.grid,0,150,BACKPACK_GRID_WIDTH,300);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.grid.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.inertia=true;this.scroll.brake=.65;this.scroll.elastic=false;
        this.grid.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=uiNode('BackpackEmpty',this.root);
        this.countLabel=uiText('BackpackCount',this.root,'',0,0,21,560,new Color(139,101,65));this.countLabel.node.active=false;
        this.detailRoot=uiNode('BackpackDetailLayer',hud);this.detailShade=shade('BackpackDetailShade',this.detailRoot,720,1280);tap(this.detailShade,back);
        const panel=hitArea('BackpackDetail',this.detailRoot,0,0,616,1);this.detail=new ModalTemplate(panel,assets,'物品详情',back);
        const body=uiNode('BackpackItemContents',this.detail.content);
        this.detailName=uiText('BackpackItemName',body,'',0,-56,32,460);
        this.detailCell=this.createCell(body,'BackpackDetailItem',()=>{});this.detailCell.root.setPosition(0,-157);
        this.detailCount=uiText('BackpackItemCount',body,'',0,-246,28,460);
        this.detailDescription=uiText('BackpackItemDescription',body,'',0,-341,28,450);
        this.detailDescription.node.getComponent(UITransform).height=128;
        this.detailDescription.overflow=Label.Overflow.SHRINK;this.detailDescription.enableWrapText=true;
        const first=this.detailName.node.getComponent(UITransform).getBoundingBox(),last=this.detailDescription.node.getComponent(UITransform).getBoundingBox();
        this.detail.wrapContent(body,first.width,first.yMax,last.yMin);
        this.detailRoot.active=false;
        this.unsubscribe=store.subscribe(()=>{if(this.root.activeInHierarchy)this.refresh();});
    }
    private createCell(parent:Node,name:string,select:()=>void):BagCell{
        const root=this.skin.image(name,parent,'empty',0,0,CELL,CELL);root.addComponent(BlockInputEvents);tap(root,select);
        this.skin.registerEquipmentFrame(root,CELL);
        const icon=uiNode('BackpackItemIcon',root);icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        const fallback=uiText('BackpackItemFallback',root,'',0,0,34,84,new Color(255,244,211));
        fallback.enableOutline=true;fallback.outlineWidth=2;fallback.outlineColor=new Color(66,32,16);
        const quantity=uiText('BackpackItemQuantity',root,'',0,-34,20,92,new Color(255,244,211));quantity.horizontalAlign=Label.HorizontalAlign.RIGHT;
        quantity.enableOutline=true;quantity.outlineWidth=2;quantity.outlineColor=new Color(66,32,16);
        const badges=new EquipmentBadges(this.skin,root,CELL);
        return {root,icon,fallback,quantity,badges,stack:null};
    }
    private bind(cell:BagCell,stack:InventoryStack|null){
        cell.stack=stack;
        cell.root.getComponent(Sprite).spriteFrame=this.skin.frames[stack?'brown':'empty'];
        cell.quantity.string=stack?String(stack.quantity):'';cell.icon.active=false;
        cell.fallback.string='';cell.fallback.node.active=false;
        cell.icon.angle=0;cell.icon.setPosition(0,0);
        const equipment=stack&&this.equipment.findItem(stack.item.id);
        cell.badges.bind(equipment??null,!!equipment&&this.equipment.equippedSlots(equipment.id).length>0);
        if(equipment){
            bindEquipmentArt(this.skin,cell.root,cell.icon,equipment,CELL);
            cell.icon.active=true;cell.fallback.node.active=false;
            cell.quantity.string='';cell.quantity.fontSize=16;
            return;
        }
        cell.quantity.fontSize=20;
        const sprite=cell.icon.getComponent(Sprite);
        if(!stack?.item.texture){this.skin.itemIcons.clear(sprite);return;}
        this.skin.itemIcons.bind(sprite,stack.item,frame=>{
            const ratio=82/Math.max(frame.rect.width,frame.rect.height);
            sprite.trim=false;cell.icon.getComponent(UITransform).setContentSize(frame.rect.width*ratio,frame.rect.height*ratio);
            cell.icon.active=true;cell.fallback.node.active=false;
        });
    }
    show(){this.refresh();this.scroll.scrollToTop(0);}
    hide(){this.scroll.stopAutoScroll();this.closeDetail();}
    layout(height:number,width:number,screenHeight:number,modalWidth?:number){
        const offset=this.scroll.getScrollOffset().y,gridWidth=modalWidth??BACKPACK_GRID_WIDTH;
        const top=modalWidth?0:24;this.height=Math.max(CELL,modalWidth?height:height-44);
        this.grid.setPosition(0,-top-this.height/2);this.grid.getComponent(UITransform).setContentSize(gridWidth,this.height);
        this.content.getComponent(UITransform).width=gridWidth;
        this.content.setPosition(0,this.height/2);this.resizeContent();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);
        this.countLabel.node.setPosition(0,-height+32);this.empty.setPosition(0,-top-this.height/2);
        resizeShade(this.detailShade,width,screenHeight);this.detail.layout(width,screenHeight);
        this.renderCells();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.height,Math.ceil(this.stacks.length/COLUMNS)*STEP-14);}
    refresh(){
        this.stacks=this.store.stacks;this.empty.active=!this.stacks.length;
        this.resizeContent();this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(this.scroll.getScrollOffset().y,this.scroll.getMaxScrollOffset().y))),0);
        this.renderCells();if(this.selectedId)this.renderDetail();
    }
    private renderCells(){
        // Render only owned items, reusing cells for the visible rows.
        const start=this.stacks.length?Math.max(0,Math.floor(this.scroll.getScrollOffset().y/STEP)-1)*COLUMNS:0;
        const count=Math.max(0,Math.min(this.stacks.length-start,(Math.ceil(this.height/STEP)+2)*COLUMNS));
        while(this.cells.length<count){
            let cell:BagCell;cell=this.createCell(this.content,'BackpackCell-'+this.cells.length,()=>{});this.cells.push(cell);
        }
        this.cells.forEach((cell,i)=>{
            cell.root.active=i<count;if(!cell.root.active)return;
            const index=start+i,stack=this.stacks[index]||null;
            cell.root.name=stack?'BackpackItem-'+stack.item.id:'BackpackEmptyCell-'+index;
            cell.root.setPosition(backpackColumnX(index,this.content.getComponent(UITransform).width),-CELL/2-Math.floor(index/COLUMNS)*STEP);this.bind(cell,stack);
        });
    }
    private showDetail(item:InventoryItem){
        if(!this.stacks.some(stack=>stack.item.id===item.id))return;this.scroll.stopAutoScroll();this.selectedId=item.id;
        this.detailRoot.active=true;this.detailRoot.setSiblingIndex(this.detailRoot.parent.children.length-1);this.renderDetail();
    }
    private renderDetail(){
        const stack=this.stacks.find(s=>s.item.id===this.selectedId);if(!stack){this.closeDetail();return;}
        this.detailName.string=stack.item.name;this.detailCount.string=`拥有数量：${stack.quantity}`;
        const equipment=this.equipment.findItem(stack.item.id);
        if(equipment)this.detailCount.string=stack.quantity?'已拥有 · 装备效果预览':'装备效果预览';
        this.detailDescription.color=equipment?new Color(...equipmentTierInk(equipmentTier(equipment).color)):new Color(91,57,31);
        this.detailDescription.string=equipment?`${equipment.tier} · ${equipment.name}\n仅查看装备图标，不改变穿戴或存档。`:(stack.item.description||'暂无物品说明');this.bind(this.detailCell,stack);
    }
    get detailOpen(){return this.detailRoot.active;}
    closeDetail(){this.selectedId=null;this.detailRoot.active=false;}
    snapshot(){return {owned:this.stacks.map(s=>({id:s.item.id,kind:s.item.kind,quantity:s.quantity})),detail:this.selectedId,
        empty:this.empty.active,scroll:Math.max(0,this.scroll.getScrollOffset().y),poolSize:this.cells.length};}
    destroy(){this.unsubscribe();this.hide();this.detailRoot.destroy();this.root.destroy();}
}
