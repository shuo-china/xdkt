import { BlockInputEvents, Color, Label, Node, Rect, Size, Sprite, SpriteFrame, UITransform } from 'cc';
import { itemAttributeBonus, AttributeProfile } from './CharacterAttributes';
import { bottomPopupCenter } from './BottomPopup';
import { EquipmentItem } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { EconomyStore } from './EconomyStore';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

/** The approved painted skin displays the worn stone and quotes from the economy owner. */
export class BloodstoneUpgradePanel {
    readonly root:Node;
    private panel:Node;private backdrop:Node;private stone:Node;
    private level:Label;private before:Label;private notice:Label;
    private itemId:string|null=null;private recovery:number|null=null;private timer:ReturnType<typeof setTimeout>|null=null;
    private readonly sourceWidth=1161;private readonly sourceHeight=1354;
    private readonly nativeSkinHeight=1442;private readonly nativeSkinBottom=1399;
    // HeroSkillEnhanceUp prefab: Window width 732.2749; title 40, level/cost/button 30, body 26.
    private readonly referenceScale=this.sourceWidth/732.27490234375;
    private readonly gapStart=436;private readonly gapEnd=640;
    private readonly panelHeight=this.nativeSkinBottom*this.sourceHeight/this.nativeSkinHeight-(this.gapEnd-this.gapStart);
    private compactFrame:SpriteFrame;
    private modal:ModalPanelSkin;

