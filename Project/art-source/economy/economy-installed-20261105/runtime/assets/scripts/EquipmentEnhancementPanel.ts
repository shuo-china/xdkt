import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { detailEnhancementLevel } from './EquipmentDetailModel';
import { equipmentTier } from './EquipmentPresentation';
import { EquipmentItem, EquipmentStore } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { KIND_NAMES } from './EquipmentViews';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { EnhancementCategory, ENHANCEMENT_KINDS, ENHANCEMENT_REVISION, EquipmentEnhancementModel } from './EquipmentEnhancementModel';

const GW=1039,GH=1514,DW=1093,DH=1439,LEFT=86,TOP=340,CELL=160,COL=174,ROW=167,GRID_W=856,GRID_H=995;
const INK=new Color(74,34,15),BLUE=new Color(0,86,179),GREEN=new Color(5,131,0),BROWN=new Color(140,80,39);
interface Cell {root:Node;icon:Node;level:Label;item:EquipmentItem|null;}

/** Owned equipment, live upgrade comparisons and paid-cost transfer credits. */
export class EquipmentEnhancementPanel {
    readonly root:Node;readonly model=new EquipmentEnhancementModel();
    readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    private backdrop:Node;private gridPanel:Node;private detailPanel:Node;private tabs:Node[]=[];
    private cells:Cell[]=[];private thumb:Node;private empty:Label;private identity:Cell;
    private name:Label;private level:Label;private kind:Label;private before:Label;private after:Label;
    private currentRows:Label[]=[];private nextRows:Label[]=[];private gold:Label;private yuanbao:Label;private notice:Label;
    private offsets:Partial<Record<EnhancementCategory,number>>={};private timer:ReturnType<typeof setTimeout>|null=null;
    private transferLayer:Node|null=null;private transferTarget:string|null=null;private transferPage=0;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentEnhancementAssets,private store:EquipmentStore,
        private profile:()=>AttributeProfile,private currencies:()=>{gold:number;yuanbao:number},private onExit:()=>void){
        this.root=uiNode('EquipmentEnhancementLayer',parent);
        this.backdrop=shade('EnhancementShade',this.root,720,1280,150);tap(this.backdrop,()=>this.back());
        this.gridPanel=art.image('EnhancementGridPanel',this.root,'grid',0,0,GW,GH);this.gridPanel.addComponent(BlockInputEvents);
        this.detailPanel=art.image('EnhancementDetailPanel',this.root,'detail',0,0,DW,DH);this.detailPanel.addComponent(BlockInputEvents);
        const kinds:EnhancementCategory[]=['all',...ENHANCEMENT_KINDS];
        kinds.forEach((kind,i)=>{
            const tab=art.image('EnhancementCategory-'+kind,this.gridPanel,'tab',155+i*149-GW/2,GH/2-215,145,67);
            if(kind==='all')this.label('EnhancementAll',tab,'全部',0,0,37,128,INK);
            else skin.icon('CategoryIcon-'+kind,tab,kind,0,0,52);
            tap(tab,()=>this.setCategory(kind));this.tabs.push(tab);
        });
        this.viewport=uiNode('EnhancementGridViewport',this.gridPanel,LEFT+GRID_W/2-GW/2,GH/2-TOP-GRID_H/2,GRID_W,GRID_H);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EnhancementGridContent',this.viewport,0,GRID_H/2,GRID_W,GRID_H);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=this.label('EnhancementEmpty',this.viewport,'暂无可强化装备',0,0,40,780,INK);
        this.thumb=art.image('EnhancementScrollbarThumb',this.gridPanel,'thumb',968-GW/2,0,15,110);
        this.hit('EnhancementGridClose',this.gridPanel,520,1450,112,112,GW,GH,onExit);
        this.hit('EnhancementReturn',this.detailPanel,209,135,204,86,DW,DH,()=>this.back());
        this.hit('EnhancementDetailClose',this.detailPanel,547,1352,116,116,DW,DH,onExit);
        this.hit('EquipmentEnhance',this.detailPanel,547,1152,548,132,DW,DH,()=>this.enhance());
        this.identity=this.createCell(this.detailPanel,230,()=>{});this.identity.root.name='EnhancementCurrentItem';
        this.identity.root.setPosition(257-DW/2,DH/2-348);this.identity.level.node.active=false;
        this.name=this.text('EnhancementItemName','',400,315,59,500,INK);this.name.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.level=this.text('EnhancementItemLevel','',930,315,59,140,BLUE);
        this.kind=this.text('EnhancementItemKind','',400,390,42,500,BROWN);this.kind.horizontalAlign=Label.HorizontalAlign.LEFT;
        if(store.economy)skin.button('EnhancementTransferOpen',this.detailPanel,'转移强化',300,DH/2-466,270,()=>this.openTransfer(),66);
        this.before=this.text('EnhancementBeforeLevel','',303,627,70,350,BLUE);
        this.after=this.text('EnhancementAfterLevel','待配置',790,627,44,350,BLUE);
        this.text('EnhancementGoldCost','待配置',357,963,39,160,INK).horizontalAlign=Label.HorizontalAlign.LEFT;
        this.text('EnhancementYuanbaoCost','待配置',830,963,39,155,INK).horizontalAlign=Label.HorizontalAlign.LEFT;
        this.gold=this.text('EnhancementGoldOwned','0',357,1017,37,160,BROWN);this.gold.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.yuanbao=this.text('EnhancementYuanbaoOwned','0',830,1017,37,155,BROWN);this.yuanbao.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.notice=this.text('EnhancementNotice','强化功能暂未开放',547,1240,29,760,BROWN);this.notice.node.active=false;
        this.root.active=false;
    }
    private label(name:string,parent:Node,value:string,x:number,y:number,size:number,width:number,color=INK){return uiText(name,parent,value,x,y,size,width,color);}
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color=INK){
        // Left-aligned fields use x as their left edge; centered fields use x as their center.
        const left=['EnhancementItemName','EnhancementItemKind','EnhancementGoldCost','EnhancementYuanbaoCost','EnhancementGoldOwned','EnhancementYuanbaoOwned'].includes(name);
        return this.label(name,this.detailPanel,value,x-DW/2+(left?width/2:0),DH/2-y,size,width,color);
    }
    private hit(name:string,parent:Node,x:number,y:number,w:number,h:number,pw:number,ph:number,fn:()=>void){
        const n=hitArea(name,parent,x-pw/2,ph/2-y,w,h);tap(n,fn);return n;
    }
    private createCell(parent:Node,size:number,click:()=>void):Cell{
        const root=this.art.image('EnhancementCell',parent,'brown',0,0,size,size),icon=uiNode('EquipmentIcon',root);
        const sprite=icon.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        const level=this.label('EnhancementLevel',root,'+0',size*.29,size*.33,size*.23,size*.55,new Color(255,255,255));
        level.enableOutline=true;level.outlineColor=new Color(46,24,12);level.outlineWidth=size*.027;
        tap(root,click);return {root,icon,level,item:null};
    }
    private bindCell(cell:Cell,item:EquipmentItem,size:number){
        cell.item=item;cell.root.getComponent(Sprite).spriteFrame=this.art.frames[equipmentTier(item).frame];
        const frame=this.skin.icons[item.catalogId||item.id],sprite=cell.icon.getComponent(Sprite);sprite.spriteFrame=frame;
        // Fit the real asset to the same illustration window, preserving its native aspect ratio.
        const ratio=size*.82/Math.max(frame.originalSize.width,frame.originalSize.height);
        cell.icon.getComponent(UITransform).setContentSize(frame.originalSize.width*ratio,frame.originalSize.height*ratio);
        cell.level.string='+'+detailEnhancementLevel(item);
    }
    get active(){return this.root.active;}
    get detailOpen(){return !!this.model.selected;}
    show(){
        this.hide();this.model.reset();this.offsets={};this.model.setItems(this.store.ownedItems);
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.renderState();this.resizeContent();this.scroll.scrollToTop(0);this.setCategory('all');
    }
    refresh(){
        const id=this.model.selectedId;this.model.setItems(this.store.ownedItems);
        this.resizeContent();this.renderCells();if(id&&this.model.selected)this.renderDetail();
        if(id&&!this.model.selected)this.renderState();
    }
    setCategory(kind:EnhancementCategory){
        if(this.detailOpen)return;
        this.offsets[this.model.category]=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();
        if(!this.model.setCategory(kind))return;
        this.resizeContent();this.scroll.scrollToOffset(new Vec2(0,this.offsets[kind]||0),0);
        ['all',...ENHANCEMENT_KINDS].forEach((k,i)=>this.tabs[i].getComponent(Sprite).spriteFrame=this.art.frames[k===kind?'tabSelected':'tab']);
        this.renderState();this.renderCells();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(GRID_H,Math.ceil(this.model.visible.length/5)*ROW-(ROW-CELL));}
    private renderCells(){
        const items=this.model.visible,offset=Math.max(0,this.scroll.getScrollOffset().y),first=Math.max(0,Math.floor(offset/ROW)-1)*5;
        while(this.cells.length<Math.min(items.length,40)){
            let cell:Cell;cell=this.createCell(this.content,CELL,()=>{if(cell.item)this.select(cell.item.id);});this.cells.push(cell);
        }
        this.cells.forEach((cell,i)=>{
            const index=first+i,item=items[index];cell.root.active=!!item;if(!item)return;
            cell.root.name='EnhancementItem-'+item.id;cell.root.setPosition(-GRID_W/2+CELL/2+index%5*COL,-CELL/2-Math.floor(index/5)*ROW);this.bindCell(cell,item,CELL);
        });
        this.empty.node.active=!items.length;
        const max=this.scroll.getMaxScrollOffset().y;this.thumb.active=max>1;
        this.thumb.setPosition(968-GW/2,GH/2-340-55-(max?Math.min(1,offset/max):0)*(GRID_H-110));
    }
    select(id:string){
        if(!this.model.select(id))return;
        this.offsets[this.model.category]=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();this.clearNotice();this.renderDetail();this.renderState();
    }
    private renderState(){this.gridPanel.active=!this.detailOpen;this.detailPanel.active=this.detailOpen;}
    private renderDetail(){
        const p=this.model.preview(this.profile(),this.store.economy),item=this.model.selected;if(!p||!item)return;
        this.bindCell(this.identity,item,230);this.name.string=item.name;this.level.string='+'+p.currentLevel;this.kind.string=KIND_NAMES[item.kind];
        this.level.node.setPosition(400-DW/2+Math.min(item.name.length*59,500)+65,DH/2-315);
        this.before.string='+'+p.currentLevel;
        if(this.store.economy){this.after.string=p.nextLevel?'+'+p.nextLevel:p.error?'待确认':'已满级';
            this.detailPanel.getChildByName('EnhancementGoldCost').getComponent(Label).string=p.goldCost===null?'—':this.money(p.goldCost);
            this.detailPanel.getChildByName('EnhancementYuanbaoCost').getComponent(Label).string=p.yuanbaoCost===null?'—':this.money(p.yuanbaoCost);}
        for(const label of [...this.currentRows,...this.nextRows]){label.node.active=false;label.node.destroy();}this.currentRows=[];this.nextRows=[];
        const count=p.current.length,size=count===1?48:count===2?34:Math.max(21,32-(count-3)*3),step=count===1?0:Math.min(33,92/count);
        const top=count===1?704:682;
        p.current.forEach((row,i)=>{
            this.currentRows.push(this.text('EnhancementBefore-'+row.key,row.label+' '+row.value,303,top+i*step,size,374,INK));
            const next=p.nextAttributes?.find(r=>r.key===row.key);
            this.nextRows.push(this.text('EnhancementAfter-'+row.key,row.label+' '+(next?.value||(this.store.economy?'—':'待配置')),790,top+i*step,count===1?38:size,374,GREEN));
        });
        const money=this.currencies();this.gold.string=this.money(money.gold);this.yuanbao.string=this.money(money.yuanbao);
    }
    private money(value:number){return Number.isFinite(value)?Math.max(0,Math.floor(value)).toLocaleString('en-US'):'待配置';}
    enhance(){if(!this.detailOpen)return;this.clearNotice();
        if(this.store.economy)try{const level=this.store.economy.enhance(this.model.selectedId,detailEnhancementLevel(this.model.selected));this.refresh();this.notice.string='强化成功，当前 +'+level;}catch(error){this.notice.string=error.message;}
        this.renderDetail();this.notice.node.active=true;this.timer=setTimeout(()=>this.clearNotice(),2400);}
    private openTransfer(){this.transferTarget=null;this.transferPage=0;this.renderTransfer();}
    private closeTransfer(){if(this.transferLayer){this.transferLayer.active=false;this.transferLayer.destroy();this.transferLayer=null;}}
    private renderTransfer(message=''){
        this.closeTransfer();const e=this.store.economy,source=this.model.selected;if(!e||!source)return;
        const layer=this.transferLayer=shade('EnhancementTransfer',this.detailPanel,DW,DH,245);
        const white=new Color(255,245,218),items=this.store.ownedItems.filter(i=>i.kind===source.kind&&i.id!==source.id&&detailEnhancementLevel(i)===0);
        uiText('TransferHeading',layer,'转移强化 +'+detailEnhancementLevel(source),0,570,48,950,white);
        uiText('TransferRules',layer,'同类未强化装备 · 原装备归零 · 已付费用可抵扣',0,505,27,1000,white);
        items.slice(this.transferPage*6,this.transferPage*6+6).forEach((item,i)=>{
            this.skin.button('TransferTarget-'+item.id,layer,(this.transferTarget===item.id?'✓ ':'')+item.name+' · '+item.tier+' · '+item.id,0,405-i*90,870,()=>{this.transferTarget=item.id;this.renderTransfer();},72);
        });
        if(!items.length)uiText('TransferEmpty',layer,'暂无同类未强化装备',0,260,35,900,white);
        if(items.length>6){this.skin.button('TransferPrevious',layer,'上一页',-220,-175,260,()=>{this.transferPage=Math.max(0,this.transferPage-1);this.renderTransfer();});
            this.skin.button('TransferNext',layer,'下一页',220,-175,260,()=>{this.transferPage=Math.min(Math.ceil(items.length/6)-1,this.transferPage+1);this.renderTransfer();});}
        let quoteText='请选择目标装备';
        if(this.transferTarget)try{const q=e.transferQuote(source.id,this.transferTarget);quoteText='消耗 '+this.money(q.gold)+' 金币、'+this.money(q.yuanbao)+' 元宝';}catch(error){quoteText=error.message;}
        uiText('TransferQuote',layer,message||quoteText,0,-275,33,1000,white);
        this.skin.button('TransferConfirm',layer,'确认转移',0,-380,440,()=>{
            try{if(!this.transferTarget)throw new Error('请选择目标装备');const target=this.transferTarget;e.transfer(source.id,target);this.closeTransfer();this.refresh();this.model.select(target);this.renderDetail();this.notice.string='强化已转移';this.notice.node.active=true;}
            catch(error){this.renderTransfer(error.message);}
        },90);
        this.skin.button('TransferCancel',layer,'返回',0,-500,300,()=>this.closeTransfer(),72);
    }
    private clearNotice(){if(this.timer){clearTimeout(this.timer);this.timer=null;}this.notice.node.active=false;}
    back(){
        if(this.transferLayer){this.closeTransfer();return;}
        if(this.detailOpen){this.model.back();this.clearNotice();this.renderState();this.scroll.scrollToOffset(new Vec2(0,this.offsets[this.model.category]||0),0);this.renderCells();}
        else this.onExit();
    }
    layout(width:number,height:number){
        resizeShade(this.backdrop,width,height,150);
        for(const [panel,w,h] of [[this.gridPanel,GW,GH],[this.detailPanel,DW,DH]] as [Node,number,number][]){
            const scale=Math.max(.01,Math.min((width-24)/w,(height-180)/h));panel.setScale(scale,scale,1);panel.setPosition(0,15);
        }
    }
    hide(){this.closeTransfer();this.root.active=false;this.scroll?.stopAutoScroll();this.clearNotice();}
    snapshot(){return {open:this.active,revision:ENHANCEMENT_REVISION,view:this.detailOpen?'detail':'grid',category:this.model.category,
        availableIds:this.model.items.map(i=>i.id),filteredIds:this.model.visible.map(i=>i.id),selectedId:this.model.selectedId,
        visibleIds:this.cells.filter(c=>c.root.active&&-c.root.position.y+CELL/2>this.scroll.getScrollOffset().y&&-c.root.position.y-CELL/2<this.scroll.getScrollOffset().y+GRID_H).map(c=>c.item.id),scrollOffset:this.scroll.getScrollOffset().y,
        columns:5,visibleRows:6,preview:this.model.preview(this.profile(),this.store.economy),noticeVisible:this.notice.node.active,
        goldOwned:this.gold.string,yuanbaoOwned:this.yuanbao.string,configured:!!this.store.economy,previewOnly:!this.store.economy,transferOpen:!!this.transferLayer};}
    destroy(){this.hide();this.root.destroy();}
}
