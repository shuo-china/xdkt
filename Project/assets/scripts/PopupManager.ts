import { EquipmentIcons } from './EquipmentIcons';
import { AssetScope } from './AssetScope';
import { BestiaryArt, MonsterBestiaryPanel } from './MonsterBestiaryPanel';
import { Color, director, Director, Graphics, Label, Mask, Node, UITransform } from 'cc';
import { Slot } from './core/Equipment';
import { PopupPresentation } from './PopupPresentation';
import { CombatSettingsStore, EQUIPMENT_SLOTS, EquipmentItem, EquipmentStore, ItemKind, PauseController, PopupPage, PopupState } from './core/ProjectUIState';
import { EQUIPMENT_CATEGORY_TAB_HEIGHT, PopupSkin, resizeShade, shade, tap, uiButtonText, uiNode, uiText } from './PopupSkin';
import { CharacterPreview, EquipmentCell, EquipmentGrid, ITEM_KINDS } from './EquipmentViews';
import { CharacterPanel } from './CharacterPanelFaithful';
import { RoleRenamePanel } from './RoleRenamePanel';
import { ReferencePopup } from './ReferencePopup';
import { EquipmentDetailAction, EquipmentDetailAssets, EquipmentDetailPanel } from './EquipmentDetailFaithful';
import { BloodstoneUpgradePanel } from './BloodstoneUpgradePanel';
import { SkillListPanel } from './SkillListPanel';
import { MembershipUpgradePanel } from './MembershipUpgradePanel';
import { EquipmentRecycleAssets } from './EquipmentRecycleAssets';
import { EquipmentRecyclePanel } from './EquipmentRecyclePanel';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { EquipmentEnhancementPanel } from './EquipmentEnhancementPanel';
import { WeaponLuckPanel } from './WeaponLuckPanel';
import { BackpackPanel } from './BackpackPanel';
import { WarehousePanel } from './WarehousePanel';
import { WarehousePreviewPanel } from './WarehousePreviewPanel';
import { BACKPACK_GRID_CELL, BACKPACK_GRID_STEP, BACKPACK_GRID_WIDTH } from './BackpackIconLayout';
import { ModalTemplateAssets, watchModalCanvas } from './ModalTemplate';
import { EquipmentShop, ShopCategory } from './EquipmentShop';

const EQUIPMENT_CATEGORIES=['all',...ITEM_KINDS] as const;
import { TopMessageToast, ToastIcon } from './TopMessageToast';

type EquipmentCategory=(typeof EQUIPMENT_CATEGORIES)[number];
const NAVIGATION_SHADE_ALPHA=90;

