import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import { EquipmentStore } from './ProjectUIState';
import { equipmentTier } from './EquipmentPresentation';
import { backpackEquipmentIconLayout, BACKPACK_GRID_COLUMNS as COLUMNS, BACKPACK_GRID_STEP as STEP, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';
import { InventoryItem, InventoryStack, InventoryStore } from './InventoryStore';
import { loadUI, PopupShell, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

interface BagCell {root:Node;icon:Node;fallback:Label;quantity:Label;stack:InventoryStack|null;token:number;}

/** Read-only equipment catalog plus owned consumables; never grants equipment. */
export class BackpackPanel {
    readonly root:Node;readonly grid:Node;readonly scroll:ScrollView;readonly content:Node;
    private cells:BagCell[]=[];private stacks:InventoryStack[]=[];private height=300;
    private countLabel:Label;private empty:Node;private emptyIcon:Node;
    private detailRoot:Node;private detailShade:Node;private detail:PopupShell;
    private detailName:Label;private detailCount:Label;private detailDescription:Label;
    private detailCell:BagCell;private selectedId:string|null=null;
    private modal:ModalPanelSkin;
    private iconLoads=new Map<string,Promise<SpriteFrame|null>>();private disposed=false;private unsubscribe:()=>void;private equipmentUnsubscribe:()=>void;
    constructor(parent:Node,hud:Node,private skin:PopupSkin,readonly store:InventoryStore,private equipment:EquipmentStore,private back:()=>void){
        this.root=uiNode('BackpackPage',parent);
        uiText('BackpackTitle',this.root,'背包',0,-52,34,560);
        uiText('BackpackSubtitle',this.root,'全装备预览 · 道具 · 材料',0,-101,21,560,new Color(139,101,65));
        this.grid=uiNode('BackpackGrid',this.root,0,0,BACKPACK_GRID_WIDTH,300);this.grid.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('BackpackContent',this.grid,0,150,BACKPACK_GRID_WIDTH,300);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.grid.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.inertia=true;this.scroll.brake=.65;this.scroll.elastic=false;
        this.grid.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=uiNode('BackpackEmpty',this.root);
        this.emptyIcon=uiNode('BackpackEmptyIcon',this.empty,0,45,108,108);this.emptyIcon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        void loadUI('art/backpack-navigation-20261105/spriteFrame',SpriteFrame).then(frame=>{
            if(!this.disposed){const sprite=this.emptyIcon.getComponent(Sprite);sprite.spriteFrame=frame;sprite.trim=false;}
        }).catch(()=>{});
        uiText('BackpackEmptyTitle',this.empty,'背包空空如也',0,-40,27,520);
        uiText('BackpackEmptyHint',this.empty,'装备图鉴与获得的物品显示在这里',0,-86,21,540,new Color(139,101,65));
        this.countLabel=uiText('BackpackCount',this.root,'共 0 种物品',0,0,21,560,new Color(139,101,65));
        this.detailRoot=uiNode('BackpackDetailLayer',hud);this.detailShade=shade('BackpackDetailShade',this.detailRoot,720,1280,120);tap(this.detailShade,back);
        this.detail=new PopupShell(this.detailRoot,skin,'BackpackDetail');
        this.detailName=uiText('BackpackItemName',this.detail.content,'',0,-56,30,460);
        this.detailCell=this.createCell(this.detail.content,'BackpackDetailItem',()=>{});this.detailCell.root.setPosition(0,-157);
        this.detailCount=uiText('BackpackItemCount',this.detail.content,'',0,-246,24,460);
        this.detailDescription=uiText('BackpackItemDescription',this.detail.content,'',0,-341,23,450);
        this.detailDescription.node.getComponent(UITransform).height=128;
        this.detailDescription.overflow=Label.Overflow.SHRINK;this.detailDescription.enableWrapText=true;
        skin.button('BackpackDetailClose',this.detail.content,'关闭',0,-460,220,back,64);
        this.detailRoot.active=false;this.unsubscribe=store.subscribe(()=>this.refresh());this.equipmentUnsubscribe=equipment.subscribe(()=>this.refresh());this.refresh();
    }
    private createCell(parent:Node,name:string,select:()=>void):BagCell{
        const root=this.skin.image(name,parent,'empty',0,0,CELL,CELL);root.addComponent(BlockInputEvents);tap(root,select);
        this.skin.registerEquipmentFrame(root,CELL);
        const icon=uiNode('BackpackItemIcon',root);icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        const fallback=uiText('BackpackItemFallback',root,'',0,0,34,84,new Color(255,244,211));
        fallback.enableOutline=true;fallback.outlineWidth=2;fallback.outlineColor=new Color(66,32,16);
        const quantity=uiText('BackpackItemQuantity',root,'',0,-34,20,92,new Color(255,244,211));quantity.horizontalAlign=Label.HorizontalAlign.RIGHT;
        quantity.enableOutline=true;quantity.outlineWidth=2;quantity.outlineColor=new Color(66,32,16);
        return {root,icon,fallback,quantity,stack:null,token:0};
    }
    private bind(cell:BagCell,stack:InventoryStack|null){
        cell.stack=stack;cell.token++;const token=cell.token;
        cell.root.getComponent(Sprite).spriteFrame=this.skin.frames[stack?'brown':'empty'];
        cell.quantity.string=stack?String(stack.quantity):'';cell.icon.active=false;
        cell.fallback.string=stack?stack.item.name.slice(0,1):'';cell.fallback.node.active=!!stack;
        cell.icon.angle=0;cell.icon.setPosition(0,0);
        const equipment=stack&&this.equipment.items.find(item=>item.id===stack.item.id);
        if(equipment){
            const sprite=cell.icon.getComponent(Sprite);sprite.spriteFrame=this.skin.icons[equipment.id];sprite.trim=false;
            const geometry=backpackEquipmentIconLayout(equipment,this.skin.equipmentDisplay,CELL);
            cell.icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);
            cell.icon.setPosition(geometry.x,geometry.y);cell.icon.angle=geometry.rotation;
            cell.root.getComponent(Sprite).spriteFrame=this.skin.frames[equipmentTier(equipment).frame];
            cell.icon.active=true;cell.fallback.node.active=false;
            cell.quantity.string=stack.quantity?'已拥有':'';cell.quantity.fontSize=16;
            return;
        }
        cell.quantity.fontSize=20;
        const texture=stack?.item.texture;if(!texture)return;
        if(!this.iconLoads.has(texture))this.iconLoads.set(texture,loadUI(texture+'/spriteFrame',SpriteFrame).catch(()=>null));
        void this.iconLoads.get(texture)!.then(frame=>{
            if(this.disposed||token!==cell.token||!frame)return;
            const ratio=82/Math.max(frame.rect.width,frame.rect.height),sprite=cell.icon.getComponent(Sprite);
            sprite.spriteFrame=frame;sprite.trim=false;cell.icon.getComponent(UITransform).setContentSize(frame.rect.width*ratio,frame.rect.height*ratio);
            cell.icon.active=true;cell.fallback.node.active=false;
        });
    }
    show(){this.refresh();this.scroll.scrollToTop(0);}
    hide(){this.scroll.stopAutoScroll();this.closeDetail();}
    layout(height:number,width:number,screenHeight:number){
        const offset=this.scroll.getScrollOffset().y;this.height=Math.max(CELL,height-198);
        this.grid.setPosition(0,-142-this.height/2);this.grid.getComponent(UITransform).height=this.height;
        this.content.setPosition(0,this.height/2);this.resizeContent();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);
        this.countLabel.node.setPosition(0,-height+32);this.empty.setPosition(0,-142-this.height/2);
        resizeShade(this.detailShade,width,screenHeight,120);this.detail.root.setScale(1,1,1);this.detail.layout(556,524,0);
        if(this.modal?.enabled){
            this.detail.root.getComponent(UITransform).setContentSize(616,780);
            this.detail.content.setPosition(0,780/2-150);this.detail.content.setScale(1,1,1);this.modal.layout(width,screenHeight);
        }
        this.renderCells();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.height,Math.ceil(this.stacks.length/COLUMNS)*STEP-14);}
    refresh(){
        this.stacks=[...this.equipment.items.map(item=>({item,quantity:this.equipment.ownedItems.filter(owned=>(owned.catalogId||owned.id)===item.id).length})),...this.store.stacks];this.countLabel.string=`${this.equipment.items.length} 种装备 · 仅预览，不发放`;this.empty.active=!this.stacks.length;
        this.resizeContent();this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(this.scroll.getScrollOffset().y,this.scroll.getMaxScrollOffset().y))),0);
        this.renderCells();if(this.selectedId)this.renderDetail();
    }
    private renderCells(){
        // Empty state retains one quiet row of slots; populated views reuse only visible rows.
        const start=this.stacks.length?Math.max(0,Math.floor(this.scroll.getScrollOffset().y/STEP)-1)*COLUMNS:0;
        const count=this.stacks.length?Math.min(Math.max(COLUMNS,Math.ceil(this.stacks.length/COLUMNS)*COLUMNS)-start,(Math.ceil(this.height/STEP)+2)*COLUMNS):COLUMNS;
        while(this.cells.length<count){
            let cell:BagCell;cell=this.createCell(this.content,'BackpackCell-'+this.cells.length,()=>{if(cell.stack)this.showDetail(cell.stack.item);});this.cells.push(cell);
        }
        this.cells.forEach((cell,i)=>{
            cell.root.active=i<count;if(!cell.root.active){cell.token++;return;}
            const index=start+i,stack=this.stacks[index]||null;
            cell.root.name=stack?'BackpackItem-'+stack.item.id:'BackpackEmptyCell-'+index;
            cell.root.setPosition(-BACKPACK_GRID_WIDTH/2+CELL/2+index%COLUMNS*STEP,-CELL/2-Math.floor(index/COLUMNS)*STEP);this.bind(cell,stack);
        });
    }
    private showDetail(item:InventoryItem){
        if(!this.stacks.some(stack=>stack.item.id===item.id))return;this.scroll.stopAutoScroll();this.selectedId=item.id;
        this.detailRoot.active=true;this.detailRoot.setSiblingIndex(this.detailRoot.parent.children.length-1);this.renderDetail();
    }
    private renderDetail(){
        const stack=this.stacks.find(s=>s.item.id===this.selectedId);if(!stack){this.closeDetail();return;}
        this.detailName.string=stack.item.name;this.detailCount.string=`拥有数量：${stack.quantity}`;
        const equipment=this.equipment.items.find(item=>item.id===stack.item.id);
        if(equipment)this.detailCount.string=stack.quantity?'已拥有 · 装备效果预览':'装备效果预览';
        this.detailDescription.string=equipment?`${equipment.tier} · ${equipment.name}\n仅查看装备图标，不改变穿戴或存档。`:(stack.item.description||'暂无物品说明');this.bind(this.detailCell,stack);
    }
    get detailOpen(){return this.detailRoot.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modal)this.modal=new ModalPanelSkin(this.detail.root,assets,{width:616,height:780,title:'物品详情',onClose:this.back,
            hide:['PopupTopBorder','PopupBottomBorder','BackpackDetailClose'],lightText:['BackpackItemName','BackpackItemCount','BackpackItemDescription']});
        this.modal?.setEnabled(!!assets);
    }
    closeDetail(){this.selectedId=null;this.detailRoot.active=false;}
    snapshot(){return {owned:this.stacks.map(s=>({id:s.item.id,kind:s.item.kind,quantity:s.quantity})),detail:this.selectedId,
        empty:this.empty.active,scroll:Math.max(0,this.scroll.getScrollOffset().y),poolSize:this.cells.length};}
    destroy(){this.disposed=true;this.unsubscribe();this.equipmentUnsubscribe();this.hide();this.detailRoot.destroy();this.root.destroy();}
}
