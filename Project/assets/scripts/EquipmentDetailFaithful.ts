import { TopMessageToast, ToastIcon } from './TopMessageToast';
import { uiTextureRect } from './UiControls';
import { statIcon } from './StatIconSkin';
import { BlockInputEvents, Color, JsonAsset, Label, Mask, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './core/CharacterAttributes';
import { bindEquipmentArt, EquipmentBadges, KIND_NAMES } from './EquipmentViews';
import { EquipmentItem } from './core/ProjectUIState';
import { canWearEquipment } from './core/Equipment';
import { DetailItem, DetailAttributeRow, DetailSectionRow, DetailSections, detailEnhancementLevel, equipmentDetailRows, equipmentDetailSections } from './core/EquipmentDetailModel';
import { actionFaceNode, loadUI, PopupSkin, tap, uiButtonText, uiNode, uiText, popupFooterAction, sizeActionFace } from './PopupSkin';
import { ModalPanelSkin, ModalTemplateAssets, watchModalCanvas } from './ModalTemplate';
import { equipmentSubjectRatio } from './BackpackIconLayout';
import { displayMultiplier } from './DisplaySettings';
import { DETAIL_REFERENCE, equipmentDetailWidth, equipmentDetailContentLayout, equipmentDetailFooterButton, equipmentDetailModalLayout } from './EquipmentDetailLayout';
import { ShopPriceRow } from './EquipmentShop';
import { POPUP_THEME } from './PopupTheme';
import { ACTION_CAPTION_TRACKING_EM } from './PopupPresentation';
import { placeResourceRowAboveAction, resourcePixelsPerUnit, RESOURCE_ROW_HEIGHT } from './ResourceSummary';
import type { Money } from './core/EconomyStore';

export interface EquipmentDetailAction {id:string;label:string;variant?:'blue'|'red';shopPurchase?:{price:Money;wallet:Money};run:()=>void;}

export class EquipmentDetailAssets {
    readonly frames:Record<string,SpriteFrame>={};
    definition:any;
    static async load(buttonOnly=false){
        const kit=new EquipmentDetailAssets();
        try{
            const definition=await loadUI('data/equipment-detail-faithful',JsonAsset);kit.definition=definition.json;
            const entries=Object.entries(kit.definition.textures) as [string,string][];
            const textures:Record<string,Texture2D>={};
            const frames=(Object.entries(kit.definition.frames) as [string,any][]).filter(([key])=>!buttonOnly||key.startsWith('detail-button-'));
            const needed=new Set(frames.map(([,frame])=>frame.texture));
            await Promise.all(entries.filter(([key])=>needed.has(key)).map(async ([key,path])=>textures[key]=await loadUI(path,Texture2D)));
            for(const [key,d] of frames){
                const [x,y,w,h]=d.rect,frame=new SpriteFrame();
                const texture=textures[d.texture],path=kit.definition.textures[d.texture].replace(/\/texture$/,'');
                frame.reset({texture,rect:uiTextureRect(path,texture,new Rect(x,y,w,h)),originalSize:new Size(w,h)});
                if(d.insets)[frame.insetLeft,frame.insetRight,frame.insetTop,frame.insetBottom]=d.insets;
                frame.packable=false;kit.frames[key]=frame;
            }
            return kit;
        }catch(error){kit.destroy();throw error;}
    }
    image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number,sliced=false){
        const n=uiNode(name,parent,x,y,w,h),sprite=n.addComponent(Sprite);sprite.spriteFrame=this.frames[key];
        sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;if(sliced)sprite.type=Sprite.Type.SLICED;
        n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    /** CommonEquipTips Btn_Equip: 170 x 79 with 28-point type inside its 650-wide parent. */
    button(name:string,parent:Node,label:string,x:number,y:number,scale:number,run:()=>void,variant:'blue'|'red'='blue'){
        const n=this.image(name,parent,'button-'+variant,x,y,170,79,true);n.setScale(scale,scale,1);n.addComponent(BlockInputEvents);
        const text=uiButtonText('Text',n,label,28,146,new Color(255,246,218));
        text.enableOutline=true;text.outlineColor=new Color(variant==='red'?100:23,variant==='red'?38:67,variant==='red'?22:95);text.outlineWidth=2;
        tap(n,run);return n;
    }
    destroy(){for(const frame of Object.values(this.frames))frame.destroy();}
}


const DETAIL_HEIGHT=DETAIL_REFERENCE.height;
const DETAIL_ITEM_FRAME={width:DETAIL_REFERENCE.hero.size,height:DETAIL_REFERENCE.hero.size};
const INK=new Color(62,26,7),BASIC_INK=new Color(79,36,9),EXCEPTIONAL_INK=new Color(58,56,24);
const REINFORCEMENT_INK=new Color(59,103,34);
const MODAL_TITLE_INK=new Color(77,36,10),LEVEL_REQUIRED_RED=new Color(184,44,27);
const ATTRIBUTE_EDGE=DETAIL_REFERENCE.attributeWidth/2;
const REFERENCE_ROW_PIXELS=698;
type DetailSection='basic'|'additional';

function alignLeft(label:Label){
    label.node.getComponent(UITransform).setAnchorPoint(0,.5);
    label.horizontalAlign=Label.HorizontalAlign.LEFT;
    return label;
}

class DetailHero {
    readonly root:Node;private icon:Node;private badges:EquipmentBadges;
    constructor(parent:Node,private skin:PopupSkin){
        const {x,size,y}=DETAIL_REFERENCE.hero;
        this.root=skin.image('DetailItem',parent,'gear-empty',x,-y,size,size);
        this.icon=uiNode('EquipmentIcon',this.root);
        this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.badges=new EquipmentBadges(skin,this.root,size);
    }
    bind(item:EquipmentItem,equipped:boolean){
        const {size,weaponRatio}=DETAIL_REFERENCE.hero;
        const fitSize=item.kind==='weapon'?size*weaponRatio/equipmentSubjectRatio(item.kind):size;
        bindEquipmentArt(this.skin,this.root,this.icon,item,fitSize);
        this.badges.bind(item,equipped,detailEnhancementLevel(item as DetailItem));
    }
}

/** Live item content follows the approved horizontal equipment reference. */
export class EquipmentDetailPanel {
    readonly root:Node;readonly content:Node;readonly design:Node;
    readonly revision='equipment-detail-reference-rows-20261205';
    readonly viewport:Node;readonly scroll:ScrollView;readonly attributeContent:Node;readonly cell:DetailHero;
    private name:Label;private kind:Label;private requiredLevel:Label;
    private rows:DetailAttributeRow[]=[];private rowNodes:Node[]=[];private item:DetailItem|null=null;
    private sections:DetailSections={basic:[],additional:[],requiredLevel:null};
    private actionRoot:Node;private actionNodes:Node[]=[];private actions:EquipmentDetailAction[]=[];
    private lockNode:Node|null=null;
    private purchasePrice:ShopPriceRow|null=null;
    private modal:ModalPanelSkin;
    private layoutWidth=0;private layoutHeight=0;private layoutBottomInset=0;private panelHeight:number=DETAIL_HEIGHT;private panelScale=1;
    private contentLayout=equipmentDetailContentLayout(1,0,false,false);
    private get footerButton(){return equipmentDetailFooterButton(this.actions.length,!!this.actions[0]?.shopPurchase);}
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets,private messages:TopMessageToast){
        const {top,bottom}=this.contentLayout.padding;
        this.root=uiNode('EquipmentDetailPopup',parent,0,0,equipmentDetailWidth(),DETAIL_HEIGHT+top+bottom);this.root.addComponent(BlockInputEvents);
        this.content=uiNode('Content',this.root);this.design=uiNode('DetailContents',this.content,0,DETAIL_REFERENCE.bodyTop);
        const identity=uiNode('DetailIdentity',this.design);
        this.cell=new DetailHero(identity,skin);
        const {identity:{left,width,nameY,nameSize,kindY,levelY,metadataSize},dividerY,attributeWidth,attributeTop}=DETAIL_REFERENCE;
        this.name=alignLeft(this.text('DetailName',identity,'',left,-nameY,nameSize,width));
        this.kind=alignLeft(this.text('DetailType',identity,'',left,-kindY,metadataSize,width));
        this.requiredLevel=alignLeft(this.text('DetailRequiredLevel',identity,'',left,-levelY,metadataSize,width));
        this.assets.image('DetailIdentityDivider',this.design,'sage-divider',0,-dividerY,attributeWidth,30);
        this.viewport=uiNode('DetailAttributeViewport',this.design,0,-attributeTop,attributeWidth,1);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.attributeContent=uiNode('DetailAttributeContent',this.viewport,0,.5,attributeWidth,1);this.attributeContent.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.attributeContent;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.actionRoot=uiNode('DetailActions',this.design);
        this.actionRoot.active=false;
        watchModalCanvas(this.root);
    }
    private text(name:string,parent:Node,text:string,x:number,y:number,size:number,width:number,color=INK){
        return this.styleText(uiText(name,parent,text,x,y,size,width,color,name==='DetailName'||name.startsWith('DetailSectionHeading')));
    }
    private styleText(label:Label){
        label.lineHeight=label.fontSize*1.15;label.enableWrapText=false;return label;
    }
    setModalTemplate(assets:ModalTemplateAssets|null,onBack:()=>void){
        if(assets&&!this.modal){
            const {top,bottom}=this.contentLayout.padding;
            this.modal=new ModalPanelSkin(this.root,assets,{width:equipmentDetailWidth(),height:DETAIL_HEIGHT+top+bottom,body:this.content,title:'装备详情',onClose:onBack});
            this.modal.template.heading.node.active=true;
            this.modal.template.heading.color=MODAL_TITLE_INK;
            this.styleText(this.modal.template.heading);
        }
        this.modal?.setEnabled(!!assets);
    }
    layout(width:number,height:number,bottomInset=0){
        this.layoutWidth=width;this.layoutHeight=height;this.layoutBottomInset=bottomInset;
        const bounds=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const cssPerWorld=bounds?Math.min(bounds.width/width,bounds.height/height):1;
        const button=this.footerButton;
        const costCssHeight=this.purchasePrice?RESOURCE_ROW_HEIGHT*resourcePixelsPerUnit():0;
        const geometry=equipmentDetailModalLayout(width,height-bottomInset,cssPerWorld,this.contentLayout,height,button,costCssHeight);
        this.panelHeight=geometry.height;this.panelScale=geometry.scale;
        const {panelWidth,bodyWidth}=geometry;
        this.root.getComponent(UITransform).setContentSize(panelWidth,geometry.height);
        this.root.setScale(geometry.scale,geometry.scale,1);this.root.setPosition(0,geometry.centerY+bottomInset/2);
        if(this.modal?.enabled){
            const template=this.modal.template;
            template.setPixelScale(geometry.scale*cssPerWorld);
            template.resize(panelWidth,geometry.height,bodyWidth);
            template.fillContent(this.content,bodyWidth);
            template.heading.node.setPosition(0,geometry.height/2-67);
            template.sizeClose(geometry.closeSize,geometry.closeArtworkSize);
            template.close.setPosition(0,(geometry.closeCenterY-geometry.centerY)/geometry.scale);
        }else this.content.setPosition(0,geometry.height/2-geometry.padding.top);
        this.contentLayout.padding={top:geometry.padding.top,bottom:geometry.padding.bottom,left:(panelWidth-bodyWidth)/2,right:(panelWidth-bodyWidth)/2};
        const offset=this.scroll.getScrollOffset().y,viewportHeight=geometry.attributeViewportHeight;
        const {reference}=this.contentLayout;
        this.viewport.setPosition(0,-reference.attributeTop-viewportHeight/2);
        this.viewport.getComponent(UITransform).height=viewportHeight;
        this.attributeContent.getComponent(UITransform).height=Math.max(viewportHeight,this.contentLayout.attributeHeight);
        this.attributeContent.setPosition(0,viewportHeight/2);
        this.scroll.scrollToOffset(new Vec2(0,Math.min(Math.max(0,offset),Math.max(0,this.contentLayout.attributeHeight-viewportHeight))),0);
        this.actionRoot.setPosition(0,-DETAIL_REFERENCE.bodyTop-geometry.bodyHeight);
        const tray=this.actionRoot.getComponent(UITransform);tray.setAnchorPoint(.5,0);tray.setContentSize(bodyWidth,geometry.actionHeight);
        if(geometry.lockFooter&&this.lockNode){
            const {gap,faceHeight,hitHeight,lockWidth}=geometry.lockFooter;
            this.layoutLockFooterAction(this.lockNode,-bodyWidth/2,lockWidth,faceHeight,hitHeight);
            const width=(bodyWidth-lockWidth-this.actionNodes.length*gap)/this.actionNodes.length;
            this.actionNodes.forEach((node,index)=>{
                this.layoutLockFooterAction(node,-bodyWidth/2+lockWidth+gap+index*(width+gap),width,faceHeight,hitHeight);
            });
        }else this.modal?.template.layoutActions(this.actionNodes,bodyWidth,0,this.actionNodes.length===2,'bottom',button);
        if(this.purchasePrice){
            this.purchasePrice.layout(bodyWidth,'center');
            placeResourceRowAboveAction(this.purchasePrice.root,actionFaceNode(this.actionNodes[0]));
        }
    }
    private layoutLockFooterAction(node:Node,left:number,width:number,faceHeight:number,hitHeight:number){
        const bounds=node.getComponent(UITransform);
        bounds.setContentSize(width,hitHeight);
        bounds.setAnchorPoint(.5,faceHeight/2/hitHeight);
        node.setPosition(left+width/2,faceHeight/2);
        const {label}=sizeActionFace(node,width,faceHeight);
        const text=label.node;
        const captionY=text.position.y;
        const lockIcon=text.parent.getChildByName('DetailLockIcon');
        if(lockIcon){
            const glyph=faceHeight*.55,gap=faceHeight*.08,caption=label.fontSize*(2+ACTION_CAPTION_TRACKING_EM);
            lockIcon.getComponent(UITransform).setContentSize(glyph,glyph);
            lockIcon.setPosition(-(caption+gap)/2,captionY-glyph*.068);
            text.getComponent(UITransform).width=width-glyph-gap;
            text.setPosition((glyph+gap)/2,captionY);
        }
    }
    bind(item:EquipmentItem,profile:AttributeProfile,actions:EquipmentDetailAction[],characterLevel:number,equipped=false,toggleLock:(()=>void)|null=null){
        const changed=this.item?.id!==item.id;this.item=item;this.rows=equipmentDetailRows(item as DetailItem,profile);
        this.sections=equipmentDetailSections(item as DetailItem,profile,this.rows);
        this.name.string=item.name;
        this.kind.string='部位：'+KIND_NAMES[item.kind];
        this.requiredLevel.node.active=this.sections.requiredLevel!==null;
        this.requiredLevel.string=this.sections.requiredLevel===null?'':'穿戴等级：'+this.sections.requiredLevel+'级';
        this.requiredLevel.color=canWearEquipment(item,characterLevel)?INK:LEVEL_REQUIRED_RED;
        this.cell.bind(item,equipped);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];
        if(changed)this.messages.dismiss(this);
        this.setActions(actions,toggleLock);
        this.contentLayout=equipmentDetailContentLayout(this.sections.basic.length,this.sections.additional.length,false,this.actionNodes.length,!!toggleLock);
        const {reference}=this.contentLayout;
        this.heading('basic',reference.basicHeading);
        this.renderRows('basic',this.sections.basic,reference.basicRow);
        if(this.contentLayout.additionalVisible){
            this.heading('additional',this.contentLayout.additionalHeading);
            this.renderRows('additional',this.sections.additional,this.contentLayout.additionalRow);
        }
        if(this.layoutWidth)this.layout(this.layoutWidth,this.layoutHeight,this.layoutBottomInset);
        if(changed)this.scroll.scrollToOffset(new Vec2(0,0),0);
        this.modal?.sync();
    }
    private heading(id:DetailSection,sourceY:number){
        const y=this.contentLayout.reference.attributeTop-sourceY;
        const scale=DETAIL_REFERENCE.attributeWidth/REFERENCE_ROW_PIXELS;
        const additional=id==='additional';
        const caption=alignLeft(this.text('DetailSectionHeading-'+id,this.attributeContent,additional?'附加属性':'基本属性',
            -ATTRIBUTE_EDGE,y,52*scale,216*scale,additional?EXCEPTIONAL_INK:BASIC_INK));
        this.rowNodes.push(caption.node);
    }
    private renderRows(id:DetailSection,rows:DetailSectionRow[],sourceY:number){
        const {reference}=this.contentLayout;
        const additional=id==='additional',color=additional?EXCEPTIONAL_INK:BASIC_INK;
        rows.forEach((row,i)=>{
            const y=reference.attributeTop-sourceY-i*reference.rowStep;
            const suffix=id+'-'+row.key;
            const attack=!additional&&row.key==='attack';
            const critical=additional&&row.key==='criticalRateBps';
            const backgroundKey='reference-row-'+id;
            const background=this.assets.image('DetailRow-'+suffix,this.attributeContent,backgroundKey,
                0,y,reference.attributeWidth,reference.rowHeight);
            const iconName='DetailStatIcon-'+suffix;
            const iconKey=attack?'reference-icon-attack':critical?'reference-icon-critical':null;
            const icon=row.key==='paralysis'?this.assets.image(iconName,this.attributeContent,'paralysis-bolt',-ATTRIBUTE_EDGE+58,y,52,52)
                :iconKey?this.referenceRowIcon(iconName,iconKey,backgroundKey,y)
                :statIcon(this.skin,iconName,this.attributeContent,row.key,-ATTRIBUTE_EDGE+58,y,52);
            const label=alignLeft(this.text('DetailLabel-'+suffix,this.attributeContent,row.label,-ATTRIBUTE_EDGE+112,y,45,254,color));
            this.rowNodes.push(background,icon,label.node);
            if(attack&&row.reinforcementBonus!==undefined){
                this.renderReinforcedAttack(suffix,row.value,row.reinforcementBonus,y);
                return;
            }
            let content=row.value;
            if(attack)content=content.replace(/^(\d+)-(\d+)$/,'$1–$2');
            if(critical)content=content.replace(/^(\d+(?:\.\d+)?)%$/,(_,n)=>'+'+Number(n).toFixed(1)+'%');
            const value=this.text('DetailValue-'+suffix,this.attributeContent,content,ATTRIBUTE_EDGE-(additional?12:20),y,additional?48:49,270,color);
            value.node.getComponent(UITransform).setAnchorPoint(1,.5);value.horizontalAlign=Label.HorizontalAlign.RIGHT;
            this.rowNodes.push(value.node);
        });
    }
    private referenceRowIcon(name:string,iconKey:string,backgroundKey:string,y:number){
        const {attributeWidth,rowHeight}=this.contentLayout.reference;
        const background=this.assets.frames[backgroundKey].originalSize,icon=this.assets.frames[iconKey].originalSize;
        const scaleX=attributeWidth/background.width,scaleY=rowHeight/background.height;
        // Both icon crops are vertically centered and begin 26 source pixels from the row's left edge.
        const x=-attributeWidth/2+(26+icon.width/2)*scaleX;
        return this.assets.image(name,this.attributeContent,iconKey,x,y,icon.width*scaleX,icon.height*scaleY);
    }
    private renderReinforcedAttack(suffix:string,value:string,bonus:number,y:number){
        const group=uiNode('DetailAttackValue',this.attributeContent,ATTRIBUTE_EDGE-20,y);
        const range=this.text('DetailValue-'+suffix,group,value,0,0,49,270,BASIC_INK);
        const gain=this.text('DetailReinforcement-'+suffix,group,`(+${bonus})`,0,0,49,270,REINFORCEMENT_INK);
        for(const label of [range,gain]){
            label.node.getComponent(UITransform).setAnchorPoint(1,.5);
            label.horizontalAlign=Label.HorizontalAlign.RIGHT;
            label.overflow=Label.Overflow.NONE;
            label.updateRenderData(true);
        }
        const gainWidth=gain.node.getComponent(UITransform).width;
        const gap=8;
        const totalWidth=range.node.getComponent(UITransform).width+gainWidth+gap;
        range.node.setPosition(-gainWidth-gap,0);
        const scale=Math.min(1,420/totalWidth);
        group.setScale(scale,scale,1);
        this.rowNodes.push(group);
    }
    private setActions(actions:EquipmentDetailAction[],toggleLock:(()=>void)|null){
        this.actions=actions;
        this.actionRoot.active=actions.length>0;
        for(const n of this.actionNodes){n.active=false;n.destroy();}this.actionNodes=[];
        if(this.lockNode){this.lockNode.active=false;this.lockNode.destroy();this.lockNode=null;}
        if(this.purchasePrice){this.purchasePrice.root.active=false;this.purchasePrice.root.destroy();this.purchasePrice=null;}
        const footerButton=this.footerButton;
        if(toggleLock){
            const node=this.lockNode=uiNode('DetailEquipmentLock',this.actionRoot);
            const locked=this.item.locked;
            const button=popupFooterAction(node,this.skin.actions,locked?'解锁':'上锁',toggleLock,{role:'secondary',button:footerButton});
            if(!locked)button.label.color=new Color().fromHEX(POPUP_THEME.caption);
            button.label.enableOutline=true;
            if(!locked)button.setState('explain');
            this.assets.image('DetailLockIcon',button.artwork,locked?'owned-action-locked-icon':'owned-action-unlocked-icon',0,0,0,0);
        }
        actions.forEach(action=>{
            const node=uiNode(action.id,this.actionRoot);
            popupFooterAction(node,this.skin.actions,action.label,action.run,{role:action.variant==='red'?'danger':'primary',
                button:footerButton});
            if(action.shopPurchase){
                const row=uiNode('ShopDetailPrices',this.actionRoot);
                this.purchasePrice=new ShopPriceRow(row,this.skin,action.shopPurchase.price);
                this.purchasePrice.setWallet(action.shopPurchase.wallet);
            }
            this.actionNodes.push(node);
        });
    }
    showNotice(message:string,icon:ToastIcon='message'){this.messages.show(this,message,{icon});}
    stop(){this.scroll.stopAutoScroll();this.messages.dismiss(this);}
    snapshot(){return {revision:this.revision,notice:this.messages.textFor(this),itemId:this.item?.id||null,enhancementLevel:this.item?detailEnhancementLevel(this.item):0,
        informationAvailable:false,rows:this.rows,sections:this.sections,requiredLevel:this.sections.requiredLevel,scroll:this.scroll.getScrollOffset().y,
        design:{width:this.root.getComponent(UITransform).width,contentWidth:this.content.getComponent(UITransform).width,padding:this.contentLayout.padding,height:this.panelHeight,naturalHeight:this.contentLayout.naturalHeight+this.contentLayout.padding.top+this.contentLayout.padding.bottom,scale:this.panelScale,referenceOrigin:[0,0],maxCanvasWidth:this.contentLayout.reference.maxCanvasWidth,additionalVisible:this.contentLayout.additionalVisible},
        lockAction:this.lockNode?{locked:!!this.item.locked,label:this.item.locked?'解锁':'上锁'}:null,
        name:this.name.string,type:this.kind.string,hero:{...DETAIL_ITEM_FRAME,visibleExtent:this.item?DETAIL_ITEM_FRAME.height*(this.item.kind==='weapon'?DETAIL_REFERENCE.hero.weaponRatio:equipmentSubjectRatio(this.item.kind))*displayMultiplier('equipmentIcons'):0},
        actions:this.actions.map(a=>({id:a.id,label:a.label,variant:a.variant||'blue'}))};}
    destroy(){this.root.destroy();}
}
