import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { detailEnhancementLevel } from './EquipmentDetailModel';
import { equipmentTier } from './EquipmentPresentation';
import { EquipmentItem, EquipmentStore } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { KIND_NAMES } from './EquipmentViews';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { successChanceText } from './EquipmentEnhancementRules';
import { EnhancementCategory, ENHANCEMENT_KINDS, ENHANCEMENT_REVISION, EquipmentEnhancementModel } from './EquipmentEnhancementModel';
import { backpackEquipmentIconLayout, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as COL, BACKPACK_GRID_STEP as ROW, BACKPACK_GRID_WIDTH as GRID_W } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

// Keep the categories inside the paper outline and the first equipment row close below.
const GW=1039,GH=1514,DW=1093,DH=1439,LEFT=86,TAB_Y=239,TOP=310,GRID_H=995;
const INK=new Color(74,34,15),BLUE=new Color(0,86,179),GREEN=new Color(5,131,0),BROWN=new Color(140,80,39);
interface Cell {root:Node;icon:Node;level:Label;item:EquipmentItem|null;}

/** Owned equipment and live upgrade comparisons. */
export class EquipmentEnhancementPanel {
    readonly root:Node;readonly model=new EquipmentEnhancementModel();
    readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    private backdrop:Node;private gridPanel:Node;private detailPanel:Node;private tabs:Node[]=[];
    private cells:Cell[]=[];private thumb:Node;private empty:Label;private identity:Cell;
    private gridHeight=GRID_H;
    private modalGrid:ModalPanelSkin;private modalDetail:ModalPanelSkin;
    private name:Label;private level:Label;private kind:Label;private before:Label;private after:Label;
    private currentRows:Label[]=[];private nextRows:Label[]=[];private gold:Label;private yuanbao:Label;private notice:Label;
    private chance:Label;private risk:Label;private growth:Label;
    private offsets:Partial<Record<EnhancementCategory,number>>={};private timer:ReturnType<typeof setTimeout>|null=null;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentEnhancementAssets,private store:EquipmentStore,
        private profile:()=>AttributeProfile,private currencies:()=>{gold:number;yuanbao:number},private onExit:()=>void){
        this.root=uiNode('EquipmentEnhancementLayer',parent);
        this.backdrop=shade('EnhancementShade',this.root,720,1280,150);tap(this.backdrop,()=>this.back());
        this.gridPanel=art.image('EnhancementGridPanel',this.root,'grid',0,0,GW,GH);this.gridPanel.addComponent(BlockInputEvents);
        this.detailPanel=art.image('EnhancementDetailPanel',this.root,'detail',0,0,DW,DH);this.detailPanel.addComponent(BlockInputEvents);
        art.image('EnhancementCleanHeader',this.detailPanel,'detail-header-blank',212.5-DW/2,DH/2-139,223,96).setScale(-1,1,1);
        ENHANCEMENT_KINDS.forEach((kind,i)=>{
            const tab=art.image('EnhancementCategory-'+kind,this.gridPanel,'tab',LEFT+80+i*174-GW/2,GH/2-TAB_Y,145,67);
            skin.icon('CategoryIcon-'+kind,tab,kind,0,0,52);
            tap(tab,()=>this.setCategory(kind));this.tabs.push(tab);
        });
        this.viewport=uiNode('EnhancementGridViewport',this.gridPanel,0,GH/2-TOP-GRID_H/2,GRID_W,GRID_H);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EnhancementGridContent',this.viewport,0,GRID_H/2,GRID_W,GRID_H);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=this.label('EnhancementEmpty',this.viewport,'暂无可强化装备',0,0,40,780,INK);
        this.thumb=art.image('EnhancementScrollbarThumb',this.gridPanel,'thumb',968-GW/2,0,15,110);
        this.hit('EnhancementGridClose',this.gridPanel,520,1450,112,112,GW,GH,onExit);
        this.hit('EnhancementDetailClose',this.detailPanel,547,1352,116,116,DW,DH,onExit);
        this.hit('EquipmentEnhance',this.detailPanel,547,1152,548,132,DW,DH,()=>this.enhance());
        this.identity=this.createCell(this.detailPanel,200,()=>{});this.identity.root.name='EnhancementCurrentItem';
        this.identity.root.setPosition(257-DW/2,DH/2-348);this.identity.level.node.active=false;
        this.name=this.text('EnhancementItemName','',400,315,59,500,INK);this.name.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.level=this.text('EnhancementItemLevel','',930,315,59,140,BLUE);
        this.kind=this.text('EnhancementItemKind','',400,390,42,500,BROWN);this.kind.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.chance=this.text('EnhancementChance','',547,477,36,920,BLUE);
        this.risk=this.text('EnhancementRisk','',547,1240,29,900,BROWN);
        this.growth=this.text('EnhancementGrowth','',547,772,24,940,BROWN);
        this.before=this.text('EnhancementBeforeLevel','',303,627,70,350,BLUE);
        this.after=this.text('EnhancementAfterLevel','待配置',790,627,44,350,BLUE);
        this.text('EnhancementGoldCost','待配置',357,963,39,160,INK).horizontalAlign=Label.HorizontalAlign.LEFT;
        this.text('EnhancementYuanbaoCost','待配置',830,963,39,155,INK).horizontalAlign=Label.HorizontalAlign.LEFT;
        this.gold=this.text('EnhancementGoldOwned','0',357,1017,37,160,BROWN);this.gold.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.yuanbao=this.text('EnhancementYuanbaoOwned','0',830,1017,37,155,BROWN);this.yuanbao.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.notice=this.text('EnhancementNotice','强化功能暂未开放',547,1240,29,760,BROWN);this.notice.node.active=false;
        this.root.active=false;
    }
    private label(name:string,parent:Node,value:string,x:number,y:number,size:number,width:number,color=INK){
        const label=uiText(name,parent,value,x,y,size,width,color);label.enableWrapText=false;return label;
    }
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
        this.skin.registerEquipmentFrame(root,size);
        const sprite=icon.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        const level=this.label('EnhancementLevel',root,'+0',size*.29,size*.33,size*.23,size*.55,new Color(255,255,255));
        level.enableOutline=true;level.outlineColor=new Color(46,24,12);level.outlineWidth=size*.027;
        tap(root,click);return {root,icon,level,item:null};
    }
    private bindCell(cell:Cell,item:EquipmentItem,size:number){
        cell.item=item;cell.root.getComponent(Sprite).spriteFrame=this.art.frames[equipmentTier(item).frame];
        const frame=this.skin.icons[item.catalogId||item.id],sprite=cell.icon.getComponent(Sprite);sprite.spriteFrame=frame;
        const geometry=backpackEquipmentIconLayout(item,this.skin.equipmentDisplay,size);
        cell.icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);
        cell.icon.setPosition(geometry.x,geometry.y);cell.icon.angle=geometry.rotation;
        cell.level.string='+'+detailEnhancementLevel(item);
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modalGrid){
            this.modalGrid=new ModalPanelSkin(this.gridPanel,assets,{width:GW,height:GH,title:'装备强化',onClose:this.onExit,
                hide:['EnhancementGridClose'],lightText:['EnhancementEmpty']});
            this.modalDetail=new ModalPanelSkin(this.detailPanel,assets,{width:DW,height:DH,title:'装备强化',onClose:this.onExit,
                hide:['EnhancementCleanHeader','EnhancementDetailClose'],lightText:['EnhancementItemName','EnhancementItemLevel','EnhancementItemKind','EnhancementChance','EnhancementRisk','EnhancementGrowth','EnhancementNotice','EnhancementGoldCost','EnhancementYuanbaoCost','EnhancementGoldOwned','EnhancementYuanbaoOwned'],
                regions:[{source:this.art.frames.detail,rect:[274,1085,551,135]}]});
            for(const [name,text,x,y,size,width]of [
                ['Before','强化前',303,550,36,350],['After','强化后',790,550,36,350],['Resources','消耗资源',547,820,34,600],
                ['GoldName','金币',340,875,34,200],['YuanbaoName','元宝',820,875,34,200],
                ['GoldCost','消耗',260,963,32,140],['GoldOwned','拥有',260,1017,32,140],['YuanbaoCost','消耗',740,963,32,140],['YuanbaoOwned','拥有',740,1017,32,140]
            ] as [string,string,number,number,number,number][])uiText('ModalEnhancement'+name,this.modalDetail.template.root,text,x-DW/2,DH/2-y,size,width,INK);
            this.skin.image('ModalEnhancementGold',this.modalDetail.template.root,'skill-coin',200-DW/2,DH/2-875,64,64);
            const yuanbao=this.skin.frames['skill-yuanbao'];
            const icon=uiNode('ModalEnhancementYuanbao',this.modalDetail.template.root,680-DW/2,DH/2-875,64,64),sprite=icon.addComponent(Sprite);
            sprite.spriteFrame=yuanbao;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        }
        this.modalGrid?.setEnabled(!!assets);this.modalDetail?.setEnabled(!!assets);
    }
    get detailOpen(){return !!this.model.selected;}
    show(){
        this.hide();this.model.reset();this.offsets={};this.model.setItems(this.store.ownedItems);
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.renderState();this.resizeContent();this.scroll.scrollToTop(0);this.setCategory(this.model.category);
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
        ENHANCEMENT_KINDS.forEach((k,i)=>this.tabs[i].getComponent(Sprite).spriteFrame=this.art.frames[k===kind?'tabSelected':'tab']);
        this.renderState();this.renderCells();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.gridHeight,Math.ceil(this.model.visible.length/5)*ROW-(ROW-CELL));}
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
        this.thumb.setPosition(968-GW/2,GH/2-TOP-55-(max?Math.min(1,offset/max):0)*(GRID_H-110));
    }
    select(id:string){
        if(!this.model.select(id))return;
        this.offsets[this.model.category]=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();this.clearNotice();this.renderDetail();this.renderState();
    }
    private renderState(){this.gridPanel.active=!this.detailOpen;this.detailPanel.active=this.detailOpen;}
    private renderDetail(){
        const p=this.model.preview(this.profile(),this.store.economy),item=this.model.selected;if(!p||!item)return;
        this.bindCell(this.identity,item,200);this.name.string=item.name;this.level.string='+'+p.currentLevel;this.kind.string=KIND_NAMES[item.kind];
        this.level.node.setPosition(400-DW/2+Math.min(item.name.length*59,500)+65,DH/2-315);
        this.before.string='+'+p.currentLevel;
        if(this.store.economy){this.after.string=p.nextLevel!==null?'+'+p.nextLevel:'—';
            this.detailPanel.getChildByName('EnhancementGoldCost').getComponent(Label).string=p.goldCost===null?'—':this.money(p.goldCost);
            this.detailPanel.getChildByName('EnhancementYuanbaoCost').getComponent(Label).string=p.yuanbaoCost===null?'—':this.money(p.yuanbaoCost);
            this.chance.string=p.successChance===null?p.error:'成功率 '+successChanceText(p.successChance)+(p.successChance===1?' · 本次必成':' · 失败退至 +'+p.failureLevel);
            this.risk.string=p.successChance===null?'':p.successChance===1?'成功 +1 · 强化等级无上限':'失败仍消耗本次资源 · 最低 +0';
            this.growth.string=p.attributeBonusBpsPerLevel===null?'':'每级基础属性 +'+p.attributeBonusBpsPerLevel/100+'% · 属性向下取整';}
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
        if(this.store.economy)try{const result=this.store.economy.enhance(this.model.selectedId,detailEnhancementLevel(this.model.selected));this.refresh();
            this.notice.string=(result.success?'强化成功：':'强化失败：')+'+'+result.fromLevel+' → +'+result.toLevel+(result.success?'':'（资源已消耗）');
            this.notice.color=result.success?GREEN:new Color(176,39,25);
        }catch(error){this.notice.string=error.message;this.notice.color=new Color(176,39,25);}
        this.renderDetail();this.risk.node.active=false;this.notice.node.active=true;this.timer=setTimeout(()=>this.clearNotice(),2400);}
    private clearNotice(){if(this.timer){clearTimeout(this.timer);this.timer=null;}this.notice.node.active=false;this.risk.node.active=true;}
    back(){
        if(this.detailOpen){this.model.back();this.clearNotice();this.renderState();this.scroll.scrollToOffset(new Vec2(0,this.offsets[this.model.category]||0),0);this.renderCells();}
        else this.onExit();
    }
    layout(width:number,height:number){
        resizeShade(this.backdrop,width,height,150);
        for(const [panel,w,h] of [[this.gridPanel,GW,GH],[this.detailPanel,DW,DH]] as [Node,number,number][]){
            const modal=panel===this.gridPanel?this.modalGrid:this.modalDetail;
            if(modal?.enabled){modal.layout(width,height);continue;}
            const availableWidth=panel===this.gridPanel?width:width-24;
            const scale=Math.max(.01,Math.min(availableWidth/w,(height-180)/h));panel.setScale(scale,scale,1);panel.setPosition(0,15);
        }
        const offset=this.scroll.getScrollOffset().y,gridScale=this.skin.equipmentFrameWorldSize/(CELL*Math.abs(this.gridPanel.worldScale.x));
        this.gridHeight=GRID_H/gridScale;this.viewport.setScale(gridScale,gridScale,1);
        this.viewport.getComponent(UITransform).setContentSize(GRID_W,this.gridHeight);
        this.content.setPosition(0,this.gridHeight/2);this.resizeContent();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.renderCells();
    }
    hide(){this.root.active=false;this.scroll?.stopAutoScroll();this.clearNotice();}
    snapshot(){return {open:this.active,revision:ENHANCEMENT_REVISION,view:this.detailOpen?'detail':'grid',category:this.model.category,
        availableIds:this.model.items.map(i=>i.id),filteredIds:this.model.visible.map(i=>i.id),selectedId:this.model.selectedId,
        visibleIds:this.cells.filter(c=>c.root.active&&-c.root.position.y+CELL/2>this.scroll.getScrollOffset().y&&-c.root.position.y-CELL/2<this.scroll.getScrollOffset().y+this.gridHeight).map(c=>c.item.id),scrollOffset:this.scroll.getScrollOffset().y,
        columns:5,visibleRows:6,preview:this.model.preview(this.profile(),this.store.economy),noticeVisible:this.notice.node.active,
        goldOwned:this.gold.string,yuanbaoOwned:this.yuanbao.string,configured:!!this.store.economy,previewOnly:!this.store.economy};}
    destroy(){this.hide();this.root.destroy();}
}
