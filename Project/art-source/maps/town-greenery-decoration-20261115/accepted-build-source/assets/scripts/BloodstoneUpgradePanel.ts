import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, screen, Sprite, SpriteFrame, UITransform, view } from 'cc';
import { itemAttributeBonus, AttributeProfile } from './CharacterAttributes';
import { EquipmentItem } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { EconomyStore } from './EconomyStore';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

const WIDTH=928,HEIGHT=1440;
// Match the membership card's footprint in its 852 x 1846 reference screen.
const MEMBER_REFERENCE=[852,1846],MEMBER_CARD=[817,1231],MEMBER_CENTER_Y=234+1231/2;
const INK=new Color(100,55,28),GREEN=new Color(37,126,30),MUTED=new Color(144,96,58),ERROR=new Color(176,59,39);

/** Selected displayed design 2: live before/after stones inside the existing public modal. */
export class BloodstoneUpgradePanel {
    readonly root:Node;
    readonly revision='bloodstone-membership-sizing-20261115';
    private panel:Node;private backdrop:Node;private stone:Node;private nextStone:Node;private arrow:Node;
    private level:Label;private before:Label;private notice:Label;private action:Node;private actionLabel:Label;
    private itemId:string|null=null;private nextItemId:string|null=null;private rank=1;private recovery:number|null=null;
    private profile:AttributeProfile='legacy';private timer:ReturnType<typeof setTimeout>|null=null;
    private modal:ModalPanelSkin;private labels=new Map<string,Label>();private sizes=new Map<Label,number>();
    private align:()=>void;private layoutKey='';private canvasCssSize='';

