import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, screen, Sprite, UITransform, view } from 'cc';
import { actionCaptionText, hitArea, PopupSkin, resizeShade, setActionCaption, shade, tap, uiNode, uiText, popupFooterAction } from './PopupSkin';
import { TopMessageToast } from './TopMessageToast';
import { formatPercent } from './core/CharacterAttributes';
import { EconomyStore, Money } from './core/EconomyStore';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { resourceEntry, resourceHeading, centerResourceAmounts, setResourceValue, layoutResourceFooter, RESOURCE_FOOTER_HEIGHT } from './ResourceSummary';
import { MEMBERSHIP_REFERENCE_WIDTH, MODAL_PAPER, modalCloseMetrics } from './PopupPresentation';
import { isImeViewportLocked } from './ImeViewportGuard';

const REV='membership-benefit-order-20261130';
const PANEL=[18,234,817,1231],WIDTH=PANEL[2],HEIGHT=PANEL[3];
const BODY_WIDTH=734,BODY_TOP=379;
const RESOURCE_LIFT_CSS=7,RESOURCE_MIN_GAP_CSS=6;
const INK=new Color(101,49,20),GREEN=new Color(0,102,48);
// The paper begins one source pixel inside the template's inner gold line.
const CARD_UNIT=WIDTH/991;
const BANNER_WIDTH=WIDTH*(1-2*MODAL_PAPER.side)-2*CARD_UNIT;
const BANNER_HEIGHT=BANNER_WIDTH/3;
const BENEFITS = [
    {id:'experience', key:'experienceBonusBps', title:'打怪经验'},
    {id:'equipmentDrop', key:'equipmentDropBonusBps', title:'装备爆率'},
    {id:'attackSpeed', key:'attackSpeedBonusBps', title:'攻击速度'},
    {id:'criticalRate', key:'criticalRateBonusBps', title:'暴击率'},
    {id:'moveSpeed', key:'moveSpeedBonusBps', title:'移速'},
] as const;
const COST_ITEMS = [
    { key: 'gold', name: 'MembershipGold', icon: 'currency-gold' },
    { key: 'yuanbao', name: 'MembershipYuanbao', icon: 'currency-diamond' },
] as const;

/** The crown fills the card's paper; levels and benefits are live game text. */
export class MembershipUpgradePanel {
    readonly root:Node;readonly revision=REV;
    private panel:Node;private backdrop:Node;private action:Node;private actionLabel:Label;private control:ReturnType<typeof popupFooterAction>;
    private modal:ModalPanelSkin;private body:Node;
    private values=new Map<string,Label>();
    private bannerClip:Node;private banner:Sprite;
    private costSection:Node;private costRow:Node;private heading:Node;
    private costItems:ReturnType<typeof resourceEntry>[]=[];
    private amount=0;
    private layoutKey='';private canvasCssSize='';private align:()=>void;

