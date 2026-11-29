import { BlockInputEvents, Color, director, Director, Graphics, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { AttributeProfile } from './CharacterAttributes';
import { detailEnhancementLevel } from './EquipmentDetailModel';
import { equipmentTier } from './EquipmentPresentation';
import { EquipmentItem, EquipmentStore } from './ProjectUIState';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { KIND_NAMES } from './EquipmentViews';
import { EquipmentEnhancementAssets } from './EquipmentEnhancementAssets';
import { successChanceText } from './EquipmentEnhancementRules';
import { EnhancementCategory, ENHANCEMENT_KINDS, ENHANCEMENT_REVISION, EquipmentEnhancementModel } from './EquipmentEnhancementModel';
import { backpackEquipmentIconLayout, BACKPACK_GRID_CELL as CELL, BACKPACK_GRID_STEP as COL, BACKPACK_GRID_STEP as ROW, BACKPACK_GRID_WIDTH as GRID_W } from './BackpackIconLayout';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

// Keep the categories inside the paper outline and the first equipment row close below.
const GW=1039,GH=1514,DW=928,DH=1440,LEFT=86,TAB_Y=239,TOP=310,GRID_H=995;
const DETAIL_REVISION='equipment-enhancement-selected-second-20261115';
const INK=new Color(74,34,15),BLUE=new Color(0,86,179),GREEN=new Color(5,131,0),BROWN=new Color(140,80,39);
interface Cell {root:Node;icon:Node;level:Label;item:EquipmentItem|null;}

/** Owned equipment and live upgrade comparisons. */
export class EquipmentEnhancementPanel {
    readonly root:Node;readonly model=new EquipmentEnhancementModel();
    readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    private backdrop:Node;private gridPanel:Node;private detailPanel:Node;private tabs:Node[]=[];
    private cells:Cell[]=[];private thumb:Node;private empty:Label;private identity:Cell;private nextIdentity:Cell;
    private gridHeight=GRID_H;
    private modalGrid:ModalPanelSkin;private modalDetail:ModalPanelSkin;
    private name:Label;private kind:Label;private before:Label;private after:Label;
    private currentRows:Label[]=[];private nextRows:Label[]=[];private gold:Label;private yuanbao:Label;private notice:Label;
    private chance:Label;private failure:Label;private risk:Label;private growth:Label;private action:Node;
    private detailHeight=DH;private detailExtra=0;private lastWidth=720;private lastHeight=1280;
    private detailPositions=new Map<Node,{x:number;top:number;footer:boolean}>();
    private detailSizes=new Map<Label,number>();
    private align:()=>void;private layoutKey='';
    private offsets:Partial<Record<EnhancementCategory,number>>={};private timer:ReturnType<typeof setTimeout>|null=null;
    constructor(parent:Node,private skin:PopupSkin,private art:EquipmentEnhancementAssets,private store:EquipmentStore,
        private profile:()=>AttributeProfile,private currencies:()=>{gold:number;yuanbao:number},private onExit:()=>void){
        this.root=uiNode('EquipmentEnhancementLayer',parent);
        this.backdrop=shade('EnhancementShade',this.root,720,1280,150);tap(this.backdrop,()=>this.back());
        this.gridPanel=art.image('EnhancementGridPanel',this.root,'grid',0,0,GW,GH);this.gridPanel.addComponent(BlockInputEvents);
        this.detailPanel=uiNode('EnhancementDetailPanel',this.root,0,0,DW,DH);this.detailPanel.addComponent(BlockInputEvents);
        ENHANCEMENT_KINDS.forEach((kind,i)=>{
            const tab=art.image('EnhancementCategory-'+kind,this.gridPanel,'tab',LEFT+80+i*174-GW/2,GH/2-TAB_Y,145,67);
            skin.icon('CategoryIcon-'+kind,tab,kind,0,0,52);
            tap(tab,()=>this.setCategory(kind));this.tabs.push(tab);
        });
        this.viewport=uiNode('EnhancementGridViewport',this.gridPanel,0,GH/2-TOP-GRID_H/2,GRID_W,GRID_H);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('EnhancementGridContent',this.viewport,0,GRID_H/2,GRID_W,GRID_H);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.viewport.on(ScrollView.EventType.SCROLLING,()=>this.renderCells());
        this.empty=this.label('EnhancementEmpty',this.viewport,'暂无可强化装备',0,0,40,780,INK);
        this.thumb=art.image('EnhancementScrollbarThumb',this.gridPanel,'thumb',968-GW/2,0,15,110);
        this.hit('EnhancementGridClose',this.gridPanel,520,1450,112,112,GW,GH,onExit);
        this.name=this.text('EnhancementItemName','',464,205,54,780,INK);
        this.kind=this.text('EnhancementItemKind','',464,265,38,600,BROWN);
        // These two comparison frames deliberately retain the selected design's blue/green
        // state colors. They do not change the item's tier or its inventory frame.
        this.identity=this.createCell(this.detailPanel,220,()=>{},false);this.identity.root.name='EnhancementCurrentItem';
        this.nextIdentity=this.createCell(this.detailPanel,220,()=>{},false);this.nextIdentity.root.name='EnhancementNextItem';
        this.place(this.identity.root,260,405);this.place(this.nextIdentity.root,668,405);
        this.identity.level.node.active=this.nextIdentity.level.node.active=false;
        this.decor('EnhancementProgressArrow','progress-arrow',464,405,76,[[3,23],[31,23],[31,5],[39,4],[72,34],[72,44],[39,75],[31,74],[31,55],[3,55],[1,51],[1,27]]);
        this.before=this.text('EnhancementBeforeLevel','',260,565,66,330,INK);
        this.after=this.text('EnhancementAfterLevel','',668,565,66,330,GREEN);
        this.strip('EnhancementCurrentCaptionArt',260,622,150,44,'caption');
        this.strip('EnhancementNextCaptionArt',668,622,150,44,'caption');
        this.text('EnhancementCurrentCaption','当前',260,622,38,240);
        this.text('EnhancementNextCaption','强化后',668,622,38,240);
        this.divider('EnhancementComparisonDivider',752);
        this.strip('EnhancementProbabilityArt',464,820,804,78,'chance',true);
        this.chance=this.text('EnhancementChance','',315,820,43,470,GREEN,true);
        this.failure=this.text('EnhancementFailure','',710,820,37,295,BROWN,true);
        this.currencyIcon('ModalEnhancementGold','skill-coin',215,922,72);
        this.currencyIcon('ModalEnhancementYuanbao','skill-yuanbao',610,922,78);
        this.text('EnhancementGoldCost','',350,922,47,240,INK,true);
        this.text('EnhancementYuanbaoCost','',720,922,47,160,INK,true);
        this.gold=this.text('EnhancementGoldOwned','',330,975,35,340,BROWN,true);
        this.yuanbao=this.text('EnhancementYuanbaoOwned','',710,975,35,270,BROWN,true);
        this.action=hitArea('EquipmentEnhance',this.detailPanel,0,0,590,124);this.place(this.action,464,1095,true);
        this.strip('EnhancementActionArtwork',464,1095,590,124,'button',true);
        const actionLabel=this.text('EnhancementActionLabel','强化',464,1095,66,530,new Color(255,246,218),true);
        actionLabel.enableOutline=true;actionLabel.outlineColor=new Color(23,67,95);actionLabel.outlineWidth=3;
        tap(this.action,()=>this.enhance());this.action.setSiblingIndex(this.detailPanel.children.length-1);
        this.divider('EnhancementFooterDivider',1180,true);
        this.growth=this.text('EnhancementGrowth','',464,1225,34,820,BROWN,true);
        this.risk=this.text('EnhancementRisk','',464,1275,34,820,BROWN,true);
        this.text('EnhancementUnlimited','强化等级无上限',464,1320,34,780,BROWN,true);
        this.notice=this.text('EnhancementNotice','',464,1275,34,820,BROWN,true);this.notice.node.active=false;
        this.root.active=false;
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
    }
    private label(name:string,parent:Node,value:string,x:number,y:number,size:number,width:number,color=INK){
        const label=uiText(name,parent,value,x,y,size,width,color);label.enableWrapText=false;return label;
    }
    private text(name:string,value:string,x:number,top:number,size:number,width:number,color=INK,footer=false){
        const label=this.label(name,this.detailPanel,value,0,0,size,width,color);
        if(this.art.font){label.font=this.art.font;label.isBold=false;}
        label.lineHeight=size*1.2;this.detailSizes.set(label,size);this.place(label.node,x,top,footer);return label;
    }
    private place(node:Node,x:number,top:number,footer=false){
        this.detailPositions.set(node,{x,top,footer});node.setPosition(x-DW/2,this.detailHeight/2-top-(footer?this.detailExtra:0));return node;
    }
    /** Stretch only blank control pixels; all copy and amounts remain live labels. */
    private strip(name:string,x:number,top:number,w:number,h:number,key:string,footer=false){
        const n=uiNode(name,this.detailPanel,0,0,w,h);this.place(n,x,top,footer);
        const mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=mask.subComp as Graphics;g.roundRect(-w/2+1,-h/2+2,w-2,h-4,key==='button'?27:h/2-2);g.fill();
        const cap=(key==='caption'?22/41:key==='chance'?48/73:42/112)*h;
        this.art.image(name+'Middle',n,key+'-middle',0,0,w-2*cap,h);
        this.art.image(name+'Left',n,key+'-left',-w/2+cap/2,0,cap,h);
        const right=this.art.image(name+'Right',n,key==='caption'?'caption-left':key+'-right',w/2-cap/2,0,cap,h);
        if(key==='caption')right.setScale(-1,1,1);return n;
    }
    private decor(name:string,key:string,x:number,top:number,size:number,points:number[][],footer=false){
        const f=this.art.frames[key],q=size/Math.max(f.rect.width,f.rect.height),w=f.rect.width*q,h=f.rect.height*q;
        const n=uiNode(name,this.detailPanel,0,0,w,h);this.place(n,x,top,footer);
        const mask=n.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;const g=mask.subComp as Graphics;
        points.forEach(([px,py],i)=>{if(i)g.lineTo(px*q-w/2,h/2-py*q);else g.moveTo(px*q-w/2,h/2-py*q);});g.close();g.fill();
        this.art.image(name+'Pixels',n,key,0,0,w,h);return n;
    }
    private divider(name:string,top:number,footer=false){
        const n=uiNode(name,this.detailPanel);this.place(n,464,top,footer);
        const g=n.addComponent(Graphics);g.strokeColor=new Color(204,151,79);g.lineWidth=1.3;
        g.moveTo(-374,0);g.lineTo(-24,0);g.moveTo(24,0);g.lineTo(374,0);g.stroke();
        this.decor(name+'Diamond','divider-diamond',464,top,25,[[15,3],[27,14],[16,27],[3,15]],footer);
    }
    private currencyIcon(name:string,key:string,x:number,top:number,size:number){
        const f=this.skin.frames[key],q=size/Math.max(f.rect.width,f.rect.height);
        const n=uiNode(name,this.detailPanel,0,0,f.rect.width*q,f.rect.height*q),s=n.addComponent(Sprite);
        s.spriteFrame=f;s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;
        n.getComponent(UITransform).setContentSize(f.rect.width*q,f.rect.height*q);this.place(n,x,top,true);
    }
    private resizeDetail(count:number){
        this.detailExtra=Math.max(0,count-1)*52;this.detailHeight=DH+this.detailExtra;
        this.detailPanel.getComponent(UITransform).setContentSize(DW,this.detailHeight);
        this.modalDetail?.template.resize(DW,this.detailHeight);
        for(const [node,p]of this.detailPositions)if(node.isValid)node.setPosition(p.x-DW/2,this.detailHeight/2-p.top-(p.footer?this.detailExtra:0));
        // The comparison divider follows the final attribute row too.
        for(const name of ['EnhancementComparisonDivider','EnhancementComparisonDividerDiamond']){
            const n=this.detailPanel.getChildByName(name);if(n)n.setPosition(n.position.x,this.detailHeight/2-752-this.detailExtra);
        }
    }
    private hit(name:string,parent:Node,x:number,y:number,w:number,h:number,pw:number,ph:number,fn:()=>void){
        const n=hitArea(name,parent,x-pw/2,ph/2-y,w,h);tap(n,fn);return n;
    }
    private createCell(parent:Node,size:number,click:()=>void,normalize=true):Cell{
        const root=this.art.image('EnhancementCell',parent,'brown',0,0,size,size),icon=uiNode('EquipmentIcon',root);
        if(normalize)this.skin.registerEquipmentFrame(root,size);
        const sprite=icon.addComponent(Sprite);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
        const level=this.label('EnhancementLevel',root,'+0',size*.29,size*.33,size*.23,size*.55,new Color(255,255,255));
        level.enableOutline=true;level.outlineColor=new Color(46,24,12);level.outlineWidth=size*.027;
        tap(root,click);return {root,icon,level,item:null};
    }
    private bindCell(cell:Cell,item:EquipmentItem,size:number,stateFrame?:string){
        cell.item=item;cell.root.getComponent(Sprite).spriteFrame=this.art.frames[stateFrame||equipmentTier(item).frame];
        const frame=this.skin.icons[item.catalogId||item.id],sprite=cell.icon.getComponent(Sprite);sprite.spriteFrame=frame;
        const geometry=backpackEquipmentIconLayout(item,this.skin.equipmentDisplay,stateFrame?size*1.5:size);
        cell.icon.getComponent(UITransform).setContentSize(geometry.width,geometry.height);
        cell.icon.setPosition(geometry.x,geometry.y);cell.icon.angle=geometry.rotation;
        cell.level.string='+'+detailEnhancementLevel(item);
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(assets&&!this.modalGrid){
            this.modalGrid=new ModalPanelSkin(this.gridPanel,assets,{width:GW,height:GH,title:'装备强化',onClose:this.onExit,
                hide:['EnhancementGridClose'],lightText:['EnhancementEmpty']});
            this.modalDetail=new ModalPanelSkin(this.detailPanel,assets,{width:DW,height:this.detailHeight,title:'装备强化',onClose:this.onExit});
        }
        this.modalGrid?.setEnabled(!!assets);this.modalDetail?.setEnabled(!!assets);
    }
    get detailOpen(){return !!this.model.selected;}
    show(){
        this.hide();this.model.reset();this.offsets={};this.model.setItems(this.store.ownedItems);
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.renderState();this.resizeContent();this.scroll.scrollToTop(0);this.setCategory(this.model.category);
    }
    refresh(){
        const id=this.model.selectedId;this.model.setItems(this.store.ownedItems);
        this.resizeContent();this.renderCells();if(id&&this.model.selected)this.renderDetail();
        if(id&&!this.model.selected)this.renderState();
    }
    setCategory(kind:EnhancementCategory){
        if(this.detailOpen)return;
        this.offsets[this.model.category]=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();
        if(!this.model.setCategory(kind))return;
        this.resizeContent();this.scroll.scrollToOffset(new Vec2(0,this.offsets[kind]||0),0);
        ENHANCEMENT_KINDS.forEach((k,i)=>this.tabs[i].getComponent(Sprite).spriteFrame=this.art.frames[k===kind?'tabSelected':'tab']);
        this.renderState();this.renderCells();
    }
    private resizeContent(){this.content.getComponent(UITransform).height=Math.max(this.gridHeight,Math.ceil(this.model.visible.length/5)*ROW-(ROW-CELL));}
    private renderCells(){
        const items=this.model.visible,offset=Math.max(0,this.scroll.getScrollOffset().y),first=Math.max(0,Math.floor(offset/ROW)-1)*5;
        while(this.cells.length<Math.min(items.length,40)){
            let cell:Cell;cell=this.createCell(this.content,CELL,()=>{if(cell.item)this.select(cell.item.id);});this.cells.push(cell);
        }
        this.cells.forEach((cell,i)=>{
            const index=first+i,item=items[index];cell.root.active=!!item;if(!item)return;
            cell.root.name='EnhancementItem-'+item.id;cell.root.setPosition(-GRID_W/2+CELL/2+index%5*COL,-CELL/2-Math.floor(index/5)*ROW);this.bindCell(cell,item,CELL);
        });
        this.empty.node.active=!items.length;
        const max=this.scroll.getMaxScrollOffset().y;this.thumb.active=max>1;
        this.thumb.setPosition(968-GW/2,GH/2-TOP-55-(max?Math.min(1,offset/max):0)*(GRID_H-110));
    }
    select(id:string){
        if(!this.model.select(id))return;
        this.offsets[this.model.category]=this.scroll.getScrollOffset().y;this.scroll.stopAutoScroll();this.clearNotice();this.renderDetail();this.renderState();
    }
    private renderState(){this.gridPanel.active=!this.detailOpen;this.detailPanel.active=this.detailOpen;}
    private renderDetail(){
        const p=this.model.preview(this.profile(),this.store.economy),item=this.model.selected;if(!p||!item)return;
        this.bindCell(this.identity,item,220,'blue');this.bindCell(this.nextIdentity,item,220,'green');
        this.name.string=item.name;this.kind.string=KIND_NAMES[item.kind];
        this.before.string='+'+p.currentLevel;
        if(this.store.economy){this.after.string=p.nextLevel!==null?'+'+p.nextLevel:'—';
            this.detailPanel.getChildByName('EnhancementGoldCost').getComponent(Label).string=p.goldCost===null?'—':this.money(p.goldCost);
            this.detailPanel.getChildByName('EnhancementYuanbaoCost').getComponent(Label).string=p.yuanbaoCost===null?'—':this.money(p.yuanbaoCost);
            this.chance.string=p.successChance===null?(p.error||'报价暂不可用'):'成功率 '+successChanceText(p.successChance);
            this.failure.string=p.successChance===null?'':p.successChance===1?'本次必成':'失败降至 +'+p.failureLevel;
            this.risk.string=p.successChance===null?'':p.successChance===1?'成功 +1 · 本次必成':'失败仍消耗资源 · 最低 +0';
            this.growth.string=p.attributeBonusBpsPerLevel===null?'':'每级基础属性 +'+p.attributeBonusBpsPerLevel/100+'% · 属性向下取整';}
        for(const label of [...this.currentRows,...this.nextRows]){this.detailPositions.delete(label.node);this.detailSizes.delete(label);label.node.active=false;label.node.destroy();}this.currentRows=[];this.nextRows=[];
        this.resizeDetail(p.current.length);
        p.current.forEach((row,i)=>{
            this.currentRows.push(this.text('EnhancementBefore-'+row.key,row.label+' '+row.value,260,695+i*52,42,375,INK));
            const next=p.nextAttributes?.find(r=>r.key===row.key);
            this.nextRows.push(this.text('EnhancementAfter-'+row.key,row.label+' '+(next?.value||(this.store.economy?'—':'待配置')),668,695+i*52,42,375,GREEN));
        });
        const money=this.currencies();this.gold.string='拥有 '+this.money(money.gold);this.yuanbao.string='拥有 '+this.money(money.yuanbao);
        this.layout(this.lastWidth,this.lastHeight);
    }
    private money(value:number){return Number.isFinite(value)?Math.max(0,Math.floor(value)).toLocaleString('en-US'):'待配置';}
    enhance(){if(!this.detailOpen)return;this.clearNotice();
        if(this.store.economy)try{const result=this.store.economy.enhance(this.model.selectedId,detailEnhancementLevel(this.model.selected));this.refresh();
            this.notice.string=(result.success?'强化成功：':'强化失败：')+'+'+result.fromLevel+' → +'+result.toLevel+(result.success?'':'（资源已消耗）');
            this.notice.color=result.success?GREEN:new Color(176,39,25);
        }catch(error){this.notice.string=error.message;this.notice.color=new Color(176,39,25);}
        this.renderDetail();this.risk.node.active=false;this.notice.node.active=true;this.timer=setTimeout(()=>this.clearNotice(),2400);}
    private clearNotice(){if(this.timer){clearTimeout(this.timer);this.timer=null;}this.notice.node.active=false;this.risk.node.active=true;}
    back(){
        if(this.detailOpen){this.model.back();this.clearNotice();this.renderState();this.scroll.scrollToOffset(new Vec2(0,this.offsets[this.model.category]||0),0);this.renderCells();}
        else this.onExit();
    }
    private measureKey(width:number,height:number){
        const box=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        return [width,height,box?.width,box?.height].join('/');
    }
    layout(width:number,height:number){
        this.layoutKey=this.measureKey(width,height);
        this.lastWidth=width;this.lastHeight=height;
        resizeShade(this.backdrop,width,height,150);
        for(const [panel,w,h] of [[this.gridPanel,GW,GH],[this.detailPanel,DW,this.detailHeight]] as [Node,number,number][]){
            const modal=panel===this.gridPanel?this.modalGrid:this.modalDetail;
            if(modal?.enabled){modal.layout(width,height);continue;}
            const availableWidth=panel===this.gridPanel?width:width-24;
            const scale=Math.max(.01,Math.min(availableWidth/w,(height-180)/h));panel.setScale(scale,scale,1);panel.setPosition(0,15);
        }
        const canvas=typeof document!=='undefined'?document.getElementById('GameCanvas')?.getBoundingClientRect():null;
        const css=canvas?Math.min(canvas.width/width,canvas.height/height):1,scale=Math.abs(this.detailPanel.scale.x)*css;
        for(const [label,base]of this.detailSizes){label.fontSize=Math.ceil(Math.max(base,14.2/Math.max(.01,scale)));label.lineHeight=label.fontSize*1.2;label.node.getComponent(UITransform).height=label.fontSize*1.8;}
        this.action.getComponent(UITransform).height=Math.max(124,44.5/Math.max(.01,scale));
        const offset=this.scroll.getScrollOffset().y,gridScale=this.skin.equipmentFrameWorldSize/(CELL*Math.abs(this.gridPanel.worldScale.x));
        this.gridHeight=GRID_H/gridScale;this.viewport.setScale(gridScale,gridScale,1);
        this.viewport.getComponent(UITransform).setContentSize(GRID_W,this.gridHeight);
        this.content.setPosition(0,this.gridHeight/2);this.resizeContent();
        this.scroll.scrollToOffset(new Vec2(0,Math.max(0,Math.min(offset,this.scroll.getMaxScrollOffset().y))),0);this.renderCells();
    }
    hide(){this.root.active=false;this.scroll?.stopAutoScroll();this.clearNotice();}
    snapshot(){return {open:this.active,revision:ENHANCEMENT_REVISION,detailRevision:DETAIL_REVISION,view:this.detailOpen?'detail':'grid',category:this.model.category,
        availableIds:this.model.items.map(i=>i.id),filteredIds:this.model.visible.map(i=>i.id),selectedId:this.model.selectedId,
        visibleIds:this.cells.filter(c=>c.root.active&&-c.root.position.y+CELL/2>this.scroll.getScrollOffset().y&&-c.root.position.y-CELL/2<this.scroll.getScrollOffset().y+this.gridHeight).map(c=>c.item.id),scrollOffset:this.scroll.getScrollOffset().y,
        columns:5,visibleRows:6,preview:this.model.preview(this.profile(),this.store.economy),noticeVisible:this.notice.node.active,
        goldOwned:this.gold.string,yuanbaoOwned:this.yuanbao.string,configured:!!this.store.economy,previewOnly:!this.store.economy};}
    destroy(){this.hide();director.off(Director.EVENT_BEFORE_DRAW,this.align);this.root.destroy();}
}
