import { BlockInputEvents, Color, Graphics, Label, Node, Sprite } from 'cc';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { bottomPopupCenter } from './BottomPopup';
import { EconomyStore } from './EconomyStore';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

/** Permanent membership upgrades use the shared economy transaction. */
export class MembershipUpgradePanel {
    readonly root:Node;
    readonly revision='membership-upgrade-panel-20261105';
    private panel:Node;private backdrop:Node;private currency:Label;private notice:Label;
    private amount=0;private timer:ReturnType<typeof setTimeout>|null=null;
    private modal:ModalPanelSkin;
    private readonly sourceWidth=1091;private readonly sourceHeight=1442;

    constructor(parent:Node,skin:PopupSkin,private onBack:()=>void,private readYuanbao:()=>number,private economy?:EconomyStore){
        this.root=uiNode('MembershipUpgradeLayer',parent);
        this.backdrop=shade('MembershipUpgradeShade',this.root,720,1280,100);tap(this.backdrop,onBack);
        this.panel=skin.image('MembershipUpgradePanel',this.root,'membership-upgrade',0,0,this.sourceWidth,this.sourceHeight);
        this.panel.addComponent(BlockInputEvents);
        const cream=new Color(255,248,218),brown=new Color(111,54,24),white=new Color(255,250,231);
        this.text('MembershipTitle','会员升级',545,62,60,660,cream,5,new Color(103,48,18));
        this.text('MembershipLevel','会员 未开通',536,274,43,270,cream,4,new Color(89,44,20));
        this.text('MembershipNextLevel','待配置',806,274,40,185,new Color(255,232,99),3,new Color(89,44,20));
        this.text('MembershipAttributeHeading','属性',285,514,33,210,white);
        this.text('MembershipCurrentHeading','当前',578,514,33,180,white);
        this.text('MembershipNextHeading','升级后',855,514,33,200,new Color(255,233,126));
        ['攻击加成','防御加成','打怪经验','装备爆率'].forEach((name,index)=>{
            const y=[590,667,744,822][index];
            this.text('MembershipAttribute-'+index,name,331,y,37,210,white);
            this.text('MembershipCurrent-'+index,'未激活',580,y,35,174,white);
            this.text('MembershipNext-'+index,'待配置',851,y,35,190,new Color(197,222,133));
        });
        this.text('MembershipProbability','升级成功率：待配置',545,956,31,690,brown);
        this.text('MembershipYuanbaoName','元宝',529,1049,39,200,brown);
        this.currency=this.text('MembershipYuanbaoAmount','',605,1094,35,340,brown);
        const action=hitArea('MembershipUpgradeAction',this.panel,545-this.sourceWidth/2,this.sourceHeight/2-1251,540,160);
        this.text('MembershipUpgradeLabel','升级会员',545,1250,60,500,cream,5,new Color(27,64,80));
        tap(action,()=>this.explainUnavailable());
        this.notice=this.text('MembershipUpgradeNotice','会员升级暂未开放',545,1360,27,780,brown);
        this.notice.node.active=false;this.root.active=false;
    }
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color:Color,outline=0,outlineColor=new Color(45,30,20)){
        const label=uiText(name,this.panel,value,x-this.sourceWidth/2,this.sourceHeight/2-y,size,width,color);
        if(outline){label.enableOutline=true;label.outlineColor=outlineColor;label.outlineWidth=outline;}
        return label;
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modal){this.modal=new ModalPanelSkin(this.panel,assets,{width:this.sourceWidth,height:this.sourceHeight+64,contentHeight:this.sourceHeight,title:'会员升级',onClose:this.onBack,
            hide:['MembershipTitle'],lightText:['MembershipLevel','MembershipNextLevel','MembershipAttributeHeading','MembershipCurrentHeading','MembershipNextHeading','MembershipAttribute-*','MembershipCurrent-*','MembershipNext-*','MembershipProbability','MembershipYuanbaoName','MembershipYuanbaoAmount','MembershipUpgradeNotice'],
            regions:[{source:assets.membership,rect:[0,0,256,256],target:[230,195,180,180]},
                ...[[347,1020,118,116],[277,1188,537,139]].map(rect=>({source:this.panel.getComponent(Sprite).spriteFrame,rect}))]});
            const lines=uiNode('ModalMembershipDividers',this.modal.template.root).addComponent(Graphics);lines.strokeColor=new Color(179,121,40,150);lines.lineWidth=2;
            for(const y of [547,630,708,784,860]){lines.moveTo(-420,this.sourceHeight/2-y);lines.lineTo(420,this.sourceHeight/2-y);lines.stroke();}
        }
        this.modal?.setEnabled(!!assets);
    }
    show(){
        this.hide();this.refresh();this.root.active=true;
        this.root.setSiblingIndex(this.root.parent.children.length-1);
    }
    refresh(){
        const value=this.readYuanbao();
        this.amount=Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
        this.currency.string=this.amount.toLocaleString('en-US')+'/待配置';
        if(this.economy){const e=this.economy,next=e.nextMembership,current=e.membershipBonus;
            this.setText('MembershipLevel','会员 '+e.vip+' 级');this.setText('MembershipNextLevel',next?'→ '+(e.vip+1)+' 级':'已满级');
            ['attackBonusBps','defenseBonusBps','experienceBonusBps','equipmentDropBonusBps'].forEach((key,i)=>{
                this.setText('MembershipCurrent-'+i,'+'+current[key]/100+'%');this.setText('MembershipNext-'+i,next?'+'+next[key]/100+'%':'—');});
            this.setText('MembershipProbability','永久生效 · 升级成功率 100%');this.setText('MembershipUpgradeLabel',next?'升级会员':'已满级');
            this.currency.string=this.amount.toLocaleString('en-US')+' / '+(next?next.yuanbao.toLocaleString('en-US'):'—');
        }
    }
    private setText(name:string,value:string){this.panel.getChildByName(name).getComponent(Label).string=value;}
    layout(width:number,height:number,bottomInset:number){
        resizeShade(this.backdrop,width,height,100);
        if(this.modal?.enabled){this.modal.layout(width,height);return;}
        const scale=Math.max(.01,Math.min((width-24)/this.sourceWidth,(height-190)/this.sourceHeight));
        this.panel.setScale(scale,scale,1);
        const visibleHeight=this.sourceHeight*scale;
        this.panel.setPosition(0,bottomPopupCenter(height,visibleHeight,bottomInset));
    }
    private explainUnavailable(){
        if(this.economy){try{this.economy.upgradeMembership(this.economy.vip);this.notice.string='会员已升级至 '+this.economy.vip+' 级';}catch(error){this.notice.string=error.message;}}
        this.refresh();this.notice.node.active=true;
        if(this.timer)clearTimeout(this.timer);
        this.timer=setTimeout(()=>{this.notice.node.active=false;this.timer=null;},2400);
    }
    hide(){this.root.active=false;this.notice.node.active=false;if(this.timer){clearTimeout(this.timer);this.timer=null;}}
    snapshot(){return {open:this.active,revision:this.revision,configured:!!this.economy,level:this.economy?.vip??null,nextLevel:this.economy?.nextMembership?.level??null,
        bonuses:['attack','defense','experience','equipmentDrop'].map(id=>({id,current:this.economy?.membershipBonus[id+'BonusBps']??null,next:this.economy?.nextMembership?.[id+'BonusBps']??null})),
        probability:this.economy?1:null,yuanbaoCost:this.economy?.nextMembership?.yuanbao??null,yuanbao:this.amount,noticeVisible:this.notice.node.active,topRightClose:false};}
    destroy(){this.hide();this.root.destroy();}
}
