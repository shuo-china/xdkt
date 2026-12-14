import { createGameAbortController, type GameAbortSignal } from './MiniGameHost';
import { RESOURCE_HEADING_HEIGHT, RESOURCE_ROW_HEIGHT, resourcePixelsPerUnit, resourceHeading, resourceAmount, centerResourceAmounts, setResourceValue, layoutResourceFooter } from './ResourceSummary';
import { payableCurrency } from './core/CurrencyFormat';
import { TopMessageToast } from './TopMessageToast';
import { CURRENCY_ART } from './CurrencyArt';
import { Color, Graphics, JsonAsset, Label, Mask, Node, Sprite, SpriteFrame, Tween, UITransform, Vec3, tween } from 'cc';
import { loadUI, resizeShade, setActionCaption, shade, uiNode, uiText, popupFooterAction, loadActionFrames, ActionFrames, hitArea, tap, uiButtonText } from './PopupSkin';
import { ModalTemplate, ModalTemplateAssets, modalSlice } from './ModalTemplate';
import { modalContentWidth, travelModalLayout } from './PopupPresentation';

export type WorldMapTravel=(target:string,cost:{gold:number;yuanbao:number},signal: GameAbortSignal,destinationName:string,travelMode?:'solo'|'multi')=>Promise<void>;

