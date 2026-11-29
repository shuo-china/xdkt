import { BlockInputEvents, Color, Label, Mask, Node, ScrollView, Sprite, UITransform, Vec2 } from 'cc';
import { PopupSkin, hitArea, tap, uiNode, uiText } from './PopupSkin';
import { SkillId } from './ProjectUIState';
import { SKILL_LIST_PREVIEW, SKILL_PREVIEW_BALANCE, SkillPreview, skillPreviewNotice } from './SkillListPreview';
import { EconomyStore } from './EconomyStore';

const SCALE=704/828,VIEW_TOP=278,BOTTOM=62,ROW_WIDTH=772,GAP=14;
const INK=new Color(81,43,18),MUTED=new Color(139,95,52),RED=new Color(176,39,25),GREEN=new Color(31,117,17);

/** Live skill progression; an unconfigured trial retains its presentation preview. */
export class SkillListPanel {
    readonly root:Node;readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    readonly revision='skill-list-expanded-20261105';
    expanded:SkillId|null='cisha';
    private rows:Node[]=[];
    private notice:Label;private noticeTimer:ReturnType<typeof setTimeout>|null=null;
    private sourceHeight=1500;private rowPositions:Partial<Record<SkillId,{top:number;height:number}>>={};
    constructor(parent:Node,private skin:PopupSkin,private economy?:EconomyStore){
        this.root=uiNode('SkillListPanel',parent,0,0,828,1500);this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        this.root.addComponent(BlockInputEvents);
        uiText('SkillsTitle',this.root,'技能',0,-52/SCALE,34/SCALE,560/SCALE);
        this.balance('Gold',-183,'coin','金币','18,600');this.balance('Books',183,economy?'yuanbao':'book',economy?'元宝':'技能书','42');
        this.text('SkillsPreviewLabel',this.root,economy?'施放技能免费 · 学习与升级必定成功':'成长预览 · 等级与消耗为示例',0,-193,23,700,MUTED);
        this.skin.image('SkillsHeadingLeft',this.root,'character-attributes-left',-235,-244,168,19);
        this.skin.image('SkillsHeadingRight',this.root,'character-attributes-right',235,-244,160,19);
        this.text('SkillsHeading',this.root,'全部技能',0,-244,39,320);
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
            const effect=(row:any)=>(row?.damageMultiplierBps||10000)/100+'%';
            return {...base,level,maxLevel:this.economy.config.skillLevelCap,state:!next?'max':requirement?(requirement.endsWith('不足')?'insufficient':'locked'):level?'upgrade':'unlearned',
                current:level?effect(current):'未学习',next:next?effect(next):undefined,gold:next?.gold,books:next?.yuanbao,requirement} as SkillPreview;
        });
    }
    refresh(){
        const offset=this.scroll.getScrollOffset().y;this.render();
        if(this.economy){const wallet=this.economy.wallet;
            for(const [name,value] of [['Gold',wallet.gold],['Books',wallet.yuanbao]] as const){
                const label=this.root.getChildByName('SkillsBalance'+name)?.getChildByName('SkillsBalanceValue'+name)?.getComponent(Label);
                if(label)label.string=value.toLocaleString('en-US');
            }
        }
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
    private balance(name:string,x:number,icon:string,label:string,value:string){
        const n=this.image('SkillsBalance'+name,this.root,'counter',x,-141,332,63,true);
        this.fit('SkillsBalanceIcon'+name,n,icon,-129,0,57,57);
        this.text('SkillsBalanceName'+name,n,label,-54,0,29,name==='Books'?100:74,new Color(255,240,209));
        this.text('SkillsBalanceValue'+name,n,value,91,0,31,140,new Color(255,249,224));
    }
    private render(){
        for(const row of this.rows){row.active=false;row.destroy();}this.rows=[];this.rowPositions={};
        let top=4;
        for(const skill of this.skillRows){
            const open=this.expanded===skill.id,hasRequirement=skill.state==='insufficient'||skill.state==='locked';
            const height=open?(hasRequirement?470:442):176;
            const row=this.image('SkillCard-'+skill.id,this.content,open?'row-selected':'row',0,-top-height/2,ROW_WIDTH,height,true);
            // Expanded body taps collapse too; action/header hit areas stop bubbling to this row.
            if(open)tap(row,()=>this.toggle(skill.id));
            this.rows.push(row);this.rowPositions[skill.id]={top,height};
            const inner=uiNode('SkillCardContent-'+skill.id,row,0,height/2);
            const icon=this.fit('SkillIcon-'+skill.id,inner,skill.id,-294,-83,133,133);
            if(skill.level===0)icon.getComponent(Sprite).grayscale=true;
            if(skill.state==='locked')this.skin.icon('SkillLock-'+skill.id,inner,'lock',-249,-126,49);
            const title=this.text('SkillName-'+skill.id,inner,skill.name,-60,-42,38,315);title.horizontalAlign=Label.HorizontalAlign.LEFT;
            const level=skill.level===0?'未学习':skill.state==='upgrade'&&open?'Lv.'+skill.level+' → '+(skill.level+1):'Lv.'+skill.level+' / '+skill.maxLevel;
            const pill=this.image('SkillLevelPill-'+skill.id,inner,'row',-118,-89,194,44,true);
            this.text('SkillLevel-'+skill.id,pill,level,0,0,28,182);
            const header=hitArea('SkillHeader-'+skill.id,inner,open?0:-103,-78,open?752:544,148);
            tap(header,()=>this.toggle(skill.id));
            const arrow=this.fit('SkillChevron-'+skill.id,inner,'chevron',327,-39,31,25);
            if(!open)arrow.setRotationFromEuler(0,0,180);
            const arrowHit=hitArea('SkillChevronHit-'+skill.id,inner,327,-37,76,66);tap(arrowHit,()=>this.toggle(skill.id));
            if(open){
                const intro=this.text('SkillIntroduction-'+skill.id,inner,skill.description,0,-193,27,704);
                intro.horizontalAlign=Label.HorizontalAlign.LEFT;intro.verticalAlign=Label.VerticalAlign.TOP;intro.lineHeight=37;intro.overflow=Label.Overflow.CLAMP;
                intro.node.getComponent(UITransform).height=89;
                const effect=this.image('SkillEffectPanel-'+skill.id,inner,'row',0,-300,710,80,true);
                this.text('SkillEffectTitle-'+skill.id,effect,skill.effect,-215,0,28,250);
                this.text('SkillEffectValue-'+skill.id,effect,skill.current+(skill.next?' → '+skill.next:''),144,0,32,380,skill.next?GREEN:INK);
                if(skill.state==='max')this.maxBadge(inner,skill.id,0,-389,250,75);
                else {this.cost(inner,skill,skill.level?'升级消耗':'学习消耗',-205,-389);this.action(inner,skill,245,-389,214);}
            }else if(skill.state==='max'){
                this.text('SkillMaxDescription',inner,'已达最高等级',-53,-136,27,330,MUTED);
                this.maxBadge(inner,skill.id,242,-94,240,99);
            }else{
                this.cost(inner,skill,'',-57,-139);
                this.action(inner,skill,244,-88,206);
            }
            top+=height+GAP;
        }
        this.content.getComponent(UITransform).height=top-GAP+4;
    }
    private cost(parent:Node,skill:SkillPreview,label:string,x:number,y:number){
        const n=uiNode('SkillCost-'+skill.id,parent,label?-175:x,y);
        if(label)this.text('SkillCostTitle-'+skill.id,n,label,-140,0,24,140,MUTED);
        this.fit('SkillCostCoin-'+skill.id,n,'coin',label?-45:-103,0,38,38);
        const gold=this.text('SkillCostGold-'+skill.id,n,(skill.gold||0).toLocaleString('en-US'),label?26:-24,0,29,114);
        gold.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.fit('SkillCostBook-'+skill.id,n,this.economy?'yuanbao':'book',label?112:69,0,39,42);
        const books=this.text('SkillCostBooks-'+skill.id,n,String(skill.books||0),label?160:121,0,29,80,(skill.books||0)>(this.economy?.wallet.yuanbao??SKILL_PREVIEW_BALANCE.books)?RED:INK);
        books.horizontalAlign=Label.HorizontalAlign.LEFT;
    }
    private action(parent:Node,skill:SkillPreview,x:number,y:number,width:number){
        const muted=skill.state==='insufficient'||skill.state==='locked',key=muted?'button-disabled':skill.level?'button-green':'button-blue';
        const n=this.image('SkillAction-'+skill.id,parent,key,x,y,width,69,true);n.addComponent(BlockInputEvents);
        const label=this.text('SkillActionLabel-'+skill.id,n,skill.level?'升级':'学习',0,1,37,width-30,new Color(255,247,226));
        label.enableOutline=true;label.outlineColor=new Color(61,60,43);label.outlineWidth=1.4;
        tap(n,()=>this.previewAction(skill.id));
        if(muted)this.text('SkillRequirement-'+skill.id,parent,skill.requirement||(skill.state==='insufficient'?'技能书不足':skill.unlockLevel+'级解锁'),x,y-51,24,235,RED);
    }
    private maxBadge(parent:Node,id:SkillId,x:number,y:number,w:number,h:number){
        const n=this.fit('SkillMaxBadge-'+id,parent,'max-badge',x,y,w,h);
        this.text('SkillMaxLabel-'+id,n,'已满级',0,3,32,w-78,new Color(122,77,0));
    }
    toggle(id:SkillId){
        this.stop();const old=this.rowPositions[id],offset=this.scroll.getScrollOffset().y,anchor=(old?.top||0)-offset;
        this.expanded=this.expanded===id?null:id;this.render();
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
        const vh=Math.max(170,this.sourceHeight-VIEW_TOP-BOTTOM),offset=this.scroll.getScrollOffset().y;
        this.viewport.setPosition(0,-VIEW_TOP-vh/2);this.viewport.getComponent(UITransform).height=vh;
        this.content.setPosition(0,vh/2);this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        this.notice.node.setPosition(0,-this.sourceHeight+36);
    }
    private clearNotice(){if(this.noticeTimer)clearTimeout(this.noticeTimer);this.noticeTimer=null;this.notice.string='';this.notice.node.active=false;}
    show(){this.stop();this.refresh();this.scroll.scrollToTop(0);}
    stop(){this.scroll.stopAutoScroll();}
    snapshot(){return {revision:this.revision,previewOnly:!this.economy,expanded:this.expanded,balance:this.economy?.wallet||SKILL_PREVIEW_BALANCE,skills:this.skillRows.map(s=>({...s,yuanbao:this.economy?s.books:undefined})),offset:this.scroll.getScrollOffset().y,viewportHeight:this.viewport.getComponent(UITransform).height,contentHeight:this.content.getComponent(UITransform).height};}
    destroy(){this.stop();if(this.noticeTimer)clearTimeout(this.noticeTimer);}
}
