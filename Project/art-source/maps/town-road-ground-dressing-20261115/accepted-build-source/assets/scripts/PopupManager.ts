import { Color, director, Director, Label, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { Slot } from './Equipment';
import { PopupPresentation } from './PopupPresentation';
import { CombatSettingsStore, EquipmentItem, EquipmentStore, ItemKind, PauseController, PopupPage, PopupState } from './ProjectUIState';
import { hitArea, loadUI, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { CharacterPreview, EquipmentCell, EquipmentGrid, ITEM_KINDS, KIND_NAMES } from './EquipmentViews';
import { CharacterPanel } from './CharacterPanelFaithful';
import { ReferencePopup } from './ReferencePopup';
import { EquipmentDetailAction, EquipmentDetailAssets, EquipmentDetailPanel } from './EquipmentDetailFaithful';
import { EquipmentReplacementPanel } from './EquipmentReplacementPanel';
import { BloodstoneUpgradePanel } from './BloodstoneUpgradePanel';
import { SkillListPanel } from './SkillListPanel';
import { MembershipUpgradePanel } from './MembershipUpgradePanel';
import { EquipmentRecycleAssets } from './EquipmentRecycleAssets';
import { EquipmentRecyclePanel } from './EquipmentRecyclePanel';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { EquipmentEnhancementPanel } from './EquipmentEnhancementPanel';
import { BackpackPanel } from './BackpackPanel';
import { BACKPACK_GRID_CELL, BACKPACK_GRID_STEP } from './BackpackIconLayout';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';

export class PopupManager {
    private townFunction:'strengthen'|'bloodstone'|'membership'|'recycle'|null=null;
    readonly state=new PopupState();readonly root:Node;readonly detailRoot:Node;
    phase:'idle'|'loading'|'ready'|'error'='idle';category:ItemKind='weapon';
    skin:PopupSkin|null=null;grid:EquipmentGrid;preview:CharacterPreview;
    private character:CharacterPanel;
    private backpack:BackpackPanel;
    private bloodstoneUpgrade:BloodstoneUpgradePanel;
    private membershipUpgrade:MembershipUpgradePanel;
    private recyclePanel:EquipmentRecyclePanel;private recycleAssets:EquipmentRecycleAssets;
    private recycleLoading:Promise<EquipmentRecyclePanel>|null=null;
    private enhancementPanel:EquipmentEnhancementPanel;private enhancementAssets:EquipmentEnhancementAssets;
    private enhancementLoading:Promise<EquipmentEnhancementPanel>|null=null;
    private main:ReferencePopup;private panelFrame:SpriteFrame;
    private presentation:PopupPresentation;
    private opener:string|null=null;
    private modalAssets:ModalTemplateAssets;private modalLoading:Promise<ModalTemplateAssets>|null=null;
    private modalText=new Map<Label,{original:Color;themed:Color}>();
    private modalStatus:ModalTemplate;private modalStatusPanel:Node;
    private get modalStyle(){return this.presentation?.origin!=='navigation';}
    private detail:EquipmentDetailPanel;private detailAssets:EquipmentDetailAssets;private shade:Node;private detailShade:Node;
    private equipmentPage:Node;private skillsPage:Node;private shopPage:Node;
    private worn:{slot?:Slot;kind?:ItemKind;cell:EquipmentCell}[]=[];
    private tabs:Node[]=[];private offsets:Partial<Record<ItemKind,number>>={};
    skills:SkillListPanel;
    private loading:Node;private failure:Node;private detailNodes:Node[]=[];
    private selectedItemId:string|null=null;private replacement:EquipmentReplacementPanel;
    private unsubscribe:(()=>void)[]=[];private loadingPromise:Promise<PopupSkin>|null=null;
    private disposed=false;private width=0;private height=0;private toastTimer:ReturnType<typeof setTimeout>|null=null;
    private toast:ReturnType<typeof uiText>;private align:()=>void;private escape:(e:KeyboardEvent)=>void;
    /** Test fault injection exercises the exact production retry/cancel path. */
    testLoadFailure=false;testLoadDelay=0;
    constructor(private game:any,readonly equipment:EquipmentStore,readonly settings:CombatSettingsStore,
        readonly pause:PauseController,private closeDebug:()=>void,
        private pageChanged?:(page:PopupPage|null,opener:string|null)=>void){
        this.root=uiNode('PopupLayer',game.hud);this.root.setSiblingIndex(0);
        this.shade=shade('PopupShade',this.root,720,1280,90);tap(this.shade,()=>this.back());
        this.loading=uiText('PopupLoading',this.root,'正在载入…',0,0,28,500,new Color(255,244,215)).node;
        this.failure=uiNode('PopupLoadFailure',this.root);
        uiText('Error',this.failure,'界面资源加载失败',0,45,28,560,new Color(255,244,215));
        const retry=hitArea('PopupRetry',this.failure,0,-25,260,64);uiText('RetryLabel',retry,'点击重试',0,0,26,250,new Color(255,244,215));tap(retry,()=>{if(this.state.page)void this.present(this.state.page,this.presentation,this.townFunction,this.opener);});
        this.detailRoot=uiNode('PopupDetailLayer',game.hud);this.detailShade=shade('DetailShade',this.detailRoot,720,1280,120);tap(this.detailShade,()=>this.back());
        this.root.active=false;this.detailRoot.active=false;
        this.align=()=>{
            const t=game.hud.getComponent(UITransform);
            if(t.width!==this.width||t.height!==this.height){this.width=t.width;this.height=t.height;this.layout();}
            if(this.state.page==='character'&&this.phase==='ready')this.character?.refresh();
            this.skin?.alignEquipmentFrames();
            this.updateModalVisibility();
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);this.align();
        this.escape=e=>{if(this.state.page&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.back();}};
        document.addEventListener('keydown',this.escape,true);
    }
    private async ensureSkin(){
        if(this.skin)return this.skin;
        if(!this.loadingPromise)this.loadingPromise=(async()=>{
            if(this.testLoadDelay)await new Promise(r=>setTimeout(r,this.testLoadDelay));
            if(this.testLoadFailure)throw new Error('Test UI load failure');
            const skin=await PopupSkin.load([...this.equipment.items,...this.equipment.recoveryStones]);
            try{
                this.panelFrame=await loadUI('art/popup-parchment-panel/spriteFrame',SpriteFrame);
                const detailAssets=await EquipmentDetailAssets.load();
                if(this.disposed){detailAssets.destroy();throw new Error('UI disposed');}
                this.detailAssets=detailAssets;this.skin=skin;return skin;
            }catch(error){skin.destroy();throw error;}
        })().finally(()=>{this.loadingPromise=null;});
        return this.loadingPromise;
    }
    openTownFunction(id:'strengthen'|'bloodstone'|'membership'|'recycle',presentation:PopupPresentation={}){
        return this.present(id==='membership'?'shop':'equipment',{...presentation,origin:presentation.origin||'npc'},id,null);
    }
    open(page:PopupPage,presentation:PopupPresentation={},opener:string|null=null){
        return this.present(page,presentation,null,opener);
    }
    private async present(page:PopupPage,presentation:PopupPresentation,townFunction:typeof this.townFunction,opener:string|null){
        if(this.disposed||this.game.townModalOpen||!['character','equipment','skills','backpack','shop'].includes(page))return;
        this.townFunction=townFunction;
        this.presentation={...presentation,origin:opener==='navigation'?'navigation':presentation.origin||'scene'};
        this.opener=opener;
        if(this.state.page==='equipment'&&this.grid)this.offsets[this.category]=this.grid.getOffset();
        const revision=this.state.open(page);this.pause.set('popup',true);this.closeDebug();this.root.active=true;this.detailRoot.active=false;
        this.bloodstoneUpgrade?.hide();
        this.membershipUpgrade?.hide();
        this.recyclePanel?.hide();
        this.enhancementPanel?.hide();
        this.backpack?.hide();
        this.replacement?.hide();
        (window as any).__project?.setPopupVisible(true);
        this.phase=this.skin&&(!this.modalStyle||this.modalAssets)?'ready':'loading';this.renderLoading();
        this.pageChanged?.(page,opener);
        try{
            if(!this.modalAssets){
                if(!this.modalLoading)this.modalLoading=ModalTemplateAssets.load().then(assets=>{
                    if(this.disposed){assets.destroy();throw new Error('UI disposed');}this.modalAssets=assets;return assets;
                }).finally(()=>this.modalLoading=null);
                await this.modalLoading;
            }
            if(this.disposed||!this.state.current(revision))return;
            if(this.modalStyle&&!this.modalStatus){
                this.modalStatusPanel=uiNode('ModalStatusPanel',this.root,0,0,720,600);
                this.modalStatus=new ModalTemplate(this.modalStatusPanel,this.modalAssets,'正在载入',()=>this.back());
                this.modalStatus.resize(720,600);
            }
            this.renderLoading();
            await this.ensureSkin();if(this.disposed||!this.state.current(revision))return;
            if(!this.main)this.build();
            this.applyModalTemplates();
            this.phase='ready';this.renderLoading();
            if(!this.unsubscribe.length)this.unsubscribe=[this.equipment.subscribe(()=>this.refresh())];
            this.showPage();this.layout();this.refresh();
            // Reuse the existing feature panels and economy rules; opening an NPC never purchases anything.
            if(townFunction==='strengthen')await this.showEquipmentEnhancement();
            else if(townFunction==='recycle')await this.showEquipmentRecycle();
            else if(townFunction==='membership')this.showMembershipUpgrade();
            else if(townFunction==='bloodstone'){
                const item=this.equipment.get('bloodstone');
                if(item)this.showBloodstoneUpgrade();
                else this.notify('当前没有佩戴魔血石');
            }
        }catch(error){
            if(this.disposed||!this.state.current(revision))return;
            this.phase='error';this.renderLoading();
        }
    }
    private renderLoading(){
        this.loading.active=this.phase==='loading';this.failure.active=this.phase==='error';
        if(this.main)this.main.root.active=this.phase==='ready'&&this.state.page!=='character';
        if(this.character)this.character.root.active=this.phase==='ready'&&this.state.page==='character';
        const modalStatus=!!(this.modalStyle&&this.modalStatus&&this.phase!=='ready');
        if(this.modalStatusPanel)this.modalStatusPanel.active=modalStatus;
        const parent=modalStatus?this.modalStatus.content:this.root;
        for(const n of [this.loading,this.failure]){n.setParent(parent);n.setPosition(0,modalStatus?-150:0);}
        for(const n of [this.loading,this.failure])for(const label of n.getComponentsInChildren(Label))label.color=modalStatus?new Color(91,49,19):new Color(255,244,215);
        if(modalStatus){
            this.modalStatus.heading.string=this.phase==='error'?'加载失败':'正在载入';
            this.modalStatus.layout(this.width||720,this.height||1280);this.modalStatusPanel.setSiblingIndex(this.root.children.length-1);
        }
    }
    private applyModalTemplates(){
        if(!this.main)return;const assets=this.modalStyle?this.modalAssets:null;
        const title=({character:'人物',equipment:'装备',skills:'技能',backpack:'背包',shop:'商店'} as const)[this.state.page]||'';
        this.main.setModalTemplate(assets,title,()=>this.back());
        this.detail.setModalTemplate(this.modalAssets,()=>this.back());this.replacement.setModalTemplate(assets);
        this.bloodstoneUpgrade.setModalTemplate(this.modalAssets);this.membershipUpgrade.setModalTemplate(this.modalAssets);
        this.enhancementPanel?.setModalTemplate(assets);this.recyclePanel?.setModalTemplate(assets);this.backpack.setModalTemplate(assets);
        const hide=new Set(['ShopTitle','CharacterTitle','SkillsTitle','BackpackTitle']);
        const light=new Set(['ShopUnavailable','BackpackSubtitle','BackpackCount','BackpackEmptyTitle','BackpackEmptyHint','SkillsPreviewLabel','SkillsHeading']);
        for(const label of this.main.root.getComponentsInChildren(Label)){
            if(hide.has(label.node.name))label.node.active=!assets;
            if(!light.has(label.node.name))continue;
            if(assets){const prior=this.modalText.get(label);if(prior&&label.color.equals(prior.themed))continue;
                const original=label.color.clone(),themed=new Color(91,49,19,original.a);this.modalText.set(label,{original,themed});label.color=themed;}
        }
        if(!assets){for(const [label,c]of this.modalText)if(label.isValid)label.color=c.original;this.modalText.clear();}
    }
    private updateModalVisibility(){
        if(this.phase==='ready'&&this.bloodstoneUpgrade?.active&&this.main){this.main.root.active=false;this.detailRoot.active=false;return;}
        if(this.phase==='ready'&&this.state.page==='character'&&this.main){this.main.root.active=false;return;}
        if(this.phase==='ready'&&this.membershipUpgrade?.active&&this.main){this.main.root.active=false;this.detailRoot.active=false;return;}
        if(!this.modalStyle&&this.phase==='ready'&&this.state.page&&this.main)this.main.root.active=true;
        if(!this.modalStyle||this.phase!=='ready'||!this.state.page||!this.main)return;
        this.main.root.active=!this.state.detail&&!this.membershipUpgrade?.active&&!this.recyclePanel?.active&&!this.enhancementPanel?.active&&!this.replacement?.active&&!this.bloodstoneUpgrade?.active;
        this.detailRoot.active=!!this.state.detail&&!this.bloodstoneUpgrade?.active&&!this.replacement?.active;
    }
    private build(){
        const skin=this.skin!;this.main=new ReferencePopup(this.root,this.panelFrame);
        this.detail=new EquipmentDetailPanel(this.detailRoot,skin,this.detailAssets);
        this.replacement=new EquipmentReplacementPanel(this.game.hud,skin,this.detailAssets,this.equipment,
            (slot,item)=>this.replaceEquipment(slot,item),()=>this.replacement.hide());
        this.bloodstoneUpgrade=new BloodstoneUpgradePanel(this.game.hud,skin,()=>this.back(),this.game.economy,this.detailAssets);
        this.membershipUpgrade=new MembershipUpgradePanel(this.game.hud,skin,()=>this.back(),()=>this.game.topHud?.values.yuanbao||0,this.game.economy,this.detailAssets);
        this.equipmentPage=uiNode('EquipmentPage',this.main.content);
        this.skillsPage=uiNode('SkillsPage',this.main.content);
        this.shopPage=uiNode('ShopPage',this.main.content);
        this.character=new CharacterPanel(this.root,skin,this.game,this.modalAssets,()=>this.back());
        this.backpack=new BackpackPanel(this.main.content,this.game.hud,skin,this.game.inventory,this.equipment,()=>this.back());
        this.preview=new CharacterPreview(this.equipmentPage,this.game);
        this.preview.root.setPosition(-14,-240);
        // Two 2x2 groups leave the full-size live character clear in the middle.
        const slots:Slot[][]=[
            ['weapon','outfit','braceletLeft','braceletRight'],
            ['necklace','bloodstone','ringLeft','ringRight']];
        const slotColumns=[-400,-268,268,400];
        slots.forEach((row,r)=>row.forEach((slot,c)=>{
            const cell=new EquipmentCell(this.equipmentPage,skin,'Worn-'+slot,BACKPACK_GRID_CELL,()=>{
                const item=this.equipment.get(slot);if(item)this.showDetail(item,slot);else this.setCategory(slot.replace(/Left|Right/,'') as ItemKind);
            },true);
            cell.root.setPosition(slotColumns[c],-78-r*132);this.worn.push({slot,cell});
        }));
        const tabStep=656/ITEM_KINDS.length;
        ITEM_KINDS.forEach((kind,i)=>{
            const tab=skin.image('Category-'+kind,this.equipmentPage,'tab',-328+(i+.5)*tabStep,-330,tabStep-6,56,true);
            skin.icon('CategoryIcon',tab,kind,0,0,38);tap(tab,()=>this.setCategory(kind));this.tabs.push(tab);
        });
        this.grid=new EquipmentGrid(this.equipmentPage,skin,this.equipment,item=>this.showDetail(item));
        this.toast=uiText('EquipmentNotice',this.equipmentPage,'',0,-286,21,350,new Color(115,62,25));this.toast.node.active=false;
        this.buildSkills();uiText('ShopTitle',this.shopPage,'商店',0,-62,32,550);
        skin.button('MembershipEntry',this.shopPage,'会员升级',0,-190,360,()=>this.showMembershipUpgrade(),86);
        uiText('ShopUnavailable',this.shopPage,'其他商品尚未开放',0,-300,25,570);
        this.setCategory(this.category,false);
    }
    private buildSkills(){
        this.skills=new SkillListPanel(this.skillsPage,this.skin!,this.game.economy,()=>this.layout());
    }
    private showPage(){
        if(!this.main)return;
        this.equipmentPage.active=this.state.page==='equipment';this.skillsPage.active=this.state.page==='skills';this.shopPage.active=this.state.page==='shop';
        this.character.root.active=this.state.page==='character';
        this.backpack.root.active=this.state.page==='backpack';if(this.state.page==='backpack')this.backpack.show();
        this.character.stop();if(this.state.page==='character')this.character.show();
        this.grid.stop();this.skills.stop();if(this.state.page==='skills')this.skills.show();
        if(this.state.page==='equipment')this.setCategory(this.category,false);
    }
    private get bottomInset(){
        const inset=this.presentation?.bottomInset;
        return typeof inset==='function'?inset():inset||0;
    }
    private layout(){
        const w=this.width||720,h=this.height||1280;resizeShade(this.shade,w,h,90);resizeShade(this.detailShade,w,h,120);
        if(this.modalStatusPanel?.active)this.modalStatus.layout(w,h);
        if(!this.main)return;
        const height=this.main.layout(w,h,this.state.page==='equipment',this.presentation,this.state.page==='skills'?this.skills.preferredHeight:undefined);
        this.skin!.equipmentFrameWorldSize=BACKPACK_GRID_CELL*(this.main.usableWidth/720)*Math.abs(this.main.root.worldScale.x);
        this.character.layout(w,h,this.bottomInset);
        // The artwork scales the content independently; use its actual local width.
        const equipmentWidth=this.main.usableWidth/this.main.content.scale.x-32;
        const frame=this.skin!.equipmentFrameWorldSize/Math.abs(this.equipmentPage.worldScale.x),step=frame*BACKPACK_GRID_STEP/BACKPACK_GRID_CELL;
        const edge=equipmentWidth/2-frame/2,columns=[-edge,-edge+step,edge-step,edge];
        this.worn.forEach(({cell},i)=>cell.root.setPosition(columns[i%4],-16-frame/2-Math.floor(i/4)*step));
        // Fit long weapons/wings when needed while keeping ordinary appearances full size.
        this.preview.fitToWidth(columns[2]-columns[1]-frame-16);
        const tabY=-16-frame-step-52;
        const inventoryScale=(this.main.usableWidth/720)/this.main.content.scale.x;
        const categoryWidth=this.grid.root.getComponent(UITransform).width*inventoryScale;
        const tabGap=(BACKPACK_GRID_STEP-BACKPACK_GRID_CELL)*inventoryScale;
        const tabWidth=(categoryWidth-tabGap*(this.tabs.length-1))/this.tabs.length;
        this.tabs.forEach((tab,i)=>{
            tab.setPosition(-categoryWidth/2+tabWidth/2+i*(tabWidth+tabGap),tabY);
            tab.getComponent(UITransform).setContentSize(tabWidth,56);
        });
        // Match the shared backpack cell size and step even though
        // the compact equipment page uses a different parent content scale.
        this.grid.root.setScale(inventoryScale,inventoryScale,1);
        const listTop=tabY-48,viewportHeight=Math.max(BACKPACK_GRID_CELL,height+listTop-16);
        this.grid.layout(listTop-viewportHeight/2,viewportHeight/inventoryScale);
        this.skills.layout(height);
        this.backpack.layout(height,w,h);
        this.detail.layout(w,h-this.bottomInset,this.bottomInset/2);
        this.replacement.layout(w,h);
        this.bloodstoneUpgrade.layout(w,h,this.bottomInset);
        this.membershipUpgrade.layout(w,h,this.bottomInset);
        this.recyclePanel?.layout(w,h);
        this.enhancementPanel?.layout(w,h);
        this.skin!.alignEquipmentFrames();
        if(this.state.detail)this.renderDetail();
    }
    setCategory(kind:ItemKind,remember=true){
        if(!ITEM_KINDS.includes(kind)||!this.grid)return;
        if(remember)this.offsets[this.category]=this.grid.getOffset();this.category=kind;
        const selected=this.selectedItemId&&this.equipment.findItem(this.selectedItemId);
        if(selected&&selected.kind!==kind){this.selectedItemId=null;this.grid.setSelected(null);}
        this.tabs.forEach((n,i)=>n.getComponent(Sprite).spriteFrame=this.skin!.frames[ITEM_KINDS[i]===kind?'tabSelected':'tab']);
        this.grid.setItems(this.equipment.ownedItems.filter(i=>i.kind===kind).sort((a,b)=>a.rank-b.rank),this.offsets[kind]||0);
    }
    refresh(){
        if(!this.main||!this.state.page)return;
        if(this.game.economy&&this.state.detail?.itemId.startsWith('recovery-stone-')){
            const stone=this.equipment.get('bloodstone');this.state.detail.itemId=stone.id;this.selectedItemId=stone.id;
        }
        this.worn.forEach(({slot,cell})=>cell.bind(slot?this.equipment.get(slot)||null:null,false,false,slot?slot.replace(/Left|Right/,'') as ItemKind:undefined,!slot));
        this.preview.refresh();this.grid.setItems(this.equipment.ownedItems.filter(i=>i.kind===this.category).sort((a,b)=>a.rank-b.rank),this.grid.getOffset());if(this.state.detail)this.renderDetail();
        if(this.state.page==='skills')this.skills.refresh();
        this.character.refresh();if(this.replacement.active)this.replacement.refresh();
        if(this.bloodstoneUpgrade.active){const item=this.equipment.get('bloodstone');if(item)this.bloodstoneUpgrade.refresh(item,this.game.battle.attributeProfile);else this.bloodstoneUpgrade.hide();}
        if(this.membershipUpgrade.active)this.membershipUpgrade.refresh();
        if(this.recyclePanel?.active)this.recyclePanel.refresh();
        if(this.enhancementPanel?.active)this.enhancementPanel.refresh();
        this.applyModalTemplates();
    }
    showDetail(item:EquipmentItem,slot?:Slot){
        if(this.phase!=='ready'||this.state.page!=='equipment')return;
        this.detail.stop();
        this.bloodstoneUpgrade.hide();
        this.offsets[this.category]=this.grid.getOffset();this.grid.stop();this.state.showDetail(item.id,slot);
        this.selectedItemId=item.id;this.replacement.hide();
        this.grid.setSelected(item.id);this.worn.forEach(v=>v.cell.setSelected(!!slot&&v.slot===slot));
        this.detailRoot.active=true;this.detailRoot.setSiblingIndex(this.game.hud.children.length-1);this.renderDetail();
    }
    private renderDetail(){
        if(!this.detail||!this.state.detail)return;
        const item=this.equipment.findItem(this.state.detail!.itemId);if(!item){this.back();return;}
        this.detail.bind(item,this.game.battle.attributeProfile);this.renderDetailActions(item);this.detailNodes=[this.detail.design];
    }
    /** CommonEquipTips keeps equipment actions on its detail footer. */
    private renderDetailActions(item:EquipmentItem){
        const actions:EquipmentDetailAction[]=[];
        const accessory=item.kind==='bracelet'||item.kind==='ring';
        if(item.kind==='bloodstone'){
            actions.push({id:'EquipmentBloodstoneUpgrade',label:'魔血石升级',run:()=>this.showBloodstoneUpgrade()});
        }else if(accessory&&!this.state.detail?.slot){
            for(const side of ['Left','Right']){
                const slot=(item.kind+side) as Slot,equipped=this.equipment.get(slot)?.id===item.id;
                actions.push({id:'EquipAction-'+slot,label:(equipped?'卸下':'穿戴')+(side==='Left'?'左手':'右手'),variant:equipped?'red':'blue',
                    run:()=>this.applyDetailEquipment(item.id,slot,equipped)});
            }
        }else{
            const slot=this.state.detail?.slot||item.kind as Slot,equipped=this.equipment.get(slot)?.id===item.id;
            if(equipped){
                if(accessory||item.kind==='necklace')actions.push({id:'EquipAction-'+slot,label:'卸下',variant:'red',run:()=>this.applyDetailEquipment(item.id,slot,true)});
                actions.push({id:'DetailReplaceAction',label:'替换',run:()=>{if(this.state.detail?.itemId===item.id)this.replacement.show(slot,this.game.battle.attributeProfile);}});
            }else actions.push({id:'EquipAction-'+slot,label:'穿戴',run:()=>this.applyDetailEquipment(item.id,slot,false)});
        }
        this.detail.setActions(actions);
    }
    private applyDetailEquipment(id:string,slot:Slot,remove:boolean){
        if(this.state.page!=='equipment'||this.state.detail?.itemId!==id)return;
        try{
            this.equipment.equip(slot,remove?null:id);
            if(remove)this.back();else{this.state.showDetail(id,slot);this.renderDetail();}
        }catch(error){this.detail.showNotice(String(error));}
    }
    private replaceEquipment(slot:Slot,item:EquipmentItem){
        if(!this.replacement.active||this.state.page!=='equipment'||!this.state.detail)return;
        try{
            this.equipment.equip(slot,item.id);this.replacement.hide();this.state.showDetail(item.id,slot);this.selectedItemId=item.id;
            this.grid.setSelected(item.id);this.renderDetail();
        }catch(error){this.detail.showNotice(String(error));this.replacement.hide();}
    }
    notify(message:string){
        if(!this.toast)return;this.toast.string=message;this.toast.node.active=true;
        if(this.toastTimer)clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>{if(!this.disposed)this.toast.node.active=false;},1800);
    }
    showBloodstoneUpgrade(){
        if(this.phase!=='ready'||this.state.page!=='equipment')return;
        const item=this.equipment.get('bloodstone');
        if(!item||(this.townFunction!=='bloodstone'&&(this.state.detail?.itemId||this.selectedItemId)!==item.id))return;
        this.bloodstoneUpgrade.show(item,this.game.battle.attributeProfile);
        this.bloodstoneUpgrade.layout(this.width||720,this.height||1280,this.bottomInset);
        this.updateModalVisibility();
    }
    showMembershipUpgrade(){
        if(this.phase!=='ready'||this.state.page!=='shop')return;
        this.membershipUpgrade.show();this.membershipUpgrade.layout(this.width||720,this.height||1280,this.bottomInset);
        this.main.root.active=false;
    }
    async showEquipmentRecycle(){
        if(this.phase!=='ready'||this.state.page!=='equipment'||this.state.detail||this.enhancementPanel?.active)return;
        const revision=this.state.revision;
        try{
            if(!this.recyclePanel){
                this.notify('正在载入回收界面…');
                if(!this.recycleLoading)this.recycleLoading=(async()=>{
                    const assets=await EquipmentRecycleAssets.load();
                    if(this.disposed){assets.destroy();throw new Error('UI disposed');}
                    this.recycleAssets=assets;
                    this.recyclePanel=new EquipmentRecyclePanel(this.game.hud,this.skin!,assets,this.equipment,()=>this.back());
                    return this.recyclePanel;
                })().finally(()=>{this.recycleLoading=null;});
                await this.recycleLoading;
            }
            if(this.disposed||!this.state.current(revision)||this.state.page!=='equipment'||this.state.detail||this.enhancementPanel?.active)return;
            this.toast.node.active=false;this.grid.stop();this.main.root.active=false;
            this.recyclePanel.setModalTemplate(this.modalStyle?this.modalAssets:null);
            this.recyclePanel.show();this.recyclePanel.layout(this.width||720,this.height||1280);
        }catch(error){if(!this.disposed&&this.state.current(revision))this.notify('回收界面加载失败，请重试');}
    }
    async showEquipmentEnhancement(){
        if(this.phase!=='ready'||this.state.page!=='equipment'||this.state.detail||this.recyclePanel?.active)return;
        const revision=this.state.revision;
        try{
            if(!this.enhancementPanel){
                this.notify('正在载入强化界面…');
                if(!this.enhancementLoading)this.enhancementLoading=(async()=>{
                    const assets=await EquipmentEnhancementAssets.load();
                    if(this.disposed){assets.destroy();throw new Error('UI disposed');}
                    this.enhancementAssets=assets;
                    this.enhancementPanel=new EquipmentEnhancementPanel(this.game.hud,this.skin!,assets,this.equipment,
                        ()=>this.game.battle.attributeProfile,()=>this.game.topHud?.values||{gold:0,yuanbao:0},()=>this.closeEquipmentEnhancement());
                    return this.enhancementPanel;
                })().finally(()=>{this.enhancementLoading=null;});
                await this.enhancementLoading;
            }
            if(this.disposed||!this.state.current(revision)||this.state.page!=='equipment'||this.state.detail||this.recyclePanel?.active)return;
            this.toast.node.active=false;this.grid.stop();this.main.root.active=false;
            this.enhancementPanel.setModalTemplate(this.modalStyle?this.modalAssets:null);
            this.enhancementPanel.show();this.enhancementPanel.layout(this.width||720,this.height||1280);
        }catch(error){if(!this.disposed&&this.state.current(revision))this.notify('强化界面加载失败，请重试');}
    }
    private closeEquipmentEnhancement(){this.close();}
    back(){
        if(this.replacement?.active){this.replacement.hide();return;}
        if(this.enhancementPanel?.active){this.enhancementPanel.back();return;}
        if(this.backpack?.detailOpen){this.backpack.closeDetail();return;}
        if(this.recyclePanel?.active){if(this.townFunction==='recycle'){this.close();return;}this.recyclePanel.hide();this.main.root.active=true;return;}
        if(this.membershipUpgrade?.active){this.membershipUpgrade.hide();this.main.root.active=true;return;}
        if(this.bloodstoneUpgrade?.active){
            if(this.townFunction==='bloodstone'){this.close();return;}
            this.bloodstoneUpgrade.hide();this.detailRoot.active=!!this.state.detail;this.updateModalVisibility();return;
        }
        if(this.state.detail){this.detail.stop();this.state.back();this.detailRoot.active=false;this.worn.forEach(v=>v.cell.setSelected(false));return;}
        this.close();
    }
    close(){
        this.townFunction=null;
        this.enhancementPanel?.hide();
        this.backpack?.hide();
        this.recyclePanel?.hide();
        this.bloodstoneUpgrade?.hide();
        this.membershipUpgrade?.hide();
        if(this.grid&&this.state.page==='equipment')this.offsets[this.category]=this.grid.getOffset();
        this.grid?.stop();this.skills?.stop();this.state.close();this.root.active=false;this.detailRoot.active=false;
        this.detail?.stop();this.replacement?.hide();this.selectedItemId=null;
        this.character?.stop();
        this.grid?.setSelected(null);this.worn.forEach(v=>v.cell.setSelected(false));
        for(const fn of this.unsubscribe)fn();this.unsubscribe=[];
        this.pageChanged?.(null,this.opener);this.opener=null;this.pause.set('popup',false);
        (window as any).__project?.setPopupVisible(false);
        (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus();
    }
    snapshot(){return {page:this.state.page,detail:this.state.detail,depth:this.state.depth+(this.replacement?.active?1:0)+(this.backpack?.detailOpen?1:0)+(this.bloodstoneUpgrade?.active&&this.townFunction!=='bloodstone'?1:0)+(this.membershipUpgrade?.active?1:0)+(this.recyclePanel?.active?1:0)+(this.enhancementPanel?.active?(this.enhancementPanel.detailOpen?2:1):0),replacement:this.replacement?.snapshot()||null,enhancement:this.enhancementPanel?.snapshot()||null,backpack:this.state.page==='backpack'?this.backpack?.snapshot():null,recycle:this.recyclePanel?.snapshot()||null,bloodstoneUpgrade:this.bloodstoneUpgrade?.snapshot()||null,membershipUpgrade:this.membershipUpgrade?.snapshot()||null,phase:this.phase,category:this.category,character:this.state.page==='character'?this.character?.snapshot():null,
        skills:this.state.page==='skills'?this.skills?.snapshot():null,detailView:this.state.detail?this.detail?.snapshot():null,selectedItemId:this.selectedItemId,
        visibleIds:this.grid?.cells.filter(c=>c.root.active).map(c=>c.item?.id)||[],scroll:this.grid?.getOffset()||0,
        worn:this.worn.map(v=>({slot:v.slot||'reserved',item:v.cell.item?.id||null})),poolSize:this.grid?.cells.length||0};}
    destroy(){
        this.close();this.disposed=true;if(this.toastTimer)clearTimeout(this.toastTimer);
        director.off(Director.EVENT_BEFORE_DRAW,this.align);document.removeEventListener('keydown',this.escape,true);
        this.recyclePanel?.destroy();this.recycleAssets?.destroy();
        this.enhancementPanel?.destroy();this.enhancementAssets?.destroy();this.modalAssets?.destroy();
        this.backpack?.destroy();
        this.replacement?.destroy();
        this.membershipUpgrade?.destroy();this.bloodstoneUpgrade?.destroy();this.skills?.destroy();this.character?.destroy();this.root.destroy();this.detailRoot.destroy();this.skin?.destroy();this.detailAssets?.destroy();
    }
}
