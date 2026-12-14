import { UI_FONT } from './UiTypography';
import { Color, director, Director, Graphics, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { EconomyStore, affordableRandomScrollQuantity, randomScrollPurchaseGold } from './core/EconomyStore';
import { popupCanvasSize, ModalTemplate, ModalTemplateAssets, modalSlice } from './ModalTemplate';
import { ACTION_BUTTON_HEIGHT_SCALE, MODAL_MIN_ACTION_HIT } from './PopupPresentation';
import { fitActionFace, popupAction, resizeShade, shade, uiNode, uiText } from './PopupSkin';
import { centerResourceAmounts, layoutResourceFooter, resourceEntry, resourceHeading, setResourceValue } from './ResourceSummary';
import { TopMessageToast } from './TopMessageToast';
import { fieldActionArt, hitArea, tap } from './UiControls';
import type { Point } from './core/Battle';

const PANEL_WIDTH=928, PANEL_HEIGHT=1134, CLOSE_SIZE=52, CLOSE_GAP=14;
export const FIELD_ACTION_OFFSET=124;
const FIELD_SCROLL_ART_SCALE=.92;
const QUANTITY_REPEAT={delayMs:350,intervalMs:100};
const BADGE_ART_SCALE=.92;
const STOCK_BADGE_RECT=[4,4,38,39];
const PURCHASE_BADGE_RECT=[48,4,36,37];
// Visible bounds of the source PNG at alpha ≥16.
const SCROLL_VISIBLE_RECT=[4,4,247,247];
interface ScrollArt {
    scroll:SpriteFrame;badges:SpriteFrame;gold:SpriteFrame;purple:SpriteFrame;
    template:ModalTemplateAssets;
}

export class RandomScrollControls {
    readonly root:Node;
    readonly cancelPress:()=>void;
    readonly purchase:Node;
    private readonly visibleScroll:SpriteFrame;
    private readonly stockBadge:SpriteFrame;
    private readonly purchaseBadge:SpriteFrame;
    private icon:Sprite;
    private caption:Label;
    private readonly captionColor:Color;
    private badge:Label;
    private badgeArt:Sprite;
    private panel:Node;
    private template:ModalTemplate;
    private amount:Label;
    private costHeading:Node;
    private cost:ReturnType<typeof resourceEntry>;
    private decrease:ReturnType<typeof popupAction>;
    private increase:ReturnType<typeof popupAction>;
    private confirm:ReturnType<typeof popupAction>;
    private quantity=1;
    private renderedStock=-1;
    private layoutKey='';

    constructor(private home:Node,{scroll,badges,gold,purple,template}:ScrollArt,
        private economy:EconomyStore,private messages:TopMessageToast,private available:()=>boolean,
        private useBlockReason:()=>string,private use:()=>Promise<void>,
        private purchaseChanged:(open:boolean)=>void,private keepVisible:()=>boolean){
        const parent=home.parent;
        this.root=hitArea('RandomScrollButton',parent,0,0,108,104);
        this.visibleScroll=modalSlice(scroll,SCROLL_VISIBLE_RECT);
        const art=fieldActionArt(this.root,this.visibleScroll,'购买',100);
        this.icon=art.icon;this.caption=art.label;
        this.captionColor=this.caption.color.clone();
        // Size the scroll and its corner badge together against the neighboring field actions.
        const iconSize=this.icon.node.getComponent(UITransform);
        const iconHeight=iconSize.height*FIELD_SCROLL_ART_SCALE;
        this.icon.node.setPosition(0,this.icon.node.position.y-(iconSize.height-iconHeight)/2);
        iconSize.setContentSize(iconSize.width*FIELD_SCROLL_ART_SCALE,iconHeight);
        this.stockBadge=modalSlice(badges,STOCK_BADGE_RECT);
        this.purchaseBadge=modalSlice(badges,PURCHASE_BADGE_RECT);
        this.stockBadge.insetLeft=this.stockBadge.insetRight=18;
        this.badgeArt=uiNode('RandomScrollBadge',this.icon.node).addComponent(Sprite);
        this.badgeArt.sizeMode=Sprite.SizeMode.CUSTOM;
        this.badgeArt.trim=false;
        this.badgeArt.node.setScale(BADGE_ART_SCALE,BADGE_ART_SCALE,1);
        this.badge=uiText('RandomScrollStock',this.icon.node,'',0,0,21,38,new Color(242,246,233));
        this.badge.fontFamily=UI_FONT;
        this.badge.enableWrapText=false;
        this.badge.enableOutline=true;
        this.badge.outlineColor=new Color(5,31,28);
        this.badge.outlineWidth=1;
        this.cancelPress=tap(this.root,()=>void this.activate());

        this.purchase=shade('RandomScrollPurchase',parent,1,1);
        this.panel=uiNode('RandomScrollPanel',this.purchase,0,0,PANEL_WIDTH,PANEL_HEIGHT);
        this.template=new ModalTemplate(this.panel,template,'随机卷轴',()=>this.close());
        const actions=template.actions;
        const content=this.template.content;
        const illustration=uiNode('PurchaseScrollArt',content,0,-86);
        const sprite=illustration.addComponent(Sprite);
        sprite.spriteFrame=this.visibleScroll;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        illustration.getComponent(UITransform).setContentSize(182,182);
        resourceHeading(content,'ScrollQuantityHeading','购买数量',-256);
        const controls=uiNode('ScrollQuantityControls',content,0,-386);
        const numberFrame=uiNode('ScrollQuantityFrame',controls,0,0,286,94);
        const paper=numberFrame.addComponent(Graphics);
        paper.fillColor=new Color(224,184,142);paper.roundRect(-143,-47,286,94,15);paper.fill();
        paper.fillColor=new Color(255,231,204);paper.roundRect(-140,-44,280,88,12);paper.fill();
        this.amount=uiText('ScrollQuantity',numberFrame,'1',0,0,60,270,new Color(94,47,19));
        this.amount.enableWrapText=false;
        const stepStyle={role:'secondary' as const,size:'small' as const,faceWidth:104,faceHeight:100*ACTION_BUTTON_HEIGHT_SCALE,repeat:QUANTITY_REPEAT};
        this.decrease=popupAction(uiNode('ScrollDecrease',controls,-220,0,120,120),actions,'−',
            ()=>this.select(this.quantity-1),stepStyle);
        this.increase=popupAction(uiNode('ScrollIncrease',controls,220,0,120,120),actions,'+',
            ()=>this.select(this.quantity+1),stepStyle);
        this.costHeading=resourceHeading(content,'ScrollResourceHeading','消耗资源',0).root;
        this.cost=resourceEntry(uiNode('ScrollResources',content),'ScrollGold',0,purple,gold);
        this.confirm=popupAction(uiNode('ScrollConfirm',content,0,-792,588,134),actions,'确定',
            ()=>this.buy());
        tap(this.purchase,point=>{
            if(!this.panel.getComponent(UITransform).getBoundingBoxToWorld().contains(point))this.close();
        });
        this.purchase.active=false;
        document.addEventListener('keydown',this.escape,true);
        director.on(Director.EVENT_BEFORE_DRAW,this.sync,this);
        this.sync();
    }

    get purchaseOpen(){return this.purchase.active;}
    private get quantityLimit(){
        return Math.max(1,Math.min(affordableRandomScrollQuantity(this.economy.wallet.gold),
            Number.MAX_SAFE_INTEGER-this.economy.randomScrolls));
    }

    private sync(){
        const available=this.available();
        if(!available)this.cancelPress();
        this.root.active=available||this.keepVisible();
        if(!this.root.active)return;
        const {x,y}=this.home.position;
        if(this.root.position.x!==x||this.root.position.y!==y+FIELD_ACTION_OFFSET)this.root.setPosition(x,y+FIELD_ACTION_OFFSET);
        this.refreshStock();
        this.layout();
    }

    private refreshStock(){
        const stock=this.economy.randomScrolls;
        const blocked=stock>0&&!!this.useBlockReason();
        if(this.icon.grayscale!==blocked){
            this.icon.grayscale=this.badgeArt.grayscale=blocked;
            this.caption.color=blocked?new Color(192,192,192):this.captionColor;
            if(!blocked)this.messages.dismiss(this);
        }
        if(stock===this.renderedStock)return;
        this.renderedStock=stock;
        this.caption.string=stock?'随机':'购买';
        this.icon.color=stock?Color.WHITE:new Color(181,178,159);
        const frame=stock?this.stockBadge:this.purchaseBadge;
        const text=stock?String(stock):'';
        const width=Math.max(frame.rect.width,(text.length+1)*13);
        this.badgeArt.spriteFrame=frame;
        this.badgeArt.type=width>frame.rect.width?Sprite.Type.SLICED:Sprite.Type.SIMPLE;
        this.badgeArt.node.getComponent(UITransform).setContentSize(width,frame.rect.height);
        const icon=this.icon.node.getComponent(UITransform);
        const right=icon.width/2+5;
        const x=right-width*BADGE_ART_SCALE/2, y=icon.height/2-10;
        this.badgeArt.node.setPosition(x,y);
        this.badge.node.setPosition(x,y+1);
        this.badge.node.getComponent(UITransform).setContentSize(width*BADGE_ART_SCALE-8,frame.rect.height*BADGE_ART_SCALE);
        this.badge.node.active=!!stock;
        this.badge.string=text;
    }

    private async activate(){
        if(!this.available()||this.purchaseOpen)return;
        if(this.economy.randomScrolls){
            const reason=this.useBlockReason();
            if(reason){this.messages.show(this,reason);return;}
            try{await this.use();}
            catch(error){this.warn(error,'随机传送失败，请重试');}
            return;
        }
        this.messages.dismiss(this);
        this.quantity=1;
        this.purchase.active=true;
        this.purchase.setSiblingIndex(this.purchase.parent.children.length-1);
        this.purchaseChanged(true);
        this.refresh();
        this.layout();
    }

    private select(quantity:number){
        if(!this.purchaseOpen||quantity<1||quantity>this.quantityLimit)return;
        this.quantity=quantity;
        this.refresh();
    }

    private buyInFlight=false;
    private async buy(){
        if(!this.purchaseOpen||this.buyInFlight)return;
        this.buyInFlight=true;
        try{
            if(this.economy.isServerAuthoritative){
                await this.economy.performOnlineAction('buy_random_scrolls',{quantity:this.quantity});
            }else{
                this.economy.buyRandomScrolls(this.quantity);
            }
            this.close();
        }
        catch(error){this.warn(error,'购买失败，请重试');}
        finally{this.buyInFlight=false;}
    }

    private warn(error:unknown,fallback:string){
        this.messages.show(this,error instanceof Error?error.message:fallback,{icon:'warning'});
    }

    private setStepEnabled(control:ReturnType<typeof popupAction>,enabled:boolean){
        control.setState(enabled?'enabled':'disabled');
        control.label.color=enabled?Color.WHITE:new Color(91,69,48);
        control.label.enableOutline=enabled;
    }

    refresh(){
        this.refreshStock();
        if(!this.purchaseOpen)return;
        const gold=this.economy.wallet.gold, amount=randomScrollPurchaseGold(this.quantity);
        this.amount.string=String(this.quantity);
        setResourceValue(this.cost.label,{kind:'cost',amount,owned:gold});
        this.layoutCost();
        this.setStepEnabled(this.decrease,this.quantity>1);
        this.setStepEnabled(this.increase,this.quantity<this.quantityLimit);
        this.confirm.setState(gold>=amount?'enabled':'explain');
    }

    private layoutCost(){
        const row=this.cost.label.node.parent;
        centerResourceAmounts([this.cost],this.template.contentWidthIn(row));
    }

    private layout(){
        if(!this.purchaseOpen)return;
        const {width,height}=this.purchase.parent.getComponent(UITransform);
        const canvas=popupCanvasSize();
        const density=Math.min(canvas.width/width,canvas.height/height);
        if(!density)return;
        const key=[width,height,density].join(':');
        if(this.layoutKey===key)return;
        this.layoutKey=key;
        resizeShade(this.purchase,width,height);
        const pixels=Math.max(.001,Math.min(width*density*.80,360,
            PANEL_WIDTH*(height*density-CLOSE_SIZE-CLOSE_GAP-32)/PANEL_HEIGHT)/PANEL_WIDTH);
        const scale=pixels/density;
        const free=height*density-PANEL_HEIGHT*pixels-CLOSE_SIZE-CLOSE_GAP;
        const raise=Math.min(canvas.height*.04,Math.max(0,free/2-16));
        this.panel.setScale(scale,scale,1);
        this.panel.setPosition(0,((CLOSE_SIZE+CLOSE_GAP)/2+raise)/density);
        this.template.setPixelScale(pixels);
        this.template.resize(PANEL_WIDTH,PANEL_HEIGHT);
        this.template.heading.fontSize=54;
        this.template.heading.lineHeight=67.5;
        this.template.sizeClose(CLOSE_SIZE/pixels);
        this.template.close.setPosition(0,-PANEL_HEIGHT/2-(CLOSE_GAP+CLOSE_SIZE/2)/pixels);
        for(const action of [this.decrease,this.increase]){
            const hit=action.node.getComponent(UITransform),paint=action.sprite.node,face=paint.getComponent(UITransform);
            const minimum=MODAL_MIN_ACTION_HIT/pixels;
            hit.setContentSize(Math.max(face.width*paint.scale.x,minimum),Math.max(face.height*paint.scale.y,minimum));
        }
        const confirm=fitActionFace(this.confirm.node);
        this.confirm.node.getComponent(UITransform).setContentSize(
            Math.max(confirm.width,MODAL_MIN_ACTION_HIT/pixels),Math.max(confirm.height,MODAL_MIN_ACTION_HIT/pixels));
        layoutResourceFooter(this.template,this.costHeading,this.cost.label.node.parent,this.confirm.sprite.node);
        this.layoutCost();
    }

    private escape=(event:KeyboardEvent)=>{
        if(event.key!=='Escape'||!this.purchaseOpen)return;
        event.preventDefault();event.stopImmediatePropagation();this.close();
    };

    close(){
        if(!this.purchaseOpen)return;
        this.decrease.cancelPress();
        this.increase.cancelPress();
        this.purchase.active=false;
        this.messages.dismiss(this);
        this.purchaseChanged(false);
    }

    contains(point:Point){
        if(!this.root.activeInHierarchy)return false;
        const box=this.root.getComponent(UITransform).getBoundingBoxToWorld();
        return point.x>=box.xMin&&point.x<=box.xMax&&point.y>=box.yMin&&point.y<=box.yMax;
    }

    destroy(){
        this.close();
        director.off(Director.EVENT_BEFORE_DRAW,this.sync,this);
        document.removeEventListener('keydown',this.escape,true);
        this.messages.dismiss(this);
        this.purchase.destroy();this.root.destroy();
        this.visibleScroll.destroy();this.stockBadge.destroy();this.purchaseBadge.destroy();
    }
}
