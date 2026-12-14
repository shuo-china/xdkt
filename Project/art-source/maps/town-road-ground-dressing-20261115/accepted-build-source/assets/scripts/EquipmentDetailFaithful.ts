import { statIcon } from './StatIconSkin';
import { BlockInputEvents, Color, director, Director, Font, Graphics, JsonAsset, Label, Mask, Node, Rect, screen, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec2, view } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { KIND_NAMES } from './EquipmentViews';
import { EquipmentItem } from './ProjectUIState';
import { DetailItem, DetailAttributeRow, DetailSectionRow, DetailSections, detailEnhancementLevel, equipmentDetailRows, equipmentDetailSections, EQUIPMENT_DETAIL_REVISION } from './EquipmentDetailModel';
import { loadUI, PopupSkin, tap, uiNode, uiText } from './PopupSkin';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { backpackEquipmentIconLayout, BACKPACK_SUBJECT_RATIO } from './BackpackIconLayout';
import { DETAIL_REFERENCE, DETAIL_PADDING, DETAIL_OUTER_WIDTH, equipmentDetailContentLayout, equipmentDetailModalLayout } from './EquipmentDetailLayout';

export interface EquipmentDetailAction {id:string;label:string;variant?:'blue'|'red';run:()=>void;}

export class EquipmentDetailAssets {
    readonly frames:Record<string,SpriteFrame>={};
    definition:any;readonly font:Font=null;
    static async load(){
        const kit=new EquipmentDetailAssets();
        try{
            const definition=await loadUI('data/equipment-detail-faithful',JsonAsset);kit.definition=definition.json;
            if(kit.definition.font)(kit as any).font=await loadUI(kit.definition.font,Font);
            const entries=Object.entries(kit.definition.textures) as [string,string][];
            const textures:Record<string,Texture2D>={};
            await Promise.all(entries.map(async ([key,path])=>textures[key]=await loadUI(path,Texture2D)));
            for(const [key,d] of Object.entries(kit.definition.frames) as [string,any][]){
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
        const text=uiText('Text',n,label,0,0,28,146,new Color(255,246,218));text.enableWrapText=false;
        text.enableOutline=true;text.outlineColor=new Color(variant==='red'?100:23,variant==='red'?38:67,variant==='red'?22:95);text.outlineWidth=2;
        tap(n,run);return n;
    }
    destroy(){for(const frame of Object.values(this.frames))frame.destroy();}
}


const DETAIL_WIDTH=541,DETAIL_HEIGHT=740,REFERENCE_LEFT=0,REFERENCE_TOP=0;
const INK=new Color(77,36,10),GREEN=new Color(44,121,24);

/** Dedicated hero illustration: the reference's large display is independent of inventory cells. */
class DetailHero {
    readonly root:Node;private icon:Node;private portrait:Node;private serial=0;
    private frames=new Map<string,SpriteFrame>();
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets){
        this.root=uiNode('DetailItem',parent,129-DETAIL_WIDTH/2,-115,192,190);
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
        this.portrait=assets.image('ApprovedDetailPortrait',this.root,'hero-tianlong-compact',0,0,192,190);this.portrait.active=false;
        this.icon=uiNode('EquipmentIcon',this.root);this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.root.once(Node.EventType.NODE_DESTROYED,()=>{this.serial++;for(const f of this.frames.values())f.destroy();});
    }
    bind(item:EquipmentItem){
        const sprite=this.icon.getComponent(Sprite),serial=++this.serial;
        const portrait=this.assets.frames[this.assets.definition.portraits?.[item.catalogId||item.id]];
        this.portrait.active=!!portrait;this.icon.active=!portrait;
        if(portrait){this.portrait.getComponent(Sprite).spriteFrame=portrait;return;}
        sprite.spriteFrame=this.frames.get(item.texture)||this.skin.icons[item.catalogId||item.id];sprite.trim=false;
        const geometry=backpackEquipmentIconLayout(item,this.skin.equipmentDisplay,166/BACKPACK_SUBJECT_RATIO);
        this.icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);
        this.icon.setPosition(geometry.x,geometry.y);this.icon.angle=geometry.rotation;
        if(!this.frames.has(item.texture))void loadUI(item.texture+'/texture',Texture2D).then(texture=>{
            if(!this.root.isValid)return;
            let frame=this.frames.get(item.texture);
            if(!frame){frame=new SpriteFrame();frame.reset({texture,rect:new Rect(0,0,texture.width,texture.height),originalSize:new Size(texture.width,texture.height)});frame.packable=false;this.frames.set(item.texture,frame);}
            if(this.serial===serial)sprite.spriteFrame=frame;
        }).catch(error=>console.error('Equipment detail texture failed',item.id,error));
    }
}

