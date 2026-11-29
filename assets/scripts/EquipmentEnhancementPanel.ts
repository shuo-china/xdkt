import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, ScrollView, UITransform, Vec2 } from 'cc';
import { TopMessageToast } from './TopMessageToast';
import { AttributeProfile } from './CharacterAttributes';
import { detailEnhancementLevel } from './EquipmentDetailModel';
import { EquipmentStore } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText, popupFooterAction } from './PopupSkin';
import { KIND_NAMES, EquipmentCell } from './EquipmentViews';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { successChanceText } from './EquipmentEnhancementRules';
import { EnhancementCategory, ENHANCEMENT_KINDS, ENHANCEMENT_REVISION, EquipmentEnhancementModel } from './EquipmentEnhancementModel';
import { backpackColumnX, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as ROW, BACKPACK_GRID_WIDTH as GRID_W } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { resourceHeading, resourceAmount, centerResourceAmounts, setResourceValue, layoutResourceFooter } from './ResourceSummary';

// Keep the categories inside the paper outline and the first equipment row close below.
const GW=1039,GH=1514,DW=928,DH=1250,TAB_Y=239,TOP=310,GRID_H=995;
const TAB_STEP=174,TAB_WIDTH=145,TAB_HEIGHT=67;
const LIST_BODY_WIDTH=(ENHANCEMENT_KINDS.length-1)*TAB_STEP+TAB_WIDTH,DETAIL_BODY_WIDTH=804;
const DETAIL_REVISION='equipment-enhancement-selected-second-20261115';
const INK=new Color(74,34,15),BLUE=new Color(0,86,179),GREEN=new Color(5,131,0),BROWN=new Color(140,80,39);
type Cell=EquipmentCell;

