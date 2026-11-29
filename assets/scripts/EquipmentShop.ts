import { Color, Graphics, Label, Mask, Node, ScrollView, UITransform } from 'cc';
import { EquipmentItem } from './ProjectUIState';
import { canWearEquipment } from './Equipment';
import { EquipmentCell } from './EquipmentViews';
import { PopupSkin, tap, uiNode, uiText, popupAction } from './PopupSkin';
import { POPUP_THEME } from './PopupTheme';
import { EconomyStore, Money, shopEquipmentEligible, compareShopEquipment } from './EconomyStore';
import { layoutResourceAmounts, setResourceValue, resourceEntry, RESOURCE_ICON_GAP } from './ResourceSummary';

export type ShopCategory='weapon'|'armor'|'accessory';
const ROW_WIDTH=660,ROW_HEIGHT=190,ROW_GAP=10;
const BUY_X=205,BUY_Y=-26,BUY_WIDTH=168*POPUP_THEME.shopPurchaseScale,BUY_HEIGHT=64*POPUP_THEME.shopPurchaseScale;
const PRICE_SCALE=.52,PRICE_FRAME_SIZE=POPUP_THEME.resourceFrame*.9,PRICE_BUTTON_GAP=10;
const PRICE_OFFSET_Y=BUY_HEIGHT/2+PRICE_BUTTON_GAP+PRICE_FRAME_SIZE*PRICE_SCALE/2;
const PRICE_RIGHT=ROW_WIDTH/2-18,COLUMN_GAP=12;
const ITEM_TEXT_LEFT=-183,ITEM_TEXT_WIDTH=216,ITEM_TEXT_X=ITEM_TEXT_LEFT+ITEM_TEXT_WIDTH/2;

/** Catalogue and purchase confirmation both display the quote against the live wallet. */
export class ShopPriceRow {
    private amounts:{key?:keyof Money;icon:Node|null;label:Label}[]=[];
    constructor(readonly root:Node,skin:PopupSkin,private quote:Money){
        for(const [key,icon] of [['gold','currency-gold'],['yuanbao','currency-diamond']] as const){
            if(!quote[key])continue;
            const entry=resourceEntry(root,'ShopPrice-'+key,0,skin.frames.purple,skin.frames[icon],PRICE_FRAME_SIZE);
            if(key==='gold')entry.icon.getChildByName('ShopPrice-goldIcon').setScale(1.2,1.2,1);
            entry.label.fontSize=56;entry.label.lineHeight=70;
            this.amounts.push({key,...entry});
        }
        if(!this.amounts.length)this.amounts.push({icon:null,label:uiText('ShopPrice',root,'免费',0,0,56,160)});
    }
    setWallet(wallet:Money){
        for(const {key,label} of this.amounts){
            if(key)setResourceValue(label,{kind:'cost',amount:this.quote[key],owned:wallet[key]},true);
        }
    }
    layout(width:number,alignment:'left'|'center'){
        return layoutResourceAmounts(this.amounts,width,alignment,0,RESOURCE_ICON_GAP,'proportional');
    }
}