/** Interior coordinates follow the user's latest 541 x 740 reference; the public shell stays unchanged. */
export class EquipmentDetailPanel {
    readonly root:Node;readonly content:Node;readonly design:Node;
    readonly revision='equipment-detail-padding-20261114';
    readonly viewport:Node;readonly scroll:ScrollView;readonly attributeContent:Node;readonly cell:DetailHero;
    private name:Label;private kind:Label;private enhancement:Label;private requiredLevel:Label;
    private rows:DetailAttributeRow[]=[];private rowNodes:Node[]=[];private item:DetailItem|null=null;
    private sections:DetailSections={basic:[],additional:[],requiredLevel:null};
    private actionRoot:Node;private actionNodes:Node[]=[];private actions:EquipmentDetailAction[]=[];private notice:Label;
    private modal:ModalPanelSkin;
    private layoutWidth=0;private layoutHeight=0;private layoutCenterY=0;private panelHeight=DETAIL_HEIGHT;private panelScale=1;
    private contentLayout=equipmentDetailContentLayout(1,0);
    private canvasCssSize='';
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets){
        this.root=uiNode('EquipmentDetailPopup',parent,0,0,DETAIL_OUTER_WIDTH,DETAIL_HEIGHT+DETAIL_PADDING.top+DETAIL_PADDING.bottom);this.root.addComponent(BlockInputEvents);
        this.content=uiNode('Content',this.root);this.design=uiNode('DetailContents',this.content,0,0,DETAIL_WIDTH,DETAIL_HEIGHT);
        this.design.getComponent(UITransform).setAnchorPoint(.5,1);
        this.cell=new DetailHero(this.design,skin,assets);this.cell.root.setScale(.88,.88,1);
        this.name=this.label('DetailName','',248,69,264,52);this.name.node.setScale(1.025,1,1);
        this.kind=this.label('DetailType','',249,125,265,30);this.kind.node.setScale(.93,1,1);
        this.requiredLevel=this.label('DetailRequiredLevel','',249,168,265,30);this.requiredLevel.node.setScale(.93,1,1);
        this.enhancement=this.label('DetailEnhancement','',452,69,66,27,new Color(0,82,149));
        const divider=uiNode('DetailIdentityDivider',this.design,0,-234.5).addComponent(Graphics);
        divider.strokeColor=new Color(222,158,98);divider.lineWidth=2.5;
        divider.moveTo(-241,0);divider.lineTo(-18,0);divider.moveTo(18,0);divider.lineTo(241,0);divider.stroke();
        divider.fillColor=new Color(255,178,59);divider.strokeColor=new Color(196,108,38);divider.lineWidth=1.5;
        divider.moveTo(0,9);divider.lineTo(9,0);divider.lineTo(0,-9);divider.lineTo(-9,0);divider.close();divider.fill();divider.stroke();
        this.viewport=uiNode('DetailAttributeViewport',this.design,0,-426.5,489,347);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.attributeContent=uiNode('DetailAttributeContent',this.viewport,0,173.5,489,347);this.attributeContent.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.attributeContent;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.actionRoot=uiNode('DetailActions',this.design,0,-682,489,96);
        this.notice=this.text('DetailNotice',this.design,'',0,-620,24,489,new Color(151,63,29));this.notice.node.active=false;
        const align=()=>{if(this.root.activeInHierarchy)this.syncCanvasSize();};
        director.on(Director.EVENT_BEFORE_DRAW,align);
        this.root.once(Node.EventType.NODE_DESTROYED,()=>director.off(Director.EVENT_BEFORE_DRAW,align));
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
        const label=uiText(name,parent,text,x,y,size,width,color);
        if(this.assets.font){label.font=this.assets.font;label.isBold=false;}
        label.lineHeight=size*1.15;label.enableWrapText=false;return label;
    }
    private label(name:string,text:string,x:number,y:number,width:number,size:number,color=INK){
        const l=this.text(name,this.design,text,x-REFERENCE_LEFT-DETAIL_WIDTH/2,-(y-REFERENCE_TOP),size,width,color);
        l.node.getComponent(UITransform).setAnchorPoint(0,.5);l.horizontalAlign=Label.HorizontalAlign.LEFT;return l;
    }
    private strip(name:string,parent:Node,prefix:string,x:number,y:number,width:number,height:number,left:number,right:number,radius:number){
        const n=uiNode(name,parent,x,y,width,height);
        this.assets.image(name+'-Middle',n,prefix+'-middle',(left-right)/2,0,width-left-right,height);
        this.assets.image(name+'-Left',n,prefix+'-left',-width/2+left/2,0,left,height);
        this.assets.image(name+'-Right',n,prefix+'-right',width/2-right/2,0,right,height);
        const mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const graphics=mask.subComp as Graphics;graphics.clear();
        const contour=this.assets.definition.buttonMask as number[][];
        if(prefix==='detail-button'&&contour?.length){
            const [sourceWidth,sourceHeight]=this.assets.definition.buttonSize||[457,147];
            contour.forEach(([sx,sy],i)=>{
                const dx=sx<left?sx:sx>sourceWidth-right?width-(sourceWidth-sx):left+(sx-left)*(width-left-right)/(sourceWidth-left-right);
                const dy=height/2-sy*height/sourceHeight;
                if(i===0)graphics.moveTo(dx-width/2,dy);else graphics.lineTo(dx-width/2,dy);
            });graphics.close();
        }else graphics.roundRect(-width/2,-height/2,width,height,radius);
        graphics.fill();
        return n;
    }
    setModalTemplate(assets:ModalTemplateAssets|null,onBack:()=>void){
        if(assets&&!this.modal){
            this.modal=new ModalPanelSkin(this.root,assets,{width:DETAIL_OUTER_WIDTH,height:DETAIL_HEIGHT+DETAIL_PADDING.top+DETAIL_PADDING.bottom,title:'装备详情',onClose:onBack});
            this.modal.template.heading.node.active=true;
        }
        this.modal?.setEnabled(!!assets);
    }
    layout(width:number,height:number,centerY=0){
        this.layoutWidth=width;this.layoutHeight=height;this.layoutCenterY=centerY;
        const bounds=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const canvas=this.root.scene?.getChildByName('Canvas')?.getComponent(UITransform);
        const cssPerWorld=bounds?Math.min(bounds.width/width,bounds.height/(canvas?.height||height)):1;
        const geometry=equipmentDetailModalLayout(width,height,cssPerWorld,this.contentLayout.naturalHeight);
        this.panelHeight=geometry.height;this.panelScale=geometry.scale;
        this.root.getComponent(UITransform).setContentSize(DETAIL_OUTER_WIDTH,geometry.height);
        if(this.modal?.enabled){
            this.modal.template.resize(DETAIL_OUTER_WIDTH,geometry.height);
            const close=this.modal.template.close,t=close.getComponent(UITransform);t.setContentSize(geometry.closeSize,geometry.closeSize);
            close.getChildByName('ModalCloseArtwork').setScale(geometry.closeSize/132,geometry.closeSize/132,1);
            close.setPosition(0,(geometry.closeCenterY-geometry.centerY)/geometry.scale);
        }
        this.root.setScale(geometry.scale,geometry.scale,1);this.root.setPosition(0,geometry.centerY+centerY);
        this.content.setPosition((DETAIL_PADDING.left-DETAIL_PADDING.right)/2,geometry.height/2-DETAIL_PADDING.top);this.design.setScale(1,1,1);
        const offset=this.scroll.getScrollOffset().y,viewportHeight=geometry.attributeViewportHeight;
        this.viewport.setPosition(0,-DETAIL_REFERENCE.attributeTop-viewportHeight/2);
        this.viewport.getComponent(UITransform).height=viewportHeight;
        this.attributeContent.getComponent(UITransform).height=Math.max(viewportHeight,this.contentLayout.attributeHeight);
        this.attributeContent.setPosition(0,viewportHeight/2);
        this.scroll.scrollToOffset(new Vec2(0,Math.min(Math.max(0,offset),Math.max(0,this.contentLayout.attributeHeight-viewportHeight))),0);
        this.actionRoot.setPosition(0,-geometry.actionY);this.actionRoot.getComponent(UITransform).height=geometry.actionHeight;
        for(const action of this.actionNodes)action.getComponent(UITransform).height=geometry.actionHeight;
        this.notice.node.setPosition(0,-geometry.actionY+68);
    }
    bind(item:EquipmentItem,profile:AttributeProfile){
        const changed=this.item?.id!==item.id;this.item=item;this.rows=equipmentDetailRows(item as DetailItem,profile);
        this.sections=equipmentDetailSections(item as DetailItem,profile);
        const referenceLevel=this.assets.definition.displayLevels?.[item.catalogId||item.id];
        if(this.sections.requiredLevel===null&&Number.isInteger(referenceLevel)&&referenceLevel>=0)this.sections.requiredLevel=referenceLevel;
        this.name.string=item.name;const level=detailEnhancementLevel(item as DetailItem);
        this.name.node.getComponent(UITransform).width=level?194:264;
        this.enhancement.string=level?'+'+level:'';this.enhancement.node.active=!!level;
        this.kind.string='部位：'+KIND_NAMES[item.kind];
        this.requiredLevel.string='穿戴等级：'+(this.sections.requiredLevel===null?'待配置':this.sections.requiredLevel+'级');
        this.cell.bind(item);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];
        this.contentLayout=equipmentDetailContentLayout(this.sections.basic.length,this.sections.additional.length,this.notice.node.active);
        this.heading('basic','基本属性',DETAIL_REFERENCE.basicHeading);
        this.renderRows('basic',this.sections.basic,DETAIL_REFERENCE.basicRow);
        if(this.contentLayout.additionalVisible){
            this.heading('additional','附加属性',this.contentLayout.additionalHeading);
            this.renderRows('additional',this.sections.additional,this.contentLayout.additionalRow);
        }
        if(this.layoutWidth)this.layout(this.layoutWidth,this.layoutHeight,this.layoutCenterY);
        if(changed){this.scroll.scrollToOffset(new Vec2(0,0),0);this.showNotice('');}
        this.modal?.sync();
    }
    private heading(id:string,title:string,sourceY:number){
        const accent=this.assets.image('DetailSectionAccent-'+id,this.attributeContent,'approved-section-accent',34.5-DETAIL_WIDTH/2,-(sourceY-DETAIL_REFERENCE.attributeTop),11,38);
        const heading=this.text('DetailSectionHeading-'+id,this.attributeContent,title,53-DETAIL_WIDTH/2,-(sourceY-DETAIL_REFERENCE.attributeTop),37,450);
        heading.node.getComponent(UITransform).setAnchorPoint(0,.5);heading.horizontalAlign=Label.HorizontalAlign.LEFT;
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
            this.rowNodes.push(background,icon,label.node,value.node);
        });
        return sourceY+(rows.length-1)*DETAIL_REFERENCE.rowStep;
    }
    setActions(actions:EquipmentDetailAction[]){
        this.actions=actions;
        for(const n of this.actionNodes){n.active=false;n.destroy();}this.actionNodes=[];
        actions.forEach((action,i)=>{
            const width=actions.length===1?280:220,x=actions.length===1?-.5:-128+i*256;
            const node=uiNode(action.id,this.actionRoot,x,0,width,96);node.addComponent(BlockInputEvents);
            if(action.variant==='red')this.assets.image(action.id+'-Artwork',node,'button-red',0,0,width,84,true);
            else this.strip(action.id+'-Artwork',node,'detail-button',0,0,width,84,26,27,21);
            const label=this.text('Text',node,action.label,0,0,44,width-26,new Color(255,246,218));
            label.enableOutline=true;label.outlineColor=action.variant==='red'?new Color(100,38,22):new Color(23,67,95);label.outlineWidth=2;
            tap(node,action.run);this.actionNodes.push(node);
        });
        if(this.layoutWidth)this.layout(this.layoutWidth,this.layoutHeight,this.layoutCenterY);
    }
    showNotice(message:string){this.notice.string=message;this.notice.node.active=!!message;this.contentLayout=equipmentDetailContentLayout(this.sections.basic.length,this.sections.additional.length,!!message);if(this.layoutWidth)this.layout(this.layoutWidth,this.layoutHeight,this.layoutCenterY);}
    stop(){this.scroll.stopAutoScroll();this.showNotice('');}
    snapshot(){return {revision:this.revision,itemId:this.item?.id||null,enhancementLevel:this.item?detailEnhancementLevel(this.item):0,
        informationAvailable:false,rows:this.rows,sections:this.sections,requiredLevel:this.sections.requiredLevel,scroll:this.scroll.getScrollOffset().y,
        design:{width:DETAIL_OUTER_WIDTH,contentWidth:DETAIL_WIDTH,padding:DETAIL_PADDING,height:this.panelHeight,naturalHeight:this.contentLayout.naturalHeight+DETAIL_PADDING.top+DETAIL_PADDING.bottom,scale:this.panelScale,referenceOrigin:[REFERENCE_LEFT,REFERENCE_TOP],maxCanvasWidth:.72,additionalVisible:this.contentLayout.additionalVisible},
        name:this.name.string,type:this.kind.string,hero:{width:192,height:190,visibleExtent:166},
        actions:this.actions.map(a=>({id:a.id,label:a.label,variant:a.variant||'blue'}))};}
    destroy(){this.root.destroy();}
}
