import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, screen, Sprite, UITransform, view } from 'cc';
import { TopMessageToast } from './TopMessageToast';
import { itemAttributeBonus, AttributeProfile } from './core/CharacterAttributes';
import { EquipmentItem } from './core/ProjectUIState';
import { hitArea, PopupSkin, resizeShade, setActionCaption, shade, tap, uiNode, uiText, popupFooterAction } from './PopupSkin';
import { EconomyStore } from './core/EconomyStore';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { resourceHeading, resourceAmount, centerResourceAmounts, setResourceValue, layoutResourceFooter, RESOURCE_FOOTER_HEIGHT } from './ResourceSummary';
import { modalCloseMetrics } from './PopupPresentation';
import { isImeViewportLocked } from './ImeViewportGuard';

const WIDTH=928,HEIGHT=1260;
const BODY_WIDTH=778;
const STONE_ICON_SIZE=172;
const STONE_COLUMN_OFFSET=205;
// Match the membership card's footprint in its 852 x 1846 reference screen.
const MEMBER_CARD=[817,1231],MEMBER_CENTER_Y=234+1231/2;
const INK=new Color(100,55,28),GREEN=new Color(37,126,30);

/** Selected displayed design 2: live before/after stones inside the existing public modal. */
export class BloodstoneUpgradePanel {
    readonly root:Node;
    readonly revision='bloodstone-world-map-resources-20261115';
    private panel:Node;private body:Node;private backdrop:Node;private stone:Node;private nextStone:Node;private arrow:Node;
    private level:Label;private before:Label;private action:Node;private actionLabel:Label;private resourceRow:Node;private heading:Node;
    private itemId:string|null=null;private nextItemId:string|null=null;private rank=1;private recovery:number|null=null;
    private profile:AttributeProfile='legacy';
    private modal:ModalPanelSkin;private labels=new Map<string,Label>();private sizes=new Map<Label,number>();
    private align:()=>void;private layoutKey='';private canvasCssSize='';

