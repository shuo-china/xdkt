import { RESOURCE_HEADING_HEIGHT, RESOURCE_ROW_HEIGHT, resourcePixelsPerUnit, resourceHeading, resourceAmount, centerResourceAmounts, setResourceValue, layoutResourceFooter } from './ResourceSummary';
import { payableCurrency } from './CurrencyFormat';
import { TopMessageToast } from './TopMessageToast';
import { CURRENCY_ART } from './CurrencyArt';
import { Color, Graphics, JsonAsset, Label, Mask, Node, Sprite, SpriteFrame, UITransform, Vec3 } from 'cc';
import { loadUI, resizeShade, setActionCaption, shade, uiNode, uiText, popupFooterAction, loadActionFrames, ActionFrames } from './PopupSkin';
import { ModalTemplate, ModalTemplateAssets, modalSlice } from './ModalTemplate';
import { modalContentWidth, travelModalLayout } from './PopupPresentation';

export type WorldMapTravel=(target:string,cost:{gold:number;yuanbao:number},signal:AbortSignal,destinationName:string)=>Promise<void>;

/** Displays the configured fare and delegates the transaction to the game. */
export class WorldMapTravelModal {
    readonly root:Node;readonly panel:Node;readonly template:ModalTemplate;
    private name:Label;private gold:Label;private yuanbao:Label;
    private resourcesHeading:Node;private resourcesRow:Node;
    private confirmButton:Node;private confirmAction:ReturnType<typeof popupFooterAction>;private confirmLabel:Label;
    private purple:SpriteFrame;private preview:Node;private currentPreview:SpriteFrame;
    private target:string|null=null;private cost:number|null=null;private yuanbaoCost=0;private current=false;
    private request:AbortController|null=null;
    private constructor(parent:Node,private messages:TopMessageToast,private assets:ModalTemplateAssets,frames:ActionFrames,
        purple:SpriteFrame,icons:SpriteFrame[],private wallet:()=>{gold:number;yuanbao:number}|null,onClose:()=>void,private travel:WorldMapTravel){
        this.purple=purple;this.root=shade('WorldMapTravelOverlay',parent,1,1);
        this.panel=uiNode('WorldMapTravelPanel',this.root,0,0,928,1120);
        this.template=new ModalTemplate(this.panel,assets,'地图传送',onClose);this.template.resize(928,1120);
        const content=this.template.content;
        this.preview=uiNode('TravelMapPreview',content,0,265,804,260);const previewMask=this.preview.addComponent(Mask);previewMask.type=Mask.Type.GRAPHICS_STENCIL;const pg=previewMask.subComp as Graphics;pg.roundRect(-402,-130,804,260,32);pg.fill();
        const picture=uiNode('TravelMapPreviewArtwork',this.preview,0,0,804,260),ps=picture.addComponent(Sprite);ps.sizeMode=Sprite.SizeMode.CUSTOM;picture.getComponent(UITransform).setContentSize(804,260);
        this.name=uiText('TravelMapName',content,'',0,40,64,790,new Color(89,43,19));
        this.name.enableWrapText=false;this.name.lineHeight=80;
        this.name.node.getComponent(UITransform).setContentSize(790,110);
        this.resourcesHeading=resourceHeading(content,'TravelResourcesHeading','消耗资源',0).root;
        this.resourcesRow=uiNode('TravelResourcesRow',content);
        this.gold=resourceAmount(this.resourcesRow,'TravelGold',-130,0,purple,icons[0]);this.yuanbao=resourceAmount(this.resourcesRow,'TravelYuanbao',82,0,purple,icons[1]);
        this.gold.horizontalAlign=Label.HorizontalAlign.LEFT;this.yuanbao.horizontalAlign=Label.HorizontalAlign.LEFT;
        const button=this.confirmButton=uiNode('WorldMapTravelConfirm',content);
        this.confirmAction=popupFooterAction(button,frames,'确认',async ()=>{
            if(this.request)return;
            if(this.current||!this.target||this.cost===null){this.messages.show(this,this.current?'已在'+this.name.string:this.name.string+'暂未开放',{icon:'warning'});return;}
            const request=new AbortController();
            this.request=request;setActionCaption(this.confirmLabel,'传送中…');this.confirmAction.setState('disabled');
            try{await this.travel(this.target,{gold:this.cost,yuanbao:this.yuanbaoCost},request.signal,this.name.string);}
            catch(error){
                if(request.signal.aborted||!this.root.isValid)return;
                this.messages.show(this,error instanceof Error&&error.message.endsWith('不足')?error.message:'传送失败，请重试',{icon:'warning'});
            }finally{
                if(this.request===request){this.request=null;if(this.root.isValid){setActionCaption(this.confirmLabel,'确认');this.refresh();}}
            }
        },{labelName:'ConfirmLabel'});this.confirmLabel=this.confirmAction.label;
        this.root.active=false;
    }
    static async create(parent:Node,messages:TopMessageToast,wallet:()=>{gold:number;yuanbao:number}|null,onClose:()=>void,travel:WorldMapTravel){
        const [assets,actions,atlas,manifest,gold,diamond]=await Promise.all([ModalTemplateAssets.load(),loadActionFrames(),loadUI('art/popup-skin/spriteFrame',SpriteFrame),loadUI('data/popup-skin',JsonAsset),loadUI(CURRENCY_ART.gold,SpriteFrame),loadUI(CURRENCY_ART.diamond,SpriteFrame)]);
        return new WorldMapTravelModal(parent,messages,assets,actions,modalSlice(atlas,manifest.json.frames.purple.rect),[gold,diamond],wallet,onClose,travel);
    }
    refresh(){
        const money=this.wallet();
        const entries=[{label:this.gold,icon:this.resourcesRow.getChildByName('TravelGoldFrame'),cost:this.cost,owned:money?.gold},
            {label:this.yuanbao,icon:this.resourcesRow.getChildByName('TravelYuanbaoFrame'),cost:this.yuanbaoCost,owned:money?.yuanbao}];
        for(const entry of entries){entry.icon.active=entry.label.node.active=entry.cost>0;
            setResourceValue(entry.label,{kind:'cost',amount:entry.cost,owned:entry.owned??null});}
        const unavailable=this.current||!this.target||this.cost===null;
        const insufficient=entries.some(entry=>entry.cost>0&&(entry.owned==null||entry.owned<entry.cost));
        this.confirmAction.setState(this.request?'disabled':unavailable||insufficient?'explain':'enabled');
        if(this.resourcesRow.active){
            const visible=entries.filter(entry=>entry.icon.active);
            centerResourceAmounts(visible,this.template.contentWidthIn(this.resourcesRow));
        }
    }
    open(name:string,width:number,height:number,target:string|null,cost:number|null,yuanbaoCost:number,current:boolean,preview:SpriteFrame){
        this.request?.abort();this.request=null;
        this.target=target;this.cost=target&&Number.isSafeInteger(cost)&&cost>=0?payableCurrency(cost):null;
        this.yuanbaoCost=this.cost!==null&&Number.isSafeInteger(yuanbaoCost)&&yuanbaoCost>=0?payableCurrency(yuanbaoCost):0;this.current=current;
        setActionCaption(this.confirmLabel,current?'当前所在':this.cost===null?'暂未开放':'确认');
        this.currentPreview=preview;
        const frame=preview,picture=this.preview.getChildByName('TravelMapPreviewArtwork');
        // Display the complete illustration at its native ratio inside the existing card.
        const panelWidth=this.panel.getComponent(UITransform).width,bodyWidth=modalContentWidth(panelWidth);
        const imageWidth=bodyWidth,imageHeight=imageWidth*frame.rect.height/frame.rect.width;
        picture.getComponent(Sprite).spriteFrame=frame;picture.getComponent(UITransform).setContentSize(imageWidth,imageHeight);
        this.preview.getComponent(UITransform).setContentSize(imageWidth,imageHeight);
        const mask=this.preview.getComponent(Mask).subComp as Graphics;mask.clear();mask.roundRect(-imageWidth/2,-imageHeight/2,imageWidth,imageHeight,32);mask.fill();
        const hasCost=this.cost!==null&&(this.cost>0||this.yuanbaoCost>0);
        this.resourcesHeading.active=hasCost;this.resourcesRow.active=hasCost;
        this.preview.setPosition(0,-imageHeight/2);
        const nameBounds=this.name.node.getComponent(UITransform);
        nameBounds.width=bodyWidth;this.name.node.setPosition(0,-imageHeight-nameBounds.height/2);
        this.name.string=name;this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.layout(width,height);
    }
    layout(width:number,height:number){
        if(!this.root.active)return;
        resizeShade(this.root,width,height);
        const panel=this.panel.getComponent(UITransform),hasCost=this.resourcesRow.active;
        const canvas=document.getElementById('GameCanvas')?.getBoundingClientRect();
        const css=canvas?.width&&canvas.height?Math.min(canvas.width/width,canvas.height/height):1;
        const upperHeight=this.preview.getComponent(UITransform).height+this.name.node.getComponent(UITransform).height;
        const resourceRowCssHeight=hasCost?RESOURCE_ROW_HEIGHT*resourcePixelsPerUnit():0;
        const {scale,bodyHeight,hitBottom,reference,closeSize,closeGap}=travelModalLayout(panel.width,upperHeight,
            hasCost?RESOURCE_HEADING_HEIGHT:0,width*css,height*css,resourceRowCssHeight);
        this.panel.setScale(scale/css,scale/css,1);this.panel.setPosition(0,(closeSize+closeGap)/(2*css));
        this.template.setPixelScale(scale,reference);
        const padding=this.template.padding;
        panel.height=padding.top+bodyHeight+padding.bottom;
        this.template.resize(panel.width,panel.height);
        this.template.layoutActions([this.confirmButton],modalContentWidth(panel.width),-hitBottom,false,'top');
        if(hasCost){
            layoutResourceFooter(this.template,this.resourcesHeading,this.resourcesRow,this.confirmAction.sprite.node,resourceRowCssHeight);
        }
        // Preserve the fare layout. The title's lower boundary is the fare heading when present,
        // and the visible confirm face otherwise (not the larger button hit area).
        const imageBottom=-this.preview.getComponent(UITransform).height;
        const face=this.confirmAction.sprite.node.getComponent(UITransform);
        const faceTopWorld=face.convertToWorldSpaceAR(new Vec3(0,face.height*(1-face.anchorY),0));
        const faceTop=this.template.content.getComponent(UITransform).convertToNodeSpaceAR(faceTopWorld).y;
        const headingTop=this.resourcesHeading.position.y+RESOURCE_HEADING_HEIGHT*this.resourcesHeading.scale.y/2;
        const titleBottom=hasCost?headingTop:faceTop;
        this.name.node.setPosition(0,(imageBottom+titleBottom)/2);
        this.refresh();
        const close=this.template.close,localSize=closeSize/scale;
        close.getComponent(UITransform).setContentSize(localSize,localSize);
        this.template.sizeClose(localSize);
        close.setPosition(0,-panel.height/2-(closeGap+closeSize/2)/scale);
    }
    close(){
        this.messages.dismiss(this);
        this.request?.abort();this.request=null;
        this.root.active=false;
        this.preview.getChildByName('TravelMapPreviewArtwork').getComponent(Sprite).spriteFrame=null;
        this.currentPreview=null;
    }
    destroy(){this.close();this.root.destroy();this.purple.destroy();this.assets.destroy();}
}