/** Owned equipment and live upgrade comparisons. */
export class EquipmentEnhancementPanel {
    readonly root:Node;readonly model=new EquipmentEnhancementModel();
    readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    private backdrop:Node;private gridPanel:Node;private detailPanel:Node;private tabs:Node[]=[];
    private cells:Cell[]=[];private thumb:Node;private empty:Label;private identity:Cell;private nextIdentity:Cell;
    private gridHeight=GRID_H;
    private modalGrid:ModalPanelSkin;private modalDetail:ModalPanelSkin;private gridBody:Node;private detailBody:Node;
    private name:Label;private kind:Label;private before:Label;private after:Label;
    private currentRows:Label[]=[];private nextRows:Label[]=[];private gold:Label;private yuanbao:Label;
    private chance:Label;private action:Node;private actionControl:ReturnType<typeof popupFooterAction>;private heading:Node;
    private detailHeight=DH;private detailExtra=0;private lastWidth=720;private lastHeight=1280;
    private detailPositions=new Map<Node,{x:number;top:number;footer:boolean}>();
    private detailSizes=new Map<Label,number>();
    private align:()=>void;private layoutKey='';
    private offsets:Partial<Record<EnhancementCategory,number>>={};
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentEnhancementAssets,private store:EquipmentStore,
        private messages:TopMessageToast,private profile:()=>AttributeProfile,private onExit:()=>void){
        this.root=uiNode('EquipmentEnhancementLayer',parent);
        this.backdrop=shade('EnhancementShade',this.root,720,1280);tap(this.backdrop,()=>this.back());
        this.gridPanel=uiNode('EnhancementGridPanel',this.root,0,0,GW,GH);this.gridPanel.addComponent(BlockInputEvents);
        this.detailPanel=uiNode('EnhancementDetailPanel',this.root,0,0,DW,DH);this.detailPanel.addComponent(BlockInputEvents);
        this.gridBody=uiNode('EnhancementListContents',this.gridPanel);
        this.detailBody=uiNode('EnhancementDetails',this.detailPanel);
        ENHANCEMENT_KINDS.forEach((kind,i)=>{
            this.tabs.push(skin.categoryTab('EnhancementCategory-'+kind,this.gridBody,kind,(i-(ENHANCEMENT_KINDS.length-1)/2)*TAB_STEP,GH/2-TAB_Y,TAB_WIDTH,TAB_HEIGHT,52,()=>this.setCategory(kind)));
        });
        this.viewport=uiNode('EnhancementGridViewport',this.gridBody,0,GH/2-TOP-GRID_H/2,GRID_W,GRID_H);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EnhancementGridContent',this.viewport,0,GRID_H/2,GRID_W,GRID_H);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=this.label('EnhancementEmpty',this.viewport,'暂无可强化装备',0,0,40,780,INK);
        this.thumb=art.image('EnhancementScrollbarThumb',this.gridBody,'thumb',968-GW/2,0,15,110);
        this.name=this.text('EnhancementItemName','',464,205,54,780,INK);
        this.kind=this.text('EnhancementItemKind','',464,265,38,600,BROWN);
        this.identity=this.createCell(this.detailBody,220,()=>{});this.identity.root.name='EnhancementCurrentItem';
        this.nextIdentity=this.createCell(this.detailBody,220,()=>{});this.nextIdentity.root.name='EnhancementNextItem';
        this.place(this.identity.root,260,405);this.place(this.nextIdentity.root,668,405);
        this.decor('EnhancementProgressArrow','progress-arrow',464,405,76,[[3,23],[31,23],[31,5],[39,4],[72,34],[72,44],[39,75],[31,74],[31,55],[3,55],[1,51],[1,27]]);
        this.before=this.text('EnhancementBeforeLevel','',260,565,66,330,INK);
        this.after=this.text('EnhancementAfterLevel','',668,565,66,330,GREEN);
        this.strip('EnhancementProbabilityArt',DW/2,735,804,78,'chance',true);
        this.chance=this.text('EnhancementChance','',DW/2,735,43,760,GREEN,true);
        const resources=uiNode('EnhancementResources',this.detailBody);this.place(resources,464,830,true);
        const heading=resourceHeading(resources,'EnhancementResourcesHeading','消耗资源',0);
        this.heading=heading.root;
        const row=uiNode('EnhancementCostRow',resources);
        this.gold=resourceAmount(row,'EnhancementGold',0,0,skin.frames.purple,skin.frames['currency-gold']);
        this.yuanbao=resourceAmount(row,'EnhancementYuanbao',0,0,skin.frames.purple,skin.frames['currency-diamond']);
        this.action=hitArea('EquipmentEnhance',this.detailBody,0,0,590,124);this.place(this.action,464,1070,true);
        this.actionControl=popupFooterAction(this.action,skin.actions,'强化',()=>this.enhance(),{labelName:'EnhancementActionLabel'});
        this.action.setSiblingIndex(this.detailBody.children.length-1);
        this.root.active=false;
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
    }
    private label(name:string,parent:Node,value:string,x:number,y:number,size:number,width:number,color=INK){
        const label=uiText(name,parent,value,x,y,size,width,color);label.enableWrapText=false;return label;
    }
    private text(name:string,value:string,x:number,top:number,size:number,width:number,color=INK,footer=false){
        const label=this.label(name,this.detailBody,value,0,0,size,width,color);
        if(this.art.font){label.font=this.art.font;label.isBold=false;}
        label.lineHeight=size*1.2;this.detailSizes.set(label,size);this.place(label.node,x,top,footer);return label;
    }
    private place(node:Node,x:number,top:number,footer=false){
        this.detailPositions.set(node,{x,top,footer});node.setPosition(x-DW/2,this.detailHeight/2-top-(footer?this.detailExtra:0));return node;
    }
    /** Stretch only blank control pixels; all copy and amounts remain live labels. */
    private strip(name:string,x:number,top:number,w:number,h:number,key:string,footer=false){
        const n=uiNode(name,this.detailBody,0,0,w,h);this.place(n,x,top,footer);
        const mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics;g.roundRect(-w/2+1,-h/2+2,w-2,h-4,key==='button'?27:h/2-2);g.fill();
        const cap=(key==='caption'?22/41:key==='chance'?48/73:42/112)*h;
        this.art.image(name+'Middle',n,key+'-middle',0,0,w-2*cap,h);
        this.art.image(name+'Left',n,key+'-left',-w/2+cap/2,0,cap,h);
        const right=this.art.image(name+'Right',n,key==='caption'?'caption-left':key+'-right',w/2-cap/2,0,cap,h);
        if(key==='caption')right.setScale(-1,1,1);return n;
    }
    private decor(name:string,key:string,x:number,top:number,size:number,points:number[][],footer=false){
        const f=this.art.frames[key],q=size/Math.max(f.rect.width,f.rect.height),w=f.rect.width*q,h=f.rect.height*q;
        const n=uiNode(name,this.detailBody,0,0,w,h);this.place(n,x,top,footer);
        const mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;const g=mask.subComp as Graphics;
        points.forEach(([px,py],i)=>{if(i)g.lineTo(px*q-w/2,h/2-py*q);else g.moveTo(px*q-w/2,h/2-py*q);});g.close();g.fill();
        this.art.image(name+'Pixels',n,key,0,0,w,h);return n;
    }
    private resizeDetail(count:number){
        this.detailExtra=Math.max(0,count-1)*52;this.detailHeight=DH+this.detailExtra;
        this.detailPanel.getComponent(UITransform).setContentSize(DW,this.detailHeight);
        this.modalDetail?.template.resize(DW,this.detailHeight);
        for(const [node,p]of this.detailPositions)if(node.isValid)node.setPosition(p.x-DW/2,this.detailHeight/2-p.top-(p.footer?this.detailExtra:0));

    }
    private createCell(parent:Node,size:number,click:()=>void){return new EquipmentCell(parent,this.skin,'EnhancementCell',size,click,true,parent===this.content?null:1);}
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modalGrid){
            this.modalGrid=new ModalPanelSkin(this.gridPanel,assets,{width:GW,height:GH,body:this.gridBody,title:'装备强化',onClose:this.onExit,
                lightText:['EnhancementEmpty']});
            this.modalDetail=new ModalPanelSkin(this.detailPanel,assets,{width:DW,height:this.detailHeight,body:this.detailBody,title:'装备强化',onClose:this.onExit});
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
        ENHANCEMENT_KINDS.forEach((k,i)=>this.skin.selectTab(this.tabs[i],k===kind));
        this.renderState();this.renderCells();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.gridHeight,Math.ceil(this.model.visible.length/5)*ROW-(ROW-CELL));}
    private renderCells(){
        const items=this.model.visible,offset=Math.max(0,this.scroll.getScrollOffset().y),first=Math.max(0,Math.floor(offset/ROW)-1)*5;
        const max=this.scroll.getMaxScrollOffset().y,lane=this.modalGrid?.enabled&&max>1?20/this.viewport.scale.x:0;
        const columnsWidth=this.content.getComponent(UITransform).width-lane;
        const count=Math.min(items.length,(Math.ceil(this.gridHeight/ROW)+2)*5);
        while(this.cells.length<count){
            let cell:Cell;cell=this.createCell(this.content,CELL,()=>{if(cell.item)this.select(cell.item.id);});this.cells.push(cell);
        }
        this.cells.forEach((cell,i)=>{
            const index=first+i,item=items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.name='EnhancementItem-'+item.id;cell.root.setPosition(backpackColumnX(index,columnsWidth)-lane/2,-CELL/2-Math.floor(index/5)*ROW);cell.bind(item);
        });
        this.empty.node.active=!items.length;
        this.thumb.active=max>1;
        const thumbX=this.modalGrid?.enabled?LIST_BODY_WIDTH/2-7.5:968-GW/2;
        this.thumb.setPosition(thumbX,GH/2-TOP-55-(max?Math.min(1,offset/max):0)*(this.gridHeight*this.viewport.scale.y-110));
    }
    select(id:string){
        if(!this.model.select(id))return;
        this.offsets[this.model.category]=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();this.clearNotice();this.renderState();this.renderDetail();
    }
    private renderState(){this.gridPanel.active=!this.detailOpen;this.detailPanel.active=this.detailOpen;}
    private renderDetail(){
        const p=this.model.preview(this.profile(),this.store.economy),item=this.model.selected;if(!p||!item)return;
        this.identity.bind(item,false,false,undefined,false,p.currentLevel);this.nextIdentity.bind(item,false,false,undefined,false,p.nextLevel);
        this.name.string=item.name;this.kind.string=KIND_NAMES[item.kind];
        this.before.string='+'+p.currentLevel;
        if(this.store.economy){this.after.string=p.nextLevel!==null?'+'+p.nextLevel:'—';
            this.chance.string=p.successChance===null?(p.error||'报价暂不可用'):'成功率'+successChanceText(p.successChance);
            const high=this.store.economy.config.enhancement.highLevel;
            if(p.requirement)this.chance.string=p.requirement;
            else if(high&&p.nextLevel!==null&&p.nextLevel>=high.firstTargetLevel)this.chance.string+='　失败降至+'+p.failureLevel;
        }
        for(const label of [...this.currentRows,...this.nextRows]){this.detailPositions.delete(label.node);this.detailSizes.delete(label);label.node.active=false;label.node.destroy();}this.currentRows=[];this.nextRows=[];
        this.resizeDetail(p.current.length);
        p.current.forEach((row,i)=>{
            const label=(item.detail?.hasNaturalBonus?'基本':'')+row.label+' ';
            this.currentRows.push(this.text('EnhancementBefore-'+row.key,label+row.basicValue,260,635+i*52,42,375,INK));
            const next=p.nextAttributes?.find(r=>r.key===row.key);
            this.nextRows.push(this.text('EnhancementAfter-'+row.key,label+(next?.basicValue||(this.store.economy?'—':'待配置')),668,635+i*52,42,375,GREEN));
        });
        const wallet=this.store.economy?.wallet;
        this.actionControl.setState(!p.requirement&&wallet&&p.goldCost!=null&&p.yuanbaoCost!=null&&wallet.gold>=p.goldCost&&wallet.yuanbao>=p.yuanbaoCost?'enabled':'explain');
        setResourceValue(this.gold,{kind:'cost',amount:p.goldCost,owned:wallet?.gold??null},true);
        setResourceValue(this.yuanbao,{kind:'cost',amount:p.yuanbaoCost,owned:wallet?.yuanbao??null},true);
        const showYuanbao = p.yuanbaoCost !== 0;
        this.yuanbao.node.active = showYuanbao;
        this.yuanbao.node.parent.getChildByName('EnhancementYuanbaoFrame').active = showYuanbao;
        this.layout(this.lastWidth,this.lastHeight);
    }
    private layoutResourceAmounts(){
        if (!this.detailPanel.activeInHierarchy) return;
        const parent = this.gold.node.parent;
        const items = [{icon: parent.getChildByName('EnhancementGoldFrame'), label: this.gold}];
        if (this.yuanbao.node.active) {
            items.push({icon: parent.getChildByName('EnhancementYuanbaoFrame'), label: this.yuanbao});
        }
        centerResourceAmounts(items,this.modalDetail?.enabled?this.modalDetail.template.contentWidthIn(parent):DW-80);
    }
    enhance(){
        const item=this.model.selected;
        if(!this.detailOpen||!item)return;
        if(!this.store.economy){this.messages.show(this,'强化功能暂未开放',{icon:'warning'});return;}
        try{
            const result=this.store.economy.enhance(item.id,detailEnhancementLevel(item));
            if(result.success)this.messages.show(this,'强化成功',{icon:'hammer',detail:item.name,accent:'+'+result.toLevel});
            else this.messages.show(this,'强化失败',{icon:'hammer',detail:item.name+' +'+result.fromLevel+' → +'+result.toLevel});
        }catch(error){this.messages.show(this,error.message,{icon:'warning'});}
    }
    private clearNotice(){this.messages.dismiss(this);}
    back(){
        if(this.detailOpen){this.model.back();this.clearNotice();this.renderState();this.scroll.scrollToOffset(new Vec2(0,this.offsets[this.model.category]||0),0);this.renderCells();}
        else this.onExit();
    }
    private measureKey(width:number,height:number){
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        return [width,height,box?.width,box?.height].join('/');
    }
    layout(width:number,height:number){
        this.layoutKey=this.measureKey(width,height);
        this.lastWidth=width;this.lastHeight=height;
        resizeShade(this.backdrop,width,height);
        for(const [panel,w,h] of [[this.gridPanel,GW,GH],[this.detailPanel,DW,this.detailHeight]] as [Node,number,number][]){
            const modal=panel===this.gridPanel?this.modalGrid:this.modalDetail;
            if(modal?.enabled){
                modal.layout(width,height,panel===this.detailPanel ? .92 : 1);
                continue;
            }
            const availableWidth=panel===this.gridPanel?width:width-24;
            const scale=Math.max(.01,Math.min(availableWidth/w,(height-180)/h));panel.setScale(scale,scale,1);panel.setPosition(0,15);
        }
        let gridHeight=GRID_H;
        if(this.modalGrid?.enabled){
            const bottom=this.modalGrid.template.fillContent(this.gridBody,LIST_BODY_WIDTH,GH/2-TAB_Y+TAB_HEIGHT/2);
            gridHeight=GH/2-TOP-bottom;
        }
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const bodyScale=this.modalDetail?.enabled?this.modalDetail.template.content.getComponent(UITransform).width/DETAIL_BODY_WIDTH:1;
        const css=canvas?Math.min(canvas.width/width,canvas.height/height):1,scale=Math.abs(this.detailPanel.scale.x*bodyScale)*css;
        for(const [label,base]of this.detailSizes){label.fontSize=Math.ceil(Math.max(base,14.2/Math.max(.01,scale)));label.lineHeight=label.fontSize*1.2;label.node.getComponent(UITransform).height=label.fontSize*1.8;}
        if(this.modalDetail?.enabled){
            const top=this.name.node.getComponent(UITransform).getBoundingBox().yMax;
            const bottom=this.modalDetail.template.fillContent(this.detailBody,DETAIL_BODY_WIDTH,top);
            this.modalDetail.template.layoutActions([this.action],DETAIL_BODY_WIDTH,bottom);
            const row=this.gold.node.parent;
            layoutResourceFooter(this.modalDetail.template,this.heading,row,this.actionControl.sprite.node);
            for(const label of [this.gold,this.yuanbao]){
                label.fontSize=Math.max(37,Math.ceil(14.2/(scale*row.scale.x)));label.lineHeight=label.fontSize*1.2;
            }
        }
        this.layoutResourceAmounts();
        const offset=this.scroll.getScrollOffset().y,frameScale=this.skin.equipmentFrameWorldSize/(CELL*Math.abs(this.gridBody.worldScale.x));
        const gridScale=this.modalGrid?.enabled?Math.min(frameScale,this.modalGrid.template.contentWidthIn(this.gridBody)/GRID_W):frameScale;
        const gridWidth=this.modalGrid?.enabled?LIST_BODY_WIDTH/gridScale:GRID_W;
        this.gridHeight=gridHeight/gridScale;this.viewport.setScale(gridScale,gridScale,1);
        this.viewport.setPosition(0,GH/2-TOP-gridHeight/2);
        this.viewport.getComponent(UITransform).setContentSize(gridWidth,this.gridHeight);
        this.empty.node.getComponent(UITransform).width=gridWidth;
        this.content.getComponent(UITransform).width=gridWidth;
        this.content.setPosition(0,this.gridHeight/2);this.resizeContent();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.renderCells();
    }
    hide(){this.root.active=false;this.scroll?.stopAutoScroll();this.clearNotice();}
    snapshot(){return {open:this.active,revision:ENHANCEMENT_REVISION,detailRevision:DETAIL_REVISION,view:this.detailOpen?'detail':'grid',category:this.model.category,
        availableIds:this.model.items.map(i=>i.id),filteredIds:this.model.visible.map(i=>i.id),selectedId:this.model.selectedId,
        visibleIds:this.cells.filter(c=>c.root.active&&-c.root.position.y+CELL/2>this.scroll.getScrollOffset().y&&-c.root.position.y-CELL/2<this.scroll.getScrollOffset().y+this.gridHeight).map(c=>c.item.id),scrollOffset:this.scroll.getScrollOffset().y,
        columns:5,visibleRows:6,preview:this.model.preview(this.profile(),this.store.economy),noticeVisible:!!this.messages.textFor(this),notice:this.messages.textFor(this),
        goldOwned:this.gold.string,yuanbaoOwned:this.yuanbao.string,configured:!!this.store.economy,previewOnly:!this.store.economy};}
    destroy(){this.hide();director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
}

