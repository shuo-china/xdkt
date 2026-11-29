import { BlockInputEvents, Color, Graphics, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { PopupSkin, hitArea, tap, uiNode, uiText } from './PopupSkin';
import { SkillId } from './ProjectUIState';
import { SKILL_LIST_PREVIEW, SKILL_PREVIEW_BALANCE, SkillPreview, skillPreviewNotice } from './SkillListPreview';
import { EconomyStore } from './EconomyStore';
import { resourceAmount } from './ResourceSummary';

const SCALE=704/828,VIEW_TOP=22,BOTTOM=22,ROW_WIDTH=772,GAP=14;
const INK=new Color(81,43,18),MUTED=new Color(139,95,52),RED=new Color(176,39,25),GREEN=new Color(31,117,17);

/** Live skill progression; an unconfigured trial retains its presentation preview. */
export class SkillListPanel {
    readonly root:Node;readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    readonly revision='skill-list-faithful-20261114';
    expanded:SkillId|null=null;
    private rows:Node[]=[];private tray:Node;
    private notice:Label;private noticeTimer:ReturnType<typeof setTimeout>|null=null;
    private sourceHeight=1500;private rowPositions:Partial<Record<SkillId,{top:number;height:number}>>={};
    constructor(parent:Node,private skin:PopupSkin,private economy?:EconomyStore,private onLayout?:()=>void){
        this.root=uiNode('SkillListPanel',parent,0,0,828,1500);this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        this.root.addComponent(BlockInputEvents);
        this.tray=uiNode('SkillListTray',this.root);this.tray.addComponent(Graphics);
        this.viewport=uiNode('SkillsViewport',this.root,0,-800,ROW_WIDTH+6,1100);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('SkillsContent',this.viewport,0,550,ROW_WIDTH+6,1200);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.notice=this.text('SkillsNotice',this.root,'',0,-1455,23,735,MUTED);this.notice.node.active=false;
        this.refresh();
    }
    private get skillRows():ReadonlyArray<SkillPreview>{
        if(!this.economy)return SKILL_LIST_PREVIEW;
        return SKILL_LIST_PREVIEW.map(base=>{
            const level=this.economy.level(base.id),current=this.economy.skillRow(base.id),next=this.economy.nextSkill(base.id),requirement=this.economy.skillRequirement(base.id);
            const effect=(row:any)=>Number.isFinite(row?.damageMultiplierBps)?(row.damageMultiplierBps/100)+'%':'—';
            return {...base,effect:'伤害系数',level,maxLevel:this.economy.config.skillLevelCap,state:!next?'max':requirement?(requirement.endsWith('不足')?'insufficient':'locked'):level?'upgrade':'unlearned',
                current:level?effect(current):'未学习',next:next?effect(next):undefined,gold:next?.gold,books:next?.yuanbao,requirement} as SkillPreview;
        });
    }
    refresh(){
        const offset=this.scroll.getScrollOffset().y;this.render();
        this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);this.clearNotice();
    }
    private text(name:string,parent:Node,text:string,x:number,y:number,size:number,width:number,color=INK){return uiText(name,parent,text,x,y,size,width,color);}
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
    get preferredHeight(){return this.expanded?727:430;}
    private plaque(parent:Node,id:string,label:string,learned:boolean){
        const n=uiNode('SkillLevelPill-'+id,parent,-294,-108,118,38),g=n.addComponent(Graphics);n.setScale(.94,.94,1);
        const poly=(w:number,h:number)=>{g.moveTo(-w/2+10,-h/2);g.lineTo(w/2-10,-h/2);g.lineTo(w/2,0);g.lineTo(w/2-10,h/2);g.lineTo(-w/2+10,h/2);g.lineTo(-w/2,0);g.close();};
        g.fillColor=learned?new Color(104,63,12):new Color(66,62,52);poly(118,38);g.fill();
        g.fillColor=learned?new Color(255,199,47):new Color(186,181,159);poly(114,34);g.fill();
        g.fillColor=learned?new Color(16,100,149):new Color(86,86,75);poly(105,26);g.fill();
        const l=this.text('SkillLevel-'+id,n,label,0,0,21,103,new Color(255,242,201));
        l.enableOutline=true;l.outlineColor=new Color(60,42,19);l.outlineWidth=1;
    }
    private render(){
        for(const row of this.rows){row.active=false;row.destroy();}this.rows=[];this.rowPositions={};
        let top=4;
        for(const skill of this.skillRows){
            const open=this.expanded===skill.id,height=open?455:160;
            const row=this.image('SkillCard-'+skill.id,this.content,'row',0,-top-height/2,ROW_WIDTH,height,true);
            this.rows.push(row);this.rowPositions[skill.id]={top,height};
            const inner=uiNode('SkillCardContent-'+skill.id,row,0,height/2);
            const icon=this.fit('SkillIcon-'+skill.id,inner,skill.id,-294,-72,94,94);
            if(skill.level===0)icon.getComponent(Sprite).grayscale=true;
            if(skill.state==='locked')this.fit('SkillLock-'+skill.id,inner,'lock',-255,-92,27,33);
            this.plaque(inner,skill.id,skill.level?'Lv.'+skill.level+' / '+skill.maxLevel:'未学习',skill.level>0);
            const title=this.text('SkillName-'+skill.id,inner,skill.name,open?46:-58,-75,33,open?490:282);title.horizontalAlign=Label.HorizontalAlign.LEFT;
            const header=hitArea('SkillHeader-'+skill.id,inner,-106,-75,524,148);tap(header,()=>this.toggle(skill.id));
            const arrow=this.fit('SkillChevron-'+skill.id,inner,'chevron',331,-75,34,24);
            if(!open)arrow.setRotationFromEuler(0,0,180);
            const arrowHit=hitArea('SkillChevronHit-'+skill.id,inner,331,-75,76,90);tap(arrowHit,()=>this.toggle(skill.id));
            if(!open){
                if(skill.state==='max')this.text('SkillMaxLabel-'+skill.id,inner,'已满级',182,-75,30,194,MUTED);
                else if(skill.state!=='locked')this.action(inner,skill,183,-75,201);
            }
            if(open){
                this.resources(inner,skill,-173);
                if(skill.state==='max')this.text('SkillMaxLabel-'+skill.id,inner,'已满级',260,-173,28,201,MUTED);
                else this.action(inner,skill,260,-173,201);
                const intro=this.text('SkillIntroduction-'+skill.id,inner,skill.description,0,-268,26,700);
                intro.horizontalAlign=Label.HorizontalAlign.LEFT;intro.verticalAlign=Label.VerticalAlign.TOP;intro.lineHeight=34;intro.overflow=Label.Overflow.CLAMP;
                intro.node.getComponent(UITransform).height=82;
                const effect=uiNode('SkillEffectPanel-'+skill.id,inner,0,-327,716,66),g=effect.addComponent(Graphics);
                g.fillColor=new Color(255,237,202,140);g.strokeColor=new Color(199,151,91);g.lineWidth=2;g.roundRect(-358,-33,716,66,14);g.fill();g.stroke();
                this.text('SkillEffectTitle-'+skill.id,effect,'伤害系数',-245,0,25,185);
                this.text('SkillEffectCurrent-'+skill.id,effect,skill.current,-61,0,29,162);
                if(skill.next){this.text('SkillEffectArrow-'+skill.id,effect,'➜',81,0,30,69,new Color(219,142,13));this.text('SkillEffectValue-'+skill.id,effect,skill.next,235,0,29,200,GREEN);}
                else this.text('SkillEffectValue-'+skill.id,effect,skill.state==='max'?'已满级':'暂无下级',215,0,26,225,MUTED);
                if(skill.requirement&&skill.state!=='max')this.text('SkillRequirement-'+skill.id,inner,skill.requirement,0,-412,23,700,RED);
            }
            top+=height+GAP;
        }
        this.content.getComponent(UITransform).height=top-GAP+4;
    }
    private resources(parent:Node,skill:SkillPreview,y:number){
        const row=uiNode('SkillUpgradeResources-'+skill.id,parent,-130,y);row.setScale(.62,.62,1);
        const wallet=this.economy?.wallet;
        const goldOwned=wallet?.gold??SKILL_PREVIEW_BALANCE.gold,otherOwned=wallet?.yuanbao??SKILL_PREVIEW_BALANCE.books;
        const gold=resourceAmount(row,'SkillGold-'+skill.id,-310,0,this.skin.frames.purple,this.skin.frames['skill-coin']);
        const other=resourceAmount(row,'SkillYuanbao-'+skill.id,82,0,this.skin.frames.purple,this.skin.frames[this.economy?'skill-yuanbao':'skill-book']);
        // Give the longer gold fraction enough space without making its type smaller than yuanbao.
        gold.node.getComponent(UITransform).width=280;gold.node.setPosition(-110,0);gold.horizontalAlign=Label.HorizontalAlign.LEFT;
        other.node.setPosition(245,0);other.horizontalAlign=Label.HorizontalAlign.LEFT;
        gold.string=(skill.gold===undefined?'—':String(skill.gold))+'/'+goldOwned;
        other.string=(skill.books===undefined?'—':String(skill.books))+'/'+otherOwned;
        if(skill.gold!==undefined&&skill.gold>goldOwned)gold.color=RED;
        if(skill.books!==undefined&&skill.books>otherOwned)other.color=RED;
    }
    private action(parent:Node,skill:SkillPreview,x:number,y:number,width:number){
        const muted=skill.state==='insufficient'||skill.state==='locked',key=muted?'button-disabled':'button-blue';
        const n=this.image('SkillAction-'+skill.id,parent,key,x,y,width,69,true);n.addComponent(BlockInputEvents);
        const label=this.text('SkillActionLabel-'+skill.id,n,skill.level?'升级':'学习',0,1,32,width-30,new Color(255,247,226));
        label.enableOutline=true;label.outlineColor=new Color(61,60,43);label.outlineWidth=1.4;
        tap(n,()=>this.previewAction(skill.id));
        
    }
    private maxBadge(parent:Node,id:SkillId,x:number,y:number,w:number,h:number){
        const n=this.fit('SkillMaxBadge-'+id,parent,'max-badge',x,y,w,h);
        this.text('SkillMaxLabel-'+id,n,'已满级',0,3,32,w-78,new Color(122,77,0));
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
    previewAction(id:SkillId){
        const skill=this.skillRows.find(s=>s.id===id);if(!skill)return;
        if(this.economy){try{const level=this.economy.upgradeSkill(id,skill.level);this.refresh();this.notice.string=skill.name+'已提升至 '+level+' 级';}catch(error){this.notice.string=error.message;}}
        else this.notice.string=skillPreviewNotice(skill);
        this.notice.node.active=true;
        if(this.noticeTimer)clearTimeout(this.noticeTimer);
        this.noticeTimer=setTimeout(()=>this.clearNotice(),2600);
    }
    layout(height:number){
        this.sourceHeight=height/SCALE;this.root.setScale(SCALE,SCALE,1);this.root.getComponent(UITransform).height=this.sourceHeight;
        const vh=Math.min(this.expanded?630:338,Math.max(170,this.sourceHeight-VIEW_TOP-BOTTOM)),offset=this.scroll.getScrollOffset().y;
        this.viewport.setPosition(0,-VIEW_TOP-vh/2);this.viewport.getComponent(UITransform).height=vh;
        this.tray.setPosition(0,-VIEW_TOP-vh/2);const g=this.tray.getComponent(Graphics);g.clear();g.fillColor=new Color(145,75,25);g.strokeColor=new Color(255,238,203);g.lineWidth=2;g.roundRect(-400,-vh/2-12,800,vh+24,20);g.fill();g.stroke();
        this.content.setPosition(0,vh/2);this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        this.notice.node.setPosition(0,-this.sourceHeight+36);
    }
    private clearNotice(){if(this.noticeTimer)clearTimeout(this.noticeTimer);this.noticeTimer=null;this.notice.string='';this.notice.node.active=false;}
    show(){this.stop();this.expanded=null;this.refresh();this.scroll.scrollToTop(0);}
    stop(){this.scroll.stopAutoScroll();}
    snapshot(){return {revision:this.revision,previewOnly:!this.economy,expanded:this.expanded,balance:this.economy?.wallet||SKILL_PREVIEW_BALANCE,skills:this.skillRows.map(s=>({...s,yuanbao:this.economy?s.books:undefined})),offset:this.scroll.getScrollOffset().y,viewportHeight:this.viewport.getComponent(UITransform).height,contentHeight:this.content.getComponent(UITransform).height};}
    destroy(){this.stop();if(this.noticeTimer)clearTimeout(this.noticeTimer);}
}
