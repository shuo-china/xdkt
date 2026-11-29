import { BlockInputEvents, Color, Label, Node, Sprite, SpriteFrame, tween, Tween, UITransform, Vec3 } from 'cc';
import { itemAttributeBonus, AttributeProfile } from './CharacterAttributes';
import { EquipmentItem } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';

/** The approved painted skin has no baked text. Values always come from the worn stone.
 * Enhancement rules are intentionally unconfigured: this view never writes equipment or currency. */
export class BloodstoneUpgradePanel {
    readonly root:Node;
    private panel:Node;private backdrop:Node;private stone:Node;
    private level:Label;private before:Label;private notice:Label;
    private itemId:string|null=null;private recovery:number|null=null;private timer:ReturnType<typeof setTimeout>|null=null;
    private readonly sourceWidth=1161;private readonly sourceHeight=1354;
    private readonly gapStart=436;private readonly gapEnd=640;
    private readonly panelHeight=this.sourceHeight-(this.gapEnd-this.gapStart);
    private compactFrame:SpriteFrame;
    private enterPending=false;

    constructor(parent:Node,private skin:PopupSkin,private onBack:()=>void){
        this.root=uiNode('BloodstoneUpgradeLayer',parent);
        this.backdrop=shade('BloodstoneUpgradeShade',this.root,720,1280,90);tap(this.backdrop,onBack);
        this.panel=skin.image('BloodstoneUpgradePanel',this.root,'bloodstone-upgrade',0,0,this.sourceWidth,this.panelHeight,true);
        // Collapse only the empty paper band; the painted controls retain their original size.
        const source=skin.frames['bloodstone-upgrade'];this.compactFrame=new SpriteFrame();
        this.compactFrame.reset({texture:source.texture,rect:source.rect,originalSize:source.originalSize});
        this.compactFrame.packable=false;this.compactFrame.insetTop=this.gapStart;
        this.compactFrame.insetBottom=this.sourceHeight-this.gapEnd;
        this.panel.getComponent(Sprite).spriteFrame=this.compactFrame;
        this.panel.addComponent(BlockInputEvents);
        const cream=new Color(255,248,218),brown=new Color(127,66,34),white=new Color(255,255,246);
        this.text('BloodstoneUpgradeTitle','魔血石升级',580,109,62,800,cream,7,new Color(110,53,25));
        this.stone=uiNode('CurrentBloodstoneIcon',this.panel,0,this.panelY(274),190,190);
        const sprite=this.stone.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        this.level=this.text('BloodstoneLevel','',580,397,45,540,brown);
        // Match the top inset to the probability label's bottom inset in the painted comparison box.
        this.text('RecoveryUnit','生命恢复',580,694.5,34,710,white,3,new Color(34,24,18));
        this.before=this.text('CurrentRecoveryValue','',356,818,56,300,white,5,new Color(20,13,8));
        this.text('NextRecoveryValue','待配置',800,818,38,300,new Color(255,237,87),3,new Color(20,13,8));
        this.text('EnhancementProbability','强化概率：待配置',580,896,39,820,white,3,new Color(20,13,8));
        this.text('YuanbaoName','元宝',623,999,41,258,brown);
        this.text('YuanbaoCost','待配置',632,1052,39,295,brown);
        const action=hitArea('BloodstoneEnhance',this.panel,567-this.sourceWidth/2,this.panelY(1182),432,134);
        this.text('EnhanceButtonLabel','强化',567,1182,58,390,cream,5,new Color(27,64,80));
        tap(action,()=>this.explainUnavailable());
        this.notice=this.text('BloodstoneEnhanceNotice','强化功能暂未开放',580,1275,25,820,brown);
        this.notice.node.active=false;
        const close=skin.icon('BloodstoneUpgradeClose',this.panel,'close',1070-this.sourceWidth/2,this.panelY(110),68);
        tap(close,onBack);this.root.active=false;
    }
    private panelY(sourceY:number){
        return this.panelHeight/2-sourceY+(sourceY>=this.gapEnd?this.gapEnd-this.gapStart:0);
    }
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color:Color,outline=0,outlineColor=new Color(45,30,20)){
        const label=uiText(name,this.panel,value,x-this.sourceWidth/2,this.panelY(y),size,width,color);
        if(outline){label.enableOutline=true;label.outlineColor=outlineColor;label.outlineWidth=outline;}
        return label;
    }
    get active(){return this.root.active;}
    show(item:EquipmentItem,profile:AttributeProfile){
        this.hide();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.refresh(item,profile);
        this.enterPending=true;
    }
    refresh(item:EquipmentItem,profile:AttributeProfile){
        this.itemId=item.id;
        const rate=itemAttributeBonus(item,profile).hpRegenMilli;
        this.recovery=Number.isFinite(rate)?Math.max(0,rate)/1000:null;
        this.level.string='等级：'+item.rank;
        this.before.string=this.recovery===null?'待配置':String(this.recovery);
        this.before.fontSize=this.recovery===null?38:56;
        const frame=this.skin.icons[item.id];this.stone.getComponent(Sprite).spriteFrame=frame;
        const scale=190/Math.max(frame.originalSize.width,frame.originalSize.height);
        this.stone.getComponent(UITransform).setContentSize(frame.originalSize.width*scale,frame.originalSize.height*scale);
    }
    layout(width:number,height:number){
        resizeShade(this.backdrop,width,height,90);
        const scale=Math.min((width-24)/this.sourceWidth,(height-190)/this.sourceHeight);
        // Keep the reference's separate bottom controls clear using Project's 96-unit navigation.
        const bottomInset=96+12,halfHeight=this.panelHeight*scale/2;
        const targetY=-height/2+bottomInset+halfHeight;
        this.panel.setScale(scale,scale,1);Tween.stopAllByTarget(this.panel);
        if(this.enterPending&&this.active){
            this.enterPending=false;this.panel.setPosition(0,-height/2-halfHeight-12);
            tween(this.panel).to(.2,{position:new Vec3(0,targetY,0)},{easing:'sineOut'}).start();
        }else this.panel.setPosition(0,targetY);
    }
    private explainUnavailable(){
        this.notice.node.active=true;if(this.timer)clearTimeout(this.timer);
        this.timer=setTimeout(()=>{this.notice.node.active=false;this.timer=null;},2400);
    }
    hide(){Tween.stopAllByTarget(this.panel);this.enterPending=false;this.root.active=false;this.notice.node.active=false;if(this.timer){clearTimeout(this.timer);this.timer=null;}}
    snapshot(){return {open:this.active,itemId:this.itemId,level:this.level.string,recoveryPerSecond:this.recovery,
        nextRecoveryPerSecond:null,probability:null,yuanbaoCost:null,configured:false,noticeVisible:this.notice.node.active};}
    destroy(){this.hide();this.root.destroy();this.compactFrame.destroy();}
}
