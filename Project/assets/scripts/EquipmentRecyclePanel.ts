import { Color, Graphics, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { EquipmentStore, EQUIPMENT_SLOTS } from './core/ProjectUIState';
import { PopupSkin, actionDensity, fitActionFace, hitArea, popupAction, tap, uiNode, uiText } from './PopupSkin';
import { POPUP_THEME, resourceDisplay } from './PopupTheme';
import { formatCurrencyAmount } from './core/CurrencyFormat';
import { centerResourceAmounts, resourceEntry } from './ResourceSummary';
import { TopMessageToast, ToastIcon } from './TopMessageToast';
import { EquipmentCell } from './EquipmentViews';
import { EquipmentRecycleAssets } from './EquipmentRecycleAssets';
import { defaultAutoRecycleSettings, EquipmentRecycleModel, RECYCLE_TIERS, RecycleTier, RecycleCheck } from './core/EquipmentRecycleModel';

// Both pages use the manual reference grid inside the shared bottom panel.
const BODY_WIDTH=1100,BODY_GUTTER=24;
const GRID_CENTER_X=550,GRID_TOP=641,GRID_WIDTH=1010;
const CELL=182,STEP_X=201.5,ROW=196,COLUMNS=5,GRID_INSET=6;
const EXTRA_LIST_HEIGHT=ROW;
const GRID_HEIGHT=280+EXTRA_LIST_HEIGHT,BODY_HEIGHT=1379+EXTRA_LIST_HEIGHT;
// Match the visible green tracks in the two approved atlas pieces, not their transparent canvases.
const MANUAL_STATUS_GREEN_HEIGHT=61,AUTO_SWITCH_GREEN_HEIGHT=102,SWITCH_OPAQUE_HEIGHT=119,SWITCH_EXTRA_HEIGHT_CSS=2;
const SETTINGS_SWITCH_X=-134,PROTECTION_SCALE=.92;
const SETTINGS_GAP_EXTRA=8,SETTINGS_FOOTER_EXTRA=16;
const CHECK_SIZE=64;
const INK=new Color(66,26,7),CREAM=new Color(255,250,230);

type TierCheck={node:Node;checked:string;partial:string};

export class EquipmentRecyclePanel {
    readonly root:Node;
    readonly model=new EquipmentRecycleModel();
    readonly viewport:Node;readonly content:Node;readonly scroll:ScrollView;
    private readonly manual:Node;private readonly settings:Node;private readonly footer:Node;
    private readonly recycleAction:Node;private readonly saveAction:Node;
    private readonly count:Label;private readonly empty:Label;
    private readonly manualOff:Node;private readonly settingsSwitch:Node;private readonly settingsOff:Node;
    private readonly exceptionalCheck:Sprite;
    private readonly tierChecks:TierCheck[];private readonly settingChecks:TierCheck[];
    private cells:{cell:EquipmentCell;check:Node}[]=[];
    private readonly rewards:ReturnType<typeof resourceEntry>[];
    private readonly settingsHeight:number;
    private readonly gridHeight=GRID_HEIGHT;
    private draft=defaultAutoRecycleSettings();

    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentRecycleAssets,private store:EquipmentStore,private messages:TopMessageToast,private relayout:()=>void){
        this.root=uiNode('EquipmentRecyclePage',parent);
        this.manual=uiNode('RecycleManual',this.root,-BODY_WIDTH/2);
        this.settings=uiNode('RecycleSettings',this.root,-BODY_WIDTH/2);

        this.control(this.manual,'RecycleOpenSettings','manual-status',()=>this.openSettings());
        this.manualOff=art.place('RecycleStatusOff',this.manual,'manual-status-off');
        this.offCaption('AutoStatus',this.manualOff,'未开启',0,2,40,153);
        art.place('RecycleTierHeading',this.manual,'manual-tier-heading');
        this.tierChecks=this.createTierControls(this.manual,false);

        this.viewport=uiNode('RecycleViewport',this.manual,GRID_CENTER_X,-GRID_TOP-GRID_HEIGHT/2,GRID_WIDTH,GRID_HEIGHT);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('RecycleGridContent',this.viewport,0,GRID_HEIGHT/2,GRID_WIDTH,GRID_HEIGHT);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=uiText('RecycleEmpty',this.viewport,'暂无可回收装备',0,0,42,GRID_WIDTH,INK);

        this.footer=uiNode('RecycleFooter',this.manual,0,-EXTRA_LIST_HEIGHT);
        this.count=this.liveText(this.footer,'RecycleSelectedCount',58,970,45,720);
        this.control(this.footer,'RecycleClear','clear',()=>this.clear(),100);
        art.place('RecycleRewardHeading',this.footer,'reward-heading');
        const rewardBottom=Math.max(this.regionBottom('recycle-diamond'),this.regionBottom('recycle-gold'));
        const rewardY=-rewardBottom+POPUP_THEME.resourceFrame/2;
        const diamond=resourceEntry(this.footer,'RecycleDiamond',rewardY,skin.frames.purple,skin.frames['currency-diamond']);
        diamond.label.node.name='RecycleYuanbaoValue';
        const gold=resourceEntry(this.footer,'RecycleGold',rewardY,skin.frames.purple,skin.frames['currency-gold']);
        this.rewards=[diamond,gold];
        for(const {label} of this.rewards)label.color=INK;
        this.recycleAction=this.footerAction(this.footer,'RecycleAction','回收装备',()=>this.recycle(),
            rewardBottom,BODY_HEIGHT-EXTRA_LIST_HEIGHT);

        const [,,rowWidth]=art.regions['auto-status'];
        const switchRow=art.place('AutoRecycleStatus',this.settings,'auto-status');
        const switchHit=hitArea('AutoRecycleSwitch',switchRow,-rowWidth/4,0,rowWidth/2,147);
        tap(switchHit,()=>{
            this.draft.enabled=!this.draft.enabled;
            this.renderSettings();
        });
        const [,,switchWidth,switchHeight]=art.regions['auto-switch-on'];
        const switchScale=MANUAL_STATUS_GREEN_HEIGHT/AUTO_SWITCH_GREEN_HEIGHT;
        this.settingsSwitch=art.image('AutoRecycleSwitchFace',switchRow,'auto-switch-on',SETTINGS_SWITCH_X,0,switchWidth,switchHeight);
        this.settingsSwitch.setScale(switchScale,switchScale,1);
        this.settingsOff=uiNode('AutoRecycleSwitchOff',this.settingsSwitch);
        this.offCaption('SwitchCaption',this.settingsOff,'关',47,0,59,84);
        this.exceptionalCheck=this.createExceptionalToggle(switchRow,rowWidth);
        const [,,protectionWidth,protectionHeight]=art.regions['protection'];
        const noticeWidth=rowWidth*PROTECTION_SCALE,noticeHeight=protectionHeight*noticeWidth/protectionWidth;
        const [,,headingWidth,headingHeight,,headingTop]=art.regions['manual-tier-heading'];
        const sectionGap=headingTop-this.regionBottom('manual-status')+SETTINGS_GAP_EXTRA;
        const settingsHeadingTop=this.regionBottom('auto-status')+sectionGap;
        art.image('AutoTierHeading',this.settings,'manual-tier-heading',GRID_CENTER_X,-settingsHeadingTop-headingHeight/2,headingWidth,headingHeight);
        const tierOffset=settingsHeadingTop-headingTop+SETTINGS_GAP_EXTRA;
        const settingsTiers=uiNode('AutoTiers',this.settings,0,-tierOffset);
        this.settingChecks=this.createTierControls(settingsTiers,true);
        const tiersBottom=this.regionBottom('manual-tier-3')+110+tierOffset+2*SETTINGS_GAP_EXTRA;
        const noticeTop=tiersBottom+sectionGap,noticeBottom=noticeTop+noticeHeight;
        this.protectionNotice(noticeTop,noticeWidth,noticeHeight,noticeWidth/protectionWidth);
        const footerHeight=BODY_HEIGHT-EXTRA_LIST_HEIGHT-rewardBottom+SETTINGS_FOOTER_EXTRA;
        this.settingsHeight=noticeBottom+footerHeight;
        this.saveAction=this.footerAction(this.settings,'AutoRecycleSave','保存设置',()=>this.saveSettings(),
            noticeBottom,this.settingsHeight);
        this.hide();
    }
    private regionBottom(key:string){
        const [,,,height,,top]=this.art.regions[key];
        return top+height;
    }
    private createExceptionalToggle(row:Node,rowWidth:number){
        const divider=uiNode('AutoRecycleDivider',row,2,0,3,68).addComponent(Graphics);
        divider.fillColor=new Color(214,140,18);
        divider.rect(-1.5,-34,3,68);
        divider.fill();
        const hit=hitArea('KeepExceptionalToggle',row,rowWidth/4,0,rowWidth/2,147);
        tap(hit,()=>{
            this.draft.keepExceptional=!this.draft.keepExceptional;
            this.renderSettings();
        });
        uiText('KeepExceptionalCaption',row,'保留极品装备',303,3,52,334,INK,true).enableWrapText=false;
        return this.art.image('KeepExceptionalCheck',row,'status-checked',96,0,57,58).getComponent(Sprite);
    }
    private protectionNotice(top:number,width:number,height:number,scale:number){
        const banner=uiNode('AutoProtection',this.settings,GRID_CENTER_X,-top-height/2,width,height);
        const left=this.art.frames['protection-shield'].rect.width*scale;
        const right=this.art.frames['protection-end'].rect.width*scale;
        const middle=width-left-right;
        this.art.image('ProtectionShield',banner,'protection-shield',(left-width)/2,0,left,height);
        this.art.image('ProtectionBackground',banner,'protection-fill',(left-right)/2,0,middle,height);
        this.art.image('ProtectionEnd',banner,'protection-end',(width-right)/2,0,right,height);
        const caption=uiText('AutoProtectionText',banner,
            '穿戴、锁定、已强化或有幸运的装备不会自动回收',
            (left-right)/2,0,42,middle+right-26,INK);
        caption.enableWrapText=false;
    }
    private footerAction(parent:Node,name:string,caption:string,action:()=>void,from:number,to:number){
        const [,,width,,left]=this.art.regions['recycle-button'];
        const node=hitArea(name,parent,left+width/2,-(from+to)/2,width,156);
        popupAction(node,this.skin.actions,caption,action);
        return node;
    }
    private liveText(parent:Node,name:string,x:number,y:number,size:number,width:number){
        const label=uiText(name,parent,'',x,-y,size,width,INK);
        label.horizontalAlign=Label.HorizontalAlign.LEFT;
        label.enableWrapText=false;
        label.node.getComponent(UITransform).setAnchorPoint(0,.5);
        return label;
    }
    private offCaption(name:string,parent:Node,caption:string,x:number,y:number,size:number,width:number){
        const label=uiText(name,parent,caption,x,y,size,width,CREAM);
        label.enableWrapText=false;
        label.enableOutline=true;
        label.outlineColor=new Color(76,78,61);
        label.outlineWidth=2;
    }
    private control(parent:Node,name:string,key:string,action:()=>void,minHeight=0,placement?:[number,number,number,number]){
        const [w,h,x,y]=placement??this.art.regions[key].slice(2);
        const node=hitArea(name,parent,x+w/2,-y-h/2,w,Math.max(h,minHeight));
        this.art.image('ActionFace',node,key,0,0,w,h);
        tap(node,action);
        return node;
    }
    private createTierControls(parent:Node,settings:boolean){
        return RECYCLE_TIERS.map((tier,i):TierCheck=>{
            const name=(settings?'AutoTier':'RecycleTier')+'-'+tier;
            const key='tier-colored-'+tier;
            const [,,w,h,sourceLeft,sourceTop]=this.art.regions[key];
            const col=this.art.regions['manual-tier-'+(i%3)],row=Math.floor(i/3);
            const left=col[4],top=col[5]+row*(110+(settings?SETTINGS_GAP_EXTRA:0));
            const control=this.control(parent,name,key,()=>{
                if(!settings){this.toggleTier(tier);return;}
                const tiers=this.draft.tiers;
                this.draft.tiers=tiers.includes(tier)?tiers.filter(t=>t!==tier):[...tiers,tier];
                this.renderSettings();
            },0,[w,h,left,top]);
            const paper='tier-paper-'+tier;
            if(this.art.frames[paper]){
                this.art.image('CaptionPaper',control,paper,155-w/2,h/2-52,108,70);
                const label=uiText('TierName',control,tier,155-w/2,0,44,112,INK,true);
                label.enableWrapText=false;
            }
            const checked='tier-checked-'+tier;
            const [,,cw,ch,cx,cy]=this.art.regions[checked];
            const node=this.art.image(name+'Check',parent,checked,left+cx-sourceLeft+cw/2,-top-cy+sourceTop-ch/2,cw,ch);
            return {node,checked,partial:'tier-partial-'+tier};
        });
    }
    private setCheck(check:TierCheck,state:RecycleCheck){
        const {node,checked,partial}=check;
        node.active=state!=='empty';
        if(node.active)node.getComponent(Sprite).spriteFrame=this.art.frames[state==='partial'?partial:checked];
    }
    get active(){return this.root.active;}
    get settingsOpen(){return this.active&&this.settings.active;}
    show(){
        this.model.clear();this.root.active=true;this.manual.active=true;this.settings.active=false;
        this.refresh();this.scroll.scrollToTop(0);
    }
    openSettings(){
        this.messages.dismiss(this);this.scroll.stopAutoScroll();
        this.draft=this.store.economy?.autoRecycle??defaultAutoRecycleSettings();
        this.manual.active=false;this.settings.active=true;this.renderSettings();
        this.relayout();
    }
    backToManual(){
        this.settings.active=false;this.manual.active=true;this.refresh();
        this.relayout();
    }
    private renderSettings(){
        const {enabled,tiers,keepExceptional}=this.draft;
        this.exceptionalCheck.spriteFrame=this.art.frames[keepExceptional?'status-checked':'status-empty'];
        this.settingsSwitch.getComponent(Sprite).spriteFrame=this.art.frames[enabled?'auto-switch-on':'auto-switch-off'];
        this.settingsOff.active=!enabled;
        RECYCLE_TIERS.forEach((tier,i)=>this.setCheck(this.settingChecks[i],tiers.includes(tier)?'checked':'empty'));
    }
    private inFlight=false;
    private async saveSettings(){
        if(this.inFlight)return;
        this.inFlight=true;
        try{
            if(!this.store.economy)throw new Error('回收功能暂未开放');
            let reward:{gold:number;yuanbao:number;count:number};
            if(this.store.economy.isServerAuthoritative){
                const out=await this.store.economy.performOnlineAction<{reward:{gold:number;yuanbao:number;count:number}}>('save_auto_recycle',{
                    settings:this.draft,
                });
                reward=out.reward;
            }else{
                reward=this.store.economy.saveAutoRecycle(this.draft);
            }
            this.messages.dismiss(this);this.backToManual();
            if(reward.count>0)this.messages.showRecycleReward(this,reward);
        }catch(error){this.messages.show(this,error.message,{icon:'warning'});}
        finally{this.inFlight=false;}
    }
    refresh(){
        if(this.settingsOpen){this.renderSettings();return;}
        const offset=this.scroll.getScrollOffset().y;
        this.model.setItems(this.store.ownedItems,EQUIPMENT_SLOTS.map(slot=>this.store.get(slot)?.id).filter(Boolean));
        this.content.getComponent(UITransform).height=Math.max(this.gridHeight,GRID_INSET*2+Math.ceil(this.model.items.length/COLUMNS)*ROW-(ROW-CELL));
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);
        this.manualOff.active=!this.store.economy?.autoRecycle.enabled;
        this.empty.node.active=!this.model.items.length;this.renderSelection();
    }
    private renderCells(){
        const first=Math.max(0,Math.floor(this.scroll.getScrollOffset().y/ROW)-1)*COLUMNS;
        const count=Math.min(this.model.items.length,(Math.ceil(GRID_HEIGHT/ROW)+2)*COLUMNS);
        while(this.cells.length<count){
            const cell=new EquipmentCell(this.content,this.skin,'RecycleCell',CELL,()=>{if(cell.item)this.toggleItem(cell.item.id);},true,null);
            const check=uiNode('RecycleItemSelection',cell.root);
            this.art.image('RecycleItemCheck',check,'selection-check',0,0,CHECK_SIZE,CHECK_SIZE);
            this.cells.push({cell,check});
        }
        this.cells.forEach(({cell,check},i)=>{
            const index=first+i,item=this.model.items[index];
            cell.root.active=i<count&&!!item;
            if(!cell.root.active)return;
            cell.root.name='RecycleItem-'+item.id;
            cell.root.setPosition((index%COLUMNS-2)*STEP_X,-GRID_INSET-CELL/2-Math.floor(index/COLUMNS)*ROW);
            cell.bind(item,false,false);
            check.active=this.model.has(item.id);
        });
    }
    private renderSelection(){
        this.count.string='已选 '+this.model.count+' 件';
        const quote=this.store.economy?.recycleQuote(this.model.selectedIds);
        this.rewards[0].label.string=resourceDisplay({kind:'reward',amount:quote?.yuanbao??0}).text;
        this.rewards[1].label.string=resourceDisplay({kind:'reward',amount:quote?.gold??0}).text;
        centerResourceAmounts(this.rewards,GRID_WIDTH,this.recycleAction.position.x,1,'standard');
        RECYCLE_TIERS.forEach((tier,i)=>this.setCheck(this.tierChecks[i],this.model.batchCheck(tier)));
        this.renderCells();
    }
    toggleTier(tier:RecycleTier){this.model.toggleTier(tier);this.messages.dismiss(this);this.renderSelection();}
    toggleItem(id:string){this.model.toggle(id);this.messages.dismiss(this);this.renderSelection();}
    clear(){this.model.clear();this.messages.dismiss(this);this.renderSelection();}
    async recycle(){
        if(this.inFlight)return;
        const ids=this.model.selectedIds;
        const notify=(message:string,icon:ToastIcon)=>this.messages.show(this,message,{icon,duration:2600});
        if(!ids.length){notify('没有可回收的装备','warning');return;}
        if(!this.store.economy){notify('回收功能暂未开放','warning');return;}
        this.inFlight=true;
        try{
            let reward:{gold:number;yuanbao:number};
            if(this.store.economy.isServerAuthoritative){
                const out=await this.store.economy.performOnlineAction<{reward:{gold:number;yuanbao:number}}>('recycle',{
                    instanceIds:ids,
                });
                reward=out.reward;
            }else{
                reward=this.store.economy.recycle(ids);
            }
            this.messages.showRecycleReward(this,reward);
        }catch(error){notify(error.message,'warning');}
        finally{this.inFlight=false;}
    }
    private get bodyHeight(){return this.settingsOpen?this.settingsHeight:BODY_HEIGHT;}
    preferredHeight(width:number){return this.bodyHeight*width/(BODY_WIDTH+2*BODY_GUTTER);}
    layout(width:number,height:number){
        const scale=Math.min(width/(BODY_WIDTH+2*BODY_GUTTER),height/this.bodyHeight);
        this.root.setScale(scale,scale,1);
        const pixels=actionDensity(this.settingsSwitch.parent);
        if(pixels>0){
            const base=MANUAL_STATUS_GREEN_HEIGHT/AUTO_SWITCH_GREEN_HEIGHT;
            this.settingsSwitch.setScale(base,base+SWITCH_EXTRA_HEIGHT_CSS/(SWITCH_OPAQUE_HEIGHT*pixels),1);
        }
        fitActionFace(this.recycleAction);
        fitActionFace(this.saveAction);
    }
    hide(){this.root.active=false;this.scroll.stopAutoScroll();this.messages.dismiss(this);}
    snapshot(){
        const quote=this.store.economy?.recycleQuote(this.model.selectedIds.filter(id=>this.store.economy.isRecyclable(id)));
        return {...this.model.snapshot(),open:this.active,settingsOpen:this.settingsOpen,
            auto:this.store.economy?.autoRecycle??defaultAutoRecycleSettings(),draft:this.settingsOpen?this.draft:null,
            availableIds:this.model.items.map(i=>i.id),visibleIds:this.cells.filter(c=>c.cell.root.active).map(c=>c.cell.item.id),
            scrollOffset:this.scroll.getScrollOffset().y,viewportHeight:this.gridHeight,contentHeight:this.content.getComponent(UITransform).height,
            notice:this.messages.textFor(this),configured:!!this.store.economy,expectedGold:quote?.gold??null,expectedYuanbao:quote?.yuanbao??null};
    }
    destroy(){this.hide();this.root.destroy();}
}
