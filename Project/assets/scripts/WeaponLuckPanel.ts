import { BlockInputEvents, Color, Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { EquipmentCell } from './EquipmentViews';
import { EquipmentStore } from './core/ProjectUIState';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { loadUI, PopupSkin, popupFooterAction, uiNode, uiText } from './PopupSkin';
import { centerResourceAmounts, layoutResourceFooter, resourceEntry, resourceHeading, RESOURCE_FOOTER_HEIGHT, setResourceValue } from './ResourceSummary';
import { TopMessageToast } from './TopMessageToast';
import { WEAPON_LUCK_COST, WEAPON_LUCK_MAX, weaponLuckLevel } from './core/WeaponLuckRules';

const WIDTH=880, HEIGHT=1160, BODY_WIDTH=824, INK=new Color(74,38,13), JADE=new Color(28,64,18);
export class WeaponLuckPanel {
    readonly root:Node;
    private modal:ModalTemplate;
    private body:Node;
    private cell:EquipmentCell;
    private name:Label;
    private luck:Label;
    private row:Node;
    private heading:Node;
    private effect:Label;
    private gold:ReturnType<typeof resourceEntry>;
    private diamond:ReturnType<typeof resourceEntry>;
    private action:ReturnType<typeof popupFooterAction>;
    private button:Node;
    private itemId:string|null=null;
    private level=0;
    private inFlight=false;
    constructor(parent:Node,skin:PopupSkin,assets:ModalTemplateAssets,strip:SpriteFrame,private store:EquipmentStore,
        private messages:TopMessageToast,onClose:()=>void){
        this.root=uiNode('WeaponLuckPanel',parent,0,0,WIDTH,HEIGHT);
        this.root.addComponent(BlockInputEvents);
        this.modal=new ModalTemplate(this.root,assets,'提升幸运',onClose);
        this.modal.resize(WIDTH,HEIGHT);
        this.body=uiNode('WeaponLuckBody',this.modal.content);
        this.cell=new EquipmentCell(this.body,skin,'LuckCurrentWeapon',246,()=>{},true,null);
        this.cell.root.setPosition(0,-128);
        this.name=this.label('LuckWeaponName','',-306,57,700);
        const ribbon=uiNode('LuckRibbon',this.body,0,-429,780,122);
        const art=ribbon.addComponent(Sprite);art.sizeMode=Sprite.SizeMode.CUSTOM;art.spriteFrame=strip;art.trim=false;
        ribbon.getComponent(UITransform).setContentSize(780,122);
        const luckTitle=uiText('LuckCurrentLabel',ribbon,'当前幸运',-74,0,48,240,JADE,true);
        luckTitle.enableWrapText=false;
        this.luck=uiText('LuckCurrentValue',ribbon,'0',127,0,72,166,JADE);
        this.luck.enableWrapText=false;
        this.effect=this.label('LuckEffect','幸运越高，越容易打出攻击上限。',-558,42,775);
        this.heading=resourceHeading(this.body,'LuckResourceHeading','消耗资源',0).root;
        this.row=uiNode('LuckCostRow',this.body);
        this.gold=resourceEntry(this.row,'LuckGold',0,skin.frames.purple,skin.frames['currency-gold']);
        this.diamond=resourceEntry(this.row,'LuckDiamond',0,skin.frames.purple,skin.frames['currency-diamond']);
        this.button=uiNode('ImproveWeaponLuck',this.body);this.button.addComponent(BlockInputEvents);
        this.action=popupFooterAction(this.button,skin.actions,'祈福',()=>this.improve());
        this.root.active=false;
    }
    static loadStrip(){return loadUI('art/weapon-luck/jade-strip/spriteFrame',SpriteFrame);}
    private label(id:string,value:string,y:number,size:number,width:number){
        const label=uiText(id,this.body,value,0,y,size,width,INK,id==='LuckWeaponName');label.enableWrapText=false;return label;
    }
    get active(){return this.root.active;}
    show(id:string){this.itemId=id;this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);this.refresh();}
    hide(){this.root.active=false;this.itemId=null;this.messages.dismiss(this);}
    refresh(){
        if(!this.active)return;
        const economy=this.store.economy,wallet=economy?.wallet;
        const found=this.itemId?economy?.ownedItem(this.itemId):null,item=found?.kind==='weapon'?found:null;
        if(!item)this.itemId=null;
        this.level=weaponLuckLevel(item?.weaponLuck);
        this.cell.bind(item??null,!!item&&this.store.equippedSlots(item.id).length>0,false,'weapon');
        this.name.string=item?.name??'武器已不在背包';
        this.luck.string=this.level?'+'+this.level:'0';
        setResourceValue(this.gold.label,{kind:'cost',amount:WEAPON_LUCK_COST.gold,owned:wallet?.gold??null});
        setResourceValue(this.diamond.label,{kind:'cost',amount:WEAPON_LUCK_COST.yuanbao,owned:wallet?.yuanbao??null});
        centerResourceAmounts([this.gold,this.diamond],this.modal.contentWidthIn(this.row));
        this.action.setState(this.level>=WEAPON_LUCK_MAX?'disabled':wallet&&item&&!this.inFlight&&wallet.gold>=WEAPON_LUCK_COST.gold&&wallet.yuanbao>=WEAPON_LUCK_COST.yuanbao?'enabled':'explain');
    }
    layout(w:number,h:number){
        if(!this.active)return;
        const last=this.effect.node.getComponent(UITransform).getBoundingBox().yMin;
        // Fit once using the viewport metrics, then again after the new card height has settled.
        this.modal.layout(w,h);
        this.modal.fitFooterContent(this.body,BODY_WIDTH,0,last,RESOURCE_FOOTER_HEIGHT);
        this.modal.layout(w,h);
        const bottom=this.modal.fitFooterContent(this.body,BODY_WIDTH,0,last,RESOURCE_FOOTER_HEIGHT);
        this.modal.layout(w,h);
        this.modal.layoutActions([this.button],BODY_WIDTH,bottom);
        layoutResourceFooter(this.modal,this.heading,this.row,this.action.sprite.node);
        this.refresh();
    }
    private async improve(){
        if(this.inFlight||!this.active||this.level>=WEAPON_LUCK_MAX)return;
        const id=this.itemId,economy=this.store.economy;
        if(!id||!economy){this.messages.show(this,'请先选择武器',{icon:'warning'});return;}
        this.inFlight=true;
        try {
            let from:number,to:number;
            if(economy.isServerAuthoritative){
                const out=await economy.performOnlineAction<{result:{from:number;to:number}}>('improve_weapon_luck',{
                    instanceId:id,
                    expectedLuck:this.level,
                });
                from=out.result.from;
                to=out.result.to;
            }else{
                const res=economy.improveWeaponLuck(id,this.level);
                from=res.from;
                to=res.to;
            }
            this.messages.show(this,to>from?'武器幸运 +1':to===from?'心诚未至，幸运无变化':'武器幸运 -1',
                {icon:'luck'});
        } catch(error) {
            this.messages.show(this,error instanceof Error?error.message:'提升失败，请重试',{icon:'warning'});
        } finally {this.inFlight=false;this.refresh();}
    }
    snapshot(){return this.active?{itemId:this.itemId,luck:this.level,gold:this.gold.label.string,diamonds:this.diamond.label.string}:null;}
    destroy(){this.hide();this.root.destroy();}
}
