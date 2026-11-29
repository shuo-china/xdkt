import { Color, director, Director, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';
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
import { EquipmentPageAssets } from './EquipmentPageAssets';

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
    private equipmentArt:EquipmentPageAssets;private equipmentWell:Node;
    private presentation:PopupPresentation;
    private opener:string|null=null;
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
                this.equipmentArt=await EquipmentPageAssets.load();
                const detailAssets=await EquipmentDetailAssets.load();
                if(this.disposed){detailAssets.destroy();throw new Error('UI disposed');}
                this.detailAssets=detailAssets;this.skin=skin;return skin;
            }catch(error){this.equipmentArt?.destroy();this.equipmentArt=null;skin.destroy();throw error;}
        })().finally(()=>{this.loadingPromise=null;});
        return this.loadingPromise;
    }
    openTownFunction(id:'strengthen'|'bloodstone'|'membership'|'recycle',presentation:PopupPresentation={}){
        return this.present(id==='membership'?'shop':'equipment',presentation,id,null);
    }
    open(page:PopupPage,presentation:PopupPresentation={},opener:string|null=null){
        return this.present(page,presentation,null,opener);
    }
    private async present(page:PopupPage,presentation:PopupPresentation,townFunction:typeof this.townFunction,opener:string|null){
        if(this.disposed||this.game.townModalOpen||!['character','equipment','skills','backpack','shop'].includes(page))return;
        this.townFunction=townFunction;
        this.presentation=presentation;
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
        this.phase=this.skin?'ready':'loading';this.renderLoading();
        this.pageChanged?.(page,opener);
        try{
            await this.ensureSkin();if(this.disposed||!this.state.current(revision))return;
            if(!this.main)this.build();
            this.phase='ready';this.renderLoading();
            if(!this.unsubscribe.length)this.unsubscribe=[this.equipment.subscribe(()=>this.refresh())];
            this.showPage();this.layout();this.refresh();
            // Reuse the existing feature panels and economy rules; opening an NPC never purchases anything.
            if(townFunction==='strengthen')await this.showEquipmentEnhancement();
            else if(townFunction==='recycle')await this.showEquipmentRecycle();
            else if(townFunction==='membership')this.showMembershipUpgrade();
            else if(townFunction==='bloodstone'){
                const item=this.equipment.get('bloodstone');
                if(item){this.showDetail(item,'bloodstone');this.showBloodstoneUpgrade();}
                else this.notify('当前没有佩戴魔血石');
            }
        }catch(error){
            if(this.disposed||!this.state.current(revision))return;
            this.phase='error';this.renderLoading();
        }
    }
    private renderLoading(){
        this.loading.active=this.phase==='loading';this.failure.active=this.phase==='error';if(this.main)this.main.root.active=this.phase==='ready';
    }
    private build(){
        const skin=this.skin!;this.main=new ReferencePopup(this.root,this.panelFrame);
        this.detail=new EquipmentDetailPanel(this.detailRoot,skin,this.detailAssets);
        this.replacement=new EquipmentReplacementPanel(this.game.hud,skin,this.detailAssets,this.equipment,
            (slot,item)=>this.replaceEquipment(slot,item),()=>this.replacement.hide());
        this.bloodstoneUpgrade=new BloodstoneUpgradePanel(this.game.hud,skin,()=>this.back(),this.game.economy);
        this.membershipUpgrade=new MembershipUpgradePanel(this.game.hud,skin,()=>this.back(),()=>this.game.topHud?.values.yuanbao||0,this.game.economy);
        this.equipmentPage=uiNode('EquipmentPage',this.main.content);
        this.skillsPage=uiNode('SkillsPage',this.main.content);
        this.shopPage=uiNode('ShopPage',this.main.content);
        this.character=new CharacterPanel(this.main.content,skin,this.game);
        this.backpack=new BackpackPanel(this.main.content,this.game.hud,skin,this.game.inventory,this.equipment,()=>this.back());
        const title=uiText('EquipmentTitle',this.equipmentPage,'装备',0,-23,32,400,new Color(255,244,215));
        title.enableOutline=true;title.outlineWidth=3;title.outlineColor=new Color(113,63,31);
        this.equipmentWell=this.equipmentArt.image('EquipmentInventoryWell',this.equipmentPage,'inventoryWell',0,-590,652,338,true);
        this.preview=new CharacterPreview(this.equipmentPage,this.game);
        this.preview.root.setPosition(0,-332);this.preview.root.setScale(1.15,1.15,1);
        const slots:({slot?:Slot;kind?:ItemKind})[][]=[
            [{slot:'weapon'},{slot:'bloodstone'},{slot:'braceletLeft'},{slot:'ringLeft'}],
            [{slot:'outfit'},{slot:'necklace'},{slot:'braceletRight'},{slot:'ringRight'}]];
        slots.forEach((column,c)=>column.forEach((spec,row)=>{
            const cell=new EquipmentCell(this.equipmentPage,skin,'Worn-'+(spec.slot||(c?'necklace':'helmet')),88,()=>{
                if(!spec.slot){this.notify('尚未开放');return;}
                const item=this.equipment.get(spec.slot);if(item)this.showDetail(item,spec.slot);else this.setCategory(spec.slot.replace(/Left|Right/,'') as ItemKind);
            },{frames:this.equipmentArt.frames});
            cell.root.setPosition(c?212:-212,-85-row*88);this.worn.push({...spec,cell});
        }));
        const tabStep=656/ITEM_KINDS.length;
        ITEM_KINDS.forEach((kind,i)=>{
            const tab=this.equipmentArt.image('Category-'+kind,this.equipmentPage,'category-'+kind+'-normal',-328+(i+.5)*tabStep,-422,tabStep-4,49);
            tap(tab,()=>this.setCategory(kind));this.tabs.push(tab);
        });
        this.grid=new EquipmentGrid(this.equipmentPage,skin,this.equipment,item=>this.showDetail(item),{frames:this.equipmentArt.frames,inventory:true});
        this.toast=uiText('EquipmentNotice',this.equipmentPage,'',0,-373,19,320,new Color(115,62,25));this.toast.node.active=false;
        this.buildSkills();uiText('ShopTitle',this.shopPage,'商店',0,-62,32,550);
        skin.button('MembershipEntry',this.shopPage,'会员升级',0,-190,360,()=>this.showMembershipUpgrade(),86);
        uiText('ShopUnavailable',this.shopPage,'其他商品尚未开放',0,-300,25,570);
        this.setCategory(this.category,false);
    }
    private buildSkills(){
        this.skills=new SkillListPanel(this.skillsPage,this.skin!,this.game.economy);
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
        if(!this.main)return;
        const height=this.main.layout(w,h,this.state.page==='equipment',this.presentation);
        this.character.layout(height);
        const viewportHeight=Math.max(104,height-472);this.grid.layout(-458-viewportHeight/2,viewportHeight);
        this.equipmentWell.setPosition(0,-450-(viewportHeight+18)/2);
        this.equipmentWell.getComponent(UITransform).setContentSize(652,viewportHeight+32);
        this.skills.layout(height);
        this.backpack.layout(height,w,h);
        const dh=Math.min(780,h-180);this.detail.layout(Math.min(616,w-32),dh,0);
        this.replacement.layout(w,h);
        this.bloodstoneUpgrade.layout(w,h,this.bottomInset);
        this.membershipUpgrade.layout(w,h,this.bottomInset);
        this.recyclePanel?.layout(w,h);
        this.enhancementPanel?.layout(w,h);
        if(this.state.detail)this.renderDetail();
    }
    setCategory(kind:ItemKind,remember=true){
        if(!ITEM_KINDS.includes(kind)||!this.grid)return;
        if(remember)this.offsets[this.category]=this.grid.getOffset();this.category=kind;
        const selected=this.selectedItemId&&this.equipment.findItem(this.selectedItemId);
        if(selected&&selected.kind!==kind){this.selectedItemId=null;this.grid.setSelected(null);}
        this.tabs.forEach((n,i)=>n.getComponent(Sprite).spriteFrame=this.equipmentArt.frames['category-'+ITEM_KINDS[i]+'-'+(ITEM_KINDS[i]===kind?'selected':'normal')]);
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
        if(!item||(this.state.detail?.itemId||this.selectedItemId)!==item.id)return;
        this.bloodstoneUpgrade.show(item,this.game.battle.attributeProfile);
        this.bloodstoneUpgrade.layout(this.width||720,this.height||1280,this.bottomInset);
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
        if(this.bloodstoneUpgrade?.active){this.bloodstoneUpgrade.hide();return;}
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
    snapshot(){return {page:this.state.page,detail:this.state.detail,depth:this.state.depth+(this.replacement?.active?1:0)+(this.backpack?.detailOpen?1:0)+(this.bloodstoneUpgrade?.active?1:0)+(this.membershipUpgrade?.active?1:0)+(this.recyclePanel?.active?1:0)+(this.enhancementPanel?.active?(this.enhancementPanel.detailOpen?2:1):0),replacement:this.replacement?.snapshot()||null,enhancement:this.enhancementPanel?.snapshot()||null,backpack:this.state.page==='backpack'?this.backpack?.snapshot():null,recycle:this.recyclePanel?.snapshot()||null,bloodstoneUpgrade:this.bloodstoneUpgrade?.snapshot()||null,membershipUpgrade:this.membershipUpgrade?.snapshot()||null,phase:this.phase,category:this.category,character:this.state.page==='character'?this.character?.snapshot():null,
        skills:this.state.page==='skills'?this.skills?.snapshot():null,detailView:this.state.detail?this.detail?.snapshot():null,selectedItemId:this.selectedItemId,
        visibleIds:this.grid?.cells.filter(c=>c.root.active).map(c=>c.item?.id)||[],scroll:this.grid?.getOffset()||0,
        worn:this.worn.map(v=>({slot:v.slot||'reserved',item:v.cell.item?.id||null})),poolSize:this.grid?.cells.length||0};}
    destroy(){
        this.close();this.disposed=true;if(this.toastTimer)clearTimeout(this.toastTimer);
        director.off(Director.EVENT_BEFORE_DRAW,this.align);document.removeEventListener('keydown',this.escape,true);
        this.recyclePanel?.destroy();this.recycleAssets?.destroy();
        this.enhancementPanel?.destroy();this.enhancementAssets?.destroy();
        this.backpack?.destroy();
        this.main?.destroy();this.equipmentArt?.destroy();
        this.replacement?.destroy();
        this.membershipUpgrade?.destroy();this.bloodstoneUpgrade?.destroy();this.skills?.destroy();this.character?.destroy();this.root.destroy();this.detailRoot.destroy();this.skin?.destroy();this.detailAssets?.destroy();
    }
}
