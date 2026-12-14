import { BlockInputEvents, Color, director, Director, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2, Vec3 } from 'cc';
import { TopMessageToast } from './TopMessageToast';
import { AttributeProfile } from './core/CharacterAttributes';
import { detailEnhancementLevel } from './core/EquipmentDetailModel';
import { EquipmentStore } from './core/ProjectUIState';
import { actionFaceNode, fitActionFace, hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText, popupFooterAction } from './PopupSkin';
import { EquipmentCell } from './EquipmentViews';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { successChanceText } from './core/EquipmentEnhancementRules';
import { ENHANCEMENT_REVISION, EquipmentEnhancementModel } from './EquipmentEnhancementModel';
import { backpackColumnX, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as ROW, BACKPACK_GRID_WIDTH as GRID_W } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets, sizeModalHeading } from './ModalTemplate';
import { resourceAmount, centerResourceAmounts, layoutResourceFooter, resourceHeading, setResourceValue } from './ResourceSummary';
import { ENHANCEMENT_LIST_CARD, modalCloseMetrics, MODAL_MIN_ACTION_HIT } from './PopupPresentation';

const {width:GW,height:GH}=ENHANCEMENT_LIST_CARD;
const TOP=232,GRID_H=1073;
const LIST_BODY_WIDTH=841,LIST_TOP_INSET=14;
const TITLE='武器强化';
// Reference positions are measured in the approved 977 × 1609 design.
const REF_WIDTH=977,REF_HEIGHT=1609,REF_TOP=142,REF_CENTER=488.5,DW=881,DH=1250;
const ICON_X=292,ICON_Y=424,ICON_SIZE=200;
const BURST_SCALE=1.13;
const BASIC_ROW_TOP=604,BASIC_ROW_STEP=64,AFFIX_HEADING_GAP=83,AFFIX_FIRST_ROW=63,AFFIX_ROW_STEP=54;
// One inset for the base comparison, extra attributes and the extra-attribute rule.
const CONTENT_LEFT=176,CONTENT_RIGHT=REF_WIDTH-CONTENT_LEFT;
const STAT_LEFT_W=284,STAT_RIGHT_W=244,AFFIX_HEAD_W=156,RULE_START=CONTENT_LEFT+174;
const LAST_REFERENCE_ROW=896; // Original footer reference; keep each row count's existing gap.
const RESOURCE_TOP_GAP=26,PROBABILITY_GAP_CSS=16,PROBABILITY_EXTRA_ROOM=3;
const RESOURCE_EXTRA_CSS=5,FOOTER_EXTRA_CSS=0,PROBABILITY_BASELINE_CSS=12;
const REFERENCE_ACTION_FACE_HEIGHT=95,ACTION_VERTICAL_EXTRA=12,ACTION_DOWN_CSS=2;
const DETAIL_REVISION='enhancement-compact-aligned-20261201';
const INK=new Color(72,35,15),GREEN=new Color(0,125,4),BRONZE=new Color(142,77,28);
const JADE=new Color(14,89,17),RISK=new Color(167,86,9);
type Cell=EquipmentCell;
type WeaponPicker={title:string;onSelect:(id:string,scrollOffset:number)=>void};

