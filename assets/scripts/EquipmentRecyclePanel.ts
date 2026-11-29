import { TopMessageToast, ToastIcon } from './TopMessageToast';
import { resourceHeading, resourceEntry, setResourceValue, centerResourceAmounts, layoutResourceFooter } from './ResourceSummary';
import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { EquipmentStore, EQUIPMENT_SLOTS } from './ProjectUIState';
import { PopupSkin, hitArea, resizeShade, shade, tap, uiNode, uiText, popupAction, popupFooterAction } from './PopupSkin';
import { EquipmentCell } from './EquipmentViews';
import { EquipmentRecycleAssets } from './EquipmentRecycleAssets';
import { EquipmentRecycleModel, RECYCLE_TIERS, RecycleTier } from './EquipmentRecycleModel';
import { backpackColumnX, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as ROW, BACKPACK_GRID_COLUMNS as COLUMNS, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { RECYCLE_LAYOUT } from './PopupPresentation';

const WIDTH=RECYCLE_LAYOUT.width,HEIGHT=1536,GRID_TOP=296,GRID_HEIGHT=796;
const TIER_STEP=148,TIER_CONTENT_WIDTH=127,TIER_Y=180;
const BODY_WIDTH=RECYCLE_LAYOUT.bodyWidth,BODY_TOP=TIER_Y-38,BODY_BOTTOM=1437.5+RECYCLE_LAYOUT.hitHeight/2;
const INK=new Color(103,52,25),CREAM=new Color(255,246,215);
const TIER_COLORS=[new Color(114,77,41),new Color(53,124,24),new Color(26,96,164),new Color(135,39,184),new Color(199,99,12),new Color(179,76,7)];

export class EquipmentRecyclePanel {
    readonly root:Node;readonly model=new EquipmentRecycleModel();
    readonly viewport:Node;readonly content:Node;readonly scroll:ScrollView;
    private panel:Node;private backdrop:Node;private count:Label;private empty:Label;
    private tierChecks:Node[]=[];private cells:{cell:EquipmentCell;check:Node}[]=[];
    private rewards:ReturnType<typeof resourceEntry>[];
    private gridHeight=GRID_HEIGHT;
    private modal:ModalPanelSkin;private body:Node;private footer:Node;
    private action:ReturnType<typeof popupFooterAction>;private heading:Node;private rewardRow:Node;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentRecycleAssets,private store:EquipmentStore,private messages:TopMessageToast,private onBack:()=>void){
        this.root=uiNode('EquipmentRecycleLayer',parent);
        this.backdrop=shade('EquipmentRecycleShade',this.root,720,1280);tap(this.backdrop,onBack);
        this.panel=uiNode('EquipmentRecyclePanel',this.root,0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);
        this.body=uiNode('RecycleContents',this.panel);
        RECYCLE_TIERS.forEach((tier,i)=>{
            const group=hitArea('RecycleTier-'+tier,this.body,(i-(RECYCLE_TIERS.length-1)/2)*TIER_STEP,HEIGHT/2-TIER_Y,144,76);
            const check=art.image('RecycleTierCheck-'+tier,group,'empty',-TIER_CONTENT_WIDTH/2+25.5,0,51,52);this.tierChecks.push(check);
            uiText('RecycleTierName-'+tier,group,tier,TIER_CONTENT_WIDTH/2-34,0,34,68,TIER_COLORS[i]);
            tap(group,()=>this.toggleTier(tier));
        });
        this.viewport=uiNode('RecycleViewport',this.body,0,HEIGHT/2-GRID_TOP-GRID_HEIGHT/2,BACKPACK_GRID_WIDTH,GRID_HEIGHT);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('RecycleGridContent',this.viewport,0,GRID_HEIGHT/2,BACKPACK_GRID_WIDTH,GRID_HEIGHT);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=uiText('RecycleEmpty',this.viewport,'暂无可回收装备',0,0,39,780,INK);this.empty.node.active=false;
        this.footer=uiNode('RecycleFooter',this.body);
        this.count=this.leftText('RecycleSelectedCount','已选 0 件',(WIDTH-BODY_WIDTH)/2,1127,37,650);
        this.count.node.setParent(this.footer);
        const clear=hitArea('RecycleClear',this.footer,BODY_WIDTH/2-70,HEIGHT/2-1127,140,66);
        popupAction(clear,skin.actions,'清空',()=>this.clear(),{role:'secondary',faceWidth:124,faceHeight:58,size:30,labelName:'RecycleClearLabel'});
        this.heading=resourceHeading(this.footer,'RecycleRewardHeading','预计获得',HEIGHT/2-1198).root;
        const row=this.rewardRow=uiNode('RecycleRewardRow',this.footer,0,HEIGHT/2-1304);
        this.rewards=[resourceEntry(row,'RecycleYuanbao',0,skin.frames.purple,skin.frames['currency-diamond']),
            resourceEntry(row,'RecycleGold',0,skin.frames.purple,skin.frames['currency-gold'])];
        const action=hitArea('RecycleAction',this.footer,0,HEIGHT/2-1437.5,RECYCLE_LAYOUT.buttonWidth,RECYCLE_LAYOUT.buttonHeight);
        this.action=popupFooterAction(action,skin.actions,'回收装备',()=>this.recycle(),{labelName:'RecycleActionLabel'});
        this.root.active=false;
    }
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color=INK,outline=0,outlineColor=INK){
        const label=uiText(name,this.body,value,x-WIDTH/2,HEIGHT/2-y,size,width,color);
        if(outline){label.enableOutline=true;label.outlineColor=outlineColor;label.outlineWidth=outline;}return label;
    }
    private leftText(name:string,value:string,x:number,y:number,size:number,width:number){
        const label=this.text(name,value,x+width/2,y,size,width);label.horizontalAlign=Label.HorizontalAlign.LEFT;return label;
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modal){
            this.modal=new ModalPanelSkin(this.panel,assets,{width:WIDTH,height:RECYCLE_LAYOUT.height,body:this.body,title:'装备回收',onClose:this.onBack,
                lightText:['RecycleSelectedCount','RecycleEmpty']});
        }
        this.modal?.setEnabled(!!assets);
    }
    show(){
        this.hide();this.model.clear();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.refresh();this.scroll.scrollToTop(0);
    }
    refresh(){
        const offset=this.scroll.getScrollOffset().y;
        this.model.setItems(this.store.ownedItems,EQUIPMENT_SLOTS.map(slot=>this.store.get(slot)?.id).filter(Boolean));
        this.content.getComponent(UITransform).height=Math.max(this.gridHeight,Math.ceil(this.model.items.length/COLUMNS)*ROW-(ROW-CELL));
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);
        this.empty.node.active=!this.model.items.length;this.renderSelection();
    }
    private renderCells(){
        const offset=Math.max(0,this.scroll.getScrollOffset().y),first=Math.max(0,Math.floor(offset/ROW)-1)*COLUMNS;
        const count=Math.min(this.model.items.length,(Math.ceil(this.gridHeight/ROW)+2)*COLUMNS);
        while(this.cells.length<count){
            const cell=new EquipmentCell(this.content,this.skin,'RecycleCell',CELL,()=>{if(cell.item)this.toggleItem(cell.item.id);},true,null);
            const check=this.art.image('RecycleItemCheck',cell.root,'empty',CELL/2-17,-CELL/2+17,34,34);
            this.cells.push({cell,check});
        }
        this.cells.forEach(({cell,check},i)=>{
            const index=first+i,item=this.model.items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.name='RecycleItem-'+item.id;cell.root.setPosition(backpackColumnX(index,this.content.getComponent(UITransform).width),-CELL/2-Math.floor(index/COLUMNS)*ROW);
            cell.bind(item,false,this.model.has(item.id));check.getComponent(Sprite).spriteFrame=this.art.frames[this.model.has(item.id)?'checked':'empty'];
        });
    }
    private renderSelection(){
        this.count.string='已选 '+this.model.count+' 件';
        const quote=this.store.economy?.recycleQuote(this.model.selectedIds);
        [quote?.yuanbao??0,quote?.gold??0].forEach((amount,index)=>setResourceValue(this.rewards[index].label,{kind:'reward',amount},true));
        centerResourceAmounts(this.rewards,this.modal?.enabled?this.modal.template.contentWidthIn(this.rewardRow):WIDTH-124);
        RECYCLE_TIERS.forEach((tier,i)=>this.tierChecks[i].getComponent(Sprite).spriteFrame=this.art.frames[this.model.tierState(tier)]);
        this.renderCells();
    }
    toggleTier(tier:RecycleTier){this.model.toggleTier(tier);this.messages.dismiss(this);this.renderSelection();}
    toggleItem(id:string){this.model.toggle(id);this.messages.dismiss(this);this.renderSelection();}
    clear(){this.model.clear();this.messages.dismiss(this);this.renderSelection();}
    recycle(){
        const ids=this.model.selectedIds;
        const notify=(message:string,icon:ToastIcon)=>this.messages.show(this,message,{icon,duration:2600});
        if(!ids.length){notify('请先勾选装备','warning');return;}
        if(!this.store.economy){notify('回收功能暂未开放','warning');return;}
        try{
            const reward=this.store.economy.recycle(ids);
            notify('已获得 '+reward.gold+' 金币、'+reward.yuanbao+' 钻石','message');
        }catch(error){notify(error.message,'warning');}
    }
    layout(width:number,height:number){
        resizeShade(this.backdrop,width,height);
        let footerShift=0;
        if(this.modal?.enabled){
            this.modal.layout(width,height);
            const bottom=this.modal.template.fillContent(this.body,BODY_WIDTH,HEIGHT/2-BODY_TOP);
            footerShift=bottom-(HEIGHT/2-BODY_BOTTOM);
        }
        else{const scale=Math.min(width/WIDTH,(height-180)/(HEIGHT+20));this.panel.setScale(scale,scale,1);this.panel.setPosition(0,15);}
        const offset=this.scroll.getScrollOffset().y,frameScale=this.skin.equipmentFrameWorldSize/(CELL*Math.abs(this.body.worldScale.x));
        const gridScale=this.modal?.enabled?Math.min(frameScale,this.modal.template.contentWidthIn(this.body)/BACKPACK_GRID_WIDTH):frameScale;
        this.footer.setPosition(0,footerShift);
        if(this.modal?.enabled){
            this.modal.template.layoutActions([this.action.node],BODY_WIDTH,HEIGHT/2-BODY_BOTTOM);
            layoutResourceFooter(this.modal.template,this.heading,this.rewardRow,this.action.sprite.node);
        }
        const gridWidth=this.modal?.enabled?BODY_WIDTH/gridScale:BACKPACK_GRID_WIDTH;
        const availableHeight=GRID_HEIGHT-footerShift;
        this.gridHeight=availableHeight/gridScale;this.viewport.setScale(gridScale,gridScale,1);
        this.viewport.setPosition(0,HEIGHT/2-GRID_TOP-availableHeight/2);
        this.viewport.getComponent(UITransform).setContentSize(gridWidth,this.gridHeight);
        this.empty.node.getComponent(UITransform).width=gridWidth;
        this.content.getComponent(UITransform).width=gridWidth;
        this.content.setPosition(0,this.gridHeight/2);this.refresh();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.renderCells();
    }
    hide(){this.root.active=false;this.scroll?.stopAutoScroll();this.messages.dismiss(this);}
    snapshot(){return {open:this.active,revision:'equipment-recycle-alignment-20261115',...this.model.snapshot(),
        availableIds:this.model.items.map(i=>i.id),visibleIds:this.cells.filter(c=>c.cell.root.active).map(c=>c.cell.item.id),
        scrollOffset:Math.max(0,this.scroll.getScrollOffset().y),viewportHeight:this.gridHeight,contentHeight:this.content.getComponent(UITransform).height,
        notice:this.messages.textFor(this),previewOnly:!this.store.economy,configured:!!this.store.economy,expectedGold:this.store.economy?.recycleQuote(this.model.selectedIds).gold??null,expectedYuanbao:this.store.economy?.recycleQuote(this.model.selectedIds).yuanbao??null};}
    destroy(){this.hide();this.root.destroy();}
}


