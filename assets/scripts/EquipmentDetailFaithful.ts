import { TopMessageToast, ToastIcon } from './TopMessageToast';
import { statIcon } from './StatIconSkin';
import { BlockInputEvents, Color, director, Director, Font, Graphics, JsonAsset, Label, Mask, Node, Rect, screen, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec2, view } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { bindEquipmentIcon, bindWeaponAffixMount, KIND_NAMES } from './EquipmentViews';
import { EquipmentItem } from './ProjectUIState';
import { canWearEquipment } from './Equipment';
import { DetailItem, DetailAttributeRow, DetailSectionRow, DetailSections, detailEnhancementLevel, equipmentDetailRows, equipmentDetailSections, weaponAffixCount } from './EquipmentDetailModel';
import { equipmentLevelBadge, loadUI, PopupSkin, setEquipmentLevelBadge, tap, uiButtonText, uiNode, uiText, popupFooterAction } from './PopupSkin';
import { POPUP_THEME } from './PopupTheme';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { BACKPACK_SUBJECT_RATIO } from './BackpackIconLayout';
import { displayMultiplier } from './DisplaySettings';
import { DETAIL_REFERENCE, equipmentDetailWidth, equipmentDetailContentLayout, equipmentDetailFooterButton, equipmentDetailModalLayout } from './EquipmentDetailLayout';
import { ShopPriceRow } from './EquipmentShop';
import type { Money } from './EconomyStore';

export interface EquipmentDetailAction {id:string;label:string;variant?:'blue'|'red';shopPurchase?:{price:Money;wallet:Money};run:()=>void;}

