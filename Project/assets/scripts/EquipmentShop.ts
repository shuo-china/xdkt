import { Color, Graphics, Label, Mask, Node, ScrollView, UITransform } from 'cc';
import { EquipmentItem } from './core/ProjectUIState';
import { canWearEquipment } from './core/Equipment';
import { EquipmentCell } from './EquipmentViews';
import { PopupSkin, actionDensity, currentActionSize, fitActionFace, tap, uiNode, uiText, popupAction } from './PopupSkin';
import { MODAL_MIN_ACTION_HIT, SMALL_ACTION_FACE_SCALE } from './PopupPresentation';
import { EconomyStore, Money, shopEquipmentEligible, compareShopEquipment } from './core/EconomyStore';
import { layoutResourceAmounts, setResourceValue, resourceEntry, sizeResourceRow, RESOURCE_FONT_SIZE, RESOURCE_ROW_HEIGHT } from './ResourceSummary';

export type ShopCategory='weapon'|'armor'|'accessory';
const ROW_WIDTH=660,ROW_HEIGHT=190,ROW_GAP=10;
const BUY_Y=-33,BUY_GAP_REDUCTION_CSS=2;
const PRICE_LEFT=60,PRICE_RIGHT=ROW_WIDTH/2-18,PRICE_COLUMN_WIDTH=PRICE_RIGHT-PRICE_LEFT;
const ITEM_TEXT_LEFT=-183,ITEM_TEXT_WIDTH=216,ITEM_TEXT_X=ITEM_TEXT_LEFT+ITEM_TEXT_WIDTH/2;

/** Shared quote and affordability display for the catalogue and purchase confirmation. */
export class ShopPriceRow {
    private amounts:{key?:keyof Money;icon:Node|null;label:Label}[]=[];
    private measuredWidth=0;
    private alignment:'left'|'center'='left';
    constructor(readonly root:Node,skin:PopupSkin,private quote:Money){
        for(const [key,icon] of [['gold','currency-gold'],['yuanbao','currency-diamond']] as const){
            if(!quote[key])continue;
            const entry=resourceEntry(root,'ShopPrice-'+key,0,skin.frames.purple,skin.frames[icon]);
            this.amounts.push({key,...entry});
        }
        if(!this.amounts.length)this.amounts.push({icon:null,label:uiText('ShopPrice',root,'免费',0,0,RESOURCE_FONT_SIZE,160)});
    }
    setWallet(wallet:Money){
        for(const {key,label} of this.amounts){
            if(key)setResourceValue(label,{kind:'cost',amount:this.quote[key],owned:wallet[key]});
        }
        if(this.measuredWidth)this.layout(this.measuredWidth,this.alignment);
    }
    layout(width:number,alignment:'left'|'center'){
        this.measuredWidth=width;this.alignment=alignment;
        const unit=sizeResourceRow(this.root,alignment==='left'?'compact':'regular');
        layoutResourceAmounts(this.amounts,width/unit,alignment);
        return unit;
    }
}