    constructor(parent:Node,private skin:PopupSkin,private onBack:()=>void,private messages:TopMessageToast,private economy?:EconomyStore,private art?:EquipmentDetailAssets){
        this.root=uiNode('BloodstoneUpgradeLayer',parent);
        this.backdrop=shade('BloodstoneUpgradeShade',this.root,720,1280);tap(this.backdrop,onBack);
        this.panel=uiNode('BloodstoneUpgradePanel',this.root,0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);
        this.body=uiNode('BloodstoneContents',this.panel);
        this.stone=this.icon('CurrentBloodstoneIcon',-STONE_COLUMN_OFFSET,310);
        this.nextStone=this.icon('NextBloodstoneIcon',STONE_COLUMN_OFFSET,310);
        this.arrow=this.decor('BloodstoneProgressArrow','bloodstone-progress-arrow',310,70,[[5,17],[30,17],[30,5],[35,3],[62,27],[62,34],[35,58],[30,56],[30,44],[5,44],[2,41],[2,20]]);
        this.text('BloodstoneCurrentName','',-STONE_COLUMN_OFFSET,466,44,350);
        this.text('BloodstoneNextName','',STONE_COLUMN_OFFSET,466,44,350);
        this.level=this.text('BloodstoneLevel','',-STONE_COLUMN_OFFSET,524,42,330);
        this.text('BloodstoneNextLevel','',STONE_COLUMN_OFFSET,524,42,330);
        this.before=this.text('CurrentRecoveryValue','',-STONE_COLUMN_OFFSET,632,44,220);
        this.text('NextRecoveryValue','',STONE_COLUMN_OFFSET,632,44,250,GREEN);
        const lines=uiNode('BloodstoneComparisonRules',this.body).addComponent(Graphics);
        lines.strokeColor=new Color(213,174,139);lines.lineWidth=1.5;
        for(const top of [574,690]){lines.moveTo(-BODY_WIDTH/2,this.y(top));lines.lineTo(BODY_WIDTH/2,this.y(top));}lines.stroke();
        const heading=resourceHeading(this.body,'BloodstoneResourcesHeading','消耗资源',this.y(790));
        this.heading=heading.root;
        this.resourceRow=uiNode('BloodstoneResourcesRow',this.body);
        const gold=resourceAmount(this.resourceRow,'BloodstoneGold',0,0,skin.frames.purple,skin.frames['currency-gold']);
        gold.node.name='GoldCost';this.labels.set('GoldCost',gold);
        const cost=resourceAmount(this.resourceRow,'BloodstoneYuanbao',0,0,skin.frames.purple,skin.frames['currency-diamond']);
        cost.node.name='YuanbaoCost';this.labels.set('YuanbaoCost',cost);
        this.action=hitArea('BloodstoneEnhance',this.body,0,this.y(1088),490,116);
        this.control=popupFooterAction(this.action,skin.actions,'升级',()=>this.upgrade(),{labelName:'EnhanceButtonLabel'});
        this.actionLabel=this.control.label;
        this.root.active=false;
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            this.syncCanvasSize();const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height,0);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
    }
    private control:ReturnType<typeof popupFooterAction>;
    private y(top:number){return HEIGHT/2-top;}
    /** Clip the selected design's original pixels; no arrow/diamond is redrawn. */
    private decor(name:string,key:string,top:number,size:number,points:number[][]){
        const f=this.skin.frames[key],s=size/Math.max(f.rect.width,f.rect.height),w=f.rect.width*s,h=f.rect.height*s;
        const n=uiNode(name,this.body,0,this.y(top),w,h),mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics;points.forEach(([x,y],i)=>{if(i)g.lineTo(x*s-w/2,h/2-y*s);else g.moveTo(x*s-w/2,h/2-y*s);});g.close();g.fill();
        this.skin.image(name+'Pixels',n,key,0,0,w,h);return n;
    }
    private text(name:string,value:string,x:number,top:number,size:number,width:number,color=INK){
        const label=uiText(name,this.body,value,x,this.y(top),size,width,color,name.endsWith('Name'));
        label.enableWrapText=false;label.lineHeight=size*1.2;this.labels.set(name,label);this.sizes.set(label,size);return label;
    }
    private icon(name:string,x:number,top:number){
        const n=uiNode(name,this.body,x,this.y(top),STONE_ICON_SIZE,STONE_ICON_SIZE),s=n.addComponent(Sprite);
        s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;return n;
    }
    private bindIcon(node:Node,id:string|null){
        node.active=!!id;
        this.skin.bindStone(node.getComponent(Sprite),id,frame=>{
            const ratio=STONE_ICON_SIZE/Math.max(frame.originalSize.width,frame.originalSize.height);
            node.getComponent(UITransform).setContentSize(frame.originalSize.width*ratio,frame.originalSize.height*ratio);
        });
    }
    private setText(name:string,value:string){this.labels.get(name).string=value;}
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(!assets)return;
        if(!this.modal)this.modal=new ModalPanelSkin(this.panel,assets,{width:WIDTH,height:HEIGHT,title:'魔血石升级',onClose:this.onBack});
        this.modal.setEnabled(true);
    }
    show(item:EquipmentItem,profile:AttributeProfile){
        this.hide();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.refresh(item,profile);
    }
    refresh(item:EquipmentItem,profile:AttributeProfile){
        this.profile=profile;if(this.economy)item=this.economy.stoneItem;
        this.itemId=item.id;this.rank=item.rank;
        const rate=itemAttributeBonus(item,profile).hpRegenMilli;
        this.recovery=Number.isFinite(rate)?Math.max(0,rate)/1000:null;
        const e=this.economy,next=e?.nextStone;
        const maxLevel=!!e&&!next;
        this.nextItemId=next?.itemId??null;
        this.bindIcon(this.stone,this.itemId);this.bindIcon(this.nextStone,this.nextItemId);
        this.arrow.active=!!next;
        const currentName=this.labels.get('BloodstoneCurrentName');
        const currentX=maxLevel?0:-STONE_COLUMN_OFFSET;
        this.stone.setPosition(currentX,this.stone.position.y);
        currentName.node.setPosition(currentX,currentName.node.position.y);
        this.level.node.setPosition(currentX,this.level.node.position.y);
        this.before.node.setPosition(currentX,this.before.node.position.y);
        currentName.string=item.name;
        this.level.string=item.rank+'级';
        const nextName=this.labels.get('BloodstoneNextName');
        nextName.node.active=!maxLevel;
        nextName.string=next?.name??(maxLevel?'':'待配置');
        this.setText('BloodstoneNextLevel',next?next.tier+'级':'');
        this.before.string=this.recovery===null?'待配置':this.recovery+'点/秒';
        this.setText('NextRecoveryValue',next?next.hpRegenMilli/1000+'点/秒':e?'已满级':'待配置');
        setResourceValue(this.labels.get('YuanbaoCost'),{kind:'cost',amount:next?.yuanbao??null,owned:e?.wallet.yuanbao??null});
        const gold=this.labels.get('GoldCost'),hasGold=!!next?.gold;
        gold.node.active=hasGold;this.resourceRow.getChildByName('BloodstoneGoldFrame').active=hasGold;
        if(hasGold)setResourceValue(gold,{kind:'cost',amount:next.gold,owned:e.wallet.gold});
        this.control.setState(next&&e.wallet.gold>=next.gold&&e.wallet.yuanbao>=next.yuanbao?'enabled':'explain');
        this.layoutResources();
        setActionCaption(this.actionLabel,next?'升级':e?'已满级':'暂未开放');
    }
    private layoutResources(){
        if (!this.resourceRow.activeInHierarchy) return;
        const icon = this.resourceRow.getChildByName('BloodstoneYuanbaoFrame');
        const width=this.modal?.template.contentWidthIn(this.resourceRow)??BODY_WIDTH;
        const amounts=[{icon,label:this.labels.get('YuanbaoCost')}];
        const gold=this.labels.get('GoldCost');
        if(gold.node.active)amounts.unshift({icon:this.resourceRow.getChildByName('BloodstoneGoldFrame'),label:gold});
        centerResourceAmounts(amounts,width);
    }
    private measureKey(width:number,height:number){
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        return [width,height,box?.width,box?.height,this.stone.getComponent(UITransform).height,this.nextStone.active?this.nextStone.getComponent(UITransform).height:0].join('/');
    }
    private syncCanvasSize(){
        if(isImeViewportLocked())return;
        const canvas=document.getElementById('GameCanvas') as HTMLCanvasElement;if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const matches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&matches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&matches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');this.layoutKey='';
    }
    layout(width:number,height:number,_bottomInset:number){
        this.layoutKey=this.measureKey(width,height);resizeShade(this.backdrop,width,height);
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const css=box?Math.min(box.width/width,box.height/height):1;
        const {referenceScale,artwork,hit}=modalCloseMetrics(width,height,css);
        const scale=referenceScale*Math.min(MEMBER_CARD[0]/WIDTH,MEMBER_CARD[1]/HEIGHT);
        const centerY=height/2-MEMBER_CENTER_Y*referenceScale;
        this.panel.setScale(scale,scale,1);this.panel.setPosition(0,centerY);
        if(this.modal){
            this.modal.sync();
            this.modal.template.setPixelScale(scale*css);
            const stoneHeight=Math.max(this.stone.getComponent(UITransform).height,this.nextStone.active?this.nextStone.getComponent(UITransform).height:0);
            const bottom=this.modal.template.fitFooterContent(this.body,BODY_WIDTH,this.stone.position.y+stoneHeight/2,this.y(690),RESOURCE_FOOTER_HEIGHT);
            this.modal.template.layoutActions([this.action],BODY_WIDTH,bottom);
            layoutResourceFooter(this.modal.template,this.heading,this.resourceRow,this.control.sprite.node);
            this.modal.template.sizeClose(hit/scale,artwork/scale);
            this.modal.template.close.setPosition(0,-this.panel.getComponent(UITransform).height/2-(14/css+hit/2)/scale);
        }
        const bodyCss=scale*css*this.body.scale.x;
        for(const [label,base]of this.sizes){
            label.fontSize=Math.ceil(Math.max(base,14.2/bodyCss));label.lineHeight=label.fontSize*1.2;
            label.node.getComponent(UITransform).height=label.fontSize*1.8;
        }
        this.layoutResources();
    }
    private inFlight=false;
    private async upgrade(){
        if(this.inFlight)return;
        if(!this.economy){this.messages.show(this,'升级功能暂未开放',{icon:'warning'});return;}
        this.inFlight=true;
        try{
            if(this.economy.isServerAuthoritative){
                await this.economy.performOnlineAction('upgrade_stone',{expectedStone:this.rank});
            }else{
                this.economy.upgradeStone(this.rank);
            }
            this.messages.show(this,'魔血石已升级');
        }
        catch(error){this.messages.show(this,error.message,{icon:'warning'});this.refresh(this.economy.stoneItem,this.profile);}
        finally{this.inFlight=false;}
    }
    hide(){this.root.active=false;this.messages.dismiss(this);}
    snapshot(){return {open:this.active,revision:this.revision,itemId:this.itemId,nextItemId:this.nextItemId,level:'等级：'+this.rank,currentRank:this.rank,
        currentName:this.labels.get('BloodstoneCurrentName').string,nextName:this.economy?.nextStone?.name??null,nextRank:this.economy?.nextStone?.tier??null,
        recoveryPerSecond:this.recovery,nextRecoveryPerSecond:this.economy?.nextStone?this.economy.nextStone.hpRegenMilli/1000:null,
        probability:this.economy?.nextStone?this.economy.nextStone.successBps/10000:this.economy?1:null,
        goldCost:this.economy?.nextStone?.gold??null,yuanbaoCost:this.economy?.nextStone?.yuanbao??null,configured:!!this.economy,noticeVisible:!!this.messages.textFor(this),
        notice:this.messages.textFor(this),maxLevel:!!this.economy&&!this.economy.nextStone,publicModal:!!this.modal?.enabled};}
    destroy(){this.hide();director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
}