const INK=new Color(88,42,19), CREAM=new Color(255,245,211);
const NAME_HEIGHT=82, LEVEL_HEIGHT=53, MODE_HEIGHT=90;
const BONUS_GAP=27;
const BONUS_ART='art/travel-multiplayer-panel/spriteFrame';
function rgb(value:number,alpha=255){
    return new Color(value>>16,(value>>8)&255,value&255,alpha);
}
function plate(g:Graphics,x:number,y:number,w:number,h:number,r:number,color:number,edge?:number,line=3){
    g.roundRect(x-w/2,y-h/2,w,h,r);g.fillColor=rgb(color);g.fill();
    if(edge!==undefined){
        g.roundRect(x-w/2,y-h/2,w,h,r);g.strokeColor=rgb(edge);g.lineWidth=line;g.stroke();
    }
}
function path(g:Graphics,coords:number[],color:number,edge?:number,line=3){
    g.moveTo(coords[0],coords[1]);for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
    g.close();g.fillColor=rgb(color);g.fill();
    if(edge!==undefined){
        g.moveTo(coords[0],coords[1]);for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);g.close();
        g.strokeColor=rgb(edge);g.lineWidth=line;g.stroke();
    }
}
// Sample the lacquer gradient inside the capsule, without a hard-edged highlight strip.
function capsuleGradient(g:Graphics,w:number,h:number,y:number,stops:readonly (readonly [number,number])[]){
    const r=h/2,steps=48,dy=h/steps;
    let stop=0;
    for(let i=0;i<steps;i++){
        const t=(i+.5)/steps,d=r-(i+.5)*dy;
        while(stop+1<stops.length-1&&t>stops[stop+1][0])stop++;
        const [t0,c0]=stops[stop],[t1,c1]=stops[stop+1],p=(t-t0)/(t1-t0);
        const blend=(shift:number)=>{
            const a=(c0>>shift)&255,b=(c1>>shift)&255;return Math.round(a+(b-a)*p);
        };
        const inset=r-Math.sqrt(Math.max(0,r*r-d*d));
        g.rect(-w/2+inset,y+d-dy/2,w-2*inset,dy+.25);
        g.fillColor=new Color(blend(16),blend(8),blend(0));g.fill();
    }
}
/** Displays the configured fare and delegates the transaction to the game. */
export class WorldMapTravelModal {
    readonly root:Node;readonly panel:Node;readonly template:ModalTemplate;
    private name:Label;private gold:Label;private yuanbao:Label;
    private resourcesHeading:Node;private resourcesRow:Node;
    private confirmButton:Node;private confirmAction:ReturnType<typeof popupFooterAction>;private confirmLabel:Label;
    private levelGroup:Node;private levelText:Label;
    private modeBar:Node;private selectedFace:Node;private modeLabels:Label[]=[];
    private bonus:Node;private multiplyBadge:Node;
    private mode:'solo'|'multi'='solo';
    private viewportWidth=1;private viewportHeight=1;
    private purple:SpriteFrame;private preview:Node;private currentPreview:SpriteFrame;
    private target:string|null=null;private cost:number|null=null;private yuanbaoCost=0;private current=false;
    private request:ReturnType<typeof createGameAbortController> | null=null;
    private constructor(parent:Node,private messages:TopMessageToast,private assets:ModalTemplateAssets,frames:ActionFrames,
        purple:SpriteFrame,icons:SpriteFrame[],bonusArt:SpriteFrame,private wallet:()=>{gold:number;yuanbao:number}|null,onClose:()=>void,private travel:WorldMapTravel){
        this.purple=purple;this.root=shade('WorldMapTravelOverlay',parent,1,1);
        this.panel=uiNode('WorldMapTravelPanel',this.root,0,0,928,1120);
        this.template=new ModalTemplate(this.panel,assets,'地图传送',onClose);this.template.resize(928,1120);
        const content=this.template.content;
        this.preview=uiNode('TravelMapPreview',content,0,265,804,260);const previewMask=this.preview.addComponent(Mask);previewMask.type=Mask.Type.GRAPHICS_STENCIL;const pg=previewMask.subComp as Graphics;pg.roundRect(-402,-130,804,260,32);pg.fill();
        const picture=uiNode('TravelMapPreviewArtwork',this.preview,0,0,804,260),ps=picture.addComponent(Sprite);ps.sizeMode=Sprite.SizeMode.CUSTOM;picture.getComponent(UITransform).setContentSize(804,260);
        this.name=uiText('TravelMapName',content,'',0,40,64,790,new Color(89,43,19),true);
        this.name.enableWrapText=false;this.name.lineHeight=80;
        this.name.node.getComponent(UITransform).setContentSize(790,110);
        const bodyWidth=modalContentWidth(928);
        this.levelGroup=uiNode('TravelRecommendedLevel',content,0,0,220,LEVEL_HEIGHT);
        const levelBack=this.levelGroup.addComponent(Graphics);
        path(levelBack,[-104,0,-79,27,79,27,104,0,79,-27,-79,-27],0xa16c43,0xd5a874,3);
        this.levelText=uiText('TravelRecommendedLevelText',this.levelGroup,'',0,0,31,190,CREAM);
        this.levelText.enableWrapText=false;
        this.modeBar=uiNode('TravelModeSwitch',content,0,0,bodyWidth,MODE_HEIGHT);
        const track=this.modeBar.addComponent(Graphics);
        plate(track,0,0,bodyWidth,MODE_HEIGHT,MODE_HEIGHT/2,0xcba78b,0xbb957d,2);
        capsuleGradient(track,bodyWidth-3,MODE_HEIGHT-3,0,[
            [0,0x9f785f],[.12,0xb99075],[.49,0xc9a185],[1,0xd6af91]
        ]);
        this.selectedFace=uiNode('TravelModeSelected',this.modeBar,0,0);
        const selected=this.selectedFace.addComponent(Graphics),half=bodyWidth/2;
        plate(selected,0,-4,half,MODE_HEIGHT-1,44,0x875321);
        plate(selected,0,-1,half-2,MODE_HEIGHT-4,43,0xbb751f,0x8b501d,3);
        plate(selected,0,3,half-7,MODE_HEIGHT-10,40,0xffc344,0xe6a32e,3);
        capsuleGradient(selected,half-12,MODE_HEIGHT-15,4,[
            [0,0xfff1ad],[.095,0xffdb73],[.43,0xffc74b],[.66,0xffb52c],[.95,0xf59812],[1,0xe6890e]
        ]);
        selected.ellipse(-half/2+35,25,10,5);
        selected.fillColor=rgb(0xfff7d8);selected.fill();
        selected.ellipse(-half/2+48,31,4,2.6);
        selected.fillColor=rgb(0xffe9b6);selected.fill();
        for(const [index,mode] of (['solo','multi'] as const).entries()){
            const node=hitArea(mode==='solo'?'TravelModeSolo':'TravelModeMulti',this.modeBar,(index===0?-1:1)*half/2,0,half,MODE_HEIGHT);
            tap(node,()=>this.selectMode(mode));
            this.modeLabels.push(uiButtonText(index===0?'TravelModeSoloLabel':'TravelModeMultiLabel',node,
                index===0?'单人地图':'多人地图',46,half-28,INK));
        }
        this.multiplyBadge=uiNode('TravelModeBonusSeal',this.modeBar,bodyWidth/2-11,32,98,98);
        this.multiplyBadge.setScale(.88,.88,1);
        this.multiplyBadge.angle=-16;
        const seal=this.multiplyBadge.addComponent(Graphics),points:number[]=[];
        for(let i=0;i<96;i++){
            const a=i*Math.PI/48,r=42+2.8*Math.cos(a*8);
            points.push(r*Math.cos(a),r*Math.sin(a));
        }
        const inset=(factor:number,dy=0)=>points.map((n,i)=>n*factor+(i%2===1?dy:0));
        path(seal,inset(1.01,-5),0x88502e);
        path(seal,points,0xbd703c,0x945631,4);
        path(seal,inset(.91),0xffce7a,0xffe3ab,2);
        path(seal,inset(.80),0xe85432,0x9a4025,2);
        const sealText=uiText('TravelModeBonusSealText',this.multiplyBadge,'加成',0,1,35,84,CREAM,true);
        sealText.enableWrapText=false;sealText.enableOutline=true;sealText.outlineColor=rgb(0x73341c);
        sealText.outlineWidth=2;

        // The reward illustration is a separate panel; both modes share the live tabs above.
        const bonusHeight=bodyWidth*bonusArt.rect.height/bonusArt.rect.width;
        this.bonus=uiNode('TravelMultiplayerBonus',content,0,0,bodyWidth,bonusHeight);
        const art=uiNode('TravelBonusApprovedArtwork',this.bonus,0,0,bodyWidth,bonusHeight);
        const bonusSprite=art.addComponent(Sprite);
        bonusSprite.sizeMode=Sprite.SizeMode.CUSTOM;bonusSprite.trim=false;bonusSprite.spriteFrame=bonusArt;
        art.getComponent(UITransform).setContentSize(bodyWidth,bonusHeight);
        this.updateMode();

        this.resourcesHeading=resourceHeading(content,'TravelResourcesHeading','消耗资源',0).root;
        this.resourcesRow=uiNode('TravelResourcesRow',content);
        this.gold=resourceAmount(this.resourcesRow,'TravelGold',-130,0,purple,icons[0]);this.yuanbao=resourceAmount(this.resourcesRow,'TravelYuanbao',82,0,purple,icons[1]);
        this.gold.horizontalAlign=Label.HorizontalAlign.LEFT;this.yuanbao.horizontalAlign=Label.HorizontalAlign.LEFT;
        const button=this.confirmButton=uiNode('WorldMapTravelConfirm',content);
        this.confirmAction=popupFooterAction(button,frames,'确认',async ()=>{
            if(this.request)return;
            if(this.current||!this.target||this.cost===null){this.messages.show(this,this.current?'已在'+this.name.string:this.name.string+'暂未开放',{icon:'warning'});return;}
            const request=createGameAbortController();
            this.request=request;setActionCaption(this.confirmLabel,'传送中…');this.confirmAction.setState('disabled');
            try{await this.travel(this.target,{gold:this.cost,yuanbao:this.yuanbaoCost},request.signal,this.name.string,this.mode);}
            catch(error){
                if(request.signal.aborted||!this.root.isValid)return;
                this.messages.show(this,error instanceof Error&&(error.message.endsWith('不足')||error.message.includes('联机'))?error.message:'传送失败，请重试',{icon:'warning'});
            }finally{
                if(this.request===request){this.request=null;if(this.root.isValid){this.updateCaption();this.refresh();}}
            }
        },{labelName:'ConfirmLabel'});this.confirmLabel=this.confirmAction.label;
        this.root.active=false;
    }
    static async create(parent:Node,messages:TopMessageToast,wallet:()=>{gold:number;yuanbao:number}|null,onClose:()=>void,travel:WorldMapTravel){
        const [assets,actions,atlas,manifest,gold,diamond,bonusArt]=await Promise.all([ModalTemplateAssets.load(),loadActionFrames(),loadUI('art/popup-skin/spriteFrame',SpriteFrame),loadUI('data/popup-skin',JsonAsset),loadUI(CURRENCY_ART.gold,SpriteFrame),loadUI(CURRENCY_ART.diamond,SpriteFrame),loadUI(BONUS_ART,SpriteFrame)]);
        return new WorldMapTravelModal(parent,messages,assets,actions,modalSlice(atlas,manifest.json.frames.purple.rect),[gold,diamond],bonusArt,wallet,onClose,travel);
    }
    private selectMode(mode:'solo'|'multi'){
        if(this.request||this.mode===mode)return;
        this.mode=mode;this.messages.dismiss(this);this.updateMode(true);this.updateCaption();
        this.layout(this.viewportWidth,this.viewportHeight);
    }
    private updateCaption(){
        setActionCaption(this.confirmLabel,this.mode==='multi'?'进入多人地图':this.current?'当前所在':this.cost===null?'暂未开放':'进入单人地图');
    }
    private updateMode(animate=false){
        const multi=this.mode==='multi';
        this.bonus.active=multi;
        const x=(multi?1:-1)*this.modeBar.getComponent(UITransform).width/4;
        Tween.stopAllByTarget(this.selectedFace);
        if(animate)tween(this.selectedFace).to(.14,{position:new Vec3(x,0,0)},{easing:'quadOut'}).start();
        else this.selectedFace.setPosition(x,0);
        this.modeLabels.forEach((label,index)=>{
            const selected=index===(multi?1:0);
            label.color=selected?Color.WHITE:rgb(0x76452a);
            label.enableOutline=selected;label.outlineColor=rgb(0x572b15);label.outlineWidth=5;
        });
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
    open(name:string,width:number,height:number,target:string|null,cost:number|null,yuanbaoCost:number,current:boolean,preview:SpriteFrame,recommendedLevel:string){
        this.request?.abort();this.request=null;
        this.target=target;this.cost=target&&Number.isSafeInteger(cost)&&cost>=0?payableCurrency(cost):null;
        this.yuanbaoCost=this.cost!==null&&Number.isSafeInteger(yuanbaoCost)&&yuanbaoCost>=0?payableCurrency(yuanbaoCost):0;this.current=current;
        this.mode='solo';this.updateMode();this.updateCaption();
        this.levelText.string=recommendedLevel;
        this.levelGroup.active=!!recommendedLevel;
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
        this.viewportWidth=width;this.viewportHeight=height;
        resizeShade(this.root,width,height);
        const panel=this.panel.getComponent(UITransform),hasCost=this.resourcesRow.active;
        const canvas=document.getElementById('GameCanvas')?.getBoundingClientRect();
        const css=canvas?.width&&canvas.height?Math.min(canvas.width/width,canvas.height/height):1;
        const imageHeight=this.preview.getComponent(UITransform).height;
        const levelHeight=this.levelGroup.active?LEVEL_HEIGHT+10:0;
        const modeTop=imageHeight+NAME_HEIGHT+levelHeight+18;
        const bonusTop=modeTop+MODE_HEIGHT+BONUS_GAP;
        const bonusHeight=this.bonus.getComponent(UITransform).height;
        const upperHeight=this.bonus.active?bonusTop+bonusHeight+23:modeTop+MODE_HEIGHT+22;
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
        this.name.node.setPosition(0,-imageHeight-NAME_HEIGHT/2);
        this.levelGroup.setPosition(0,-imageHeight-NAME_HEIGHT-LEVEL_HEIGHT/2);
        this.modeBar.setPosition(0,-modeTop-MODE_HEIGHT/2);
        this.bonus.setPosition(0,-bonusTop-bonusHeight/2);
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
    destroy(){this.close();Tween.stopAllByTarget(this.selectedFace);this.root.destroy();this.purple.destroy();this.assets.destroy();}
}
