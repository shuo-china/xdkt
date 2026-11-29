import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, screen, Sprite, SpriteFrame, UITransform, view } from 'cc';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { EconomyStore } from './EconomyStore';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';
import { resourceAmount, resourceHeading } from './ResourceSummary';

const WIDTH=928,HEIGHT=1220;
const INK=new Color(100,55,28),MUTED=new Color(148,105,72),GREEN=new Color(40,116,69);
const BONUS_KEYS=['attackBonusBps','defenseBonusBps','experienceBonusBps','equipmentDropBonusBps'];

/** Presentation shares travel's cost controls; upgrades still use EconomyStore's transaction. */
export class MembershipUpgradePanel {
    readonly root:Node;
    readonly revision='membership-redesign-20261115';
    private panel:Node;private backdrop:Node;private currency:Label;private gold:Label;private notice:Label;
    private action:Node;private actionLabel:Label;private crown:Node;
    private amount=0;private timer:ReturnType<typeof setTimeout>|null=null;
    private modal:ModalPanelSkin;private labels=new Map<string,Label>();
    private readable:Label[]=[];
    private layoutKey='';private canvasCssSize='';private align:()=>void;

    constructor(parent:Node,private skin:PopupSkin,private onBack:()=>void,private readYuanbao:()=>number,
        private economy?:EconomyStore,buttons?:EquipmentDetailAssets){
        this.root=uiNode('MembershipUpgradeLayer',parent);
        this.backdrop=shade('MembershipUpgradeShade',this.root,720,1280,100);tap(this.backdrop,onBack);
        this.panel=uiNode('MembershipUpgradePanel',this.root,0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);
        const tier=uiNode('MembershipTierCard',this.panel,0,350,784,220),g=tier.addComponent(Graphics);
        g.fillColor=new Color(249,226,190);g.roundRect(-392,-110,784,220,28);g.fill();
        g.strokeColor=new Color(213,169,112);g.lineWidth=2;g.roundRect(-392,-110,784,220,28);g.stroke();
        this.text('MembershipCurrentCaption','当前会员',-65,407,34,240,MUTED);
        this.text('MembershipLevel','Lv.0',-65,345,65,260,INK);
        this.text('MembershipNextCaption','升级后',265,407,34,200,MUTED);
        this.text('MembershipNextLevel','Lv.1',265,345,65,210,GREEN);
        this.text('MembershipTierArrow','›',112,350,76,80,new Color(182,131,71));
        this.text('MembershipProbability','永久生效 · 升级成功率 100%',0,206,34,760,MUTED);
        this.text('MembershipAttributeHeading','会员权益',-265,136,38,260,INK);
        this.text('MembershipCurrentHeading','当前',48,136,36,170,MUTED);
        this.text('MembershipNextHeading','升级后',270,136,36,180,GREEN);
        const table=uiNode('MembershipComparisonSurface',this.panel),lines=table.addComponent(Graphics);table.setSiblingIndex(0);
        lines.fillColor=new Color(221,234,208);lines.roundRect(169,-194,202,296,18);lines.fill();
        ['攻击加成','防御加成','打怪经验','装备爆率'].forEach((name,i)=>{
            const y=64-i*74;
            this.text('MembershipAttribute-'+i,name,-260,y,42,270,INK);
            this.text('MembershipCurrent-'+i,'—',48,y,44,180,INK);
            this.text('MembershipNext-'+i,'—',270,y,44,180,GREEN);
            if(i<3){lines.strokeColor=new Color(202,168,129,100);lines.lineWidth=1.5;lines.moveTo(-370,y-37);lines.lineTo(370,y-37);lines.stroke();}
        });
        this.notice=this.text('MembershipUpgradeNotice','',0,-229,32,766,INK);this.notice.node.active=false;
        // Same heading, purple frames and original currency icons as the map destination popup.
        resourceHeading(this.panel,'MembershipResourcesHeading','消耗资源',-289);
        this.text('MembershipResourceOrder','消耗 / 持有',0,-338,28,620,MUTED,false);
        this.gold=resourceAmount(this.panel,'MembershipGold',-310,-394,skin.frames.purple,skin.frames['membership-gold']);
        this.currency=resourceAmount(this.panel,'MembershipYuanbao',82,-394,skin.frames.purple,skin.frames['skill-yuanbao']);
        this.action=hitArea('MembershipUpgradeAction',this.panel,0,-514,550,126);
        if(buttons)this.buildAction(buttons);
        else skin.image('MembershipActionArtwork',this.action,'action',0,0,550,126,true);
        this.actionLabel=uiText('MembershipUpgradeLabel',this.action,'升级会员',0,1,59,480,new Color(255,246,218));
        this.actionLabel.enableOutline=true;this.actionLabel.outlineColor=new Color(23,67,95);this.actionLabel.outlineWidth=2;
        tap(this.action,()=>this.upgrade());this.root.active=false;
        // A browser resize can update the canvas CSS after the HUD's world dimensions.
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            this.syncCanvasSize();
            const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height,0);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
    }
    private text(name:string,value:string,x:number,y:number,size:number,width:number,color:Color,readable=true){
        const label=uiText(name,this.panel,value,x,y,size,width,color);label.enableWrapText=false;
        this.labels.set(name,label);if(readable)this.readable.push(label);return label;
    }
    private buildAction(art:EquipmentDetailAssets){
        const left=26,right=27,w=550,h=126;
        art.image('MembershipActionMiddle',this.action,'detail-button-middle',(left-right)/2,0,w-left-right,h);
        art.image('MembershipActionLeft',this.action,'detail-button-left',-w/2+left/2,0,left,h);
        art.image('MembershipActionRight',this.action,'detail-button-right',w/2-right/2,0,right,h);
        const mask=this.action.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;const g=mask.subComp as Graphics;
        const [sw,sh]=art.definition.buttonSize||[457,147];
        (art.definition.buttonMask as number[][]).forEach(([sx,sy],i)=>{
            const x=sx<left?sx:sx>sw-right?w-(sw-sx):left+(sx-left)*(w-left-right)/(sw-left-right);
            if(i)g.lineTo(x-w/2,h/2-sy*h/sh);else g.moveTo(x-w/2,h/2-sy*h/sh);
        });g.close();g.fill();
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(!assets)return;
        if(!this.modal){
            this.modal=new ModalPanelSkin(this.panel,assets,{width:WIDTH,height:HEIGHT,title:'会员升级',onClose:this.onBack});
            this.crown=uiNode('MembershipCrown',this.panel,-285,350,164,164);
            const sprite=this.crown.addComponent(Sprite);sprite.spriteFrame=assets.membership;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
            const f:SpriteFrame=assets.membership,ratio=164/Math.max(f.originalSize.width,f.originalSize.height);
            this.crown.getComponent(UITransform).setContentSize(f.originalSize.width*ratio,f.originalSize.height*ratio);
        }
        this.modal.setEnabled(true);
    }
    show(){this.hide();this.refresh();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);}
    refresh(){
        const e=this.economy,value=e?e.wallet.yuanbao:this.readYuanbao();
        this.amount=Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
        const next=e?.nextMembership,current=e?.membershipBonus;
        this.setText('MembershipLevel',e?'Lv.'+e.vip:'未开通');
        this.setText('MembershipNextLevel',next?'Lv.'+next.level:e?'已满级':'待配置');
        this.setText('MembershipNextCaption',e&&!next?'最高等级':'升级后');
        BONUS_KEYS.forEach((key,i)=>{
            this.setText('MembershipCurrent-'+i,current?'+'+current[key]/100+'%':'—');
            this.setText('MembershipNext-'+i,next?'+'+next[key]/100+'%':'—');
        });
        this.setText('MembershipProbability',next?'永久生效 · 升级成功率 '+next.successBps/100+'%':e?'永久生效 · 已达最高等级':'会员升级暂未开放');
        // Cost / owned, matching travel. Zero-cost gold remains visible and truthful.
        this.gold.string=(next?next.gold:0)+'/'+(e?e.wallet.gold:'—');
        this.currency.string=(next?next.yuanbao:0)+'/'+this.amount;
        this.currency.color=next&&this.amount<next.yuanbao?new Color(176,59,39):INK;
        this.gold.color=next&&e.wallet.gold<next.gold?new Color(176,59,39):INK;
        this.actionLabel.string=next?'升级会员':e?'已满级':'暂未开放';
    }
    private setText(name:string,value:string){this.labels.get(name).string=value;}
    private measureKey(width:number,height:number){
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        return [width,height,box?.width,box?.height].join('/');
    }
    /** Use the same active-panel canvas repair as the character and equipment details. */
    private syncCanvasSize(){
        const canvas=document.getElementById('GameCanvas') as HTMLCanvasElement;if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&bufferMatches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&bufferMatches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');
        this.layoutKey='';
    }
    layout(width:number,height:number,_bottomInset:number){
        this.layoutKey=this.measureKey(width,height);
        resizeShade(this.backdrop,width,height,100);
        const scale=this.modal?.layout(width,height)??Math.min((width-32)/WIDTH,(height-160)/HEIGHT);
        if(!this.modal){this.panel.setScale(scale,scale,1);this.panel.setPosition(0,30);}
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const css=canvas?Math.min(canvas.width/width,canvas.height/height):1;
        for(const label of this.readable){
            const base=label.node.name==='MembershipLevel'||label.node.name==='MembershipNextLevel'?65:
                label.node.name==='MembershipTierArrow'?76:label.node.name.startsWith('MembershipAttribute-')?42:
                /^Membership(Current|Next)-/.test(label.node.name)?44:label.node.name.endsWith('Heading')?36:32;
            label.fontSize=Math.max(base,14/(scale*css));label.lineHeight=label.fontSize*1.3;
        }
        this.action.getComponent(UITransform).setContentSize(550,Math.max(126,44.5/(scale*css)));
    }
    private upgrade(){
        if(this.economy){
            try{this.economy.upgradeMembership(this.economy.vip);this.notice.string='升级成功 · 当前会员 Lv.'+this.economy.vip;this.notice.color=GREEN;}
            catch(error){this.notice.string=error.message;this.notice.color=new Color(176,59,39);}
        }else{this.notice.string='会员升级暂未开放';}
        this.refresh();this.notice.node.active=true;
        if(this.timer)clearTimeout(this.timer);
        this.timer=setTimeout(()=>{if(this.notice.isValid)this.notice.node.active=false;this.timer=null;},2400);
    }
    hide(){this.root.active=false;this.notice.node.active=false;if(this.timer){clearTimeout(this.timer);this.timer=null;}}
    snapshot(){return {open:this.active,revision:this.revision,configured:!!this.economy,level:this.economy?.vip??null,nextLevel:this.economy?.nextMembership?.level??null,
        bonuses:BONUS_KEYS.map((key,i)=>({id:['attack','defense','experience','equipmentDrop'][i],current:this.economy?.membershipBonus[key]??null,next:this.economy?.nextMembership?.[key]??null})),
        probability:this.economy?.nextMembership?this.economy.nextMembership.successBps/10000:this.economy?1:null,
        yuanbaoCost:this.economy?.nextMembership?.yuanbao??null,yuanbao:this.amount,goldCost:this.economy?.nextMembership?.gold??null,
        resourceOrder:'cost/owned',noticeVisible:this.notice.node.active,topRightClose:false};}
    destroy(){this.hide();director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
}
