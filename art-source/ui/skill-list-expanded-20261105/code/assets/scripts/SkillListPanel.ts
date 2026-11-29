import { BlockInputEvents, Color, Label, Mask, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import { PopupSkin, hitArea, tap, uiNode, uiText } from './PopupSkin';
import { SkillId } from './ProjectUIState';
import { SKILL_LIST_PREVIEW, SKILL_PREVIEW_BALANCE, SkillPreview, skillPreviewNotice } from './SkillListPreview';

const SCALE=704/828,VIEW_TOP=248,BOTTOM=82,ROW_WIDTH=772,GAP=14;
const INK=new Color(81,43,18),MUTED=new Color(139,95,52),RED=new Color(176,39,25),GREEN=new Color(31,117,17);

/** Interactive presentation only. Combat settings remain owned by the existing developer panel. */
export class SkillListPanel {
    readonly root:Node;readonly scroll:ScrollView;readonly viewport:Node;readonly content:Node;
    readonly revision='skill-list-expanded-20261105';
    expanded:SkillId|null='cisha';
    private rows:Node[]=[];private borders:Node[]=[];private owned:SpriteFrame[]=[];
    private backing:Node;private notice:Label;private noticeTimer:ReturnType<typeof setTimeout>|null=null;
    private sourceHeight=1500;private rowPositions:Partial<Record<SkillId,{top:number;height:number}>>={};
    constructor(parent:Node,private skin:PopupSkin,close:()=>void){
        this.root=uiNode('SkillListPanel',parent,0,0,828,1500);this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        this.root.addComponent(BlockInputEvents);
        this.backing=uiNode('SkillsPaper',this.root);this.backing.addComponent(Sprite);
        for(const name of ['Top','Bottom','Left','Right']){const n=uiNode('SkillsFixedFrame'+name,this.root);n.addComponent(Sprite);this.borders.push(n);}
        this.fit('SkillsTitlePlaque',this.root,'header',0,-1,490,157);
        const title=this.text('SkillsTitle',this.root,'技能',0,-9,49,280,new Color(255,241,203));
        title.enableOutline=true;title.outlineColor=new Color(83,42,17);title.outlineWidth=2;
        const exit=this.skin.image('SkillsClose',this.root,'close',364,-10,74,74);tap(exit,close);
        this.balance('Gold',-183,'coin','金币','18,600');this.balance('Books',183,'book','技能书','42');
        this.text('SkillsPreviewLabel',this.root,'成长预览 · 等级与消耗为示例',0,-163,23,700,MUTED);
        const left=this.skin.image('SkillsHeadingLeft',this.root,'character-attributes-left',-235,-214,168,19);
        const right=this.skin.image('SkillsHeadingRight',this.root,'character-attributes-right',235,-214,160,19);
        this.text('SkillsHeading',this.root,'全部技能',0,-214,39,320);
        this.viewport=uiNode('SkillsViewport',this.root,0,-800,ROW_WIDTH+6,1100);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('SkillsContent',this.viewport,0,550,ROW_WIDTH+6,1200);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.notice=this.text('SkillsNotice',this.root,'学习与升级暂未开放',0,-1455,23,735,MUTED);
        this.render();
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
        const n=this.image('SkillsBalance'+name,this.root,'counter',x,-111,332,63,true);
        this.fit('SkillsBalanceIcon'+name,n,icon,-129,0,57,57);
        this.text('SkillsBalanceName'+name,n,label,-54,0,29,name==='Books'?100:74,new Color(255,240,209));
        this.text('SkillsBalanceValue'+name,n,value,91,0,31,140,new Color(255,249,224));
    }
    private render(){
        for(const row of this.rows){row.active=false;row.destroy();}this.rows=[];this.rowPositions={};
        let top=4;
        for(const skill of SKILL_LIST_PREVIEW){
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
            const level=skill.level===0?'未学习':skill.state==='upgrade'&&open?'Lv.3 → 4':'Lv.'+skill.level+' / '+skill.maxLevel;
            const pill=this.image('SkillLevelPill-'+skill.id,inner,'row',-118,-89,194,44,true);
            this.text('SkillLevel-'+skill.id,pill,level,0,0,28,182);
            if(open&&skill.state==='upgrade'){
                const badge=this.fit('SkillUpgradeBadge',inner,'button-green',76,-89,140,54);
                this.text('SkillUpgradeBadgeText',badge,'可升级',0,0,25,126,new Color(255,250,224));
            }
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
        this.fit('SkillCostBook-'+skill.id,n,'book',label?112:69,0,39,42);
        const books=this.text('SkillCostBooks-'+skill.id,n,String(skill.books),label?160:121,0,29,63,(skill.books||0)>SKILL_PREVIEW_BALANCE.books?RED:INK);
        books.horizontalAlign=Label.HorizontalAlign.LEFT;
    }
    private action(parent:Node,skill:SkillPreview,x:number,y:number,width:number){
        const muted=skill.state==='insufficient'||skill.state==='locked',key=muted?'button-disabled':skill.level?'button-green':'button-blue';
        const n=this.image('SkillAction-'+skill.id,parent,key,x,y,width,69,true);n.addComponent(BlockInputEvents);
        const label=this.text('SkillActionLabel-'+skill.id,n,skill.level?'升级':'学习',0,1,37,width-30,new Color(255,247,226));
        label.enableOutline=true;label.outlineColor=new Color(61,60,43);label.outlineWidth=1.4;
        tap(n,()=>this.previewAction(skill.id));
        if(muted)this.text('SkillRequirement-'+skill.id,parent,skill.state==='insufficient'?'技能书不足':skill.unlockLevel+'级解锁',x,y-51,24,235,RED);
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
        const skill=SKILL_LIST_PREVIEW.find(s=>s.id===id);if(!skill)return;
        this.notice.string=skillPreviewNotice(skill);
        if(this.noticeTimer)clearTimeout(this.noticeTimer);
        this.noticeTimer=setTimeout(()=>{this.notice.string='学习与升级暂未开放';this.noticeTimer=null;},2600);
    }
    layout(height:number){
        this.sourceHeight=height/SCALE;this.root.setScale(SCALE,SCALE,1);this.root.getComponent(UITransform).height=this.sourceHeight;
        const vh=Math.max(170,this.sourceHeight-VIEW_TOP-BOTTOM),offset=this.scroll.getScrollOffset().y;
        this.viewport.setPosition(0,-VIEW_TOP-vh/2);this.viewport.getComponent(UITransform).height=vh;
        this.content.setPosition(0,vh/2);this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        this.notice.node.setPosition(0,-this.sourceHeight+62);
        const old=this.owned;this.owned=[];
        const pieces=[
            {node:this.backing,rect:[27,1219,773,240],x:0,y:-this.sourceHeight/2,w:784,h:this.sourceHeight-20},
            {node:this.borders[0],rect:[0,1459,828,68],x:0,y:-34,w:828,h:68},
            {node:this.borders[1],rect:[0,1459,828,68],x:0,y:-this.sourceHeight+34,w:828,h:68},
            {node:this.borders[2],rect:[0,44,27,1415],x:-400.5,y:-this.sourceHeight/2,w:27,h:this.sourceHeight-88},
            {node:this.borders[3],rect:[800,44,28,1415],x:400,y:-this.sourceHeight/2,w:28,h:this.sourceHeight-88},
        ];
        for(const p of pieces){const base=this.skin.frames['character-panel-body'],[x,y,w,h]=p.rect,f=new SpriteFrame();
            f.reset({texture:base.texture,rect:new Rect(base.rect.x+x,base.rect.y+y,w,h),originalSize:new Size(w,h)});f.packable=false;this.owned.push(f);
            const sprite=p.node.getComponent(Sprite);sprite.spriteFrame=f;sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
            p.node.getComponent(UITransform).setContentSize(p.w,p.h);p.node.setPosition(p.x,p.y);
            if(p.node===this.borders[0])p.node.setRotationFromEuler(0,0,180);
        }
        for(const f of old)f.destroy();
    }
    show(){this.stop();this.scroll.scrollToTop(0);this.notice.string='学习与升级暂未开放';}
    stop(){this.scroll.stopAutoScroll();}
    snapshot(){return {revision:this.revision,previewOnly:true,expanded:this.expanded,balance:SKILL_PREVIEW_BALANCE,skills:SKILL_LIST_PREVIEW.map(s=>({...s,booksInsufficient:(s.books||0)>SKILL_PREVIEW_BALANCE.books})),offset:this.scroll.getScrollOffset().y,viewportHeight:this.viewport.getComponent(UITransform).height,contentHeight:this.content.getComponent(UITransform).height};}
    destroy(){this.stop();if(this.noticeTimer)clearTimeout(this.noticeTimer);for(const f of this.owned)f.destroy();this.owned=[];}
}
