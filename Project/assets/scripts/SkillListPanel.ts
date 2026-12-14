import { UI_FONT } from './UiTypography';
import { BlockInputEvents, Color, Graphics, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { PopupSkin, actionDensity, fitActionFace, hitArea, tap, uiButtonText, uiNode, uiText, popupAction } from './PopupSkin';
import { MODAL_MIN_ACTION_HIT } from './PopupPresentation';
import { TopMessageToast } from './TopMessageToast';
import { SkillId } from './core/ProjectUIState';
import { SKILL_LIST_PREVIEW, SKILL_PREVIEW_BALANCE, SkillPreview, gongshaAttackBonusText, skillPreviewNotice } from './SkillListPreview';
import { EconomyStore } from './core/EconomyStore';
import { resourceEntry, layoutResourceAmounts, setResourceValue, sizeResourceRow } from './ResourceSummary';

const SCALE=704/828,VIEW_TOP=28,BOTTOM=46,ROW_WIDTH=800,GAP=14;
const COLLAPSED_HEIGHT=112,LIST_EDGE=4;
const DETAIL_TOP=122,EFFECT_WIDTH=320,EFFECT_HEIGHT=96,EFFECT_ROW_SPACING=88;
const CONTENT_LEFT=-ROW_WIDTH/2+28;
const INK=new Color(81,43,18),MUTED=new Color(139,95,52),RED=new Color(176,39,25),GREEN=new Color(31,117,17);

/** Live skill progression; an unconfigured trial retains its presentation preview. */
export class SkillListPanel {
    readonly root:Node;readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    readonly revision='skill-effect-panel-compact-20261124';
    expanded:SkillId|null=null;
    private rows:Node[]=[];private readyForLayout=false;private listEdge=LIST_EDGE;
    private actionControl:Node|null=null;
    private costRow:{root:Node;items:ReturnType<typeof resourceEntry>[]} | null=null;
    private sourceHeight=1500;private rowPositions:Partial<Record<SkillId,{top:number;height:number}>>={};
    constructor(parent:Node,private skin:PopupSkin,private messages:TopMessageToast,private economy?:EconomyStore,private onLayout?:()=>void){
        this.root=uiNode('SkillListPanel',parent,0,0,828,1500);this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        this.root.addComponent(BlockInputEvents);
        this.viewport=uiNode('SkillsViewport',this.root,0,-800,ROW_WIDTH+6,1100);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('SkillsContent',this.viewport,0,550,ROW_WIDTH+6,1200);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.refresh();this.readyForLayout=true;
    }
    private get skillRows():ReadonlyArray<SkillPreview>{
        if(!this.economy)return SKILL_LIST_PREVIEW;
        return SKILL_LIST_PREVIEW.map(base=>{
            const level=this.economy.level(base.id),current=this.economy.skillRow(base.id),next=this.economy.nextSkill(base.id),requirement=this.economy.skillRequirement(base.id);
            const passive=base.id==='gongsha'||base.id==='cisha';
            const effect=(row:{triggerChanceBps?:number;damageMultiplierBps?:number})=>
                (passive?row.triggerChanceBps:row.damageMultiplierBps)/100+'%';
            const attackBonus=base.id==='gongsha'?{
                current:current?gongshaAttackBonusText(current.toLevel):undefined,
                next:next?gongshaAttackBonusText(next.toLevel):undefined,
            }:undefined;
            return {...base,attackBonus,level,maxLevel:this.economy.config.skillLevelCap,state:!next?'max':requirement?(requirement.endsWith('不足')?'insufficient':'locked'):level?'upgrade':'unlearned',
                current:current?effect(current):'',next:next?effect(next):undefined,gold:next?.gold,books:next?.yuanbao,requirement} as SkillPreview;
        });
    }
    refresh(){
        const offset=this.scroll.getScrollOffset().y;this.render();
        this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);if(this.readyForLayout)this.onLayout?.();
    }
    private text(name:string,parent:Node,text:string,x:number,y:number,size:number,width:number,color=INK,bold=false){return uiText(name,parent,text,x,y,size,width,color,bold);}
    private image(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number,sliced=false){
        if(!sliced)return this.skin.image(name,parent,'skill-'+key,x,y,w,h);
        // Keep the generated rim at half source density while the center stretches.
        const n=uiNode(name,parent,x,y,w,h),art=this.skin.image(name+'Artwork',n,'skill-'+key,0,0,w*2,h*2,true);
        art.setScale(.5,.5,1);return n;
    }
    private fit(name:string,parent:Node,key:string,x:number,y:number,w:number,h:number){
        const f=this.skin.frames['skill-'+key],r=Math.min(w/f.rect.width,h/f.rect.height);
        return this.image(name,parent,key,x,y,f.rect.width*r,f.rect.height*r);
    }
    private middleHeight(skill:SkillPreview,effectHeight:number){
        const lines=skill.description.split('\n').reduce((count,line)=>{
            const units=Array.from(line).reduce((n,c)=>n+(/[\x00-\x7f]/.test(c)?.55:1),0);
            return count+Math.max(1,Math.ceil(units/12));
        },0);
        return Math.max(effectHeight+4,6+lines*36);
    }
    private introduction(parent:Node,skill:SkillPreview,left:number){
        const node=uiNode('SkillIntroduction-'+skill.id,parent,left,-DETAIL_TOP-6,350,36);
        node.getComponent(UITransform).setAnchorPoint(0,1);
        const text=node.addComponent(Label);
        text.fontFamily=UI_FONT;text.color=INK;text.isBold=false;
        text.fontSize=27;text.lineHeight=36;text.horizontalAlign=Label.HorizontalAlign.LEFT;
        text.verticalAlign=Label.VerticalAlign.TOP;text.overflow=Label.Overflow.RESIZE_HEIGHT;
        text.string=skill.description;
    }
    private effectLine(parent:Node,prefix:string,id:SkillId,title:string,y:number,current?:string,next?:string,endLabel?:string){
        const valueY=y-18;
        this.text(prefix+'Title-'+id,parent,title,0,y+20,25,300);
        if(current){
            const split=next||endLabel;
            this.text(prefix+'Current-'+id,parent,current,split?-90:0,valueY,31,split?136:300,INK,true);
        }
        if(next){
            if(current)this.text(prefix+'Arrow-'+id,parent,'→',0,valueY,24,36,new Color(219,142,13));
            this.text(prefix+'Value-'+id,parent,next,current?90:0,valueY,31,current?136:300,GREEN,true);
        }else if(endLabel){
            this.text(prefix+'Value-'+id,parent,endLabel,86,valueY,25,140,MUTED);
        }
    }
    private effects(parent:Node,skill:SkillPreview,middleHeight:number,height:number){
        const effect=uiNode('SkillEffectPanel-'+skill.id,parent,217,-DETAIL_TOP-middleHeight/2,EFFECT_WIDTH,height);
        const g=effect.addComponent(Graphics);
        effect.setScale(.94,.94,1);g.fillColor=new Color(225,225,179);
        g.roundRect(-EFFECT_WIDTH/2,-height/2,EFFECT_WIDTH,height,18);g.fill();
        const bonus=skill.attackBonus;
        const offset=bonus?EFFECT_ROW_SPACING/2:0;
        const endLabel=bonus?undefined:skill.state==='max'?'已满级':'暂无下级';
        this.effectLine(effect,'SkillEffect',skill.id,skill.effect,offset,skill.current,skill.next,endLabel);
        if(bonus){
            this.effectLine(effect,'SkillAttackBonus',skill.id,'附加攻击力',-offset,bonus.current,bonus.next);
        }
    }
    preferredHeight(modalWidth?:number){
        const count=SKILL_LIST_PREVIEW.length;
        const listHeight=count*COLLAPSED_HEIGHT+Math.max(0,count-1)*GAP;
        return modalWidth?listHeight*modalWidth/ROW_WIDTH:(VIEW_TOP+2*LIST_EDGE+listHeight+BOTTOM)*SCALE;
    }
    private plaque(parent:Node,id:string,label:string,learned:boolean){
        const n=uiNode('SkillLevelPill-'+id,parent,-38,-54,118,38),g=n.addComponent(Graphics);n.setScale(.94,.94,1);
        const poly=(w:number,h:number)=>{g.moveTo(-w/2+10,-h/2);g.lineTo(w/2-10,-h/2);g.lineTo(w/2,0);g.lineTo(w/2-10,h/2);g.lineTo(-w/2+10,h/2);g.lineTo(-w/2,0);g.close();};
        g.fillColor=learned?new Color(104,63,12):new Color(66,62,52);poly(118,38);g.fill();
        g.fillColor=learned?new Color(255,199,47):new Color(186,181,159);poly(114,34);g.fill();
        g.fillColor=learned?new Color(16,100,149):new Color(86,86,75);poly(105,26);g.fill();
        const l=this.text('SkillLevel-'+id,n,label,0,0,21,103,new Color(255,242,201),true);
        l.enableOutline=true;l.outlineColor=new Color(60,42,19);l.outlineWidth=1;
    }
    private render(){
        this.actionControl=null;
        this.costRow=null;
        for(const row of this.rows){row.active=false;row.destroy();}this.rows=[];this.rowPositions={};
        let top=this.listEdge;
        for(const skill of this.skillRows){
            const open=this.expanded===skill.id,effectHeight=EFFECT_HEIGHT+(skill.attackBonus?EFFECT_ROW_SPACING:0);
            const middle=this.middleHeight(skill,effectHeight);
            const footerTop=DETAIL_TOP+middle+17,footerCenter=footerTop+48;
            const height=open?footerCenter+54:COLLAPSED_HEIGHT;
            const row=this.image('SkillCard-'+skill.id,this.content,'row',0,-top-height/2,ROW_WIDTH,height,true);
            this.rows.push(row);this.rowPositions[skill.id]={top,height};
            const inner=uiNode('SkillCardContent-'+skill.id,row,0,height/2);
            if(open){
                const lines=uiNode('SkillDividers-'+skill.id,inner),line=lines.addComponent(Graphics);
                line.strokeColor=new Color(200,160,106);line.lineWidth=1.5;
                line.moveTo(CONTENT_LEFT,-105);line.lineTo(-CONTENT_LEFT,-105);line.moveTo(CONTENT_LEFT,-footerTop);line.lineTo(-CONTENT_LEFT,-footerTop);
                line.moveTo(38,-DETAIL_TOP);line.lineTo(38,-DETAIL_TOP-middle);line.stroke();
            }
            const icon=this.fit('SkillIcon-'+skill.id,inner,skill.id,-340,-56,82,82);
            if(!skill.level)icon.getComponent(Sprite).color=new Color(145,145,145);
            this.plaque(inner,skill.id,skill.level?'Lv.'+skill.level+' / '+skill.maxLevel:'未学习',skill.level>0);
            const title=this.text('SkillName-'+skill.id,inner,skill.name,-198,-54,33,176,skill.level?INK:MUTED,true);title.horizontalAlign=Label.HorizontalAlign.LEFT;
            const header=hitArea('SkillHeader-'+skill.id,inner,-28,-54,700,105);tap(header,()=>this.toggle(skill.id));
            const arrow=this.fit('SkillChevron-'+skill.id,inner,'chevron',346,-54,34,24);
            if(open)arrow.setRotationFromEuler(0,0,180);
            const arrowHit=hitArea('SkillChevronHit-'+skill.id,inner,346,-54,76,90);tap(arrowHit,()=>this.toggle(skill.id));
            if(open){
                const iconLeft=icon.position.x-icon.getComponent(UITransform).width/2;
                this.introduction(inner,skill,iconLeft);
                this.effects(inner,skill,middle,effectHeight);
                this.resources(inner,skill,iconLeft,-footerCenter);
                if(skill.state==='max')this.text('SkillMaxLabel-'+skill.id,inner,'已满级',264,-footerCenter,28,218,MUTED);
                else this.action(inner,skill,264,-footerCenter,218);
            }
            top+=height+GAP;
        }
        this.content.getComponent(UITransform).height=top-GAP+this.listEdge;
    }
    private resources(parent:Node,skill:SkillPreview,left:number,y:number){
        const row=uiNode('SkillUpgradeResources-'+skill.id,parent,left,y);row.setScale(.63,.63,1);
        const wallet=this.economy?.wallet;
        const entries=[
            {name:'SkillGold-'+skill.id,cost:skill.gold,owned:wallet?.gold??SKILL_PREVIEW_BALANCE.gold,icon:'currency-gold'},
            {name:'SkillYuanbao-'+skill.id,cost:skill.books,owned:wallet?.yuanbao??SKILL_PREVIEW_BALANCE.books,icon:'currency-diamond'},
        ].filter(entry=>entry.cost!==undefined&&entry.cost>0);
        if(!entries.length){
            if(skill.state!=='max')this.text('SkillFree-'+skill.id,row,'免费',90,0,42,180,MUTED).horizontalAlign=Label.HorizontalAlign.LEFT;
            return;
        }
        const views=entries.map(entry=>{
            const view=resourceEntry(row,entry.name,0,this.skin.frames.purple,this.skin.frames[entry.icon]);
            setResourceValue(view.label,{kind:'cost',amount:entry.cost,owned:entry.owned});return view;
        });
        this.costRow={root:row,items:views};
    }
    private action(parent:Node,skill:SkillPreview,x:number,y:number,width:number){
        const node=uiNode('SkillAction-'+skill.id,parent,x,y,width,69);
        this.actionControl=node;
        const button=popupAction(node,this.skin.actions,skill.level?'升级':'学习',()=>this.previewAction(skill.id),{labelName:'SkillActionLabel-'+skill.id});
        button.setState(skill.state==='insufficient'||skill.state==='locked'?'explain':'enabled');
    }
    private maxBadge(parent:Node,id:SkillId,x:number,y:number,w:number,h:number){
        const n=this.fit('SkillMaxBadge-'+id,parent,'max-badge',x,y,w,h);
        uiButtonText('SkillMaxLabel-'+id,n,'已满级',32,w-78,new Color(122,77,0));
    }
    toggle(id:SkillId){
        this.stop();const old=this.rowPositions[id],offset=this.scroll.getScrollOffset().y,anchor=(old?.top||0)-offset;
        this.expanded=this.expanded===id?null:id;this.render();this.onLayout?.();
        const row=this.rowPositions[id],max=this.scroll.getMaxScrollOffset().y;
        // Preserve the tapped heading's position, then reveal its expanded body when it fits.
        let next=Math.max(0,Math.min((row?.top||0)-anchor,max));
        const view=this.viewport.getComponent(UITransform).height;
        if(this.expanded===id&&row){next=Math.min(Math.max(next,row.top+row.height-view),row.top);next=Math.max(0,Math.min(next,max));}
        this.scroll.scrollToOffset(new Vec2(0,next),0);
    }
    private inFlight=false;
    async previewAction(id:SkillId){
        if(this.inFlight)return;
        const skill=this.skillRows.find(s=>s.id===id);if(!skill)return;
        if(!this.economy){this.messages.show(this,skillPreviewNotice(skill),{icon:'warning'});return;}
        this.inFlight=true;
        try{
            let level:number;
            if(this.economy.isServerAuthoritative){
                const out=await this.economy.performOnlineAction<{level:number}>('upgrade_skill',{skillId:id,expectedLevel:skill.level});
                level=out.level;
            }else{
                level=this.economy.upgradeSkill(id,skill.level);
            }
            this.messages.show(this,skill.name+'已提升至 '+level+' 级');
        }catch(error){this.messages.show(this,error.message,{icon:'warning'});}
        finally{this.inFlight=false;}
    }
    layout(height:number,modalWidth?:number){
        const edge=modalWidth?0:LIST_EDGE,offset=this.scroll.getScrollOffset().y;
        if(edge!==this.listEdge){this.listEdge=edge;this.render();}
        const scale=modalWidth?modalWidth/ROW_WIDTH:SCALE,top=modalWidth?0:VIEW_TOP;
        const bottom=modalWidth?0:BOTTOM;
        this.sourceHeight=height/scale;this.root.setScale(scale,scale,1);this.root.getComponent(UITransform).setContentSize(modalWidth?ROW_WIDTH:828,this.sourceHeight);
        const vh=Math.max(1,this.sourceHeight-top-bottom),width=modalWidth?ROW_WIDTH:ROW_WIDTH+6;
        this.viewport.setPosition(0,-top-vh/2);this.viewport.getComponent(UITransform).setContentSize(width,vh);
        this.content.getComponent(UITransform).width=width;
        this.content.setPosition(0,vh/2);this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        if(this.actionControl){
            const node=this.actionControl;
            const face=fitActionFace(node,'small');
            const hit=node.getComponent(UITransform);
            hit.height=Math.max(69,MODAL_MIN_ACTION_HIT/actionDensity(node));
            const contentRight=-CONTENT_LEFT;
            hit.setAnchorPoint(1-face.width/(2*hit.width),.5);
            node.setPosition(contentRight-face.width/2,node.position.y);
            if(this.costRow){
                const {root,items}=this.costRow;
                const unit=sizeResourceRow(root,'compact');
                const width=node.position.x-face.width/2-root.position.x-24;
                layoutResourceAmounts(items,width/unit,'left');
            }
        }
    }
    show(){this.stop();this.expanded=null;this.refresh();this.scroll.scrollToTop(0);}
    stop(){this.scroll.stopAutoScroll();this.messages.dismiss(this);}
    snapshot(){return {revision:this.revision,notice:this.messages.textFor(this),previewOnly:!this.economy,expanded:this.expanded,balance:this.economy?.wallet||SKILL_PREVIEW_BALANCE,skills:this.skillRows.map(s=>({...s,yuanbao:this.economy?s.books:undefined})),offset:this.scroll.getScrollOffset().y,viewportHeight:this.viewport.getComponent(UITransform).height,contentHeight:this.content.getComponent(UITransform).height};}
    destroy(){this.stop();}
}