export class EquipmentShop {
    readonly root:Node;private content:Node;private scroll:ScrollView;
    private rows:Node[]=[];private items:EquipmentItem[]=[];
    private offers:ShopPriceRow[]=[];
    private purchaseControls:Node[]=[];
    constructor(parent:Node,private skin:PopupSkin,private economy:EconomyStore,private select:(item:EquipmentItem)=>void){
        this.root=uiNode('EquipmentShop',parent,0,0,680,500);
        this.root.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('ShopListContent',this.root,0,250,680,500);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.root.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;
    }
    show(category:ShopCategory,items:EquipmentItem[]){
        this.scroll.stopAutoScroll();for(const n of this.rows){n.active=false;n.destroy();}this.rows=[];this.offers=[];this.purchaseControls=[];
        this.items=items.filter(i=>shopEquipmentEligible(i)&&(category==='armor'?i.kind==='outfit':category==='weapon'?i.kind==='weapon':['bracelet','ring','necklace'].includes(i.kind))).sort(compareShopEquipment);
        const characterLevel=this.economy.characterLevel;
        this.items.forEach(item=>{
            const row=uiNode('ShopItem-'+item.id,this.content,0,0,ROW_WIDTH,ROW_HEIGHT);this.rows.push(row);
            const g=row.addComponent(Graphics);g.fillColor=new Color(255,235,206,255);g.roundRect(-328.5,-93.5,657,187,18);g.fill();g.strokeColor=new Color(208,131,48,255);g.lineWidth=3;g.roundRect(-328.5,-93.5,657,187,18);g.stroke();g.strokeColor=new Color(255,206,113,255);g.lineWidth=2;g.roundRect(-321,-86,642,172,14);g.stroke();
            const divider=uiNode('ShopItemDivider',row,PRICE_LEFT-12,0),line=divider.addComponent(Graphics);
            line.strokeColor=g.strokeColor;line.lineWidth=2;line.moveTo(0,-54);line.lineTo(0,54);line.stroke();
            tap(row,()=>this.select(item));
            const cell=new EquipmentCell(row,this.skin,'ShopIcon-'+item.id,104,()=>this.select(item));cell.root.setPosition(-255,0);cell.bind(item);
            const name=uiText('ShopItemName',row,item.name,ITEM_TEXT_X,24,33,ITEM_TEXT_WIDTH,new Color(91,49,19),true);
            const color=canWearEquipment(item,characterLevel)?new Color(108,58,18):new Color(164,49,28);
            const level=uiText('ShopItemRequiredLevel',row,'穿戴等级：'+item.requiredLevel+'级',ITEM_TEXT_X,-25,24,ITEM_TEXT_WIDTH,color);
            for(const label of [name,level]){
                label.horizontalAlign=Label.HorizontalAlign.LEFT;
                label.enableWrapText=false;
                // Whole-label textures slightly tint transparent pixels on the cream card.
                label.cacheMode=Label.CacheMode.CHAR;
            }
            const button=uiNode('ShopPurchase-'+item.id,row,0,BUY_Y,200,76);
            this.purchaseControls.push(button);
            const prices=uiNode('ShopPrices',row,PRICE_LEFT,0);
            this.offers.push(new ShopPriceRow(prices,this.skin,this.economy.shopQuote(item.id)));
            popupAction(button,this.skin.actions,'购买',()=>this.select(item));
        });
        this.refreshPrices();
        this.scroll.scrollToTop(0);
    }
    refreshPrices(){
        const wallet=this.economy.wallet;
        for(const price of this.offers)price.setWallet(wallet);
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
            const button=this.purchaseControls[i];
            const face=fitActionFace(button,'small',PRICE_RIGHT-PRICE_LEFT);
            const hit=button.getComponent(UITransform);
            const pixels=actionDensity(button),minimum=MODAL_MIN_ACTION_HIT/pixels;
            const previous=currentActionSize('small');
            const hitFaceWidth=Math.min(PRICE_RIGHT-PRICE_LEFT,previous.width/(pixels*SMALL_ACTION_FACE_SCALE));
            hit.setContentSize(Math.max(200,hitFaceWidth,minimum),Math.max(76,face.height/SMALL_ACTION_FACE_SCALE,minimum));
            button.setPosition(PRICE_LEFT+face.width/2,BUY_Y+BUY_GAP_REDUCTION_CSS/pixels);
            const offer=this.offers[i],priceScale=offer.layout(PRICE_COLUMN_WIDTH,'left');
            offer.root.setPosition(PRICE_LEFT,BUY_Y+face.height/SMALL_ACTION_FACE_SCALE/2+RESOURCE_ROW_HEIGHT*priceScale/2);
        });
        this.content.setPosition(0,height/2);
        offset.y=Math.max(0,Math.min(offset.y,this.scroll.getMaxScrollOffset().y));this.scroll.scrollToOffset(offset,0);
    }
    stop(){this.scroll.stopAutoScroll();}
}
