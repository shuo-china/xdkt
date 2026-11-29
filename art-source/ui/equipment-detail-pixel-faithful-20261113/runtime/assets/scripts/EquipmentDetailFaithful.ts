import { BlockInputEvents, Color, Font, Graphics, JsonAsset, Label, Mask, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { KIND_NAMES } from './EquipmentViews';
import { EquipmentItem } from './ProjectUIState';
import { DetailItem, DetailAttributeRow, DetailSectionRow, DetailSections, detailEnhancementLevel, equipmentDetailRows, equipmentDetailSections, EQUIPMENT_DETAIL_REVISION } from './EquipmentDetailModel';
import { loadUI, PopupSkin, tap, uiNode, uiText } from './PopupSkin';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { backpackEquipmentIconLayout, BACKPACK_SUBJECT_RATIO } from './BackpackIconLayout';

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


const DETAIL_WIDTH=892,DETAIL_HEIGHT=1248,REFERENCE_LEFT=43,REFERENCE_TOP=260;
const INK=new Color(77,36,10),GREEN=new Color(44,121,24);

/** Dedicated hero illustration: the reference's large display is independent of inventory cells. */
class DetailHero {
    readonly root:Node;private icon:Node;private portrait:Node;private serial=0;
    private frames=new Map<string,SpriteFrame>();
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets){
        this.root=uiNode('DetailItem',parent,259-REFERENCE_LEFT-DETAIL_WIDTH/2,-(456-REFERENCE_TOP),314,306);
        const pieces:[string,number,number,number,number][]=[
            ['hero-center',0,0,266,258],
            ['hero-tl',-145,141,24,24],['hero-tr',145,141,24,24],
            ['hero-bl',-145,-141,24,24],['hero-br',145,-141,24,24],
            ['hero-top',0,141,266,24],['hero-bottom',0,-141,266,24],
            ['hero-left',-145,0,24,258],['hero-right',145,0,24,258]
        ];
        for(const [key,x,y,w,h]of pieces)assets.image('DetailHero-'+key,this.root,key,x,y,w,h);
        const mask=this.root.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const graphics=mask.subComp as Graphics;graphics.clear();graphics.roundRect(-157,-153,314,306,32);graphics.fill();
        this.portrait=assets.image('ApprovedDetailPortrait',this.root,'hero-tianlong',0,0,314,306);this.portrait.active=false;
        this.icon=uiNode('EquipmentIcon',this.root);this.icon.addComponent(Sprite).sizeMode=Sprite.SizeMode.CUSTOM;
        this.root.once(Node.EventType.NODE_DESTROYED,()=>{this.serial++;for(const f of this.frames.values())f.destroy();});
    }
    bind(item:EquipmentItem){
        const sprite=this.icon.getComponent(Sprite),serial=++this.serial;
        const portrait=this.assets.frames[this.assets.definition.portraits?.[item.catalogId||item.id]];
        this.portrait.active=!!portrait;this.icon.active=!portrait;
        if(portrait){this.portrait.getComponent(Sprite).spriteFrame=portrait;return;}
        sprite.spriteFrame=this.frames.get(item.texture)||this.skin.icons[item.catalogId||item.id];sprite.trim=false;
        const geometry=backpackEquipmentIconLayout(item,this.skin.equipmentDisplay,266/BACKPACK_SUBJECT_RATIO);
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

/** All interior coordinates are measured directly in the selected 977 x 1610 reference. */
export class EquipmentDetailPanel {
    readonly root:Node;readonly content:Node;readonly design:Node;
    readonly revision='equipment-detail-pixel-faithful-20261113';
    readonly viewport:Node;readonly scroll:ScrollView;readonly attributeContent:Node;readonly cell:DetailHero;
    private name:Label;private kind:Label;private enhancement:Label;private requiredLevel:Label;
    private rows:DetailAttributeRow[]=[];private rowNodes:Node[]=[];private item:DetailItem|null=null;
    private sections:DetailSections={basic:[],additional:[],requiredLevel:null};
    private actionRoot:Node;private actionNodes:Node[]=[];private actions:EquipmentDetailAction[]=[];private notice:Label;
    private modal:ModalPanelSkin;
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets){
        this.root=uiNode('EquipmentDetailPopup',parent,0,0,DETAIL_WIDTH,DETAIL_HEIGHT);this.root.addComponent(BlockInputEvents);
        this.content=uiNode('Content',this.root);this.design=uiNode('DetailContents',this.content,0,0,DETAIL_WIDTH,DETAIL_HEIGHT);
        this.design.getComponent(UITransform).setAnchorPoint(.5,1);
        this.cell=new DetailHero(this.design,skin,assets);
        this.name=this.label('DetailName','',451,379,410,82);this.name.node.setScale(1.025,1,1);
        this.kind=this.label('DetailType','',488,474,400,44);this.kind.node.setScale(.93,1,1);
        this.requiredLevel=this.label('DetailRequiredLevel','',488,546,400,44);this.requiredLevel.node.setScale(.93,1,1);
        this.enhancement=this.label('DetailEnhancement','',775,379,110,43,new Color(0,82,149));
        assets.image('DetailIdentityDivider',this.design,'divider',489-REFERENCE_LEFT-DETAIL_WIDTH/2,-(651.5-REFERENCE_TOP),784,7);
        this.viewport=uiNode('DetailAttributeViewport',this.design,0,-(968-REFERENCE_TOP),800,572);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.attributeContent=uiNode('DetailAttributeContent',this.viewport,0,286,800,572);this.attributeContent.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.attributeContent;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.actionRoot=uiNode('DetailActions',this.design,0,-(1385-REFERENCE_TOP),800,160);
        this.notice=this.text('DetailNotice',this.design,'',0,-(1281-REFERENCE_TOP),40,800,new Color(151,63,29));this.notice.node.active=false;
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
            contour.forEach(([sx,sy],i)=>{
                const dx=sx<40?sx:sx>417?width-(457-sx):40+(sx-40)*(width-80)/377;
                if(i===0)graphics.moveTo(dx-width/2,height/2-sy);else graphics.lineTo(dx-width/2,height/2-sy);
            });graphics.close();
        }else graphics.roundRect(-width/2,-height/2,width,height,radius);
        graphics.fill();
        return n;
    }
    setModalTemplate(assets:ModalTemplateAssets|null,onBack:()=>void){
        if(assets&&!this.modal){
            this.modal=new ModalPanelSkin(this.root,assets,{width:DETAIL_WIDTH,height:DETAIL_HEIGHT,title:'',onClose:onBack});
            this.modal.template.heading.node.active=false;
        }
        this.modal?.setEnabled(!!assets);
    }
    layout(width:number,height:number,centerY=0){
        if(this.modal?.enabled){
            this.root.getComponent(UITransform).setContentSize(DETAIL_WIDTH,DETAIL_HEIGHT);
            const fullScale=this.modal.layout(width,height),scale=Math.min(fullScale,width*.84/DETAIL_WIDTH);
            // Retain the public shell and its >=44 CSS px return control while narrowing this instance.
            const close=this.modal.template.close,t=close.getComponent(UITransform),size=t.width*fullScale/scale;
            t.setContentSize(size,size);close.getChildByName('ModalCloseArtwork').setScale(size/132,size/132,1);
            close.setPosition(0,-DETAIL_HEIGHT/2-18-size/2);
            this.root.setScale(scale,scale,1);this.root.setPosition(0,(size+18)*scale/2+centerY);
            this.content.setPosition(0,DETAIL_HEIGHT/2);this.design.setScale(1,1,1);return;
        }
        const scale=Math.min(width*.84/DETAIL_WIDTH,height/DETAIL_HEIGHT);
        this.root.setScale(scale,scale,1);this.root.setPosition(0,centerY);
        this.content.setPosition(0,DETAIL_HEIGHT/2);this.design.setScale(1,1,1);
    }
    bind(item:EquipmentItem,profile:AttributeProfile){
        const changed=this.item?.id!==item.id;this.item=item;this.rows=equipmentDetailRows(item as DetailItem,profile);
        this.sections=equipmentDetailSections(item as DetailItem,profile);
        this.name.string=item.name;const level=detailEnhancementLevel(item as DetailItem);
        this.name.node.getComponent(UITransform).width=level?290:410;
        this.enhancement.string=level?'+'+level:'';this.enhancement.node.active=!!level;
        this.kind.string='部位：'+KIND_NAMES[item.kind];
        this.requiredLevel.string='穿戴等级：'+(this.sections.requiredLevel===null?'待配置':this.sections.requiredLevel+'级');
        this.cell.bind(item);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];
        this.heading('basic','基本属性',724);
        this.renderRows('basic',this.sections.basic,811);
        const offset=(Math.max(1,this.sections.basic.length)-1)*91;
        this.heading('additional','附加属性',939+offset);
        const end=this.renderRows('additional',this.sections.additional,1025+offset);
        this.attributeContent.getComponent(UITransform).height=Math.max(572,end-682+42);
        if(changed){this.scroll.scrollToOffset(new Vec2(0,0),0);this.showNotice('');}
        this.modal?.sync();
    }
    private heading(id:string,title:string,sourceY:number){
        const accent=this.assets.image('DetailSectionAccent-'+id,this.attributeContent,'section-accent',103.5-489,-(sourceY-682),17,62);
        const heading=this.text('DetailSectionHeading-'+id,this.attributeContent,title,135-489,-(sourceY-682),56,700);
        heading.node.getComponent(UITransform).setAnchorPoint(0,.5);heading.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.rowNodes.push(accent,heading.node);
    }
    private renderRows(id:string,rows:DetailSectionRow[],sourceY:number){
        if(!rows.length){
            const empty=this.text('DetailAdditionalEmpty',this.attributeContent,'暂无附加属性',131-489,-(sourceY-682),50,730,new Color(137,103,61));
            empty.node.getComponent(UITransform).setAnchorPoint(0,.5);empty.horizontalAlign=Label.HorizontalAlign.LEFT;
            this.rowNodes.push(empty.node);return sourceY;
        }
        rows.forEach((row,i)=>{
            const y=-(sourceY+i*91-682),background=this.strip('DetailRow-'+id+'-'+row.key,this.attributeContent,'row',0,y,798,81,32,21,18);
            const label=this.text('DetailLabel-'+id+'-'+row.key,this.attributeContent,row.label,131-489,y,50,370);
            label.node.getComponent(UITransform).setAnchorPoint(0,.5);label.horizontalAlign=Label.HorizontalAlign.LEFT;
            const value=this.text('DetailValue-'+id+'-'+row.key,this.attributeContent,row.value,860-489,y,id==='additional'?54:52,372,id==='additional'?GREEN:INK);
            value.node.getComponent(UITransform).setAnchorPoint(1,.5);value.horizontalAlign=Label.HorizontalAlign.RIGHT;
            if(id==='basic')value.node.setScale(1.09,1,1);
            this.rowNodes.push(background,label.node,value.node);
        });
        return sourceY+(rows.length-1)*91;
    }
    setActions(actions:EquipmentDetailAction[]){
        this.actions=actions;
        for(const n of this.actionNodes){n.active=false;n.destroy();}this.actionNodes=[];
        actions.forEach((action,i)=>{
            const width=actions.length===1?457:360,x=actions.length===1?-1:-210+i*420;
            const node=uiNode(action.id,this.actionRoot,x,0,width,160);node.addComponent(BlockInputEvents);
            if(action.variant==='red')this.assets.image(action.id+'-Artwork',node,'button-red',0,0,width,147,true);
            else this.strip(action.id+'-Artwork',node,'detail-button',0,0,width,147,40,40,34);
            const label=this.text('Text',node,action.label,0,0,70,width-42,new Color(255,246,218));
            label.enableOutline=true;label.outlineColor=action.variant==='red'?new Color(100,38,22):new Color(23,67,95);label.outlineWidth=3;
            tap(node,action.run);this.actionNodes.push(node);
        });
    }
    showNotice(message:string){this.notice.string=message;this.notice.node.active=!!message;}
    stop(){this.scroll.stopAutoScroll();this.showNotice('');}
    snapshot(){return {revision:this.revision,itemId:this.item?.id||null,enhancementLevel:this.item?detailEnhancementLevel(this.item):0,
        informationAvailable:false,rows:this.rows,sections:this.sections,requiredLevel:this.sections.requiredLevel,scroll:this.scroll.getScrollOffset().y,
        design:{width:DETAIL_WIDTH,height:DETAIL_HEIGHT,scale:this.design.scale.x,referenceOrigin:[REFERENCE_LEFT,REFERENCE_TOP],maxCanvasWidth:.84},
        name:this.name.string,type:this.kind.string,hero:{width:314,height:306,visibleExtent:266},
        actions:this.actions.map(a=>({id:a.id,label:a.label,variant:a.variant||'blue'}))};}
    destroy(){this.root.destroy();}
}