    constructor(parent:Node,private skin:PopupSkin,private onBack:()=>void,private economy?:EconomyStore,private art?:EquipmentDetailAssets){
        this.root=uiNode('BloodstoneUpgradeLayer',parent);
        this.backdrop=shade('BloodstoneUpgradeShade',this.root,720,1280,90);tap(this.backdrop,onBack);
        this.panel=uiNode('BloodstoneUpgradePanel',this.root,0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);
        this.stone=this.icon('CurrentBloodstoneIcon',-205,310);
        this.nextStone=this.icon('NextBloodstoneIcon',205,310);
        this.arrow=this.decor('BloodstoneProgressArrow','bloodstone-progress-arrow',310,70,[[5,17],[30,17],[30,5],[35,3],[62,27],[62,34],[35,58],[30,56],[30,44],[5,44],[2,41],[2,20]]);
        this.text('BloodstoneCurrentCaption','当前',-205,448,42,330);
        this.text('BloodstoneNextCaption','升级后',205,448,42,330);
        this.text('BloodstoneCurrentName','',-205,508,44,350);
        this.text('BloodstoneNextName','',205,508,44,350);
        this.level=this.text('BloodstoneLevel','',-205,566,42,330);
        this.text('BloodstoneNextLevel','',205,566,42,330);
        this.text('BloodstoneAttributeHeading','属性',-264,700,42,240);
        this.text('BloodstoneCurrentHeading','当前',0,700,42,220);
        this.text('BloodstoneNextHeading','升级后',264,700,42,240);
        this.text('RecoveryUnit','生命恢复',-264,794,43,250);
        this.before=this.text('CurrentRecoveryValue','',0,794,44,220);
        this.text('NextRecoveryValue','',264,794,44,240,GREEN);
        const lines=uiNode('BloodstoneComparisonRules',this.panel).addComponent(Graphics);
        lines.strokeColor=new Color(213,174,139);lines.lineWidth=1.5;
        for(const top of [654,742,846]){lines.moveTo(-382,this.y(top));lines.lineTo(382,this.y(top));}lines.stroke();
        lines.strokeColor=new Color(185,130,57);lines.lineWidth=2.5;
        lines.moveTo(-376,this.y(912));lines.lineTo(-32,this.y(912));lines.moveTo(32,this.y(912));lines.lineTo(376,this.y(912));lines.stroke();
        this.decor('BloodstoneDividerDiamond','bloodstone-divider-diamond',912,30,[[17,1],[32,15],[17,29],[2,15]]);
        this.text('EnhancementProbability','',0,984,43,780);
        skin.image('BloodstoneYuanbaoFrame',this.panel,'purple',-108,this.y(1112),116,116,true);
        skin.icon('BloodstoneYuanbaoIcon',this.panel,'skill-yuanbao',-108,this.y(1112),94);
        this.text('YuanbaoName','消耗元宝',130,1080,42,290).horizontalAlign=Label.HorizontalAlign.LEFT;
        this.text('YuanbaoCost','',130,1137,46,290).horizontalAlign=Label.HorizontalAlign.LEFT;
        this.action=hitArea('BloodstoneEnhance',this.panel,0,this.y(1270),530,128);
        this.buildAction();
        this.actionLabel=uiText('EnhanceButtonLabel',this.action,'升级',0,2,68,460,new Color(255,246,218));
        this.useFont(this.actionLabel);this.actionLabel.enableWrapText=false;
        this.actionLabel.enableOutline=true;this.actionLabel.outlineColor=new Color(23,67,95);this.actionLabel.outlineWidth=3;
        tap(this.action,()=>this.upgrade());
        this.notice=this.text('BloodstoneEnhanceNotice','',0,1368,34,790);this.notice.node.active=false;
        this.root.active=false;
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            this.syncCanvasSize();const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height,0);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
    }
    private y(top:number){return HEIGHT/2-top;}
    private buildAction(){
        const w=530,h=128,cap=32*h/116;
        const art=uiNode('BloodstoneActionArt',this.action,0,0,w,h),mask=art.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics;g.roundRect(-w/2+2,-h/2+4,w-4,h-8,23);g.fill();
        this.skin.image('BloodstoneActionMiddle',art,'bloodstone-button-middle',0,0,w-2*cap,h);
        this.skin.image('BloodstoneActionLeft',art,'bloodstone-button-left',-w/2+cap/2,0,cap,h);
        this.skin.image('BloodstoneActionRight',art,'bloodstone-button-right',w/2-cap/2,0,cap,h);
    }
    /** Clip the selected design's original pixels; no arrow/diamond is redrawn. */
    private decor(name:string,key:string,top:number,size:number,points:number[][]){
        const f=this.skin.frames[key],s=size/Math.max(f.rect.width,f.rect.height),w=f.rect.width*s,h=f.rect.height*s;
        const n=uiNode(name,this.panel,0,this.y(top),w,h),mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics;points.forEach(([x,y],i)=>{if(i)g.lineTo(x*s-w/2,h/2-y*s);else g.moveTo(x*s-w/2,h/2-y*s);});g.close();g.fill();
        this.skin.image(name+'Pixels',n,key,0,0,w,h);return n;
    }
    private useFont(label:Label){if(this.art?.font){label.font=this.art.font;label.isBold=false;}}
    private text(name:string,value:string,x:number,top:number,size:number,width:number,color=INK){
        const label=uiText(name,this.panel,value,x,this.y(top),size,width,color);this.useFont(label);
        label.enableWrapText=false;label.lineHeight=size*1.2;this.labels.set(name,label);this.sizes.set(label,size);return label;
    }
    private icon(name:string,x:number,top:number){
        const n=uiNode(name,this.panel,x,this.y(top),224,224),s=n.addComponent(Sprite);
        s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;return n;
    }
    private bindIcon(node:Node,id:string|null){
        const frame:SpriteFrame=id?this.skin.icons[id]:null;node.active=!!frame;if(!frame)return;
        node.getComponent(Sprite).spriteFrame=frame;
        const ratio=224/Math.max(frame.originalSize.width,frame.originalSize.height);
        node.getComponent(UITransform).setContentSize(frame.originalSize.width*ratio,frame.originalSize.height*ratio);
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
        this.nextItemId=next?.itemId??null;
        this.bindIcon(this.stone,this.itemId);this.bindIcon(this.nextStone,this.nextItemId);
        this.arrow.active=!!next;
        this.level.string=item.rank+'级';this.setText('BloodstoneCurrentName',item.name);
        this.setText('BloodstoneNextCaption',next?'升级后':e?'最高等级':'升级后');
        this.setText('BloodstoneNextName',next?next.name:e?'已满级':'待配置');
        this.setText('BloodstoneNextLevel',next?next.tier+'级':'');
        this.before.string=this.recovery===null?'待配置':this.recovery+'点/秒';
        this.setText('NextRecoveryValue',next?next.hpRegenMilli/1000+'点/秒':e?'已满级':'待配置');
        this.setText('EnhancementProbability',next?'升级成功率 '+next.successBps/100+'%':e?'已达最高等级':'升级功能暂未开放');
        this.setText('YuanbaoCost',next?next.yuanbao.toLocaleString('en-US'):'—');
        this.labels.get('YuanbaoCost').color=next&&e.wallet.yuanbao<next.yuanbao?ERROR:INK;
        this.actionLabel.string=next?'升级':e?'已满级':'暂未开放';
    }
    private measureKey(width:number,height:number){
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        return [width,height,box?.width,box?.height].join('/');
    }
    private syncCanvasSize(){
        const canvas=document.getElementById('GameCanvas') as HTMLCanvasElement;if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const matches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&matches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&matches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');this.layoutKey='';
    }
    layout(width:number,height:number,_bottomInset:number){
        this.layoutKey=this.measureKey(width,height);resizeShade(this.backdrop,width,height,90);
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const css=box?Math.min(box.width/width,box.height/height):1;
        const referenceScale=Math.min(width/MEMBER_REFERENCE[0],height/MEMBER_REFERENCE[1]);
        const scale=referenceScale*Math.min(MEMBER_CARD[0]/WIDTH,MEMBER_CARD[1]/HEIGHT);
        const centerY=height/2-MEMBER_CENTER_Y*referenceScale;
        this.panel.setScale(scale,scale,1);this.panel.setPosition(0,centerY);
        if(this.modal){
            this.modal.sync();
            const close=this.modal.template.close,closeSize=52/(scale*css);
            close.getComponent(UITransform).setContentSize(closeSize,closeSize);
            close.setPosition(0,-HEIGHT/2-(14+26)/(scale*css));
            close.getChildByName('ModalCloseArtwork').setScale(closeSize/132,closeSize/132,1);
        }
        for(const [label,base]of this.sizes){
            label.fontSize=Math.ceil(Math.max(base,14.2/(scale*css)));label.lineHeight=label.fontSize*1.2;
            label.node.getComponent(UITransform).height=label.fontSize*1.8;
        }
        this.action.getComponent(UITransform).setContentSize(530,Math.max(128,44.5/(scale*css)));
    }
    private upgrade(){
        if(this.economy){
            try{this.economy.upgradeStone(this.rank);this.notice.string='魔血石已升级';this.notice.color=GREEN;}
            catch(error){this.notice.string=error.message;this.notice.color=ERROR;}
            this.refresh(this.economy.stoneItem,this.profile);
        }else{this.notice.string='升级功能暂未开放';this.notice.color=MUTED;}
        this.notice.node.active=true;if(this.timer)clearTimeout(this.timer);
        this.timer=setTimeout(()=>{if(this.notice.isValid)this.notice.node.active=false;this.timer=null;},2400);
    }
    hide(){this.root.active=false;this.notice.node.active=false;if(this.timer){clearTimeout(this.timer);this.timer=null;}}
    snapshot(){return {open:this.active,revision:this.revision,itemId:this.itemId,nextItemId:this.nextItemId,level:'等级：'+this.rank,currentRank:this.rank,
        currentName:this.labels.get('BloodstoneCurrentName').string,nextName:this.economy?.nextStone?.name??null,nextRank:this.economy?.nextStone?.tier??null,
        recoveryPerSecond:this.recovery,nextRecoveryPerSecond:this.economy?.nextStone?this.economy.nextStone.hpRegenMilli/1000:null,
        probability:this.economy?.nextStone?this.economy.nextStone.successBps/10000:this.economy?1:null,
        yuanbaoCost:this.economy?.nextStone?.yuanbao??null,configured:!!this.economy,noticeVisible:this.notice.node.active,
        notice:this.notice.node.active?this.notice.string:'',maxLevel:!!this.economy&&!this.economy.nextStone,publicModal:!!this.modal?.enabled};}
    destroy(){this.hide();director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
}
