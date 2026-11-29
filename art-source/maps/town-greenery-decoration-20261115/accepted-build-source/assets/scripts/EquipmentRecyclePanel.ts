import { resourceHeading } from './ResourceSummary';
import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { EquipmentItem, EquipmentStore, EQUIPMENT_SLOTS } from './ProjectUIState';
import { PopupSkin, hitArea, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { EquipmentCell } from './EquipmentViews';
import { EquipmentRecycleAssets } from './EquipmentRecycleAssets';
import { EquipmentRecycleModel, RECYCLE_TIERS, RecycleTier } from './EquipmentRecycleModel';
import { detailEnhancementLevel } from './EquipmentDetailModel';
import { BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as ROW, BACKPACK_GRID_COLUMNS as COLUMNS, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

const WIDTH=1024,HEIGHT=1536,GRID_TOP=296,GRID_HEIGHT=796;
const TIER_STEP=148,TIER_CONTENT_WIDTH=127,TIER_Y=180;
const REWARD_Y=1284,YUANBAO_X=291,GOLD_X=691,YUANBAO_SIZE=96,GOLD_SIZE=72,REWARD_GAP=14;
const INK=new Color(103,52,25),CREAM=new Color(255,246,215);
const TIER_COLORS=[new Color(114,77,41),new Color(53,124,24),new Color(26,96,164),new Color(135,39,184),new Color(199,99,12),new Color(179,76,7)];

/** Recycle only owned instances, with quotes and an explicit enhanced-item confirmation. */
export class EquipmentRecyclePanel {
    readonly root:Node;readonly model=new EquipmentRecycleModel();
    readonly viewport:Node;readonly content:Node;readonly scroll:ScrollView;
    private panel:Node;private backdrop:Node;private count:Label;private helper:Label;private empty:Label;
    private tierChecks:Node[]=[];private cells:{cell:EquipmentCell;check:Node}[]=[];
    private gridHeight=GRID_HEIGHT;
    private noticeTimer:ReturnType<typeof setTimeout>|null=null;
    private confirmId:string|null=null;
    private modal:ModalPanelSkin;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentRecycleAssets,private store:EquipmentStore,private onBack:()=>void){
        this.root=uiNode('EquipmentRecycleLayer',parent);
        this.backdrop=shade('EquipmentRecycleShade',this.root,720,1280,130);tap(this.backdrop,onBack);
        this.panel=art.image('EquipmentRecyclePanel',this.root,'skin',0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);
        // Add real footer space instead of compressing the approved action button.
        this.panel.getComponent(Sprite).enabled=false;
        art.image('RecyclePanelMain',this.panel,'panel-main',0,HEIGHT/2-1360/2,WIDTH,1360);
        art.image('RecyclePanelFooterGap',this.panel,'panel-bottom-gap',0,HEIGHT/2-1370,WIDTH,20);
        art.image('RecyclePanelBottom',this.panel,'panel-bottom',0,HEIGHT/2-1468,WIDTH,176);
        this.text('RecycleTitle','装备回收',512,75,64,780,CREAM,7,new Color(94,44,19));
        const close=hitArea('RecycleClose',this.panel,947-WIDTH/2,HEIGHT/2-83,96,96);tap(close,onBack);
        RECYCLE_TIERS.forEach((tier,i)=>{
            const group=hitArea('RecycleTier-'+tier,this.panel,(i-(RECYCLE_TIERS.length-1)/2)*TIER_STEP,HEIGHT/2-TIER_Y,144,76);
            const check=art.image('RecycleTierCheck-'+tier,group,'empty',-TIER_CONTENT_WIDTH/2+25.5,0,51,52);this.tierChecks.push(check);
            uiText('RecycleTierName-'+tier,group,tier,TIER_CONTENT_WIDTH/2-34,0,34,68,TIER_COLORS[i]);
            tap(group,()=>this.toggleTier(tier));
        });
        this.helper=this.leftText('RecycleHelper','点击装备可单独勾选',82,268,32,870);
        this.viewport=uiNode('RecycleViewport',this.panel,0,HEIGHT/2-GRID_TOP-GRID_HEIGHT/2,BACKPACK_GRID_WIDTH,GRID_HEIGHT);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('RecycleGridContent',this.viewport,0,GRID_HEIGHT/2,BACKPACK_GRID_WIDTH,GRID_HEIGHT);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=uiText('RecycleEmpty',this.viewport,'暂无可回收装备',0,0,39,780,INK);this.empty.node.active=false;
        this.count=this.leftText('RecycleSelectedCount','已选 0 件',80,1127,37,650);
        const clear=hitArea('RecycleClear',this.panel,885-WIDTH/2,HEIGHT/2-1127,140,66);tap(clear,()=>this.clear());
        this.text('RecycleClearLabel','清空',885,1127,34,125);
        art.image('RecycleYuanbaoBackground',this.panel,'yuanbao-background',198-WIDTH/2,HEIGHT/2-1286,166,112);
        art.image('RecycleGoldBackground',this.panel,'gold-background',606-WIDTH/2,HEIGHT/2-1286,156,116);
        art.image('RecycleYuanbaoIcon',this.panel,'yuanbao-original',YUANBAO_X-WIDTH/2,HEIGHT/2-REWARD_Y,YUANBAO_SIZE,YUANBAO_SIZE*105/148);
        art.image('RecycleGoldIcon',this.panel,'gold-original',GOLD_X-WIDTH/2,HEIGHT/2-REWARD_Y,GOLD_SIZE,GOLD_SIZE*110/142);
        art.image('RecycleActionBackground',this.panel,'button-background',512-WIDTH/2,HEIGHT/2-1446.5,500,137);
        art.image('RecycleActionArtwork',this.panel,'action-original',512-WIDTH/2,HEIGHT/2-1437.5,484,115);
        resourceHeading(this.panel,'RecycleRewardHeading','预计获得',HEIGHT/2-1198);
        // Both currencies share a center line; left-aligned values keep the icon gap stable as amounts grow.
        this.leftText('RecycleYuanbaoValue','0',YUANBAO_X+YUANBAO_SIZE/2+REWARD_GAP,REWARD_Y,46,210).color=new Color(255,235,100);
        this.leftText('RecycleGoldValue','0',GOLD_X+GOLD_SIZE/2+REWARD_GAP,REWARD_Y,46,210).color=new Color(255,235,100);
        const action=hitArea('RecycleAction',this.panel,0,HEIGHT/2-1437.5,482,115);tap(action,()=>this.recycle());
        this.text('RecycleActionLabel','回收装备',512,1437.5,52,440,CREAM,5,new Color(29,65,84));
        this.root.active=false;
    }
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color=INK,outline=0,outlineColor=INK){
        const label=uiText(name,this.panel,value,x-WIDTH/2,HEIGHT/2-y,size,width,color);
        if(outline){label.enableOutline=true;label.outlineColor=outlineColor;label.outlineWidth=outline;}return label;
    }
    private leftText(name:string,value:string,x:number,y:number,size:number,width:number){
        const label=this.text(name,value,x+width/2,y,size,width);label.horizontalAlign=Label.HorizontalAlign.LEFT;return label;
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modal){
            const currency=(key:string,x:number,size:number)=>{const source=this.skin.frames[key],s=size/Math.max(source.rect.width,source.rect.height),w=source.rect.width*s,h=source.rect.height*s;
                return{source,rect:[0,0,source.rect.width,source.rect.height],target:[x-w/2,REWARD_Y-h/2,w,h]};};
            this.modal=new ModalPanelSkin(this.panel,assets,{width:WIDTH,height:HEIGHT+100,contentHeight:HEIGHT,title:'装备回收',onClose:this.onBack,
                hide:['RecyclePanelMain','RecyclePanelFooterGap','RecyclePanelBottom','RecycleTitle','RecycleClose','RecycleTierHeading','RecycleYuanbaoBackground','RecycleGoldBackground','RecycleYuanbaoIcon','RecycleGoldIcon','RecycleActionBackground','RecycleActionArtwork'],lightText:['RecycleHelper','RecycleSelectedCount','RecycleClearLabel','RecycleEmpty','RecycleYuanbaoValue','RecycleGoldValue'],
                regions:[currency('skill-yuanbao',YUANBAO_X,YUANBAO_SIZE),currency('skill-coin',GOLD_X,GOLD_SIZE),{source:this.art.frames.skin,rect:[818,1098,136,57]},{source:this.art.frames.skin,rect:[271,1370,484,115],target:[271,1380,484,115]}]});
        }
        this.modal?.setEnabled(!!assets);
    }
    show(){
        this.hide();this.model.clear();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.refresh();this.scroll.scrollToTop(0);this.restoreHelper();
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
            const cell=new EquipmentCell(this.content,this.skin,'RecycleCell',CELL,()=>{if(cell.item)this.toggleItem(cell.item.id);});
            const check=this.art.image('RecycleItemCheck',cell.root,'empty',CELL/2-17,CELL/2-17,34,34);
            this.cells.push({cell,check});
        }
        this.cells.forEach(({cell,check},i)=>{
            const index=first+i,item=this.model.items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.name='RecycleItem-'+item.id;cell.root.setPosition(-BACKPACK_GRID_WIDTH/2+CELL/2+index%COLUMNS*ROW,-CELL/2-Math.floor(index/COLUMNS)*ROW);
            cell.bind(item,false,this.model.has(item.id));check.getComponent(Sprite).spriteFrame=this.art.frames[this.model.has(item.id)?'checked':'empty'];
        });
    }
    private renderSelection(){
        this.count.string='已选 '+this.model.count+' 件';
        if(this.store.economy){const quote=this.store.economy.recycleQuote(this.model.selectedIds);
            this.panel.getChildByName('RecycleGoldValue').getComponent(Label).string=quote.gold.toLocaleString('en-US');
            this.panel.getChildByName('RecycleYuanbaoValue').getComponent(Label).string=quote.yuanbao.toLocaleString('en-US');}
        RECYCLE_TIERS.forEach((tier,i)=>this.tierChecks[i].getComponent(Sprite).spriteFrame=this.art.frames[this.model.tierState(tier)]);
        this.renderCells();
    }
    toggleTier(tier:RecycleTier){this.model.toggleTier(tier);this.restoreHelper();this.renderSelection();}
    toggleItem(id:string){this.model.toggle(id);this.restoreHelper();this.renderSelection();}
    clear(){this.model.clear();this.restoreHelper();this.renderSelection();}
    recycle(){
        this.stopNotice();this.helper.string=this.model.count?'回收功能暂未开放':'请先勾选装备';this.helper.color=new Color(151,63,29);
        if(this.store.economy){const ids=this.model.selectedIds;
            try{const enhanced=ids.some(id=>detailEnhancementLevel(this.store.findItem(id))>0);
                if(enhanced&&(ids.length!==1||this.confirmId!==ids[0])){
                    this.confirmId=ids.length===1?ids[0]:null;this.helper.string=ids.length===1?'强化费用不返还，再次点击回收确认':'强化装备请单独选择一件回收';
                }else {const reward=this.store.economy.recycle(ids,enhanced);this.model.clear();this.confirmId=null;this.refresh();this.helper.string='已获得 '+reward.gold+' 金币、'+reward.yuanbao+' 元宝';}
            }catch(error){this.helper.string=error.message;}
        }
        this.noticeTimer=setTimeout(()=>{this.noticeTimer=null;this.restoreHelper();},2600);
    }
    private restoreHelper(){this.stopNotice();this.confirmId=null;this.helper.string='';this.helper.color=INK;}
    private stopNotice(){if(this.noticeTimer){clearTimeout(this.noticeTimer);this.noticeTimer=null;}}
    layout(width:number,height:number){
        resizeShade(this.backdrop,width,height,130);
        if(this.modal?.enabled)this.modal.layout(width,height);
        else{const scale=Math.min(width/WIDTH,(height-180)/(HEIGHT+20));this.panel.setScale(scale,scale,1);this.panel.setPosition(0,15);}
        const offset=this.scroll.getScrollOffset().y,gridScale=this.skin.equipmentFrameWorldSize/(CELL*Math.abs(this.panel.worldScale.x));
        this.gridHeight=GRID_HEIGHT/gridScale;this.viewport.setScale(gridScale,gridScale,1);
        this.viewport.getComponent(UITransform).setContentSize(BACKPACK_GRID_WIDTH,this.gridHeight);
        this.content.setPosition(0,this.gridHeight/2);this.refresh();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.renderCells();
    }
    hide(){this.root.active=false;this.scroll?.stopAutoScroll();this.stopNotice();}
    snapshot(){return {open:this.active,revision:'equipment-recycle-alignment-20261115',...this.model.snapshot(),
        availableIds:this.model.items.map(i=>i.id),visibleIds:this.cells.filter(c=>c.cell.root.active).map(c=>c.cell.item.id),
        scrollOffset:Math.max(0,this.scroll.getScrollOffset().y),viewportHeight:this.gridHeight,contentHeight:this.content.getComponent(UITransform).height,
        notice:this.helper.string,previewOnly:!this.store.economy,configured:!!this.store.economy,expectedGold:this.store.economy?.recycleQuote(this.model.selectedIds).gold??null,expectedYuanbao:this.store.economy?.recycleQuote(this.model.selectedIds).yuanbao??null};}
    destroy(){this.hide();this.root.destroy();}
}