    constructor(parent:Node,private skin:PopupSkin,private onBack:()=>void,private economy?:EconomyStore){
        this.root=uiNode('BloodstoneUpgradeLayer',parent);
        this.backdrop=shade('BloodstoneUpgradeShade',this.root,720,1280,90);tap(this.backdrop,onBack);
        this.panel=uiNode('BloodstoneUpgradePanel',this.root,0,0,this.sourceWidth,this.panelHeight);
        // Crop the empty bottom alpha before anchoring; normalize the edited skin to the approved design coordinates.
        const source=skin.frames['bloodstone-upgrade'];this.compactFrame=new SpriteFrame();
        const nativeScale=this.nativeSkinHeight/this.sourceHeight;
        this.compactFrame.reset({texture:source.texture,rect:new Rect(0,0,source.rect.width,this.nativeSkinBottom),originalSize:new Size(source.rect.width,this.nativeSkinBottom)});
        this.compactFrame.packable=false;this.compactFrame.insetTop=this.gapStart*nativeScale;
        this.compactFrame.insetBottom=this.nativeSkinBottom-this.gapEnd*nativeScale;
        const artwork=skin.image('BloodstoneUpgradeArtwork',this.panel,'bloodstone-upgrade',0,0,source.rect.width,this.panelHeight*nativeScale,true);
        artwork.getComponent(Sprite).spriteFrame=this.compactFrame;
        artwork.setScale(this.sourceWidth/source.rect.width,1/nativeScale,1);
        this.panel.addComponent(BlockInputEvents);
        const cream=new Color(255,248,218),brown=new Color(127,66,34),white=new Color(255,255,246);
        this.text('BloodstoneUpgradeTitle','魔血石升级',580,109,this.ref(40),800,cream,7,new Color(110,53,25));
        this.stone=uiNode('CurrentBloodstoneIcon',this.panel,0,this.panelY(274),190,190);
        const sprite=this.stone.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        this.level=this.text('BloodstoneLevel','',580,397,this.ref(30),540,brown);
        // Match the top inset to the probability label's bottom inset in the painted comparison box.
        const recoveryY=(684+1010)/nativeScale-896;
        this.text('RecoveryUnit','生命恢复',580,recoveryY,this.ref(26),710,white,3,new Color(34,24,18));
        this.before=this.text('CurrentRecoveryValue','',356,818,this.ref(26),300,white,3,new Color(20,13,8));
        this.text('NextRecoveryValue','待配置',800,818,this.ref(26),300,new Color(255,237,87),3,new Color(20,13,8));
        this.text('EnhancementProbability','强化概率：待配置',580,896,this.ref(26),820,white,3,new Color(20,13,8));
        this.text('YuanbaoName','元宝',623,999,this.ref(26),258,brown);
        this.text('YuanbaoCost','待配置',632,1052,this.ref(30),295,brown);
        const button=skin.image('BloodstoneEnhanceArtwork',this.panel,'bloodstone-upgrade-button',567-this.sourceWidth/2,this.panelY(1176),251.041015625,100,true);
        button.setScale(this.referenceScale,this.referenceScale,1);
        const action=hitArea('BloodstoneEnhance',this.panel,567-this.sourceWidth/2,this.panelY(1176),this.ref(251.041015625),this.ref(100));
        this.text('EnhanceButtonLabel','强化',567,1176,this.ref(30),this.ref(220),cream,3,new Color(27,64,80));
        tap(action,()=>this.explainUnavailable());
        this.notice=this.text('BloodstoneEnhanceNotice','强化功能暂未开放',580,1280,this.ref(26),820,brown);
        this.notice.lineHeight=this.notice.fontSize*1.05;this.notice.node.getComponent(UITransform).height=this.notice.fontSize*1.15;
        this.notice.node.active=false;
        this.root.active=false;
    }
    private ref(value:number){return value*this.referenceScale;}
    private panelY(sourceY:number){
        return this.panelHeight/2-sourceY+(sourceY>=this.gapEnd?this.gapEnd-this.gapStart:0);
    }
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color:Color,outline=0,outlineColor=new Color(45,30,20)){
        const label=uiText(name,this.panel,value,x-this.sourceWidth/2,this.panelY(y),size,width,color);
        if(outline){label.enableOutline=true;label.outlineColor=outlineColor;label.outlineWidth=outline;}
        return label;
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modal){
            const source=this.skin.frames['bloodstone-upgrade'],sx=this.sourceWidth/source.rect.width,sy=this.sourceHeight/this.nativeSkinHeight;
            const region=(rect:number[])=>({source,rect,target:[rect[0]*sx,rect[1]*sy-(this.gapEnd-this.gapStart),rect[2]*sx,rect[3]*sy]});
            this.modal=new ModalPanelSkin(this.panel,assets,{width:this.sourceWidth,height:this.panelHeight+160,contentHeight:this.panelHeight,title:'魔血石升级',onClose:this.onBack,
                hide:['BloodstoneUpgradeArtwork','BloodstoneUpgradeTitle'],lightText:['BloodstoneLevel','RecoveryUnit','CurrentRecoveryValue','NextRecoveryValue','EnhancementProbability','YuanbaoName','YuanbaoCost','BloodstoneEnhanceNotice'],
                regions:[region([373,1032,111,125])]});
            uiText('ModalRecoveryArrow',this.modal.template.root,'→',0,this.panelY(818),50,140,new Color(91,49,19));
        }
        this.modal?.setEnabled(!!assets);
    }
    show(item:EquipmentItem,profile:AttributeProfile){
        this.hide();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.refresh(item,profile);
    }
    refresh(item:EquipmentItem,profile:AttributeProfile){
        if(this.economy)item=this.economy.stoneItem;
        this.itemId=item.id;
        const rate=itemAttributeBonus(item,profile).hpRegenMilli;
        this.recovery=Number.isFinite(rate)?Math.max(0,rate)/1000:null;
        this.level.string='等级：'+item.rank;
        this.before.string=this.recovery===null?'待配置':String(this.recovery);
        const frame=this.skin.icons[item.id];this.stone.getComponent(Sprite).spriteFrame=frame;
        const scale=190/Math.max(frame.originalSize.width,frame.originalSize.height);
        this.stone.getComponent(UITransform).setContentSize(frame.originalSize.width*scale,frame.originalSize.height*scale);
        if(this.economy){const next=this.economy.nextStone;
            this.setText('NextRecoveryValue',next?String(next.hpRegenMilli/1000):'已满级');
            this.setText('EnhancementProbability','升级成功率：100%');
            this.setText('YuanbaoCost',this.economy.wallet.yuanbao.toLocaleString('en-US')+' / '+(next?next.yuanbao.toLocaleString('en-US'):'—'));
            this.setText('EnhanceButtonLabel',next?'升级':'已满级');
        }
    }
    private setText(name:string,value:string){this.panel.getChildByName(name).getComponent(Label).string=value;}
    layout(width:number,height:number,bottomInset:number){
        resizeShade(this.backdrop,width,height,90);
        if(this.modal?.enabled){this.modal.layout(width,height);return;}
        const scale=Math.min((width-24)/this.sourceWidth,(height-190)/this.sourceHeight);
        // The visible lower frame meets the fixed navigation, with no transparent spacer or rear actions exposed.
        const visibleHeight=this.panelHeight*scale;
        this.panel.setScale(scale,scale,1);
        this.panel.setPosition(0,bottomPopupCenter(height,visibleHeight,bottomInset));
    }
    private explainUnavailable(){
        if(this.economy){try{this.economy.upgradeStone(this.economy.stone);this.refresh(this.economy.stoneItem,'legacy');this.notice.string='魔血石已升级';}catch(error){this.notice.string=error.message;}}
        this.notice.node.active=true;if(this.timer)clearTimeout(this.timer);
        this.timer=setTimeout(()=>{this.notice.node.active=false;this.timer=null;},2400);
    }
    hide(){this.root.active=false;this.notice.node.active=false;if(this.timer){clearTimeout(this.timer);this.timer=null;}}
    snapshot(){return {open:this.active,itemId:this.itemId,level:this.level.string,recoveryPerSecond:this.recovery,
        nextRecoveryPerSecond:this.economy?.nextStone?this.economy.nextStone.hpRegenMilli/1000:null,probability:this.economy?1:null,yuanbaoCost:this.economy?.nextStone?.yuanbao??null,configured:!!this.economy,noticeVisible:this.notice.node.active};}
    destroy(){this.hide();this.root.destroy();this.compactFrame.destroy();}
}