/** Owned weapons and live upgrade comparisons. */
export class EquipmentEnhancementPanel {
    readonly root:Node;readonly model=new EquipmentEnhancementModel();
    readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    private backdrop:Node;private gridPanel:Node;private detailPanel:Node;
    private cells:Cell[]=[];private thumb:Node;private empty:Label;private identity:Cell;
    private gridHeight=GRID_H;
    private modalGrid:ModalPanelSkin;private gridBody:Node;private detailBody:Node;private surface:Node;private close:Node;private closeArt:Sprite;
    private detailHeading:Label;private name:Label;private before:Label;private after:Label;
    private attributeNodes:Node[]=[];private additionalHeading:Label;private affixRule:Node;private gold:Label;private yuanbao:Label;
    private resourcesHeading:Node;private probabilityTop:Node;
    private chance:Label;private risk:Label;private medal:Node;private flourishes:Node[];
    private action:Node;private actionControl:ReturnType<typeof popupFooterAction>;
    private detailHeight=DH;private footerOffset=0;private lastWidth=720;private lastHeight=1280;
    private resourceExtra=0;private paperExtra=0;
    private detailPositions=new Map<Node,{x:number;top:number;footer:boolean}>();
    private detailSizes=new Map<Label,number>();
    private align:()=>void;private layoutKey='';
    private listOffset=0;
    private picker:WeaponPicker|null=null;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentEnhancementAssets,private store:EquipmentStore,
        private messages:TopMessageToast,private profile:()=>AttributeProfile,private onExit:()=>void){
        this.root=uiNode('EquipmentEnhancementLayer',parent);
        this.backdrop=shade('EnhancementShade',this.root,720,1280);tap(this.backdrop,()=>this.back());
        this.gridPanel=uiNode('EnhancementGridPanel',this.root,0,0,GW,GH);this.gridPanel.addComponent(BlockInputEvents);
        this.detailPanel=uiNode('EnhancementDetailPanel',this.root,0,0,DW,DH);this.detailPanel.addComponent(BlockInputEvents);
        this.gridBody=uiNode('EnhancementListContents',this.gridPanel);
        this.surface=art.image('EnhancementApprovedSurface',this.detailPanel,'surface',0,0,DW,DH);
        this.surface.getComponent(Sprite).type=Sprite.Type.SLICED;
        this.detailBody=uiNode('EnhancementDetails',this.detailPanel);
        this.close=hitArea('ModalClose',this.detailPanel,0,0,108,108);
        const closeArt=uiNode('ModalCloseArtwork',this.close,0,0,108,108);
        const closeMask=closeArt.addComponent(Mask);closeMask.type=Mask.Type.GRAPHICS_ELLIPSE;closeMask.segments=128;
        this.closeArt=uiNode('OriginalClosePixels',closeArt,0,0,108,108).addComponent(Sprite);
        this.closeArt.sizeMode=Sprite.SizeMode.CUSTOM;this.closeArt.trim=false;
        tap(this.close,this.onExit,undefined,pressed=>closeArt.setScale(pressed?.9:1,pressed?.9:1,1));
        this.viewport=uiNode('EnhancementGridViewport',this.gridBody,0,GH/2-TOP-GRID_H/2,GRID_W,GRID_H);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EnhancementGridContent',this.viewport,0,GRID_H/2,GRID_W,GRID_H);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=this.label('EnhancementEmpty',this.viewport,'暂无可强化武器',0,0,40,780,INK);
        this.thumb=art.image('EnhancementScrollbarThumb',this.gridBody,'thumb',968-GW/2,0,15,110);
        this.detailHeading=this.text('ModalTitle',TITLE,REF_CENTER,203,ENHANCEMENT_LIST_CARD.titleSize,300,INK);
        this.detailSizes.delete(this.detailHeading);
        const sparks=art.frames['forge-sparks'].originalSize;
        // The transparent crop extends farther above the gem tile than below it.
        const sparkBurst=art.image('EnhancementForgeSparks',this.detailBody,'forge-sparks',0,0,sparks.width*BURST_SCALE,sparks.height*BURST_SCALE);
        this.place(sparkBurst,ICON_X-4,ICON_Y-11);
        this.identity=new EquipmentCell(this.detailBody,skin,'EnhancementCurrentItem',ICON_SIZE,()=>{},true,null);
        this.place(this.identity.root,ICON_X,ICON_Y);
        this.name=this.text('EnhancementItemName','',671,369,58,395,INK);
        this.approvedArt('EnhancementLevelRibbon','level-ribbon').setScale(.89,.89,1);
        this.before=this.text('EnhancementBeforeLevel','',599,471,47,125,INK);
        this.after=this.text('EnhancementAfterLevel','',748,471,47,125,GREEN);
        this.progressArrow('EnhancementProgressArrow',676,471,53);
        this.additionalHeading=this.text('EnhancementAdditionalHeading','附加属性',CONTENT_LEFT+AFFIX_HEAD_W/2,716,37,AFFIX_HEAD_W,BRONZE);
        this.additionalHeading.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.affixRule=this.approvedArt('EnhancementAffixRule','affix-rule');
        this.affixRule.getComponent(UITransform).width=CONTENT_RIGHT-RULE_START;
        this.resourcesHeading=resourceHeading(this.detailBody,'EnhancementResourcesHeading','消耗资源',0).root;
        this.place(this.resourcesHeading,REF_CENTER,972,true);
        const row=uiNode('EnhancementCostRow',this.detailBody);this.place(row,REF_CENTER,1050,true);
        this.gold=resourceAmount(row,'EnhancementGold',0,0,skin.frames.purple,skin.frames['currency-gold']);
        this.yuanbao=resourceAmount(row,'EnhancementYuanbao',0,0,skin.frames.purple,skin.frames['currency-diamond']);
        this.probabilityTop=uiNode('EnhancementProbabilityTop',this.detailBody);this.place(this.probabilityTop,REF_CENTER,1106,true);
        this.medal=this.approvedArt('EnhancementSuccessMedallion','success-medallion',true);
        this.chance=this.text('EnhancementChance','',560,1148,43,345,JADE,true);
        this.risk=this.text('EnhancementRisk','',560,1191,33,305,RISK,true);
        this.flourishes=[this.approvedArt('EnhancementRiskLeft','risk-flourish',true),this.approvedArt('EnhancementRiskRight','risk-flourish-right',true)];
        this.action=hitArea('EquipmentEnhance',this.detailBody,0,0,0,0);this.place(this.action,REF_CENTER,1287+ACTION_VERTICAL_EXTRA,true);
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
        label.isBold=name==='EnhancementItemName'||name==='ModalTitle'||name==='EnhancementAdditionalHeading';
        label.lineHeight=size*1.2;this.detailSizes.set(label,size);this.place(label.node,x,top,footer);return label;
    }
    private place(node:Node,x:number,top:number,footer=false){
        this.detailPositions.set(node,{x,top,footer});this.positionDetailNode(node,x,top,footer);return node;
    }
    private positionDetailNode(node:Node,x:number,top:number,footer:boolean){
        node.setPosition(x-REF_CENTER,this.detailHeight/2-(top-REF_TOP)-(footer?this.footerOffset:0));
    }
    private approvedArt(name:string,key:string,footer=false){
        const {x,y,width,height}=this.art.reference[key];
        const node=this.art.image(name,this.detailBody,key,0,0,width,height);
        return this.place(node,x+width/2,y+height/2,footer);
    }
    private progressArrow(name:string,x:number,top:number,size:number){
        const ref=this.art.reference['progress-arrow'];
        return this.place(this.art.image(name,this.detailBody,'progress-arrow',0,0,size,size*ref.height/ref.width),x,top);
    }
    private resizeDetail(lastRow:number,showRisk:boolean){
        this.footerOffset=lastRow-LAST_REFERENCE_ROW+RESOURCE_TOP_GAP+this.resourceExtra;
        this.detailHeight=DH+this.footerOffset+3*ACTION_VERTICAL_EXTRA+PROBABILITY_EXTRA_ROOM+this.paperExtra-(showRisk?0:39);
        this.applyDetailHeight();
    }
    private applyDetailHeight(){
        this.detailPanel.getComponent(UITransform).setContentSize(DW,this.detailHeight);
        this.surface.getComponent(UITransform).height=this.detailHeight;
        for(const [node,p]of this.detailPositions)if(node.isValid)this.positionDetailNode(node,p.x,p.top,p.footer);
    }
    private createCell(parent:Node,size:number,click:()=>void){return new EquipmentCell(parent,this.skin,'EnhancementCell',size,click,true,parent===this.content?null:1);}
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modalGrid){
            this.modalGrid=new ModalPanelSkin(this.gridPanel,assets,{width:GW,height:GH,body:this.gridBody,title:TITLE,onClose:this.onExit,
                lightText:['EnhancementEmpty']});
        }
        this.modalGrid?.setEnabled(!!assets);
        if(assets)this.closeArt.spriteFrame=assets.close;
    }
    get detailOpen(){return !!this.model.selected;}
    get pickingWeapon(){return this.active&&!!this.picker;}
    show(picker:WeaponPicker|null=null,scrollOffset=0){
        this.hide();this.picker=picker;this.model.back();this.listOffset=scrollOffset;this.model.setItems(this.store.ownedItems);
        if(this.modalGrid)this.modalGrid.template.heading.string=picker?.title??TITLE;
        this.empty.string=picker?'暂无武器':'暂无可强化武器';
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.renderState();this.resizeContent();this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(scrollOffset,this.scroll.getMaxScrollOffset().y))),0);this.renderCells();
    }
    refresh(){
        const id=this.model.selectedId;this.model.setItems(this.store.ownedItems);
        this.resizeContent();this.renderCells();if(id&&this.model.selected)this.renderDetail();
        if(id&&!this.model.selected)this.renderState();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.gridHeight,Math.ceil(this.model.items.length/5)*ROW-(ROW-CELL));}
    private renderCells(){
        const items=this.model.items,offset=Math.max(0,this.scroll.getScrollOffset().y),first=Math.max(0,Math.floor(offset/ROW)-1)*5;
        const max=this.scroll.getMaxScrollOffset().y,lane=this.modalGrid?.enabled&&max>1?20/this.viewport.scale.x:0;
        const columnsWidth=this.content.getComponent(UITransform).width-lane;
        const count=Math.min(items.length,(Math.ceil(this.gridHeight/ROW)+2)*5);
        while(this.cells.length<count){
            let cell:Cell;cell=this.createCell(this.content,CELL,()=>{if(cell.item)this.select(cell.item.id);});this.cells.push(cell);
        }
        this.cells.forEach((cell,i)=>{
            const index=first+i,item=items[index];cell.root.active=i<count&&!!item;if(!cell.root.active)return;
            cell.root.name='EnhancementItem-'+item.id;cell.root.setPosition(backpackColumnX(index,columnsWidth)-lane/2,-CELL/2-Math.floor(index/5)*ROW);cell.bind(item,this.store.equippedSlots(item.id).length>0);
        });
        this.empty.node.active=!items.length;
        this.thumb.active=max>1;
        const thumbX=this.modalGrid?.enabled?LIST_BODY_WIDTH/2-7.5:968-GW/2;
        this.thumb.setPosition(thumbX,GH/2-TOP-55-(max?Math.min(1,offset/max):0)*(this.gridHeight*this.viewport.scale.y-110));
    }
    select(id:string){
        if(this.picker){
            if(this.model.items.some(item=>item.id===id))this.picker.onSelect(id,this.scroll.getScrollOffset().y);
            return;
        }
        if(!this.model.select(id))return;
        this.listOffset=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();this.clearNotice();this.renderState();this.renderDetail();
    }
    private renderState(){this.gridPanel.active=!this.detailOpen;this.detailPanel.active=this.detailOpen;}
    private renderDetail(){
        const p=this.model.preview(this.profile(),this.store.economy),item=this.model.selected;if(!p||!item)return;
        const equipped=this.store.equippedSlots(item.id).length>0;
        this.identity.bind(item,equipped,false,undefined,false,p.currentLevel);
        this.name.string=item.name;
        this.before.string='+'+p.currentLevel;
        this.after.string=p.nextLevel!==null?'+'+p.nextLevel:'—';
        this.chance.string=p.successChance===null?(p.error||'报价暂不可用'):'成功率 '+successChanceText(p.successChance);
        this.chance.color=p.successChance===null?RISK:JADE;
        const showRisk=p.successChance!==null&&p.successChance<1&&p.currentLevel>0;
        this.risk.string=showRisk?'失败降至 +'+p.failureLevel:'';
        this.risk.node.active=showRisk;
        this.medal.active=p.successChance!==null;
        this.flourishes.forEach(node=>node.active=showRisk);
        for(const node of this.attributeNodes){
            this.detailPositions.delete(node);
            const label=node.getComponent(Label);
            if(label)this.detailSizes.delete(label);
            node.active=false;node.destroy();
        }
        this.attributeNodes=[];
        const lastBasicTop=p.current.length?BASIC_ROW_TOP+(p.current.length-1)*BASIC_ROW_STEP:565;
        const affixCount=p.additional.length;
        const headingTop=lastBasicTop+AFFIX_HEADING_GAP;
        const firstAffixTop=headingTop+AFFIX_FIRST_ROW;
        const lastRow=affixCount?firstAffixTop+(affixCount-1)*AFFIX_ROW_STEP:lastBasicTop;
        this.resizeDetail(lastRow,showRisk);
        this.place(this.action,REF_CENTER,(showRisk?1287:1248)+ACTION_VERTICAL_EXTRA,true);
        p.current.forEach((row,i)=>{
            const top=BASIC_ROW_TOP+i*BASIC_ROW_STEP;
            const next=p.nextAttributes?.find(r=>r.key===row.key);
            const current=this.text('EnhancementBefore-'+row.key,row.label+' '+row.basicValue,CONTENT_LEFT+STAT_LEFT_W/2,top,43,STAT_LEFT_W,INK);
            current.horizontalAlign=Label.HorizontalAlign.LEFT;
            this.attributeNodes.push(current.node);
            // Static attributes (e.g. Luck) do not gain anything from this enhancement.
            if(!next||next.basicValue===row.basicValue)return;
            const projected=this.text('EnhancementAfter-'+row.key,next.basicValue,CONTENT_RIGHT-STAT_RIGHT_W/2,top,43,STAT_RIGHT_W,GREEN);
            projected.horizontalAlign=Label.HorizontalAlign.RIGHT;
            this.attributeNodes.push(this.progressArrow('EnhancementAttributeArrow-'+row.key,REF_CENTER,top,53),projected.node);
        });
        this.additionalHeading.node.active=this.affixRule.active=affixCount>0;
        if(affixCount){
            this.place(this.additionalHeading.node,CONTENT_LEFT+AFFIX_HEAD_W/2,headingTop);
            this.place(this.affixRule,(RULE_START+CONTENT_RIGHT)/2,headingTop+2);
            p.additional.forEach((row,i)=>{
                const top=firstAffixTop+i*AFFIX_ROW_STEP;
                const name=this.text('EnhancementAffixName-'+i,row.label,CONTENT_LEFT+STAT_LEFT_W/2,top,39,STAT_LEFT_W,INK);
                const value=this.text('EnhancementAffixValue-'+i,row.value,CONTENT_RIGHT-STAT_RIGHT_W/2,top,39,STAT_RIGHT_W,GREEN);
                name.horizontalAlign=Label.HorizontalAlign.LEFT;
                value.horizontalAlign=Label.HorizontalAlign.RIGHT;
                this.attributeNodes.push(name.node,value.node);
            });
        }
        const wallet=this.store.economy?.wallet;
        this.actionControl.setState(wallet&&p.goldCost!=null&&p.yuanbaoCost!=null&&wallet.gold>=p.goldCost&&wallet.yuanbao>=p.yuanbaoCost?'enabled':'explain');
        setResourceValue(this.gold,{kind:'cost',amount:p.goldCost,owned:wallet?.gold??null});
        setResourceValue(this.yuanbao,{kind:'cost',amount:p.yuanbaoCost,owned:wallet?.yuanbao??null});
        const showYuanbao = p.yuanbaoCost !== 0;
        this.yuanbao.node.active = showYuanbao;
        this.yuanbao.node.parent.getChildByName('EnhancementYuanbaoFrame').active = showYuanbao;
        this.layout(this.lastWidth,this.lastHeight);
    }
    private layoutResourceAmounts(){
        if (!this.detailPanel.activeInHierarchy) return;
        const parent = this.gold.node.parent;
        if(this.modalGrid?.enabled)layoutResourceFooter(this.modalGrid.template,this.resourcesHeading,parent,this.probabilityTop);
        const amounts=[{icon:parent.getChildByName('EnhancementGoldFrame'),label:this.gold}];
        if (this.yuanbao.node.active) {
            amounts.push({icon:parent.getChildByName('EnhancementYuanbaoFrame'),label:this.yuanbao});
        }
        centerResourceAmounts(amounts,(DW-106)/parent.scale.x);
    }
    private inFlight=false;
    async enhance(){
        if(this.inFlight)return;
        const item=this.model.selected;
        if(!this.detailOpen||!item)return;
        if(!this.store.economy){this.messages.show(this,'强化功能暂未开放',{icon:'warning'});return;}
        this.inFlight=true;
        try{
            let result:{success:boolean;toLevel:number};
            if(this.store.economy.isServerAuthoritative){
                const out=await this.store.economy.performOnlineAction<{result:{success:boolean;toLevel:number}}>('enhance',{
                    instanceId:item.id,
                    expectedLevel:detailEnhancementLevel(item),
                });
                result=out.result;
            }else{
                result=this.store.economy.enhance(item.id,detailEnhancementLevel(item));
            }
            if(result.success)this.messages.show(this,'强化成功',{icon:'hammer',detail:item.name,accent:'+'+result.toLevel});
            else this.messages.show(this,'强化失败',{icon:'hammer'});
        }catch(error){this.messages.show(this,error.message,{icon:'warning'});}
        finally{this.inFlight=false;}
    }
    private clearNotice(){this.messages.dismiss(this);}
    back(){
        if(this.detailOpen){this.model.back();this.clearNotice();this.renderState();this.scroll.scrollToOffset(new Vec2(0,this.listOffset),0);this.renderCells();}
        else this.onExit();
    }
    private measureKey(width:number,height:number){
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        return [width,height,box?.width,box?.height].join('/');
    }
    private layoutProbability(){
        const showRisk=this.risk.node.active;
        const measure=(label:Label,max:number)=>{
            const box=label.node.getComponent(UITransform);
            label.overflow=Label.Overflow.NONE;
            label.updateRenderData(true);
            const width=Math.min(box.width,max);
            label.overflow=Label.Overflow.SHRINK;
            box.setContentSize(max,label.fontSize*1.8);
            return width;
        };
        const chanceWidth=measure(this.chance,this.medal.active?345:690);
        const riskWidth=showRisk?measure(this.risk,305):0;
        const medalScale=showRisk?.78:.69;
        const ornamentScale=.76;
        this.medal.setScale(medalScale,medalScale,1);
        for(const ornament of this.flourishes)ornament.setScale(ornamentScale,ornamentScale,1);
        const medalWidth=this.medal.active?this.medal.getComponent(UITransform).width*medalScale:0;
        const ornamentWidth=showRisk?this.flourishes[0].getComponent(UITransform).width*ornamentScale:0;
        const textWidth=Math.max(chanceWidth,riskWidth+2*(ornamentWidth+7));
        const gap=medalWidth?14:0;
        const start=REF_CENTER-(medalWidth+gap+textWidth)/2;
        const labelX=start+medalWidth+gap+textWidth/2;
        this.positionDetailNode(this.medal,start+medalWidth/2,showRisk?1169:1144,true);
        this.positionDetailNode(this.chance.node,labelX,showRisk?1148:1144,true);
        if(showRisk){
            this.positionDetailNode(this.risk.node,labelX,1191,true);
            const offset=riskWidth/2+7+ornamentWidth/2;
            this.positionDetailNode(this.flourishes[0],labelX-offset,1190,true);
            this.positionDetailNode(this.flourishes[1],labelX+offset,1190,true);
        }
    }
    private layoutDetail(width:number,height:number,css:number){
        const nav=this.root.parent.getChildByName('BottomNavigation');
        const footer=nav?.activeInHierarchy?nav.getComponent(UITransform).height*Math.abs(nav.worldScale.y/this.root.worldScale.y):0;
        const minHit=MODAL_MIN_ACTION_HIT/css;
        const {artwork,hit}=modalCloseMetrics(width,height,css);
        const baseHeight=this.detailHeight-this.resourceExtra-this.paperExtra;
        const extraBottom=FOOTER_EXTRA_CSS+2*(PROBABILITY_GAP_CSS-PROBABILITY_BASELINE_CSS);
        const reserved=(RESOURCE_EXTRA_CSS+extraBottom)/css;
        const scale=Math.max(.01,Math.min(width/REF_WIDTH,(height-footer-hit-30/css-reserved)/baseHeight));
        const eachCss=1/(css*scale);
        const resourceExtra=RESOURCE_EXTRA_CSS*eachCss,paperExtra=extraBottom*eachCss;
        if(Math.abs(this.resourceExtra-resourceExtra)+Math.abs(this.paperExtra-paperExtra)>.001){
            this.footerOffset+=resourceExtra-this.resourceExtra;
            this.resourceExtra=resourceExtra;this.paperExtra=paperExtra;
            this.detailHeight=baseHeight+resourceExtra+paperExtra;
            this.applyDetailHeight();
        }
        const closeSize=hit/scale;
        const closeY=-this.detailHeight/2-(14/css+hit/2)/scale;
        const top=(height-REF_HEIGHT*scale)/2+(REF_TOP-(this.detailHeight-DH)/2)*scale;
        const safeTop=height-footer-(-closeY+this.detailHeight/2+closeSize/2)*scale-3/css;
        const panelTop=Math.min(Math.max(12/css,top),safeTop);
        this.detailPanel.setScale(scale,scale,1);
        this.detailPanel.setPosition(0,height/2-panelTop-this.detailHeight*scale/2);
        this.close.getComponent(UITransform).setContentSize(closeSize,closeSize);
        this.closeArt.node.parent.getComponent(UITransform).setContentSize(artwork/scale,artwork/scale);
        this.closeArt.node.getComponent(UITransform).setContentSize(artwork/scale,artwork/scale);
        this.close.setPosition(0,closeY);
        const face=fitActionFace(this.action,'regular',DW-106);
        const position=this.detailPositions.get(this.action);
        this.positionDetailNode(this.action,position.x,position.top+(face.height-REFERENCE_ACTION_FACE_HEIGHT)/2,position.footer);
        this.action.getComponent(UITransform).setContentSize(face.width,Math.max(face.height,minHit/scale));
        for(const [label,base]of this.detailSizes){
            label.fontSize=Math.ceil(Math.max(base,12.8/Math.max(.01,scale*css)));
            label.lineHeight=label.fontSize*1.2;
            label.node.getComponent(UITransform).height=label.fontSize*1.8;
        }
        sizeModalHeading(this.detailHeading,scale*css);
        this.layoutProbability();
    }
    private equalizeProbabilityGaps(css:number){
        if(!this.detailPanel.activeInHierarchy||!this.modalGrid?.enabled)return;
        const edge=(node:Node,top:boolean)=>{
            const box=node.getComponent(UITransform),label=node.getComponent(Label);
            const y=label?(top?1:-1)*label.fontSize/2:((top?1:0)-box.anchorY)*box.height;
            return box.convertToWorldSpaceAR(new Vec3(0,y,0)).y;
        };
        const costRow=this.gold.node.parent;
        const costs=['EnhancementGoldFrame','EnhancementYuanbaoFrame'].map(name=>costRow.getChildByName(name))
            .filter(node=>node?.activeInHierarchy);
        const result=[this.medal,this.chance.node,this.risk.node,...this.flourishes].filter(node=>node.activeInHierarchy);
        const face=actionFaceNode(this.action);
        if(!costs.length||!result.length||!face)return;
        const gap=PROBABILITY_GAP_CSS/css;
        const probabilityTop=Math.max(...result.map(node=>edge(node,true)));
        const probabilityBottom=Math.min(...result.map(node=>edge(node,false)));
        const costBottom=Math.min(...costs.map(node=>edge(node,false)));
        const shift=costBottom-gap-probabilityTop;
        const localShift=shift/this.detailBody.worldScale.y;
        for(const node of result)node.setPosition(node.position.x,node.position.y+localShift);
        const moveAction=(probabilityBottom+shift-gap-edge(face,true))/this.detailBody.worldScale.y;
        this.action.setPosition(this.action.position.x,this.action.position.y+moveAction);
    }
    layout(width:number,height:number){
        this.layoutKey=this.measureKey(width,height);
        this.lastWidth=width;this.lastHeight=height;
        resizeShade(this.backdrop,width,height);
        if(this.modalGrid?.enabled)this.modalGrid.layout(width,height);
        else{
            const scale=Math.max(.01,Math.min(width/GW,(height-180)/GH));
            this.gridPanel.setScale(scale,scale,1);this.gridPanel.setPosition(0,15);
        }
        let gridHeight=GRID_H;
        if(this.modalGrid?.enabled){
            const bottom=this.modalGrid.template.fillContent(this.gridBody,LIST_BODY_WIDTH,GH/2-TOP+LIST_TOP_INSET);
            gridHeight=GH/2-TOP-bottom;
        }
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const css=canvas?Math.max(.01,Math.min(canvas.width/width,canvas.height/height)):1;
        if(this.detailPanel.activeInHierarchy)this.layoutDetail(width,height,css);
        this.layoutResourceAmounts();
        this.equalizeProbabilityGaps(css);
        if(this.detailPanel.activeInHierarchy){
            const position=this.action.position,localDown=ACTION_DOWN_CSS/(css*this.detailBody.worldScale.y);
            this.action.setPosition(position.x,position.y-localDown,position.z);
        }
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
    snapshot(){const ids=this.model.items.map(i=>i.id);return {open:this.active,revision:ENHANCEMENT_REVISION,detailRevision:DETAIL_REVISION,view:this.detailOpen?'detail':'grid',
        availableIds:ids,filteredIds:ids,selectedId:this.model.selectedId,
        visibleIds:this.cells.filter(c=>c.root.active&&-c.root.position.y+CELL/2>this.scroll.getScrollOffset().y&&-c.root.position.y-CELL/2<this.scroll.getScrollOffset().y+this.gridHeight).map(c=>c.item.id),scrollOffset:this.scroll.getScrollOffset().y,
        columns:5,visibleRows:Math.ceil(this.gridHeight/ROW),preview:this.model.preview(this.profile(),this.store.economy),noticeVisible:!!this.messages.textFor(this),notice:this.messages.textFor(this),
        goldOwned:this.gold.string,yuanbaoOwned:this.yuanbao.string,configured:!!this.store.economy,previewOnly:!this.store.economy};}
    destroy(){this.hide();director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
}