export class PopupManager {
    private townFunction:'strengthen'|'bloodstone'|'membership'|'weapon-luck'|null=null;
    private luckPanel:WeaponLuckPanel;
    private luckListOffset=0;
    readonly state=new PopupState();readonly root:Node;readonly detailRoot:Node;
    phase:'idle'|'ready'='idle';category:EquipmentCategory='all';
    skin:PopupSkin|null=null;grid:EquipmentGrid;preview:CharacterPreview;
    private character:CharacterPanel;
    private renamePanel:RoleRenamePanel;
    private backpack:BackpackPanel;
    private warehousePanel:WarehousePanel;
    private warehousePreview:WarehousePreviewPanel;
    private bloodstoneUpgrade:BloodstoneUpgradePanel;
    private membershipUpgrade:MembershipUpgradePanel;
    private recyclePanel:EquipmentRecyclePanel;private recycleAssets:EquipmentRecycleAssets;
    private bestiary:MonsterBestiaryPanel;private bestiaryArt:BestiaryArt;
    private bestiaryOwner:AssetScope|null=null;
    private enhancementPanel:EquipmentEnhancementPanel;private enhancementAssets:EquipmentEnhancementAssets;
    private main:ReferencePopup;
    private presentation:PopupPresentation;
    private opener:string|null=null;
    private modalAssets:ModalTemplateAssets;
    private get modalStyle(){return this.presentation?.origin!=='navigation';}
    private detail:EquipmentDetailPanel;private detailAssets:EquipmentDetailAssets;private shade:Node;private detailShade:Node;
    private equipmentPage:Node;private skillsPage:Node;private shopPage:Node;
    private shopStall:Node;private shopCaption:Node;
    private equipmentShowcase:Node;private equipmentShowcaseArt:Node;private equipmentWornSurround:Node;
    private equipmentShop:EquipmentShop;private shopCategory:ShopCategory|null=null;
    private worn:{slot?:Slot;kind?:ItemKind;cell:EquipmentCell}[]=[];
    private tabs:Node[]=[];private offsets:Partial<Record<EquipmentCategory,number>>={};
    skills:SkillListPanel;
    private detailNodes:Node[]=[];
    private selectedItemId:string|null=null;
    private unsubscribe:(()=>void)[]=[];
    private disposed=false;private width=0;private height=0;
    private align:()=>void;private escape:(e:KeyboardEvent)=>void;
    constructor(private game:any,readonly equipment:EquipmentStore,readonly settings:CombatSettingsStore,
        readonly pause:PauseController,private messages:TopMessageToast,private closeDebug:()=>void,
        private pageChanged?:(page:PopupPage|null,opener:string|null)=>void){
        this.root=uiNode('PopupLayer',game.hud);
        if(game.minimap){
            // Keep expanded field maps in the HUD behind the popup; the nav close button stays above it.
            const nav=game.bottomNavigation.root;
            game.topHud.root.setSiblingIndex(nav.getSiblingIndex());
            this.root.setSiblingIndex(nav.getSiblingIndex());
        }else this.root.setSiblingIndex(0);
        this.shade=shade('PopupShade',this.root,720,1280);tap(this.shade,()=>this.back());
        this.detailRoot=uiNode('PopupDetailLayer',game.hud);this.detailShade=shade('DetailShade',this.detailRoot,720,1280);tap(this.detailShade,()=>this.back());
        this.root.active=false;this.detailRoot.active=false;
        this.align=()=>{
            if(this.disposed||!game.hud?.isValid)return;
            const t=game.hud.getComponent(UITransform);
            if(!t)return;
            if(t.width!==this.width||t.height!==this.height){this.width=t.width;this.height=t.height;this.layout();}
            if(this.state.page==='character'&&this.phase==='ready'){
                this.character?.refresh();
                if(this.renamePanel?.active)this.renamePanel.updateBalance(this.equipment.economy?.wallet.yuanbao??0);
            }
            if(this.state.page)this.skin?.alignEquipmentFrames();
            this.updateModalVisibility();
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);this.align();
        this.escape=e=>{if(this.state.page&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.back();}};
        document.addEventListener('keydown',this.escape,true);
    }
    async prepare(icons:EquipmentIcons){
        const assets=await Promise.allSettled([
            PopupSkin.load(icons),ModalTemplateAssets.load(),EquipmentDetailAssets.load(),
            EquipmentRecycleAssets.load(),EquipmentEnhancementAssets.load(),WeaponLuckPanel.loadStrip(),
        ] as const);
        const failure=assets.find(result=>result.status==='rejected');
        if(this.disposed||failure){
            for(const result of assets)if(result.status==='fulfilled')result.value?.destroy();
            throw failure?.status==='rejected'?failure.reason:new Error('UI disposed');
        }
        const [skin,modal,detail,recycle,enhancement,luckStrip]=assets.map(result=>result.status==='fulfilled'?result.value:null) as
            [PopupSkin,ModalTemplateAssets,EquipmentDetailAssets,EquipmentRecycleAssets,EquipmentEnhancementAssets,Awaited<ReturnType<typeof WeaponLuckPanel.loadStrip>>];
        this.skin=skin;this.modalAssets=modal;this.detailAssets=detail;this.recycleAssets=recycle;this.enhancementAssets=enhancement;
        this.build();
        this.luckPanel=new WeaponLuckPanel(this.root,skin,modal,luckStrip,this.equipment,this.messages,()=>this.close());
        this.applyModalTemplates();
        this.phase='ready';
        return this.modalAssets;
    }
    openTownFunction(id:'strengthen'|'bloodstone'|'membership'|'weapon-luck',presentation:PopupPresentation={}){
        this.shopCategory=null;return this.present(id==='membership'?'shop':'equipment',{...presentation,origin:presentation.origin||'npc'},id,null);
    }
    openEquipmentShop(category:ShopCategory){
        this.shopCategory=category;return this.present('shop',{origin:'npc'},null,null);
    }
    open(page:PopupPage,presentation:PopupPresentation={},opener:string|null=null){
        this.shopCategory=null;return this.present(page,presentation,null,opener);
    }
    private present(page:PopupPage,presentation:PopupPresentation,townFunction:typeof this.townFunction,opener:string|null){
        if(this.disposed||this.phase!=='ready'||this.game.townModalOpen||!['character','equipment','skills','backpack','shop','recycle','bestiary','warehouse','warehouse-preview'].includes(page))return;
        if(page==='bestiary'&&this.game.map.id!=='mengzhong')return;
        if(page==='warehouse'&&(!this.equipment.economy||this.game.map.id!=='mengzhong'))return;
        if(page==='warehouse-preview'&&(!this.game.testing||this.game.map.id!=='mengzhong'))return;
        if(page!=='bestiary')this.releaseBestiary();
        this.townFunction=townFunction;
        this.presentation={...presentation,origin:opener==='navigation'?'navigation':presentation.origin||'scene'};
        this.layoutShade();
        this.opener=opener;
        if(this.state.page==='equipment'&&this.grid)this.offsets[this.category]=this.grid.getOffset();
        this.messages.dismiss(this);this.detail?.stop();this.renamePanel?.hide();
        this.state.open(page);this.pause.setModal('popup',true);this.closeDebug();this.root.active=true;this.detailRoot.active=false;
        this.bloodstoneUpgrade?.hide();
        this.membershipUpgrade?.hide();
        this.recyclePanel?.hide();
        this.enhancementPanel?.hide();
        this.luckPanel?.hide();
        this.backpack?.hide();
        this.warehousePanel?.hide();
        (window as any).__project?.setPopupVisible(true);
        this.pageChanged?.(page,opener);
        this.main.modal.heading.string=this.pageTitle();
        if(page==='bestiary'){
            this.showPage();this.main.root.active=false;return this.openBestiary();
        }
        if(townFunction==='weapon-luck'){
            this.showPage();this.main.root.active=false;
            this.luckListOffset=0;this.showLuckWeaponList();return;
        }
        this.main.root.active=page!=='character';
        if(!this.equipment.economy&&!this.unsubscribe.length)this.unsubscribe=[this.equipment.subscribe(()=>this.refresh())];
        this.showPage();this.layout();this.refresh();
        if(townFunction==='strengthen')this.showEquipmentEnhancement();
        else if(townFunction==='membership')this.showMembershipUpgrade();
        else if(townFunction==='bloodstone'){
            if(this.equipment.get('bloodstone'))this.showBloodstoneUpgrade();
            else this.notify('当前没有佩戴魔血石','warning');
        }
    }
    private async openBestiary(){
        if(this.bestiaryOwner)return;
        const owner=this.bestiaryOwner=new AssetScope();
        try{
            const art=await BestiaryArt.load(owner);
            if(this.bestiaryOwner!==owner){art.destroy();return;}
            this.bestiaryArt=art;
            this.bestiary=new MonsterBestiaryPanel(this.root,art,this.modalAssets,this.game.economy,()=>this.close(),message=>this.notify(message,'warning'));
            watchModalCanvas(this.bestiary.root,()=>this.layout());
            this.bestiary.show();this.layout();
        }catch(error){
            if(this.bestiaryOwner===owner){this.close();this.notify('图鉴加载失败，请重试','warning');}
        }
    }
    private releaseBestiary(){
        if(!this.bestiaryOwner)return;
        this.bestiary?.hide();this.bestiary?.root.destroy();this.bestiary=null;
        this.bestiaryArt?.destroy();this.bestiaryArt=null;
        this.bestiaryOwner.close();this.bestiaryOwner=null;
    }
    private pageTitle(){
        if(this.state.page==='warehouse'||this.state.page==='warehouse-preview')return '仓库';
        if(this.state.page==='shop'&&this.shopCategory)return {weapon:'武器商店',armor:'衣服商店',accessory:'饰品商店'}[this.shopCategory];
        return {character:'人物',equipment:'装备',skills:'技能',backpack:'背包',shop:'商店',recycle:'装备回收',bestiary:'怪物图鉴'}[this.state.page];
    }
    private applyModalTemplates(){
        if(!this.main)return;
        this.detail.setModalTemplate(this.modalAssets,()=>this.back());
        this.bloodstoneUpgrade.setModalTemplate(this.modalAssets);this.membershipUpgrade.setModalTemplate(this.modalAssets);
        this.enhancementPanel?.setModalTemplate(this.modalAssets);
        const hide=new Set(['ShopTitle','CharacterTitle','SkillsTitle','BackpackTitle']);
        const light=new Set(['BackpackSubtitle','BackpackCount','BackpackEmptyTitle','BackpackEmptyHint','SkillsPreviewLabel','SkillsHeading']);
        for(const label of this.main.root.getComponentsInChildren(Label)){
            if(hide.has(label.node.name))label.node.active=false;
            if(light.has(label.node.name))label.color=new Color(91,49,19);
        }
    }
    private updateModalVisibility(){
        if(this.luckPanel?.active){this.main.root.active=false;this.detailRoot.active=false;return;}
        if(this.state.page==='bestiary'){this.main.root.active=false;this.detailRoot.active=false;return;}
        if(this.phase==='ready'&&this.bloodstoneUpgrade?.active&&this.main){this.main.root.active=false;this.detailRoot.active=false;return;}
        if(this.phase==='ready'&&this.state.page==='character'&&this.main){this.main.root.active=false;return;}
        if(this.phase==='ready'&&this.membershipUpgrade?.active&&this.main){this.main.root.active=false;this.detailRoot.active=false;return;}
        if(!this.modalStyle&&this.phase==='ready'&&this.state.page&&this.main)this.main.root.active=true;
        if(!this.modalStyle||this.phase!=='ready'||!this.state.page||!this.main)return;
        this.main.root.active=(!this.state.detail||!!this.shopCategory)&&!this.membershipUpgrade?.active&&!this.enhancementPanel?.active&&!this.bloodstoneUpgrade?.active;
        this.detailRoot.active=!!this.state.detail&&!this.bloodstoneUpgrade?.active;
    }
    private build(){
        const skin=this.skin!;this.main=new ReferencePopup(this.root,skin,this.modalAssets,()=>this.back());
        this.detail=new EquipmentDetailPanel(this.detailRoot,skin,this.detailAssets,this.messages);
        this.bloodstoneUpgrade=new BloodstoneUpgradePanel(this.game.hud,skin,()=>this.back(),this.messages,this.game.economy,this.detailAssets);
        this.membershipUpgrade=new MembershipUpgradePanel(this.game.hud,skin,()=>this.back(),()=>this.game.topHud?.values.yuanbao||0,this.messages,this.game.economy,this.detailAssets);
        this.equipmentPage=uiNode('EquipmentPage',this.main.content);
        this.equipmentShowcase=uiNode('EquipmentShowcase',this.equipmentPage,0,0,1,1);
        this.equipmentShowcase.addComponent(Mask).type=Mask.Type.GRAPHICS_STENCIL;
        this.equipmentShowcaseArt=skin.image('EquipmentShowcaseArt',this.equipmentShowcase,'equipment-showcase',0,0,1,1);
        this.equipmentWornSurround=uiNode('EquipmentWornSurround',this.equipmentPage,0,0,1,1);
        this.equipmentWornSurround.addComponent(Graphics);
        this.skillsPage=uiNode('SkillsPage',this.main.content);
        this.shopPage=uiNode('ShopPage',this.main.content);
        this.renamePanel=new RoleRenamePanel(this.game.hud,skin,this.modalAssets,()=>this.renamePanel.hide(),
            name=>this.game.renamePlayer(name),(message,failed)=>this.notify(message,failed?'warning':'message'));
        this.character=new CharacterPanel(this.root,skin,this.game,this.modalAssets,()=>this.back(),()=>{
            if(this.state.page!=='character')return;
            this.character.stop();
            this.renamePanel.show(this.width||720,this.height||1280,this.equipment.economy?.wallet.yuanbao??0);
        });
        this.backpack=new BackpackPanel(this.main.content,this.game.hud,skin,this.game.inventory,this.equipment,()=>this.back(),this.modalAssets);
        this.preview=new CharacterPreview(this.equipmentPage,this.game,1.05);
        this.preview.root.setPosition(-14,-240);
        // Keep the worn equipment together beside the character preview.
        const slots:Slot[][]=[
            ['weapon','outfit'],['necklace','bloodstone'],
            ['braceletLeft','braceletRight'],['ringLeft','ringRight']];
        const slotColumns=[-400,-268,268,400];
        slots.forEach((row,r)=>row.forEach((slot,c)=>{
            const cell=new EquipmentCell(this.equipmentPage,skin,'Worn-'+slot,BACKPACK_GRID_CELL,()=>{
                const item=this.equipment.get(slot);if(item)this.showDetail(item,slot);else this.setCategory(slot.replace(/Left|Right/,'') as ItemKind);
            },true,.83);
            cell.root.setPosition(slotColumns[c],-78-r*132);this.worn.push({slot,cell});
        }));
        const tabStep=656/EQUIPMENT_CATEGORIES.length;
        EQUIPMENT_CATEGORIES.forEach((kind,i)=>{
            this.tabs.push(skin.categoryTab('Category-'+kind,this.equipmentPage,kind,-328+(i+.5)*tabStep,-330,tabStep-6,EQUIPMENT_CATEGORY_TAB_HEIGHT,38,()=>this.setCategory(kind)));
        });
        this.grid=new EquipmentGrid(this.equipmentPage,skin,this.equipment,item=>this.showDetail(item));
        this.equipmentShop=new EquipmentShop(this.main.content,skin,this.game.economy,item=>this.showShopDetail(item));this.equipmentShop.root.active=false;
        this.buildSkills();
        this.shopStall=skin.image('ShopStall',this.shopPage,'shop-unavailable-stall',0,-260,450,416);
        this.shopCaption=uiText('ShopComingSoon',this.shopPage,'敬请期待',0,-484,31,320,new Color(91,49,19)).node;
        this.recyclePanel=new EquipmentRecyclePanel(this.main.content,skin,this.recycleAssets,this.equipment,this.messages,()=>this.layout());
        this.enhancementPanel=new EquipmentEnhancementPanel(this.game.hud,skin,this.enhancementAssets,this.equipment,this.messages,
            ()=>this.game.battle.attributeProfile,()=>this.closeEquipmentEnhancement());
        this.setCategory(this.category,false);
    }
    private buildSkills(){
        this.skills=new SkillListPanel(this.skillsPage,this.skin!,this.messages,this.game.economy,()=>this.layout());
    }
    private showPage(){
        if(!this.main)return;
        this.equipmentPage.active=this.state.page==='equipment';this.skillsPage.active=this.state.page==='skills';this.shopPage.active=this.state.page==='shop'&&!this.shopCategory;
        this.equipmentShop.root.active=this.state.page==='shop'&&!!this.shopCategory;
        if(this.equipmentShop.root.active)this.equipmentShop.show(this.shopCategory!,this.equipment.items);
        this.character.root.active=this.state.page==='character';
        this.backpack.root.active=this.state.page==='backpack';if(this.state.page==='backpack')this.backpack.show();
        this.character.stop();if(this.state.page==='character')this.character.show();
        this.grid.stop();this.skills.stop();if(this.state.page==='skills')this.skills.show();
        if(this.state.page==='equipment')this.setCategory(this.category,false);
        if(this.state.page==='recycle')this.recyclePanel.show();
        if(this.state.page==='warehouse'&&!this.warehousePanel)
            this.warehousePanel=new WarehousePanel(this.main.content,this.skin!,this.equipment,this.messages);
        if(this.warehousePanel){
            if(this.state.page==='warehouse')this.warehousePanel.show();
            else this.warehousePanel.hide();
        }
        if(this.state.page==='warehouse-preview'&&!this.warehousePreview)
            this.warehousePreview=new WarehousePreviewPanel(this.main.content,this.skin!,this.equipment.items);
        if(this.warehousePreview)this.warehousePreview.root.active=this.state.page==='warehouse-preview';
    }
    private get bottomInset(){
        const inset=this.presentation?.bottomInset;
        return typeof inset==='function'?inset():inset||0;
    }
    private layoutShade(){
        resizeShade(this.shade,this.width||720,this.height||1280,this.modalStyle?undefined:NAVIGATION_SHADE_ALPHA);
    }
    private layout(){
        const w=this.width||720,h=this.height||1280;this.layoutShade();resizeShade(this.detailShade,w,h);this.renamePanel?.layout(w,h);
        if(!this.main||!this.state.page)return;
        if(this.luckPanel?.active){this.luckPanel.layout(w,h);return;}
        if(this.state.page==='bestiary'){this.bestiary?.layout(w,h);return;}
        const catalog=this.state.page==='shop'&&!!this.shopCategory;
        let preferredHeight:number;
        const warehouseBodyWidth=700;
        if(this.state.page==='warehouse')preferredHeight=this.warehousePanel?.preferredHeight(warehouseBodyWidth);
        else if(this.state.page==='warehouse-preview')preferredHeight=this.warehousePreview?.preferredHeight(warehouseBodyWidth);
        else if(this.state.page==='recycle')preferredHeight=this.recyclePanel.preferredHeight(720);
        else if(catalog)preferredHeight=this.equipmentShop.listHeight(720);
        else if(this.state.page==='skills')preferredHeight=this.skills.preferredHeight(this.modalStyle?720:undefined);
        else if(this.state.page==='shop'){
            const stall=this.shopStall.getComponent(UITransform).getBoundingBox(),caption=this.shopCaption.getComponent(UITransform).getBoundingBox();
            const scale=this.modalStyle?720/stall.width:1;
            this.shopPage.setScale(scale,scale,1);this.shopPage.setPosition(0,this.modalStyle?-stall.yMax*scale:0);
            preferredHeight=(stall.yMax-caption.yMin)*scale;
        }
        const height=this.main.layout(w,h,this.state.page,this.presentation,preferredHeight,catalog);
        const bodyWidth=this.main.usableWidth/this.main.content.scale.x;
        if(this.state.page==='warehouse'){this.warehousePanel?.layout(warehouseBodyWidth,height);return;}
        if(this.state.page==='warehouse-preview'){this.warehousePreview?.layout(warehouseBodyWidth,height);return;}
        if(this.state.page==='recycle'){
            this.recyclePanel.layout(bodyWidth,height);
            return;
        }
        if(this.state.page==='skills'){
            this.skills.layout(height,this.modalStyle?bodyWidth:undefined);
            return;
        }
        this.skin!.equipmentFrameWorldSize=BACKPACK_GRID_CELL*(this.main.usableWidth/720)*Math.abs(this.main.root.worldScale.x);
        this.character.layout(w,h,this.presentation||{});
        // The artwork scales the content independently; use its actual local width.
        const frame=this.skin!.equipmentFrameWorldSize/Math.abs(this.equipmentPage.worldScale.x),step=frame*BACKPACK_GRID_STEP/BACKPACK_GRID_CELL;
        const unit=bodyWidth/(this.modalStyle?820:852),artCenter=this.modalStyle?428:426;
        const wornFrame=frame*.83,wornStep=step*.86,top=this.modalStyle?0:32*unit,showcaseHeight=wornFrame+3*wornStep+40*unit;
        const showcaseWidth=508*unit,surroundWidth=294*unit;
        const showcaseX=(272-artCenter)*unit,surroundX=(691-artCenter)*unit;
        this.equipmentShowcase.setPosition(showcaseX,-top-showcaseHeight/2);
        this.equipmentShowcase.getComponent(UITransform).setContentSize(showcaseWidth,showcaseHeight);
        this.equipmentShowcaseArt.getComponent(UITransform).setContentSize(showcaseWidth,showcaseHeight);
        const showcaseMask=this.equipmentShowcase.getComponent(Mask).subComp as Graphics;
        showcaseMask.clear();showcaseMask.roundRect(-showcaseWidth/2,-showcaseHeight/2,showcaseWidth,showcaseHeight,42*unit);showcaseMask.fill();
        this.equipmentWornSurround.setPosition(surroundX,-top-showcaseHeight/2);
        this.equipmentWornSurround.getComponent(UITransform).setContentSize(surroundWidth,showcaseHeight);
        const surround=this.equipmentWornSurround.getComponent(Graphics),line=3*unit;
        surround.clear();surround.strokeColor=new Color(224,139,106);surround.lineWidth=line;
        surround.roundRect(-surroundWidth/2+line/2,-showcaseHeight/2+line/2,surroundWidth-line,showcaseHeight-line,30*unit);surround.stroke();
        const columnOffset=Math.min(wornStep/2,(surroundWidth-wornFrame)/2-8*unit);
        this.worn.forEach(({cell},i)=>cell.root.setPosition(surroundX+(i%2?columnOffset:-columnOffset),-top-20*unit-wornFrame/2-Math.floor(i/2)*wornStep));
        this.preview.setPlacement(showcaseX,-top-showcaseHeight*.84);
        this.preview.fitToWidth(showcaseWidth-40*unit);
        const tabY=-top-showcaseHeight-45*unit;
        const inventoryScale=(this.main.usableWidth/720)/this.main.content.scale.x;
        const categoryWidth=this.modalStyle?bodyWidth:BACKPACK_GRID_WIDTH*inventoryScale;
        const tabGap=(BACKPACK_GRID_STEP-BACKPACK_GRID_CELL)*inventoryScale;
        const tabWidth=(categoryWidth-tabGap*(this.tabs.length-1))/this.tabs.length;
        this.tabs.forEach((tab,i)=>{
            tab.setPosition(-categoryWidth/2+tabWidth/2+i*(tabWidth+tabGap),tabY);
            tab.getComponent(UITransform).setContentSize(tabWidth,EQUIPMENT_CATEGORY_TAB_HEIGHT);
        });
        // Match the shared backpack cell size and step even though
        // the compact equipment page uses a different parent content scale.
        this.grid.root.setScale(inventoryScale,inventoryScale,1);
        const listTop=tabY-48,viewportHeight=Math.max(BACKPACK_GRID_CELL,height+listTop-(this.modalStyle?0:16));
        this.grid.layout(listTop-viewportHeight/2,viewportHeight/inventoryScale,categoryWidth/inventoryScale);
        if(catalog)this.equipmentShop.layout(bodyWidth,height);
        this.backpack.layout(height,w,h,this.modalStyle?bodyWidth:undefined);
        this.detail.layout(w,h,this.bottomInset);
        this.bloodstoneUpgrade.layout(w,h,this.bottomInset);
        this.membershipUpgrade.layout(w,h,this.bottomInset);
        this.enhancementPanel?.layout(w,h);
        this.skin!.alignEquipmentFrames();
        if(this.state.detail)this.renderDetail();
    }
    private inventoryItems(kind:EquipmentCategory){
        const wornIds=new Set(EQUIPMENT_SLOTS.map(slot=>this.equipment.get(slot)?.id));
        return this.equipment.ownedItems
            .filter(item=>(kind==='all'?ITEM_KINDS.includes(item.kind):item.kind===kind)&&!wornIds.has(item.id))
            .sort((a,b)=>a.rank-b.rank);
    }
    setCategory(kind:EquipmentCategory,remember=true){
        if(!EQUIPMENT_CATEGORIES.includes(kind)||!this.grid)return;
        if(remember)this.offsets[this.category]=this.grid.getOffset();this.category=kind;
        const selected=this.selectedItemId&&this.equipment.findItem(this.selectedItemId);
        if(kind!=='all'&&selected&&selected.kind!==kind){this.selectedItemId=null;this.grid.setSelected(null);}
        this.tabs.forEach((n,i)=>this.skin!.selectTab(n,EQUIPMENT_CATEGORIES[i]===kind));
        this.grid.setItems(this.inventoryItems(kind),this.offsets[kind]||0);
    }
    refresh(){
        if(!this.main||!this.state.page||this.phase!=='ready')return;
        if(this.luckPanel?.active)return this.luckPanel.refresh();
        if(this.state.page==='bestiary'){this.bestiary?.refresh();return;}
        if(this.game.economy&&this.state.detail?.itemId.startsWith('recovery-stone-')){
            const stone=this.equipment.get('bloodstone');this.state.detail.itemId=stone.id;this.selectedItemId=stone.id;
        }
        if(this.bloodstoneUpgrade.active){
            const item=this.equipment.get('bloodstone');
            if(item)this.bloodstoneUpgrade.refresh(item,this.game.battle.attributeProfile);
            else this.bloodstoneUpgrade.hide();
            return;
        }
        if(this.membershipUpgrade.active)return this.membershipUpgrade.refresh();
        if(this.recyclePanel?.active)return this.recyclePanel.refresh();
        if(this.enhancementPanel?.active)return this.enhancementPanel.refresh();
        if(this.state.page==='shop'&&this.shopCategory)this.equipmentShop.refreshPrices();
        if(this.state.detail)return this.renderDetail();
        switch(this.state.page){
            case 'equipment':
                // The slots beside the character already identify these items as worn.
                this.worn.forEach(({slot,cell})=>cell.bind(slot?this.equipment.get(slot)||null:null,false,false,slot?slot.replace(/Left|Right/,'') as ItemKind:undefined,!slot));
                this.preview.refresh();
                this.grid.setItems(this.inventoryItems(this.category),this.grid.getOffset());
                break;
            case 'skills': this.skills.refresh();break;
            case 'character': this.character.refresh();break;
            case 'backpack': this.backpack.refresh();break;
            case 'warehouse': this.warehousePanel?.refresh();break;
        }
    }
    showDetail(item:EquipmentItem,slot?:Slot){
        if(this.phase!=='ready'||this.state.page!=='equipment')return;
        this.detail.stop();
        this.bloodstoneUpgrade.hide();
        this.offsets[this.category]=this.grid.getOffset();this.grid.stop();this.state.showDetail(item.id,slot);
        this.selectedItemId=item.id;
        this.grid.setSelected(item.id);this.worn.forEach(v=>v.cell.setSelected(!!slot&&v.slot===slot));
        this.detailRoot.active=true;this.detailRoot.setSiblingIndex(this.game.hud.children.length-1);this.renderDetail();
    }
    private showShopDetail(item:EquipmentItem){
        if(this.phase!=='ready'||this.state.page!=='shop'||!this.shopCategory)return;
        this.equipmentShop.stop();this.state.showShopDetail(item.id);this.selectedItemId=item.id;
        this.detailRoot.active=true;this.detailRoot.setSiblingIndex(this.game.hud.children.length-1);this.renderDetail();this.updateModalVisibility();
    }
    private renderDetail(){
        if(!this.detail||!this.state.detail)return;
        const item=this.equipment.findItem(this.state.detail.itemId);if(!item){this.back();return;}
        const canLock=this.state.page==='equipment'&&item.economyItem&&item.kind!=='bloodstone';
        this.detail.bind(item,this.game.battle.attributeProfile,this.detailActions(item),this.equipment.characterLevel,
            this.state.page!=='shop'&&this.equipment.equippedSlots(item.id).length>0,
            canLock?()=>this.toggleDetailLock(item.id):null);
        this.detailNodes=[this.detail.design];
    }
    private actionInFlight=false;
    private async toggleDetailLock(id:string){
        const economy=this.equipment.economy;
        if(!economy||this.state.page!=='equipment'||this.state.detail?.itemId!==id)return;
        const item=economy.ownedItem(id);
        if(!item||item.kind==='bloodstone')return;
        if(this.actionInFlight)return;
        this.actionInFlight=true;
        try{
            if(economy.isServerAuthoritative){await economy.performOnlineAction('lock_equipment',{instanceId:id,locked:!item.locked});}
            else{economy.setEquipmentLocked(id,!item.locked);}
        }
        catch(error){this.detail.showNotice(error instanceof Error?error.message:String(error),'warning');}finally{this.actionInFlight=false;}
    }
    /** CommonEquipTips keeps equipment actions on its detail footer. */
    private detailActions(item:EquipmentItem):EquipmentDetailAction[]{
        if(item.kind==='bloodstone')return [];
        const actions:EquipmentDetailAction[]=[];
        if(this.state.page==='shop'&&this.shopCategory){
            const economy=this.equipment.economy;
            actions.push({id:'ShopDetailPurchase',label:'购买',shopPurchase:{price:economy.shopQuote(item.id),wallet:economy.wallet},run:async ()=>{
                if(this.state.page!=='shop'||this.state.detail?.itemId!==item.id)return;
                if(this.actionInFlight)return;
                this.actionInFlight=true;
                try{
                    if(economy.isServerAuthoritative){await economy.performOnlineAction('buy_equipment',{catalogId:item.id});}
                    else{economy.buyEquipment(item.id);}
                }
                catch(error){this.detail.showNotice(error instanceof Error?error.message:String(error),'warning');return;}finally{this.actionInFlight=false;}
                this.back();
                this.notify('购买成功');
            }});return actions;
        }
        const accessory=item.kind==='bracelet'||item.kind==='ring';
        const detailSlot=this.state.detail?.slot;
        const wornSlots=this.equipment.equippedSlots(item.id);
        const wornSlot=wornSlots.includes(detailSlot)?detailSlot:wornSlots[0];
        if(wornSlot){
            actions.push({id:'EquipAction-'+wornSlot,label:'卸下',variant:'red',run:()=>this.applyDetailEquipment(item.id,wornSlot,true)});
        }else if(accessory&&!detailSlot){
            for(const side of ['Left','Right']){
                const slot=(item.kind+side) as Slot;
                actions.push({id:'EquipAction-'+slot,label:'穿戴'+(side==='Left'?'左手':'右手'),run:()=>this.applyDetailEquipment(item.id,slot,false)});
            }
        }else{
            const slot=detailSlot||item.kind as Slot;
            actions.push({id:'EquipAction-'+slot,label:'穿戴',run:()=>this.applyDetailEquipment(item.id,slot,false)});
        }
        return actions;
    }
    private async applyDetailEquipment(id:string,slot:Slot,remove:boolean){
        const detail=this.state.detail;
        if(this.state.page!=='equipment'||detail?.itemId!==id||(remove&&this.equipment.get(slot)?.id!==id))return;
        try{
            if(await this.equipment.equip(slot,remove?null:id)&&!this.disposed&&this.state.detail===detail)this.back();
        }catch(error){if(!this.disposed&&this.state.detail===detail)this.detail.showNotice(error instanceof Error?error.message:String(error),'warning');}
    }
    notify(message:string,icon:ToastIcon='message'){this.messages.show(this,message,{icon,duration:1800});}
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
    showEquipmentEnhancement(){
        if(this.phase!=='ready'||this.state.page!=='equipment'||this.state.detail)return;
        this.messages.dismiss(this);this.grid.stop();this.main.root.active=false;
        this.enhancementPanel.show();this.enhancementPanel.layout(this.width||720,this.height||1280);
    }
    private showLuckWeaponList(){
        this.luckPanel.hide();
        this.enhancementPanel.show({title:'提升幸运',onSelect:(id,offset)=>{
            this.luckListOffset=offset;
            this.enhancementPanel.hide();
            this.luckPanel.show(id);this.layout();
        }},this.luckListOffset);
        this.enhancementPanel.layout(this.width||720,this.height||1280);
    }
    private closeEquipmentEnhancement(){this.close();}
    back(){
        if(this.renamePanel?.active){this.renamePanel.hide();return;}
        if(this.luckPanel?.active){this.showLuckWeaponList();return;}
        if(this.state.page==='bestiary'&&this.bestiary?.entryOpen){this.bestiary.back();return;}
        if(this.enhancementPanel?.active){this.enhancementPanel.back();return;}
        if(this.backpack?.detailOpen){this.backpack.closeDetail();return;}
        if(this.state.page==='recycle'&&this.recyclePanel.settingsOpen){this.recyclePanel.backToManual();return;}
        if(this.membershipUpgrade?.active){
            if(this.townFunction==='membership'){this.close();return;}
            this.membershipUpgrade.hide();this.updateModalVisibility();return;
        }
        if(this.bloodstoneUpgrade?.active){
            if(this.townFunction==='bloodstone'){this.close();return;}
            this.bloodstoneUpgrade.hide();this.detailRoot.active=!!this.state.detail;this.updateModalVisibility();this.refresh();return;
        }
        if(this.state.detail){this.detail.stop();this.state.back();this.detailRoot.active=false;this.worn.forEach(v=>v.cell.setSelected(false));this.updateModalVisibility();this.refresh();return;}
        this.close();
    }
    close(){
        this.renamePanel?.hide();
        this.releaseBestiary();
        this.messages.dismiss(this);
        this.townFunction=null;this.shopCategory=null;this.equipmentShop?.stop();
        this.enhancementPanel?.hide();
        this.luckPanel?.hide();
        this.backpack?.hide();
        this.warehousePanel?.hide();
        this.recyclePanel?.hide();
        this.bloodstoneUpgrade?.hide();
        this.membershipUpgrade?.hide();
        if(this.grid&&this.state.page==='equipment')this.offsets[this.category]=this.grid.getOffset();
        this.grid?.stop();this.skills?.stop();this.state.close();this.root.active=false;this.detailRoot.active=false;
        this.detail?.stop();this.selectedItemId=null;
        this.character?.stop();
        this.grid?.setSelected(null);this.worn.forEach(v=>v.cell.setSelected(false));
        for(const fn of this.unsubscribe)fn();this.unsubscribe=[];
        this.pageChanged?.(null,this.opener);this.opener=null;this.pause.setModal('popup',false);
        (window as any).__project?.setPopupVisible(false);
        (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus?.();
    }
    snapshot(){return {page:this.state.page,roleRename:this.renamePanel?.snapshot()??null,warehouse:this.state.page==='warehouse'?this.warehousePanel?.snapshot()??null:null,weaponLuck:this.luckPanel?.snapshot()??null,weaponLuckList:this.townFunction==='weapon-luck'&&this.enhancementPanel?.pickingWeapon?this.enhancementPanel.snapshot():null,bestiary:this.bestiary?.snapshot()??null,detail:this.state.detail,depth:this.state.depth+(this.renamePanel?.active?1:0)+(this.bestiary?.entryOpen?1:0)+(this.backpack?.detailOpen?1:0)+(this.bloodstoneUpgrade?.active&&this.townFunction!=='bloodstone'?1:0)+(this.membershipUpgrade?.active?1:0)+(this.recyclePanel?.settingsOpen?1:0)+(this.enhancementPanel?.active?(this.enhancementPanel.detailOpen?2:1):0),enhancement:this.enhancementPanel?.snapshot()||null,backpack:this.state.page==='backpack'?this.backpack?.snapshot():null,recycle:this.recyclePanel?.snapshot()||null,bloodstoneUpgrade:this.bloodstoneUpgrade?.snapshot()||null,membershipUpgrade:this.membershipUpgrade?.snapshot()||null,phase:this.phase,category:this.category,character:this.state.page==='character'?this.character?.snapshot():null,
        skills:this.state.page==='skills'?this.skills?.snapshot():null,detailView:this.state.detail?this.detail?.snapshot():null,selectedItemId:this.selectedItemId,
        visibleIds:this.grid?.cells.filter(c=>c.root.active).map(c=>c.item?.id)||[],scroll:this.grid?.getOffset()||0,
        worn:this.worn.map(v=>({slot:v.slot||'reserved',item:v.cell.item?.id||null})),poolSize:this.grid?.cells.length||0};}
    destroy(){
        if(this.disposed)return;
        director.off(Director.EVENT_BEFORE_DRAW,this.align);document.removeEventListener('keydown',this.escape,true);
        this.disposed=true;this.close();
        this.recyclePanel?.destroy();this.recycleAssets?.destroy();
        this.luckPanel?.destroy();
        this.enhancementPanel?.destroy();this.enhancementAssets?.destroy();this.modalAssets?.destroy();
        this.backpack?.destroy();
        this.warehousePanel?.destroy();
        this.membershipUpgrade?.destroy();this.bloodstoneUpgrade?.destroy();this.skills?.destroy();this.character?.destroy();this.renamePanel?.destroy();this.root.destroy();this.detailRoot.destroy();this.skin?.destroy();this.detailAssets?.destroy();
    }
}