export class EquipmentDetailAssets {
    readonly frames:Record<string,SpriteFrame>={};
    definition:any;font:Font=null;
    static async load(buttonOnly=false){
        const kit=new EquipmentDetailAssets();
        try{
            const definition=await loadUI('data/equipment-detail-faithful',JsonAsset);kit.definition=definition.json;
            if(!buttonOnly&&kit.definition.font)kit.font=await loadUI(kit.definition.font,Font);
            const entries=Object.entries(kit.definition.textures) as [string,string][];
            const textures:Record<string,Texture2D>={};
            const frames=(Object.entries(kit.definition.frames) as [string,any][]).filter(([key])=>!buttonOnly||key.startsWith('detail-button-'));
            const needed=new Set(frames.map(([,frame])=>frame.texture));
            await Promise.all(entries.filter(([key])=>needed.has(key)).map(async ([key,path])=>textures[key]=await loadUI(path,Texture2D)));
            for(const [key,d] of frames){
                const [x,y,w,h]=d.rect,frame=new SpriteFrame();
                frame.reset({texture:textures[d.texture],rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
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


const DETAIL_WIDTH=541,DETAIL_HEIGHT=740,REFERENCE_LEFT=0,REFERENCE_TOP=0;
const SHOP_COST_SCALE=.65,SHOP_COST_HEIGHT=86;
const DETAIL_ITEM_FRAME={width:192,height:190};
// The inventory frame's 210 × 211 texture has a 166 × 158 face inside its painted rim.
const GRID_FACE_AREA_FRACTION=(166/210)*(158/211);
// The detail rim occupies 7 + 9 horizontal and 6 + 7 vertical source pixels in its 24 px slices.
const DETAIL_SLICE_SCALE=14/24;
const DETAIL_FACE_AREA=(DETAIL_ITEM_FRAME.width-(7+9)*DETAIL_SLICE_SCALE)*(DETAIL_ITEM_FRAME.height-(6+7)*DETAIL_SLICE_SCALE);
// An equivalent square grid cell keeps the item's share of the visible face at either frame size.
const DETAIL_ICON_FIT_SIZE=Math.sqrt(DETAIL_FACE_AREA/GRID_FACE_AREA_FRACTION);
const INK=new Color(77,36,10),GREEN=new Color(44,121,24);

class DetailHero {
    readonly root:Node;private icon:Node;private level:Label;
    constructor(parent:Node,private skin:PopupSkin,assets:EquipmentDetailAssets){
        this.root=uiNode('DetailItem',parent,129-DETAIL_WIDTH/2,-115,DETAIL_ITEM_FRAME.width,DETAIL_ITEM_FRAME.height);
        const pieces:[string,number,number,number,number][]=[
            ['hero-center',0,0,164,162],
            ['hero-tl',-89,88,14,14],['hero-tr',89,88,14,14],
            ['hero-bl',-89,-88,14,14],['hero-br',89,-88,14,14],
            ['hero-top',0,88,164,14],['hero-bottom',0,-88,164,14],
            ['hero-left',-89,0,14,162],['hero-right',89,0,14,162]
        ];
        for(const [key,x,y,w,h]of pieces)assets.image('DetailHero-'+key,this.root,key,x,y,w,h);
        const mask=this.root.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const graphics=mask.subComp as Graphics;graphics.clear();graphics.roundRect(-96,-95,192,190,20);graphics.fill();
        this.icon=uiNode('EquipmentIcon',this.root);this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.level=equipmentLevelBadge(this.root,190);
        this.level.node.setPosition(86,87);
    }
    bind(item:EquipmentItem){
        setEquipmentLevelBadge(this.level,detailEnhancementLevel(item));
        bindEquipmentIcon(this.skin,this.icon,item,DETAIL_ICON_FIT_SIZE);
        bindWeaponAffixMount(this.skin,this.root,item,DETAIL_ITEM_FRAME.height,-DETAIL_ITEM_FRAME.height*.47);
    }
}

/** Interior coordinates follow the user's latest 541 x 740 reference; the public shell stays unchanged. */
export class EquipmentDetailPanel {
    readonly root:Node;readonly content:Node;readonly design:Node;
    readonly revision='equipment-detail-padding-20261114';
    readonly viewport:Node;readonly scroll:ScrollView;readonly attributeContent:Node;readonly cell:DetailHero;
    private name:Label;private kind:Label;private requiredLevel:Label;
    private rows:DetailAttributeRow[]=[];private rowNodes:Node[]=[];private item:DetailItem|null=null;
    private rowLayouts:Array<(width:number)=>void>=[];
    private divider:Graphics;
    private sections:DetailSections={basic:[],additional:[],requiredLevel:null};
    private actionRoot:Node;private actionNodes:Node[]=[];private actions:EquipmentDetailAction[]=[];
    private purchasePrice:ShopPriceRow|null=null;
    private modal:ModalPanelSkin;
    private layoutWidth=0;private layoutHeight=0;private layoutBottomInset=0;private panelHeight=DETAIL_HEIGHT;private panelScale=1;
    private contentLayout=equipmentDetailContentLayout(1,0,false,false);
    private canvasCssSize='';
    private get footerButton(){return equipmentDetailFooterButton(this.actions.length,!!this.actions[0]?.shopPurchase);}
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets,private messages:TopMessageToast){
        const {top,bottom}=this.contentLayout.padding;
        this.root=uiNode('EquipmentDetailPopup',parent,0,0,equipmentDetailWidth(),DETAIL_HEIGHT+top+bottom);this.root.addComponent(BlockInputEvents);
        this.content=uiNode('Content',this.root);this.design=uiNode('DetailContents',this.content,0,DETAIL_REFERENCE.bodyTop);
        this.cell=new DetailHero(this.design,skin,assets);this.cell.root.setScale(.88,.88,1);
        this.name=this.label('DetailName','',248,58,260,46);this.name.node.setScale(1.025,1,1);
        this.kind=this.label('DetailType','',249,125,265,30);this.kind.node.setScale(.93,1,1);
        this.requiredLevel=this.label('DetailRequiredLevel','',249,175,265,30);this.requiredLevel.node.setScale(.93,1,1);
        this.divider=uiNode('DetailIdentityDivider',this.design,0,-234.5).addComponent(Graphics);
        this.layoutDivider(DETAIL_REFERENCE.bodyWidth);
        this.viewport=uiNode('DetailAttributeViewport',this.design,0,-426.5,489,347);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.attributeContent=uiNode('DetailAttributeContent',this.viewport,0,173.5,489,347);this.attributeContent.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.attributeContent;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.actionRoot=uiNode('DetailActions',this.design,0,-682,489,96);
        this.actionRoot.active=false;
        const align=()=>{if(this.root.activeInHierarchy)this.syncCanvasSize();};
        director.on(Director.EVENT_BEFORE_DRAW,align);
        this.root.once(Node.EventType.NODE_DESTROYED,()=>director.off(Director.EVENT_BEFORE_DRAW,align));
    }
    private layoutDivider(width:number){
        const divider=this.divider,extent=(width-7)/2;
        divider.clear();
        divider.strokeColor=new Color(222,158,98);divider.lineWidth=2.5;
        divider.moveTo(-extent,0);divider.lineTo(-18,0);divider.moveTo(18,0);divider.lineTo(extent,0);divider.stroke();
        divider.fillColor=new Color(255,178,59);divider.strokeColor=new Color(196,108,38);divider.lineWidth=1.5;
        divider.moveTo(0,9);divider.lineTo(9,0);divider.lineTo(0,-9);divider.lineTo(-9,0);divider.close();divider.fill();divider.stroke();
    }
    /** Match the existing character panel's canvas-resize repair while this detail is open. */
    private syncCanvasSize(){
        const canvas=document.getElementById('GameCanvas') as HTMLCanvasElement;if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&bufferMatches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&bufferMatches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');
    }
    private text(name:string,parent:Node,text:string,x:number,y:number,size:number,width:number,color=INK){
        return this.styleText(uiText(name,parent,text,x,y,size,width,color));
    }
    private styleText(label:Label){
        if(this.assets.font){label.font=this.assets.font;label.isBold=false;}
        label.lineHeight=label.fontSize*1.15;label.enableWrapText=false;return label;
    }
    private label(name:string,text:string,x:number,y:number,width:number,size:number,color=INK){
        const l=this.text(name,this.design,text,x-REFERENCE_LEFT-DETAIL_WIDTH/2,-(y-REFERENCE_TOP),size,width,color);
        l.node.getComponent(UITransform).setAnchorPoint(0,.5);l.horizontalAlign=Label.HorizontalAlign.LEFT;return l;
    }
    private strip(name:string,parent:Node,prefix:string,x:number,y:number,width:number,height:number,left:number,right:number,radius:number){
        const n=uiNode(name,parent,x,y,width,height);
        const mid=this.assets.image(name+'-Middle',n,prefix+'-middle',(left-right)/2,0,width-left-right,height);
        const start=this.assets.image(name+'-Left',n,prefix+'-left',-width/2+left/2,0,left,height);
        const end=this.assets.image(name+'-Right',n,prefix+'-right',width/2-right/2,0,right,height);
        const mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const graphics=mask.subComp as Graphics;graphics.clear();
        graphics.roundRect(-width/2,-height/2,width,height,radius);
        graphics.fill();
        this.rowLayouts.push(w=>{
            if(Math.abs(n.getComponent(UITransform).width-w)<.001)return;
            n.getComponent(UITransform).width=w;mid.getComponent(UITransform).width=w-left-right;
            start.setPosition((left-w)/2,0);end.setPosition((w-right)/2,0);
            graphics.clear();graphics.roundRect(-w/2,-height/2,w,height,radius);graphics.fill();
        });
        return n;
    }
    private alignRowEdge(node:Node,right=false){
        const {x,y}=node.position;
        this.rowLayouts.push(w=>node.setPosition(x+(right?1:-1)*(w-DETAIL_REFERENCE.bodyWidth)/2,y));
    }
    setModalTemplate(assets:ModalTemplateAssets|null,onBack:()=>void){
        if(assets&&!this.modal){
            const {top,bottom}=this.contentLayout.padding;
            this.modal=new ModalPanelSkin(this.root,assets,{width:equipmentDetailWidth(),height:DETAIL_HEIGHT+top+bottom,body:this.content,title:'装备详情',onClose:onBack});
            this.modal.template.heading.node.active=true;
        }
        this.modal?.setEnabled(!!assets);
    }
    layout(width:number,height:number,bottomInset=0){
        this.layoutWidth=width;this.layoutHeight=height;this.layoutBottomInset=bottomInset;
        const bounds=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const cssPerWorld=bounds?Math.min(bounds.width/width,bounds.height/height):1;
        const button=this.footerButton;
        const costHeight=this.purchasePrice?SHOP_COST_HEIGHT:0;
        const geometry=equipmentDetailModalLayout(width,height-bottomInset,cssPerWorld,this.contentLayout,height,button,costHeight);
        this.panelHeight=geometry.height;this.panelScale=geometry.scale;
        const {panelWidth,bodyWidth}=geometry;
        this.root.getComponent(UITransform).setContentSize(panelWidth,geometry.height);
        this.root.setScale(geometry.scale,geometry.scale,1);this.root.setPosition(0,geometry.centerY+bottomInset/2);
        if(this.modal?.enabled){
            this.modal.template.setPixelScale(geometry.scale*cssPerWorld);
            this.modal.template.resize(panelWidth,geometry.height,bodyWidth);
            this.modal.template.fillContent(this.content,bodyWidth);
            this.modal.template.sizeClose(geometry.closeSize,geometry.closeArtworkSize);
            this.modal.template.close.setPosition(0,(geometry.closeCenterY-geometry.centerY)/geometry.scale);
        }else this.content.setPosition(0,geometry.height/2-geometry.padding.top);
        this.contentLayout.padding={top:geometry.padding.top,bottom:geometry.padding.bottom,left:(panelWidth-bodyWidth)/2,right:(panelWidth-bodyWidth)/2};
        const offset=this.scroll.getScrollOffset().y,viewportHeight=geometry.attributeViewportHeight;
        this.viewport.setPosition(0,-DETAIL_REFERENCE.attributeTop-viewportHeight/2);
        const viewport=this.viewport.getComponent(UITransform);
        if(Math.abs(viewport.width-bodyWidth)>.001)this.layoutDivider(bodyWidth);
        viewport.setContentSize(bodyWidth,viewportHeight);
        this.attributeContent.getComponent(UITransform).width=bodyWidth;
        for(const layoutRow of this.rowLayouts)layoutRow(bodyWidth);
        this.attributeContent.getComponent(UITransform).height=Math.max(viewportHeight,this.contentLayout.attributeHeight);
        this.attributeContent.setPosition(0,viewportHeight/2);
        this.scroll.scrollToOffset(new Vec2(0,Math.min(Math.max(0,offset),Math.max(0,this.contentLayout.attributeHeight-viewportHeight))),0);
        this.actionRoot.setPosition(0,-DETAIL_REFERENCE.bodyTop-geometry.bodyHeight);
        const tray=this.actionRoot.getComponent(UITransform);tray.setAnchorPoint(.5,0);tray.setContentSize(bodyWidth,geometry.actionHeight);
        this.modal?.template.layoutActions(this.actionNodes,bodyWidth,0,this.actionNodes.length===2,'bottom',button);
        if(this.purchasePrice){
            this.purchasePrice.root.setPosition(0,geometry.actionHeight+costHeight/2);
            this.purchasePrice.layout(bodyWidth/SHOP_COST_SCALE,'center');
        }
    }
    bind(item:EquipmentItem,profile:AttributeProfile,actions:EquipmentDetailAction[],characterLevel:number){
        const changed=this.item?.id!==item.id;this.item=item;this.rows=equipmentDetailRows(item as DetailItem,profile);
        this.sections=equipmentDetailSections(item as DetailItem,profile);
        this.name.string=item.name;
        this.kind.string='部位：'+KIND_NAMES[item.kind];
        this.requiredLevel.node.active=this.sections.requiredLevel!==null;
        this.requiredLevel.string=this.sections.requiredLevel===null?'':'穿戴等级：'+this.sections.requiredLevel+'级';
        this.requiredLevel.color=canWearEquipment(item,characterLevel)?INK:new Color(164,49,28);
        this.cell.bind(item);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];this.rowLayouts=[];
        if(changed)this.messages.dismiss(this);
        this.setActions(actions);
        this.contentLayout=equipmentDetailContentLayout(this.sections.basic.length,this.sections.additional.length,false,this.actionNodes.length);
        this.heading('basic','基本属性',DETAIL_REFERENCE.basicHeading);
        this.renderRows('basic',this.sections.basic,DETAIL_REFERENCE.basicRow);
        if(this.contentLayout.additionalVisible){
            this.heading('additional','附加属性',this.contentLayout.additionalHeading);
            const headingY=DETAIL_REFERENCE.attributeTop-this.contentLayout.additionalHeading;
            const count=weaponAffixCount(item)??0;
            for(let i=0;i<count;i++){
                const bead=this.skin.icon('DetailAffixJade-'+i,this.attributeContent,'weapon-affix-jade',
                    497-DETAIL_WIDTH/2-16-i*36,headingY,32);
                this.alignRowEdge(bead,true);this.rowNodes.push(bead);
            }
            this.renderRows('additional',this.sections.additional,this.contentLayout.additionalRow);
        }
        if(this.layoutWidth)this.layout(this.layoutWidth,this.layoutHeight,this.layoutBottomInset);
        if(changed)this.scroll.scrollToOffset(new Vec2(0,0),0);
        this.modal?.sync();
    }
    private heading(id:string,title:string,sourceY:number){
        const accent=this.assets.image('DetailSectionAccent-'+id,this.attributeContent,'approved-section-accent',34.5-DETAIL_WIDTH/2,-(sourceY-DETAIL_REFERENCE.attributeTop),11,38);
        const heading=this.text('DetailSectionHeading-'+id,this.attributeContent,title,53-DETAIL_WIDTH/2,-(sourceY-DETAIL_REFERENCE.attributeTop),37,450);
        heading.node.getComponent(UITransform).setAnchorPoint(0,.5);heading.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.alignRowEdge(accent);this.alignRowEdge(heading.node);
        this.rowNodes.push(accent,heading.node);
    }
    private renderRows(id:string,rows:DetailSectionRow[],sourceY:number){
        if(!rows.length)return sourceY;
        rows.forEach((row,i)=>{
            const y=-(sourceY+i*DETAIL_REFERENCE.rowStep-DETAIL_REFERENCE.attributeTop),background=this.strip('DetailRow-'+id+'-'+row.key,this.attributeContent,'approved-row',0,y,489,54,20,17,14);
            const icon=statIcon(this.skin,'DetailStatIcon-'+id+'-'+row.key,this.attributeContent,row.key,65-DETAIL_WIDTH/2,y,43);
            const label=this.text('DetailLabel-'+id+'-'+row.key,this.attributeContent,row.label,106-DETAIL_WIDTH/2,y,34,210);
            label.node.getComponent(UITransform).setAnchorPoint(0,.5);label.horizontalAlign=Label.HorizontalAlign.LEFT;
            const value=this.text('DetailValue-'+id+'-'+row.key,this.attributeContent,row.value,497-DETAIL_WIDTH/2,y,36,235,id==='additional'?GREEN:INK);
            value.node.getComponent(UITransform).setAnchorPoint(1,.5);value.horizontalAlign=Label.HorizontalAlign.RIGHT;
            value.node.setScale(1,1,1);
            this.alignRowEdge(icon);this.alignRowEdge(label.node);this.alignRowEdge(value.node,true);
            this.rowNodes.push(background,icon,label.node,value.node);
        });
        return sourceY+(rows.length-1)*DETAIL_REFERENCE.rowStep;
    }
    private setActions(actions:EquipmentDetailAction[]){
        this.actions=actions;
        this.actionRoot.active=actions.length>0;
        for(const n of this.actionNodes){n.active=false;n.destroy();}this.actionNodes=[];
        if(this.purchasePrice){this.purchasePrice.root.active=false;this.purchasePrice.root.destroy();this.purchasePrice=null;}
        const footerButton=this.footerButton;
        actions.forEach(action=>{
            const node=uiNode(action.id,this.actionRoot);
            const button=popupFooterAction(node,this.skin.actions,action.label,action.run,{role:action.variant==='red'?'danger':'primary',
                button:footerButton});
            if(action.shopPurchase){
                button.label.node.setPosition(0,POPUP_THEME.shopPurchaseCaptionY);
                const row=uiNode('ShopDetailPrices',this.actionRoot);row.setScale(SHOP_COST_SCALE,SHOP_COST_SCALE,1);
                this.purchasePrice=new ShopPriceRow(row,this.skin,action.shopPurchase.price);
                this.purchasePrice.setWallet(action.shopPurchase.wallet);
            }
            this.styleText(button.label);this.actionNodes.push(node);
        });
    }
    showNotice(message:string,icon:ToastIcon='message'){this.messages.show(this,message,{icon});}
    stop(){this.scroll.stopAutoScroll();this.messages.dismiss(this);}
    snapshot(){return {revision:this.revision,notice:this.messages.textFor(this),itemId:this.item?.id||null,enhancementLevel:this.item?detailEnhancementLevel(this.item):0,
        informationAvailable:false,rows:this.rows,sections:this.sections,requiredLevel:this.sections.requiredLevel,scroll:this.scroll.getScrollOffset().y,
        design:{width:this.root.getComponent(UITransform).width,contentWidth:this.content.getComponent(UITransform).width,padding:this.contentLayout.padding,height:this.panelHeight,naturalHeight:this.contentLayout.naturalHeight+this.contentLayout.padding.top+this.contentLayout.padding.bottom,scale:this.panelScale,referenceOrigin:[REFERENCE_LEFT,REFERENCE_TOP],maxCanvasWidth:DETAIL_REFERENCE.maxCanvasWidth,additionalVisible:this.contentLayout.additionalVisible},
        name:this.name.string,type:this.kind.string,hero:{...DETAIL_ITEM_FRAME,visibleExtent:DETAIL_ICON_FIT_SIZE*BACKPACK_SUBJECT_RATIO*displayMultiplier('equipmentIcons')},
        actions:this.actions.map(a=>({id:a.id,label:a.label,variant:a.variant||'blue'}))};}
    destroy(){this.root.destroy();}
}
