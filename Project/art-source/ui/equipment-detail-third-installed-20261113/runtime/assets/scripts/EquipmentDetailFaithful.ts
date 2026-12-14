import { BlockInputEvents, Color, JsonAsset, Label, Mask, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { EquipmentCell, KIND_NAMES } from './EquipmentViews';
import { EquipmentItem } from './ProjectUIState';
import { DetailItem, DetailAttributeRow, DetailSectionRow, DetailSections, detailEnhancementLevel, equipmentDetailRows, equipmentDetailSections, EQUIPMENT_DETAIL_REVISION } from './EquipmentDetailModel';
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

/** Selected third design: live content mounted directly on the user's common modal. */
export class EquipmentDetailPanel {
    readonly root:Node;readonly content:Node;readonly design:Node;
    readonly revision=EQUIPMENT_DETAIL_REVISION;
    readonly viewport:Node;readonly scroll:ScrollView;readonly attributeContent:Node;
    readonly cell:EquipmentCell;
    private name:Label;private kind:Label;private enhancement:Label;private requiredLevel:Label;
    private rows:DetailAttributeRow[]=[];private rowNodes:Node[]=[];private item:DetailItem|null=null;
    private sections:DetailSections={basic:[],additional:[],requiredLevel:null};
    private actionRoot:Node;private actionNodes:Node[]=[];private actions:EquipmentDetailAction[]=[];private notice:Label;
    private modal:ModalPanelSkin;
    constructor(parent:Node,private skin:PopupSkin,private assets:EquipmentDetailAssets){
        this.root=uiNode('EquipmentDetailPopup',parent,0,0,616,776);this.root.addComponent(BlockInputEvents);
        this.content=uiNode('Content',this.root);this.design=uiNode('DetailContents',this.content,0,0,1066,1343);
        this.design.getComponent(UITransform).setAnchorPoint(.5,1);
        this.cell=new EquipmentCell(this.design,skin,'DetailItem',230,()=>{});this.cell.root.setPosition(-305,-230);
        this.name=this.label('DetailName','',395,158,575,76);
        this.name.enableWrapText=false;
        this.kind=this.label('DetailType','',395,248,575,50,new Color(116,66,29));
        this.requiredLevel=this.label('DetailRequiredLevel','',395,316,575,50,new Color(116,66,29));
        this.enhancement=this.label('DetailEnhancement','',835,158,155,50,new Color(0,82,149));
        const divider=assets.image('DetailIdentityDivider',this.design,'attribute-row',0,-404,894,3,true);
        divider.getComponent(Sprite).color=new Color(170,111,62,170);
        this.viewport=uiNode('DetailAttributeViewport',this.design,0,-748,910,600);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.attributeContent=uiNode('DetailAttributeContent',this.viewport,0,300,910,600);this.attributeContent.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.attributeContent;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.actionRoot=uiNode('DetailActions',this.design,0,-1190,894,160);
        this.notice=uiText('DetailNotice',this.design,'',0,-1098,50,894,new Color(151,63,29));this.notice.node.active=false;
    }
    private label(name:string,text:string,x:number,y:number,width:number,size:number,color=new Color(73,35,12)){
        const l=uiText(name,this.design,text,x-533,-y,size,width,color);l.node.getComponent(UITransform).setAnchorPoint(0,.5);
        l.horizontalAlign=Label.HorizontalAlign.LEFT;l.lineHeight=size*1.1;return l;
    }
    setModalTemplate(assets:ModalTemplateAssets|null,onBack:()=>void){
        if(assets&&!this.modal){
            this.modal=new ModalPanelSkin(this.root,assets,{width:1066,height:1343,title:'',onClose:onBack});
            this.modal.template.heading.node.active=false;
        }
        this.modal?.setEnabled(!!assets);
    }
    layout(width:number,height:number,centerY=0){
        if(this.modal?.enabled){
            this.root.getComponent(UITransform).setContentSize(1066,1343);this.modal.layout(width,height);
            this.root.setPosition(0,this.root.position.y+centerY);
            this.content.setPosition(0,1343/2);this.design.setScale(1,1,1);return;
        }
        this.root.setScale(1,1,1);
        const scale=Math.min(width/1066,height/1343);this.root.setPosition(0,centerY);
        this.root.getComponent(UITransform).setContentSize(1066*scale,1343*scale);
        this.content.setPosition(0,1343*scale/2);this.design.setScale(scale,scale,1);
    }
    bind(item:EquipmentItem,profile:AttributeProfile){
        const changed=this.item?.id!==item.id;this.item=item;this.rows=equipmentDetailRows(item as DetailItem,profile);
        this.sections=equipmentDetailSections(item as DetailItem,profile);
        this.name.string=item.name;const level=detailEnhancementLevel(item as DetailItem);
        this.name.node.getComponent(UITransform).width=level?430:575;
        this.enhancement.string=level?'+'+level:'';this.enhancement.node.active=!!level;
        this.kind.string='部位：'+KIND_NAMES[item.kind];
        this.requiredLevel.string='穿戴等级：'+(this.sections.requiredLevel===null?'待配置':this.sections.requiredLevel+'级');
        this.cell.bind(item);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];
        let y=this.section('basic','基本属性',this.sections.basic,34);
        y=this.section('additional','附加属性',this.sections.additional,y+58);
        this.attributeContent.getComponent(UITransform).height=Math.max(600,y+28);
        if(changed){this.scroll.scrollToOffset(new Vec2(0,0),0);this.showNotice('');}
        this.modal?.sync();
    }
    private section(id:string,title:string,rows:DetailSectionRow[],y:number){
        const accent=this.assets.image('DetailSectionAccent-'+id,this.attributeContent,'section-accent',-439,-y,18,60);
        const heading=uiText('DetailSectionHeading-'+id,this.attributeContent,title,-408,-y,58,790,new Color(91,49,19));
        heading.node.getComponent(UITransform).setAnchorPoint(0,.5);heading.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.rowNodes.push(accent,heading.node);
        y+=94;
        if(!rows.length){
            const empty=uiText('DetailAdditionalEmpty',this.attributeContent,'暂无附加属性',-402,-y,50,810,new Color(137,103,61));
            empty.node.getComponent(UITransform).setAnchorPoint(0,.5);empty.horizontalAlign=Label.HorizontalAlign.LEFT;
            this.rowNodes.push(empty.node);return y+48;
        }
        for(const row of rows){
            const background=this.assets.image('DetailRow-'+id+'-'+row.key,this.attributeContent,'attribute-row',0,-y,894,82,true);
            const label=uiText('DetailLabel-'+id+'-'+row.key,this.attributeContent,row.label,-402,-y,50,410,new Color(91,49,19));
            label.node.getComponent(UITransform).setAnchorPoint(0,.5);label.horizontalAlign=Label.HorizontalAlign.LEFT;
            const value=uiText('DetailValue-'+id+'-'+row.key,this.attributeContent,row.value,58,-y,54,344,
                id==='additional'?new Color(39,116,23):new Color(91,49,19));
            value.node.getComponent(UITransform).setAnchorPoint(0,.5);value.horizontalAlign=Label.HorizontalAlign.RIGHT;
            label.enableWrapText=value.enableWrapText=false;
            this.rowNodes.push(background,label.node,value.node);y+=96;
        }
        return y-48;
    }
    setActions(actions:EquipmentDetailAction[]){
        this.actions=actions;
        for(const n of this.actionNodes){n.active=false;n.destroy();}this.actionNodes=[];
        actions.forEach((action,i)=>{
            const width=actions.length===1?560:414,x=actions.length===1?0:-240+i*480;
            const node=this.assets.image(action.id,this.actionRoot,'button-'+(action.variant||'blue'),x,0,width,160,true);
            node.addComponent(BlockInputEvents);
            const label=uiText('Text',node,action.label,0,0,50,width-36,new Color(255,246,218));label.enableWrapText=false;
            label.enableOutline=true;label.outlineColor=action.variant==='red'?new Color(100,38,22):new Color(23,67,95);label.outlineWidth=2;
            tap(node,action.run);this.actionNodes.push(node);
        });
    }
    showNotice(message:string){this.notice.string=message;this.notice.node.active=!!message;}
    stop(){this.scroll.stopAutoScroll();this.showNotice('');}
    snapshot(){return {revision:this.revision,itemId:this.item?.id||null,enhancementLevel:this.item?detailEnhancementLevel(this.item):0,
        informationAvailable:false,rows:this.rows,sections:this.sections,requiredLevel:this.sections.requiredLevel,scroll:this.scroll.getScrollOffset().y,
        design:{width:1066,height:1343,scale:this.design.scale.x},name:this.name.string,type:this.kind.string,
        actions:this.actions.map(a=>({id:a.id,label:a.label,variant:a.variant||'blue'}))};}
    destroy(){this.root.destroy();}
}