export class EquipmentShop {
    readonly root:Node;private content:Node;private scroll:ScrollView;
    private rows:Node[]=[];private items:EquipmentItem[]=[];
    private offers:{price:ShopPriceRow;button:Node;divider:Node;name:Label;level:Label}[]=[];
    constructor(parent:Node,private skin:PopupSkin,private economy:EconomyStore,private select:(item:EquipmentItem)=>void){
        this.root=uiNode('EquipmentShop',parent,0,0,680,500);
        this.root.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('ShopListContent',this.root,0,250,680,500);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.root.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;
    }
    show(category:ShopCategory,items:EquipmentItem[]){
        this.scroll.stopAutoScroll();for(const n of this.rows){n.active=false;n.destroy();}this.rows=[];this.offers=[];
        this.items=items.filter(i=>shopEquipmentEligible(i)&&(category==='armor'?i.kind==='outfit':category==='weapon'?i.kind==='weapon':['bracelet','ring','necklace'].includes(i.kind))).sort(compareShopEquipment);
        const characterLevel=this.economy.characterLevel;
        this.items.forEach(item=>{
            const row=uiNode('ShopItem-'+item.id,this.content,0,0,ROW_WIDTH,ROW_HEIGHT);this.rows.push(row);
            const g=row.addComponent(Graphics);g.fillColor=new Color(255,235,206,255);g.roundRect(-328.5,-93.5,657,187,18);g.fill();g.strokeColor=new Color(208,131,48,255);g.lineWidth=3;g.roundRect(-328.5,-93.5,657,187,18);g.stroke();g.strokeColor=new Color(255,206,113,255);g.lineWidth=2;g.roundRect(-321,-86,642,172,14);g.stroke();
            const divider=uiNode('ShopItemDivider',row,86,0),line=divider.addComponent(Graphics);
            line.strokeColor=g.strokeColor;line.lineWidth=2;line.moveTo(0,-54);line.lineTo(0,54);line.stroke();
            tap(row,()=>this.select(item));
            const cell=new EquipmentCell(row,this.skin,'ShopIcon-'+item.id,104,()=>this.select(item));cell.root.setPosition(-255,0);cell.bind(item);
            const name=uiText('ShopItemName',row,item.name,ITEM_TEXT_X,24,33,ITEM_TEXT_WIDTH,new Color(91,49,19));name.horizontalAlign=Label.HorizontalAlign.LEFT;
            const color=canWearEquipment(item,characterLevel)?new Color(108,58,18):new Color(164,49,28);
            const label=uiText('ShopItemRequiredLevel',row,'穿戴等级：'+item.requiredLevel+'级',ITEM_TEXT_X,-25,24,ITEM_TEXT_WIDTH,color);
            const button=uiNode('ShopPurchase-'+item.id,row,BUY_X,BUY_Y,200,76);
            const prices=uiNode('ShopPrices',row);prices.setScale(PRICE_SCALE,PRICE_SCALE,1);
            const price=new ShopPriceRow(prices,this.skin,this.economy.shopQuote(item.id));
            this.offers.push({price,button,divider,name,level:label});
            const buy=popupAction(button,this.skin.actions,'购买',()=>this.select(item),
                {faceWidth:BUY_WIDTH,faceHeight:BUY_HEIGHT,size:32*POPUP_THEME.shopPurchaseScale});
            buy.label.node.setPosition(0,POPUP_THEME.shopPurchaseCaptionY);
        });
        this.refreshPrices();this.scroll.scrollToTop(0);
    }
    refreshPrices(){
        const wallet=this.economy.wallet,maxWidth=(PRICE_RIGHT-ITEM_TEXT_LEFT)/PRICE_SCALE;
        let widest=0;
        for(const {price} of this.offers){
            price.setWallet(wallet);
            widest=Math.max(widest,price.layout(maxWidth,'left')*PRICE_SCALE);
        }
        // Keep each price and button on the same left edge, moving the column only as far as needed.
        const left=Math.max(ITEM_TEXT_LEFT,Math.min(BUY_X-BUY_WIDTH/2,PRICE_RIGHT-widest));
        const header=left<ITEM_TEXT_LEFT+ITEM_TEXT_WIDTH+2*COLUMN_GAP;
        const buttonY=header?-55:BUY_Y;
        for(const {price,button,divider,name,level} of this.offers){
            price.root.setPosition(left,buttonY+PRICE_OFFSET_Y);
            button.setPosition(left+BUY_WIDTH/2,buttonY);
            divider.active=!header;
            divider.setPosition(Math.min(86,left-COLUMN_GAP),0);
            name.node.setPosition(ITEM_TEXT_X,header?60:24);
            level.node.setPosition(header?PRICE_RIGHT-ITEM_TEXT_WIDTH/2:ITEM_TEXT_X,header?60:-25);
            level.horizontalAlign=header?Label.HorizontalAlign.RIGHT:Label.HorizontalAlign.LEFT;
        }
    }
    listHeight(width:number){
        return (this.items.length*ROW_HEIGHT+Math.max(0,this.items.length-1)*ROW_GAP)*width/ROW_WIDTH;
    }
    layout(width:number,height:number){
        const offset=this.scroll.getScrollOffset(),scale=width/ROW_WIDTH;
        this.root.setPosition(0,-height/2);
        this.root.getComponent(UITransform).setContentSize(width,height);
        this.content.getComponent(UITransform).setContentSize(width,Math.max(height,this.listHeight(width)));
        this.rows.forEach((row,i)=>{
            row.setScale(scale,scale,1);
            // The first item starts at the body edge. Only consecutive items have a gap.
            row.setPosition(0,-(ROW_HEIGHT/2+i*(ROW_HEIGHT+ROW_GAP))*scale);
        });
        this.content.setPosition(0,height/2);
        offset.y=Math.max(0,Math.min(offset.y,this.scroll.getMaxScrollOffset().y));this.scroll.scrollToOffset(offset,0);
    }
    stop(){this.scroll.stopAutoScroll();}
}
