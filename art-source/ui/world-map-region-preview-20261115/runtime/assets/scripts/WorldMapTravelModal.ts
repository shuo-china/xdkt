import { resourceHeading, resourceAmount } from './ResourceSummary';
import { BlockInputEvents, Color, Graphics, JsonAsset, Label, Mask, Node, Sprite, SpriteFrame, Texture2D, Rect, Size, UITransform } from 'cc';
import { loadUI, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { ModalTemplate, ModalTemplateAssets, modalSlice } from './ModalTemplate';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';

/** Presentation only. Travel has no configured destination or price yet: never spend currency here. */
export class WorldMapTravelModal {
    readonly root:Node;readonly panel:Node;readonly template:ModalTemplate;
    private name:Label;private gold:Label;private yuanbao:Label;private message:Label;
    private resourcesHeading:Node;private resourcesRow:Node;
    private purple:SpriteFrame;private preview:Node;private defaultPreview:SpriteFrame;private currentPreview:SpriteFrame;
    private constructor(parent:Node,private assets:ModalTemplateAssets,private equipment:EquipmentDetailAssets,
        purple:SpriteFrame,icons:SpriteFrame[],preview:SpriteFrame,private wallet:()=>{gold:number;yuanbao:number}|null,onClose:()=>void){
        this.defaultPreview=preview;this.purple=purple;this.root=shade('WorldMapTravelOverlay',parent,1,1,145);
        this.panel=uiNode('WorldMapTravelPanel',this.root,0,0,928,1120);
        this.template=new ModalTemplate(this.panel,assets,'地图传送',onClose);this.template.resize(928,1120);
        const content=this.template.root;
        this.template.heading.color=new Color(75,32,10);this.template.heading.enableOutline=false;
        this.preview=uiNode('TravelMapPreview',content,0,265,804,260);const previewMask=this.preview.addComponent(Mask);previewMask.type=Mask.Type.GRAPHICS_STENCIL;const pg=previewMask.subComp as Graphics;pg.roundRect(-402,-130,804,260,32);pg.fill();
        const picture=uiNode('TravelMapPreviewArtwork',this.preview,0,0,804,260),ps=picture.addComponent(Sprite);ps.spriteFrame=preview;ps.sizeMode=Sprite.SizeMode.CUSTOM;picture.getComponent(UITransform).setContentSize(804,260);
        this.name=uiText('TravelMapName',content,'',0,40,78,790,new Color(89,43,19));
        this.name.node.getComponent(UITransform).setContentSize(790,110);
        this.resourcesHeading=uiNode('TravelResourcesHeadingGroup',content,0,-95);
        resourceHeading(this.resourcesHeading,'TravelResourcesHeading','消耗资源',0);
        this.resourcesRow=uiNode('TravelResourcesRow',content,0,-210);
        this.gold=resourceAmount(this.resourcesRow,'TravelGold',-310,0,purple,icons[0]);this.yuanbao=resourceAmount(this.resourcesRow,'TravelYuanbao',82,0,purple,icons[1]);
        this.message=uiText('TravelAvailability',content,'传送未开放 · 费用未配置',0,-480,27,760,new Color(143,99,65));
        // Identical three-part artwork and contour to EquipmentDetailFaithful's blue action.
        const button=uiNode('WorldMapTravelConfirm',content,0,-365,550,126);button.addComponent(BlockInputEvents);
        const left=26,right=27,w=550,h=126;
        equipment.image('ConfirmMiddle',button,'detail-button-middle',(left-right)/2,0,w-left-right,h);
        equipment.image('ConfirmLeft',button,'detail-button-left',-w/2+left/2,0,left,h);
        equipment.image('ConfirmRight',button,'detail-button-right',w/2-right/2,0,right,h);
        const mask=button.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;const g=mask.subComp as Graphics;
        const [sw,sh]=equipment.definition.buttonSize||[457,147];
        (equipment.definition.buttonMask as number[][]).forEach(([sx,sy],i)=>{const x=sx<left?sx:sx>sw-right?w-(sw-sx):left+(sx-left)*(w-left-right)/(sw-left-right);if(i)g.lineTo(x-w/2,h/2-sy*h/sh);else g.moveTo(x-w/2,h/2-sy*h/sh);});g.close();g.fill();
        const label=uiText('ConfirmLabel',button,'确认',0,1,62,440,new Color(255,246,218));label.enableOutline=true;label.outlineColor=new Color(23,67,95);label.outlineWidth=2;
        tap(button,()=>{this.refresh();this.message.string='传送未开放，暂不消耗资源';});
        this.root.active=false;
    }
    static async create(parent:Node,wallet:()=>{gold:number;yuanbao:number}|null,onClose:()=>void){
        const [assets,equipment,atlas,manifest,gold,yuanbao,previewTexture]=await Promise.all([ModalTemplateAssets.load(),EquipmentDetailAssets.load(),loadUI('art/popup-skin/spriteFrame',SpriteFrame),loadUI('data/popup-skin',JsonAsset),loadUI('art/pickup-feed-transparent/gold/spriteFrame',SpriteFrame),loadUI('art/pickup-feed-transparent/yuanbao/spriteFrame',SpriteFrame),loadUI('art/world-map-travel/centipede-preview/texture',Texture2D)]);
        const preview=new SpriteFrame();preview.reset({texture:previewTexture,rect:new Rect(0,0,previewTexture.width,previewTexture.height),originalSize:new Size(previewTexture.width,previewTexture.height)});preview.packable=false;
        return new WorldMapTravelModal(parent,assets,equipment,modalSlice(atlas,manifest.json.frames.purple.rect),[gold,yuanbao],preview,wallet,onClose);
    }
    refresh(){const money=this.wallet();this.gold.string='—/'+(money?money.gold:'—');this.yuanbao.string='—/'+(money?money.yuanbao:'—');}
    open(name:string,width:number,height:number,preview?:SpriteFrame,focusLandmark=false){
        this.currentPreview?.destroy();this.currentPreview=preview;
        const frame=preview||this.defaultPreview,picture=this.preview.getChildByName('TravelMapPreviewArtwork');
        // A complete landmark needs its own aspect ratio instead of a shallow, stretched map strip.
        const imageHeight=focusLandmark?330:260,imageWidth=focusLandmark?imageHeight*frame.rect.width/frame.rect.height:804;
        picture.getComponent(Sprite).spriteFrame=frame;picture.getComponent(UITransform).setContentSize(imageWidth,imageHeight);
        this.preview.getComponent(UITransform).setContentSize(imageWidth,imageHeight);this.preview.setPosition(0,395-imageHeight/2);
        const mask=this.preview.getComponent(Mask).subComp as Graphics;mask.clear();mask.roundRect(-imageWidth/2,-imageHeight/2,imageWidth,imageHeight,32);mask.fill();
        this.name.node.setPosition(0,focusLandmark?-15:40);
        this.resourcesHeading.setPosition(0,focusLandmark?-120:-95);this.resourcesRow.setPosition(0,focusLandmark?-225:-210);
        this.name.string=name;this.message.string='传送未开放 · 费用未配置';this.refresh();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.layout(width,height);
    }
    layout(width:number,height:number){
        resizeShade(this.root,width,height,145);
        // Only this destination dialog uses a close button attached to its bottom edge.
        const panel=this.panel.getComponent(UITransform),closeSize=52,gap=14;
        const scale=Math.max(.01,Math.min(width*.76/panel.width,360/panel.width,(height-48-closeSize-gap)/panel.height));
        this.panel.setScale(scale,scale,1);this.panel.setPosition(0,(closeSize+gap)/2);
        this.message.fontSize=Math.max(27,12/scale);this.message.lineHeight=this.message.fontSize*1.3;
        const close=this.template.close,localSize=closeSize/scale;
        close.getComponent(UITransform).setContentSize(localSize,localSize);
        close.getChildByName('ModalCloseArtwork').setScale(localSize/132,localSize/132,1);
        close.setPosition(0,-panel.height/2-(gap+closeSize/2)/scale);
    }
    close(){this.root.active=false;}
    destroy(){this.defaultPreview.destroy();this.currentPreview?.destroy();this.root.destroy();this.purple.destroy();this.assets.destroy();this.equipment.destroy();}
}
