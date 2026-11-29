import { BlockInputEvents, Color, JsonAsset, Label, Mask, Node, Rect, RichText, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { EquipmentCell, KIND_NAMES } from './EquipmentViews';
import { EquipmentItem } from './ProjectUIState';
import { DetailItem, DetailAttributeRow, detailEnhancementLevel, equipmentDetailRows, EQUIPMENT_DETAIL_REVISION } from './EquipmentDetailModel';
import { loadUI, PopupSkin, tap, uiNode, uiText } from './PopupSkin';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

export interface EquipmentDetailAction {id:string;label:string;variant?:'blue'|'red';run:()=>void;}

export class EquipmentDetailAssets {
    readonly frames:Record<string,SpriteFrame>={};
    definition:any;
    static async load(){
        const kit=new EquipmentDetailAssets();
        try{
            const definition=await loadUI('data/equipment-detail-faithful',JsonAsset);kit.definition=definition.json;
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

/** Live attributes with contextual actions in the detail footer. */
export class EquipmentDetailPanel {
    readonly root:Node;readonly content:Node;readonly design:Node;
    readonly revision=EQUIPMENT_DETAIL_REVISION;
    readonly viewport:Node;readonly scroll:ScrollView;readonly attributeContent:Node;
    readonly cell:EquipmentCell;
    private name:Label;private kind:Label;private enhancement:Label;private badge:Node;
    private rows:DetailAttributeRow[]=[];private rowNodes:Node[]=[];private item:DetailItem|null=null;
    private actionRoot:Node;private actionNodes:Node[]=[];private actions:EquipmentDetailAction[]=[];private notice:Label;
    private modal:ModalPanelSkin;
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets){
        this.root=uiNode('EquipmentDetailPopup',parent,0,0,616,776);this.root.addComponent(BlockInputEvents);
        this.content=uiNode('Content',this.root);this.design=uiNode('DetailContents',this.content,0,0,1066,1343);
        this.design.getComponent(UITransform).setAnchorPoint(.5,1);
        for(const [key,d] of Object.entries(assets.definition.frames) as [string,any][]){
            if(!d.target)continue;const [x,y,w,h]=d.target;
            assets.image('DetailArtwork-'+key,this.design,key,x+w/2-533,-y-h/2,w,h);
        }
        this.cell=new EquipmentCell(this.design,skin,'DetailItem',230,()=>{});this.cell.root.setPosition(191-533,-312);
        this.name=this.label('DetailName','',348,265,650,86);
        this.name.enableWrapText=false;
        this.kind=this.label('DetailType','',348,357,650,60,new Color(140,77,39));
        this.enhancement=this.label('DetailEnhancement','',890,265,130,80,new Color(0,104,187));
        this.badge=assets.image('DetailExceptionalBadge',this.design,'exceptional-badge',798-533,-357,144,144*66/148);
        this.viewport=uiNode('DetailAttributeViewport',this.design,0,-825,910,535);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.attributeContent=uiNode('DetailAttributeContent',this.viewport,0,267.5,910,535);this.attributeContent.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.attributeContent;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.actionRoot=uiNode('DetailActions',this.design,0,-1207,1066,140);
        this.notice=uiText('DetailNotice',this.design,'',0,-1120,32,950,new Color(151,63,29));this.notice.node.active=false;
    }
    private label(name:string,text:string,x:number,y:number,width:number,size:number,color=new Color(73,35,12)){
        const l=uiText(name,this.design,text,x-533,-y,size,width,color);l.node.getComponent(UITransform).setAnchorPoint(0,.5);
        l.horizontalAlign=Label.HorizontalAlign.LEFT;l.lineHeight=size*1.1;return l;
    }
    setModalTemplate(assets:ModalTemplateAssets|null,onBack:()=>void){
        if(assets&&!this.modal){
            this.modal=new ModalPanelSkin(this.root,assets,{width:1066,height:1343,title:'装备详情',onClose:onBack,
                hide:['DetailArtwork-*'],lightText:['DetailName','DetailType','DetailEnhancement','DetailNotice','DetailLabel-*']});
            uiText('ModalAttributeHeading',this.modal.template.root,'属性',0,1343/2-503,40,500,new Color(91,49,19));
        }
        this.modal?.setEnabled(!!assets);
        this.actionRoot.setPosition(0,assets?-1183:-1207);
    }
    layout(width:number,height:number,centerY=0){
        if(this.modal?.enabled){
            this.root.getComponent(UITransform).setContentSize(1066,1343);this.modal.layout(width,height);
            this.content.setPosition(0,1343/2);this.design.setScale(1,1,1);return;
        }
        this.root.setScale(1,1,1);
        const scale=Math.min(width/1066,height/1343);this.root.setPosition(0,centerY);
        this.root.getComponent(UITransform).setContentSize(1066*scale,1343*scale);
        this.content.setPosition(0,1343*scale/2);this.design.setScale(scale,scale,1);
    }
    bind(item:EquipmentItem,profile:AttributeProfile){
        const changed=this.item?.id!==item.id;this.item=item;this.rows=equipmentDetailRows(item as DetailItem,profile);
        this.name.string=item.name;const level=detailEnhancementLevel(item as DetailItem);
        this.name.node.getComponent(UITransform).width=level?536:650;
        this.enhancement.string=level?'+'+level:'';this.enhancement.node.active=!!level;
        // Creator's loose spread transform treats a string as one array entry.
        const estimate=Math.min(536,Array.from(item.name).reduce((n,c)=>n+(c.charCodeAt(0)>255?86:50),0));
        this.enhancement.node.setPosition(348+estimate+20-533,-265);
        this.kind.string=[KIND_NAMES[item.kind],item.kind==='bloodstone'?'第 '+item.rank+' 阶':item.tier].filter(Boolean).join(' · ');
        this.badge.active=this.rows.some(r=>r.parts.some(p=>p.exceptional));
        this.kind.node.getComponent(UITransform).width=this.badge.active?408:650;
        this.cell.bind(item);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];
        this.rows.forEach((row,i)=>{
            const y=-48-i*90;
            const label=uiText('DetailLabel-'+row.key,this.attributeContent,row.label,103-533,y,62,350,new Color(73,35,12));
            label.horizontalAlign=Label.HorizontalAlign.LEFT;label.node.getComponent(UITransform).setAnchorPoint(0,.5);
            const node=uiNode('DetailValue-'+row.key,this.attributeContent,490-533,y-20,520,80),rich=node.addComponent(RichText);
            node.getComponent(UITransform).setAnchorPoint(0,.5);rich.fontFamily='Microsoft YaHei';rich.fontSize=66;rich.lineHeight=80;
            rich.horizontalAlign=RichText.HorizontalAlign.LEFT;rich.handleTouchEvent=false;
            const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
            rich.string='<b>'+row.parts.map(p=>p.exceptional?'<color=#2d8611><size=57>'+escape(p.text)+'</size></color>':'<color=#49230c>'+escape(p.text)+'</color>').join('')+'</b>';
            this.rowNodes.push(label.node,node);
        });
        this.attributeContent.getComponent(UITransform).height=Math.max(535,this.rows.length*90+22);
        if(changed){this.scroll.scrollToOffset(new Vec2(0,0),0);this.showNotice('');}
        this.modal?.sync();
    }
    setActions(actions:EquipmentDetailAction[]){
        this.actions=actions;
        for(const n of this.actionNodes){n.active=false;n.destroy();}this.actionNodes=[];
        actions.forEach((action,i)=>this.actionNodes.push(this.assets.button(action.id,this.actionRoot,action.label,
            actions.length===1?300:-300+i*600,0,1066/650,action.run,action.variant)));
    }
    showNotice(message:string){this.notice.string=message;this.notice.node.active=!!message;}
    stop(){this.scroll.stopAutoScroll();this.showNotice('');}
    snapshot(){return {revision:this.revision,itemId:this.item?.id||null,enhancementLevel:this.item?detailEnhancementLevel(this.item):0,
        informationAvailable:false,rows:this.rows,scroll:this.scroll.getScrollOffset().y,
        design:{width:1066,height:1343,scale:this.design.scale.x},name:this.name.string,type:this.kind.string,
        actions:this.actions.map(a=>({id:a.id,label:a.label,variant:a.variant||'blue'}))};}
    destroy(){this.root.destroy();}
}
