import { BlockInputEvents, Color, EffectAsset, JsonAsset, Label, Mask, Material, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { EconomyStore } from './core/EconomyStore';
import { AssetScope } from './AssetScope';
import { BESTIARY_IDS, bestiaryAvailable, bestiaryRewardBps } from './core/MonsterBestiary';
import { MONSTER_TEMPLATES } from './core/MonsterTemplates';
import { ActionFrames, currentActionSize, popupAction, popupFooterAction, sizeActionFace, tap, uiNode, uiText } from './PopupSkin';
import { ModalTemplateAssets, modalCloseButton, sizeModalClose } from './ModalTemplate';
import { MODAL_MIN_ACTION_HIT, RECYCLE_LAYOUT, modalCloseMetrics } from './PopupPresentation';

type Region=[number,number,number,number];
type PortraitLayers={color:Sprite;rim:Sprite;stamp:Sprite};
const W=558,H=888,LIST_HEIGHT=831,VIEW_TOP=163,VIEW=612,ROW=200;
// The first pair shares the next row's boundary. Subsequent pairs have a four-pixel gutter.
const rowTop=(row:number)=>row*ROW+Math.max(0,row-1)*4;
const INK=new Color(79,43,20),GREEN=new Color(33,115,25);
const asset='art/bestiary/';
export class BestiaryArt {
    frames:Record<string,SpriteFrame>={};
    collectedMaterial:Material;
    static async load(owner:AssetScope){
        const [data,skin,monsters,ink,habitat,marks,highlight]=await Promise.all([
            owner.load('data/bestiary-art',JsonAsset),owner.load(asset+'skin/texture',Texture2D),
            owner.load(asset+'monsters/texture',Texture2D),owner.load(asset+'silhouettes/texture',Texture2D),owner.load(asset+'habitat/texture',Texture2D),
            owner.load(asset+'list-marks/texture',Texture2D),owner.load(asset+'collected-portrait',EffectAsset),
        ]);
        if(owner.isClosed)throw new Error('图鉴已关闭');
        const art=new BestiaryArt();
        const frame=(key:string,texture:Texture2D,[x,y,w,h]:Region)=>{
            const part=new SpriteFrame();part.reset({texture,rect:new Rect(x,y,w,h),originalSize:new Size(w,h)});
            part.packable=false;art.frames[key]=part;
        };
        const regions=data.json as {skin:Record<string,Region>;listMarks:Record<string,Region>;monsters:Record<string,Region>};
        for(const [key,region] of Object.entries(regions.skin))frame(key,skin,region);
        for(const [key,region] of Object.entries(regions.listMarks))frame(key,marks,region);
        const list=art.frames.list;
        list.insetTop=159;list.insetBottom=66;list.insetLeft=27;list.insetRight=27;
        art.collectedMaterial=new Material();
        art.collectedMaterial.initialize({effectAsset:highlight});
        for(const id of BESTIARY_IDS){
            const [x,y,w,h]=regions.monsters[id];frame(id,monsters,[x,y,w,h]);
            frame('ink-'+id,ink,[x-2,y-2,w+4,h+4]);
        }
        frame('habitat',habitat,[0,0,habitat.width,habitat.height]);
        return art;
    }
    destroy(){this.collectedMaterial.destroy();for(const frame of Object.values(this.frames))frame.destroy();}
}

/** Positions inside the illustrated sheets use native source pixels, from their upper-left corner. */
export class MonsterBestiaryPanel {
    readonly root:Node;
    private list:Node;private detail:Node;private closeHit:Node;
    private closeOffset=0;
    private total:Label;private scroll:ScrollView;
    private cells=new Map<string,PortraitLayers & {dot:Node}>();
    private selected:string|null=null;
    private portrait:PortraitLayers;private shadow:Sprite;
    private name:Label;private reward:Label;
    private action:Node;private backButton:Node;private condition:Label;
    constructor(parent:Node,private art:BestiaryArt,controls:ModalTemplateAssets,private economy:EconomyStore,close:()=>void,private report:(message:string)=>void){
        this.root=uiNode('MonsterBestiary',parent);
        this.list=uiNode('BestiaryList',this.root);
        this.detail=uiNode('BestiaryDetail',this.root);
        // The panel origin is its center. All artwork children below use a top-left origin.
        this.list.setPosition(-W/2,H/2);this.detail.setPosition(-W/2,H/2);
        this.buildList();this.buildDetail(controls.actions);
        this.closeHit=modalCloseButton(this.root,controls.close,close,'BestiaryClose');
        this.hide();
    }
    private picture(parent:Node,key:string,x:number,y:number,w?:number,h?:number){
        const frame=this.art.frames[key],width=w??frame.rect.width,height=h??frame.rect.height;
        const node=uiNode('BestiaryArt-'+key,parent,x,-y,width,height),sprite=node.addComponent(Sprite);
        sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;sprite.spriteFrame=frame;
        node.getComponent(UITransform).setContentSize(width,height);
        return sprite;
    }
    private text(parent:Node,key:string,x:number,y:number,size:number,width:number,color=INK){
        const label=uiText('Bestiary'+key,parent,'',x,-y,size,width,color,['Name','DetailName','Benefit'].includes(key));label.enableWrapText=false;
        return label;
    }
    private background(parent:Node,key:string){
        const {width,height}=this.art.frames[key].rect;
        this.picture(parent,key,width/2,height/2).node.addComponent(BlockInputEvents);
    }
    private buildList(){
        const paper=this.picture(this.list,'list',W/2,LIST_HEIGHT/2,W,LIST_HEIGHT);
        paper.type=Sprite.Type.SLICED;
        paper.node.addComponent(BlockInputEvents);
        this.total=this.text(this.list,'Total',388,120,39,136,new Color(141,232,53));
        const view=uiNode('BestiaryViewport',this.list,W/2,-(VIEW_TOP+VIEW/2),522,VIEW);
        view.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        const lastRow=Math.ceil(BESTIARY_IDS.length/2)-1;
        const content=uiNode('BestiaryRows',view,0,VIEW/2,522,rowTop(lastRow)+ROW+8);
        content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.scroll=view.addComponent(ScrollView);this.scroll.content=content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        BESTIARY_IDS.forEach((id,i)=>{
            const x=i%2?123:-123,y=rowTop(Math.floor(i/2));
            const tile=uiNode('BestiaryEntry-'+id,content,x,-(y+ROW/2),240,ROW-4);
            const origin=uiNode('EntryArt',tile,0,ROW/2);
            const rim=this.picture(origin,'ink-'+id,0,85);
            const color=this.picture(origin,id,0,85);
            const height=this.fitPortrait(rim,color,id,187,131);
            const width=color.node.getComponent(UITransform).width;
            this.text(origin,'Name',0,165,28,225).string=MONSTER_TEMPLATES[id].name;
            const stamp=this.picture(origin,'list-unseen',0,85+height*.15,116,32);
            const dot=this.picture(origin,'list-dot',Math.min(93,width/2+4),85-height/2+5,20,20).node;
            this.cells.set(id,{color,rim,stamp,dot});
            tap(tile,()=>this.openDetail(id));
            if(i%2===0){
                this.picture(content,'diamond',0,y+96,19,19);
                this.picture(content,'divider',0,y+ROW-1,470,15);
            }
        });
    }
    private buildDetail(frames:ActionFrames){
        this.background(this.detail,'detail');
        this.picture(this.detail,'habitat',279.5,290,515,358);
        this.shadow=this.picture(this.detail,'contact',289,426,178,25);
        const rim=this.picture(this.detail,'ink-orc',286,300);
        const color=this.picture(this.detail,'orc',286,300);
        const stamp=this.picture(this.detail,'list-unseen',286,340,163,45);
        this.portrait={color,rim,stamp};
        const compact=currentActionSize('compact');
        this.backButton=uiNode('BestiaryBack',this.detail,0,0,compact.width,compact.height);
        const back=popupAction(this.backButton,frames,'返回列表',()=>this.back(),{role:'secondary',size:'compact'});
        // Use the existing gray face, but keep navigation enabled.
        back.setState('explain');
        back.label.color=new Color(255,241,218);
        back.label.enableOutline=true;
        back.label.outlineColor=new Color(53,49,45);
        this.name=this.text(this.detail,'DetailName',279,500,49,426);
        const heading=this.text(this.detail,'Benefit',146,588,30,184);
        heading.horizontalAlign=Label.HorizontalAlign.LEFT;heading.string='激活加成';
        this.reward=this.text(this.detail,'Reward',464,590,36,98,GREEN);
        this.reward.horizontalAlign=Label.HorizontalAlign.RIGHT;
        this.action=uiNode('BestiaryCollect',this.detail);
        popupFooterAction(this.action,frames,'激活图鉴',async ()=>{
            if(!this.selected)return;
            try{
                if(this.economy.isServerAuthoritative){
                    await this.economy.performOnlineAction('collect_bestiary',{monsterId:this.selected});
                    this.refresh();
                }else if(this.economy.collectMonster(this.selected)){
                    this.refresh();
                }
            }
            catch(error){this.report(error instanceof Error?error.message:String(error));}
        });
        this.condition=this.text(this.detail,'Condition',0,0,27,240);
    }
    private fitPortrait(rim:Sprite,color:Sprite,id:string,width:number,height:number){
        const frame=this.art.frames[id],s=Math.min(width/frame.rect.width,height/frame.rect.height);
        color.spriteFrame=frame;rim.spriteFrame=this.art.frames['ink-'+id];
        for(const sprite of [rim,color]){
            const r=sprite.spriteFrame.rect;sprite.node.getComponent(UITransform).setContentSize(r.width*s,r.height*s);
        }
        return frame.rect.height*s;
    }
    private showProgress({color,rim,stamp}:PortraitLayers,status:ReturnType<EconomyStore['bestiaryState']>){
        const locked=status==='unseen',collected=status==='collected';
        color.grayscale=locked;rim.grayscale=locked;
        color.customMaterial=collected?this.art.collectedMaterial:null;
        stamp.node.active=!collected;
        if(!collected)stamp.spriteFrame=this.art.frames[locked?'list-unseen':'list-ready'];
    }
    show(){this.selected=null;this.root.active=true;this.list.active=true;this.detail.active=false;
        this.scroll.stopAutoScroll();this.scroll.scrollToTop(0);this.refresh();}
    hide(){this.scroll?.stopAutoScroll();this.root.active=false;this.selected=null;}
    get entryOpen(){return this.selected!==null;}
    private openDetail(id:string){
        this.scroll.stopAutoScroll();this.selected=id;this.list.active=false;this.detail.active=true;this.refresh();
    }
    back(){this.selected=null;this.detail.active=false;this.list.active=true;this.refresh();}
    refresh(){
        if(!this.root.active||!this.economy)return;
        this.positionClose();
        if(!this.selected){
            this.total.string='+'+this.economy.bestiaryBonusBps/100+'%';
            for(const [id,cell] of this.cells){
                const status=this.economy.bestiaryState(id);
                this.showProgress(cell,status);
                cell.dot.active=status==='ready';
            }
            return;
        }
        const id=this.selected,m=MONSTER_TEMPLATES[id],status=this.economy.bestiaryState(id);
        const {color,rim,stamp}=this.portrait;
        const height=this.fitPortrait(rim,color,id,370,268),centerY=429-height/2;
        color.node.setPosition(286,-centerY);rim.node.setPosition(color.node.position);
        stamp.node.setPosition(286,-(centerY+height*.15));
        const width=color.node.getComponent(UITransform).width;
        this.shadow.node.getComponent(UITransform).setContentSize(Math.round(width*.955),25);
        this.showProgress(this.portrait,status);
        this.name.string=m.name;
        const points=bestiaryRewardBps(id)/100;this.reward.string='+'+points+'%';
        this.action.active=status==='ready';this.condition.node.active=status==='unseen';
        this.condition.string=!bestiaryAvailable(id)?'暂未开放刷新':'首次击杀后可激活';
        this.positionFooter();
    }
    private positionClose(){
        const height=this.selected?this.art.frames.detail.rect.height:LIST_HEIGHT;
        this.closeHit.setPosition(0,H/2-height-this.closeOffset);
    }
    layout(w:number,h:number){
        const bounds=document.getElementById('GameCanvas')?.getBoundingClientRect();
        const scale=Math.min(w/627,h/1254);
        this.root.setScale(scale,scale,1);this.root.setPosition(0,44*scale);
        const css=bounds?Math.max(.01,Math.min(bounds.width/w,bounds.height/h)):1;
        const pixels=css*scale,minHit=MODAL_MIN_ACTION_HIT/pixels;
        for(const button of [this.backButton,this.action]){
            const size=button===this.backButton?'compact':'regular',face=currentActionSize(size);
            const width=face.width/pixels,height=face.height/pixels;
            sizeActionFace(button,width,height,size);
            button.getComponent(UITransform).setContentSize(Math.max(width,minHit),Math.max(height,minHit));
        }
        this.positionFooter();
        const {hit,artwork}=modalCloseMetrics(w,h,css);
        sizeModalClose(this.closeHit,hit/scale,artwork/scale);
        this.closeOffset=(14/css+hit/2)/scale;
        this.positionClose();
    }
    private positionFooter(){
        const backWidth=this.backButton.getComponent(UITransform).width,collectWidth=this.action.getComponent(UITransform).width;
        const gap=RECYCLE_LAYOUT.buttonGap,footerY=73-this.art.frames.detail.rect.height;
        const paired=this.action.active||this.condition.node.active;
        this.backButton.setPosition(paired?(W-collectWidth-gap)/2:W/2,footerY);
        this.action.setPosition((W+backWidth+gap)/2,footerY);
        this.condition.node.setPosition(this.action.position);
        this.condition.node.getComponent(UITransform).width=collectWidth;
    }
    snapshot(){return this.root.active?{id:this.selected,count:BESTIARY_IDS.length,bonusBps:this.economy.bestiaryBonusBps,scroll:this.scroll.getScrollOffset().y}:null;}
}
