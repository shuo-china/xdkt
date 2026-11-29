import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { Slot } from './Equipment';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';
import { equipmentDetailRows } from './EquipmentDetailModel';
import { EquipmentCell, KIND_NAMES } from './EquipmentViews';
import { EquipmentItem, EquipmentStore } from './ProjectUIState';
import { PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as STEP } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

/** Like EquipReplaceMediator: the replacement action opens candidates for the current slot. */
export class EquipmentReplacementPanel {
    readonly root:Node;readonly viewport:Node;readonly content:Node;readonly scroll:ScrollView;
    private panel:Node;private backdrop:Node;private title:Label;private current:Label;private empty:Label;
    private slot:Slot|null=null;private profile:AttributeProfile='legacy';private items:EquipmentItem[]=[];private rowNodes:Node[]=[];
    private modal:ModalPanelSkin;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentDetailAssets,private store:EquipmentStore,
        private onChoose:(slot:Slot,item:EquipmentItem)=>void,private onBack:()=>void){
        this.root=uiNode('EquipmentReplacementLayer',parent);this.backdrop=shade('EquipmentReplacementShade',this.root,720,1280,130);tap(this.backdrop,onBack);
        this.panel=skin.image('EquipmentReplacementPopup',this.root,'panel',0,0,616,780,true);this.panel.addComponent(BlockInputEvents);
        this.title=uiText('EquipmentReplacementTitle',this.panel,'替换装备',0,338,34,520);
        this.current=uiText('EquipmentReplacementCurrent',this.panel,'',0,282,24,520,new Color(136,87,49));this.current.enableWrapText=false;
        this.viewport=uiNode('EquipmentReplacementViewport',this.panel,0,-28,552,500);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EquipmentReplacementContent',this.viewport,0,250,552,500);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;
        this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.empty=uiText('EquipmentReplacementEmpty',this.viewport,'暂无可替换装备',0,0,26,500);
        art.button('EquipmentReplacementCancel',this.panel,'返回详情',0,-335,616/650,onBack);
        this.root.active=false;
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modal)this.modal=new ModalPanelSkin(this.panel,assets,{width:616,height:860,title:'替换装备',onClose:this.onBack,
            hide:['EquipmentReplacementTitle','EquipmentReplacementCancel'],lightText:['EquipmentReplacementCurrent','EquipmentReplacementEmpty']});
        this.modal?.setEnabled(!!assets);
        this.current.node.setPosition(0,assets?238:282);
    }
    show(slot:Slot,profile:AttributeProfile){
        if(slot==='bloodstone')return;
        this.hide();this.slot=slot;this.profile=profile;this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.refresh();this.scroll.scrollToOffset(new Vec2(0,0),0);
    }
    refresh(){
        if(!this.slot)return;
        const slot=this.slot,kind=slot.replace(/Left|Right/,'') as EquipmentItem['kind'],equipped=this.store.get(slot),offset=this.scroll.getScrollOffset().y;
        this.title.string='替换'+KIND_NAMES[kind]+(slot.endsWith('Left')?' · 左手':slot.endsWith('Right')?' · 右手':'');
        this.current.string='当前：'+(equipped?.name||'未穿戴');
        // Project permits the same accessory definition on both hands; only this slot's current item is excluded.
        this.items=this.store.ownedItems.filter(i=>i.kind===kind&&i.id!==equipped?.id).sort((a,b)=>a.rank-b.rank);
        for(const n of this.rowNodes){n.active=false;n.destroy();}this.rowNodes=[];
        this.items.forEach((item,index)=>{
            const row=this.skin.image('ReplacementItem-'+item.id,this.content,'tab',0,-STEP/2-index*STEP,552,CELL+8,true);this.rowNodes.push(row);
            const cell=new EquipmentCell(row,this.skin,'ReplacementIcon',CELL,()=>{});cell.root.setPosition(-272+CELL/2,0);cell.bind(item);
            const textX=-260+CELL,textWidth=84-textX;
            const name=uiText('ReplacementName',row,item.name,textX,22,25,textWidth);name.node.getComponent(UITransform).setAnchorPoint(0,.5);
            name.horizontalAlign=Label.HorizontalAlign.LEFT;name.enableWrapText=false;
            const first=equipmentDetailRows(item,this.profile)[0],stat=uiText('ReplacementAttributes',row,first.label+' '+first.value,textX,-22,21,textWidth,new Color(136,87,49));
            stat.node.getComponent(UITransform).setAnchorPoint(0,.5);stat.horizontalAlign=Label.HorizontalAlign.LEFT;stat.enableWrapText=false;
            this.art.button('ReplaceAction-'+item.id,row,'替换',190,0,616/650,()=>{if(this.active&&this.slot===slot)this.onChoose(slot,item);});
        });
        this.content.getComponent(UITransform).height=Math.max(500,this.items.length*STEP+8);this.empty.node.active=!this.items.length;
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);
    }
    layout(width:number,height:number){resizeShade(this.backdrop,width,height,130);if(this.modal?.enabled){this.modal.layout(width,height);return;}const scale=Math.min(1,(width-32)/616,(height-180)/780);this.panel.setScale(scale,scale,1);this.panel.setPosition(0,0);}
    hide(){this.scroll.stopAutoScroll();this.root.active=false;this.slot=null;}
    snapshot(){return {open:this.active,slot:this.slot,candidateIds:this.active?this.items.map(i=>i.id):[],scroll:this.scroll.getScrollOffset().y};}
    destroy(){this.hide();this.root.destroy();}
}