    constructor(parent:Node,skin:PopupSkin,private onBack:()=>void,private readYuanbao:()=>number,
        private messages:TopMessageToast,private economy?:EconomyStore,buttons?:EquipmentDetailAssets){
        this.root=uiNode('MembershipUpgradeLayer',parent);
        this.backdrop=shade('MembershipUpgradeShade',this.root,720,1280);tap(this.backdrop,onBack);
        this.panel=uiNode('MembershipUpgradePanel',this.root,0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);
        this.bannerClip=uiNode('MembershipBannerClip',this.panel,0,0,BANNER_WIDTH,BANNER_HEIGHT);
        const mask=this.bannerClip.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics,halfWidth=BANNER_WIDTH/2,halfHeight=BANNER_HEIGHT/2,radius=26*CARD_UNIT;
        g.clear();g.moveTo(-halfWidth,-halfHeight);g.lineTo(halfWidth,-halfHeight);
        g.lineTo(halfWidth,halfHeight-radius);g.quadraticCurveTo(halfWidth,halfHeight,halfWidth-radius,halfHeight);
        g.lineTo(-halfWidth+radius,halfHeight);g.quadraticCurveTo(-halfWidth,halfHeight,-halfWidth,halfHeight-radius);
        g.close();g.fill();
        this.banner=uiNode('MembershipBanner',this.bannerClip,0,0,BANNER_WIDTH,BANNER_HEIGHT).addComponent(Sprite);
        this.banner.sizeMode=Sprite.SizeMode.CUSTOM;this.banner.trim=false;this.banner.spriteFrame=skin.frames['membership-banner'];

        this.body=uiNode('MembershipContents',this.panel);
        for(const [name,caption,x,color] of [['MembershipLevel','当前会员',249,INK],['MembershipNextLevel','升级后',603,GREEN]] as const){
            uiText(name+'Caption',this.body,caption,this.x(x),this.y(648),34,210,INK);
            const value=uiText(name,this.body,'',this.x(x),this.y(708),54,212,color);
            value.enableWrapText=false;
            this.values.set(name,value);
        }
        uiText('MembershipProgressArrow',this.body,'→',this.x(426),this.y(686),49,90,new Color(167,98,30));
        for(const [name,caption,center] of [['Benefit','会员权益',260],['Current','当前',480],['Next','升级后',675]] as const){
            uiText('MembershipColumn-'+name,this.body,caption,this.x(center),this.y(804),35,200,INK,true);
        }
        for(const [i,benefit] of BENEFITS.entries()){
            const y=846+i*64;
            uiText('MembershipBenefit-'+i,this.body,benefit.title,this.x(260),this.y(y+23),39,205,INK);
            for(const [prefix,x,color] of [['MembershipCurrent-',480,INK],['MembershipNext-',675,GREEN]] as const){
                const label=uiText(prefix+i,this.body,'',this.x(x),this.y(y+23),43,166,color);
                label.enableWrapText=false;
                this.values.set(prefix+i,label);
            }
        }
        this.costSection=uiNode('MembershipResources',this.body,this.x(426),this.y(1122));
        const heading=resourceHeading(this.costSection,'MembershipResourceHeading','消耗资源',0);
        const row=this.costRow=uiNode('MembershipCostRow',this.costSection);
        this.heading=heading.root;
        for(const {name,icon} of COST_ITEMS)this.costItems.push(resourceEntry(row,name,0,skin.frames.purple,skin.frames[icon]));
        this.action=hitArea('MembershipUpgradeAction',this.body,this.x(426),this.y(1365),386,104);
        this.control=popupFooterAction(this.action,skin.actions,'升级会员',()=>this.upgrade(),{labelName:'MembershipUpgradeLabel'});
        this.actionLabel=this.control.label;
        this.root.active=false;
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            this.syncCanvasSize();const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height,0);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
        this.root.once(Node.EventType.NODE_DESTROYED,()=>director.off(Director.EVENT_BEFORE_DRAW,this.align));
    }
    private x(x:number){return x-PANEL[0]-WIDTH/2;}
    private y(y:number){return PANEL[1]+HEIGHT/2-y;}
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(!assets)return;
        if(!this.modal){
            this.modal=new ModalPanelSkin(this.panel,assets,{width:WIDTH,height:HEIGHT,title:'会员升级',onClose:this.onBack});
            this.bannerClip.setParent(this.modal.template.root);this.bannerClip.setSiblingIndex(1);
        }
        this.modal.setEnabled(true);
    }
    show(){this.hide();this.root.active=true;this.refresh();this.root.setSiblingIndex(this.root.parent.children.length-1);}
    refresh(){
        const e=this.economy,next=e?.nextMembership,current=e?.membershipBonus,value=e?e.wallet.yuanbao:this.readYuanbao();
        this.amount=Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
        this.values.get('MembershipLevel').string=e?'Lv.'+e.vip:'未开通';
        this.values.get('MembershipNextLevel').string=next?'Lv.'+next.level:e?'已满级':'待配置';
        BENEFITS.forEach(({key},i)=>{
            this.values.get('MembershipCurrent-'+i).string=current?'+'+formatPercent(current[key]):'—';
            this.values.get('MembershipNext-'+i).string=next?'+'+formatPercent(next[key]):'—';
        });
        this.refreshCosts(next,e?.wallet);
        setActionCaption(this.actionLabel,next?'升级会员':e?'已满级':'暂未开放');
        this.control.setState(next&&e.wallet.gold>=next.gold&&e.wallet.yuanbao>=next.yuanbao?'enabled':'explain');
    }
    private refreshCosts(quote:Money|null,wallet?:Money){
        const visible=this.costItems.filter(({label,icon},index)=>{
            const key=COST_ITEMS[index].key,cost=quote?.[key]??0;
            label.node.active=icon.active=cost>0;setResourceValue(label,{kind:'cost',amount:cost,owned:wallet?.[key]??null});
            return cost>0;
        });
        this.costSection.active=visible.length>0;
        if(visible.length){
            const width=this.modal?.template.contentWidthIn(this.costRow)??BODY_WIDTH;
            centerResourceAmounts(visible,width);
        }
    }
    private measureKey(width:number,height:number){const b=document.getElementById('GameCanvas')?.getBoundingClientRect();return[width,height,b?.width,b?.height,this.costSection.active].join('/');}
    private syncCanvasSize(){
        if(isImeViewportLocked())return;
        const canvas=document.getElementById('GameCanvas') as HTMLCanvasElement;if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&bufferMatches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&bufferMatches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');this.layoutKey='';
    }
    layout(width:number,height:number,_bottomInset:number){
        this.layoutKey=this.measureKey(width,height);resizeShade(this.backdrop,width,height);
        const bounds=document.getElementById('GameCanvas')?.getBoundingClientRect(),css=bounds?Math.min(bounds.width/width,bounds.height/height):1;
        const {referenceScale:scale,hit,artwork}=modalCloseMetrics(width,height,css);
        this.panel.setScale(scale,scale,1);this.panel.setPosition((PANEL[0]+WIDTH/2-MEMBERSHIP_REFERENCE_WIDTH/2)*scale,height/2-(PANEL[1]+HEIGHT/2)*scale);
        if(this.modal){
            this.modal.template.setPixelScale(scale*css);
            const last=this.values.get('MembershipNext-'+(BENEFITS.length-1)).node.getComponent(UITransform).getBoundingBox().yMin;
            const bottom=this.modal.template.fitFooterContent(this.body,BODY_WIDTH,this.y(BODY_TOP),last,this.costSection.active?RESOURCE_FOOTER_HEIGHT:0,this.x(426));
            const top=this.panel.getComponent(UITransform).height/2-WIDTH*MODAL_PAPER.top-CARD_UNIT;
            this.bannerClip.setPosition(0,top-BANNER_HEIGHT/2);
            this.modal.template.layoutActions([this.action],BODY_WIDTH,bottom);
            layoutResourceFooter(this.modal.template,this.heading,this.costRow,this.control.sprite.node);
            if(this.costSection.active){
                const lastLabel=this.values.get('MembershipNext-'+(BENEFITS.length-1)).node.getComponent(UITransform);
                const gap=lastLabel.getBoundingBoxToWorld().yMin-this.heading.getComponent(UITransform).getBoundingBoxToWorld().yMax;
                const lift=Math.max(0,Math.min(RESOURCE_LIFT_CSS/css,gap-RESOURCE_MIN_GAP_CSS/css))/this.costSection.worldScale.y;
                for(const node of [this.heading,this.costRow])node.setPosition(node.position.x,node.position.y+lift,node.position.z);
            }
            const close=this.modal.template.close;
            close.setPosition(this.x(427),-this.panel.getComponent(UITransform).height/2-(14/css+hit/2)/scale);
            this.modal.template.sizeClose(hit/scale,artwork/scale);
        }
        if(this.active)this.refreshCosts(this.economy?.nextMembership,this.economy?.wallet);
    }
    private inFlight=false;
    private async upgrade(){
        if(this.inFlight)return;
        if(!this.economy){this.messages.show(this,'会员升级暂未开放',{icon:'warning'});return;}
        this.inFlight=true;
        try{
            if(this.economy.isServerAuthoritative){
                await this.economy.performOnlineAction('upgrade_vip',{expectedVip:this.economy.vip});
            }else{
                this.economy.upgradeMembership(this.economy.vip);
            }
            this.messages.show(this,'升级成功',{detail:'会员 Lv.'+this.economy.vip});
        }catch(error){this.messages.show(this,error.message,{icon:'warning'});this.refresh();}
        finally{this.inFlight=false;}
    }
    hide(){this.root.active=false;this.messages.dismiss(this);}
    snapshot(){
        const values:Record<string,{value:string;sourceGlyphs:boolean}>={MembershipUpgradeLabel:{value:actionCaptionText(this.actionLabel),sourceGlyphs:false}};
        this.values.forEach((label,name)=>{values[name]={value:label.string,sourceGlyphs:false};});
        this.costItems.forEach(({label})=>{values[label.node.name]={value:label.string,sourceGlyphs:false};});
        return{open:this.active,revision:REV,configured:!!this.economy,level:this.economy?.vip??null,nextLevel:this.economy?.nextMembership?.level??null,
        bonuses:BENEFITS.map(({id,key})=>({id,current:this.economy?.membershipBonus[key]??null,next:this.economy?.nextMembership?.[key]??null})),
        probability:this.economy?.nextMembership?this.economy.nextMembership.successBps/10000:this.economy?1:null,
        yuanbaoCost:this.economy?.nextMembership?.yuanbao??null,yuanbao:this.amount,goldCost:this.economy?.nextMembership?.gold??null,
        permanentProbabilityLineVisible:false,costOwnedCaptionVisible:false,resourceOrder:'cost/owned',noticeVisible:!!this.messages.textFor(this),notice:this.messages.textFor(this),topRightClose:false,
        values};}
    destroy(){this.hide();this.root.destroy();}
}
