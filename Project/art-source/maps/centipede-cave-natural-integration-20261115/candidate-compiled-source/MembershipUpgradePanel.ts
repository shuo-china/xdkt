import { BlockInputEvents, Color, director, Director, Font, Label, Mask, Graphics, Node, Rect, screen, Size, Sprite, SpriteFrame, UITransform, view } from 'cc';
import { hitArea, PopupSkin, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { EconomyStore } from './EconomyStore';
import { EquipmentDetailAssets } from './EquipmentDetailFaithful';
import { ModalPanelSkin, ModalTemplateAssets } from './ModalTemplate';

const REV='membership-first-faithful-20261115';
const REFERENCE=[852,1846],PANEL=[18,234,817,1231],WIDTH=PANEL[2],HEIGHT=PANEL[3];
const INK=new Color(101,49,20),GREEN=new Color(0,102,48),COST=new Color(118,56,34);
const BONUS_KEYS=['attackBonusBps','defenseBonusBps','experienceBonusBps','equipmentDropBonusBps'];
interface LiveValue {label:Label;patch:Node;reference:string;value:string;}

/** Original selected artwork, with every mutable field bound to the real economy. */
export class MembershipUpgradePanel {
    readonly root:Node;readonly revision=REV;
    private panel:Node;private backdrop:Node;private action:Node;private notice:Label;
    private modal:ModalPanelSkin;private closeArtwork:Node;
    private values=new Map<string,LiveValue>();private frames:SpriteFrame[]=[];
    private amount=0;private timer:ReturnType<typeof setTimeout>|null=null;
    private layoutKey='';private canvasCssSize='';private align:()=>void;
    private atlas:SpriteFrame;private font:Font;

    constructor(parent:Node,skin:PopupSkin,private onBack:()=>void,private readYuanbao:()=>number,
        private economy?:EconomyStore,buttons?:EquipmentDetailAssets){
        this.atlas=skin.frames['membership-first-approved'];this.font=buttons?.font;
        this.root=uiNode('MembershipUpgradeLayer',parent);
        this.backdrop=shade('MembershipUpgradeShade',this.root,720,1280,100);tap(this.backdrop,onBack);
        this.panel=uiNode('MembershipUpgradePanel',this.root,0,0,WIDTH,HEIGHT);this.panel.addComponent(BlockInputEvents);

        const canvas=uiNode('MembershipSelectedArtwork',this.panel,0,0,WIDTH,HEIGHT);
        const mask=canvas.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;const outline=mask.subComp as Graphics;
        // Clip only the existing outer silhouette: no old town pixels enter the live scene.
        outline.roundRect(-WIDTH/2,-HEIGHT/2,WIDTH,HEIGHT-15,18);outline.fill();
        outline.roundRect(212-PANEL[0]-WIDTH/2,HEIGHT/2-105,430,105,53);outline.fill();
        this.image('OriginalSelectedPanelPixels',canvas,PANEL,[0,0,WIDTH,HEIGHT],true);

        this.bind('MembershipLevel','Lv.0',[207,625,129,52],[344,625,16,52],62,INK,true);
        this.bind('MembershipNextLevel','Lv.1',[540,625,132,52],[666,625,12,52],62,GREEN,true);
        for(let i=0;i<4;i++){
            const y=839+i*65;
            this.bind('MembershipCurrent-'+i,'+0%',[430,y,99,46],[533,y,23,46],43,INK);
            this.bind('MembershipNext-'+i,i===2?'+2%':'+0%',[625,y,97,46],[592,y,24,46],43,GREEN);
        }
        this.bind('MembershipGoldValue','0/100000',[211,1235,181,49],[211,1289,181,18],37,COST);
        this.bind('MembershipYuanbaoValue','100/100',[563,1235,164,49],[563,1289,164,18],37,COST);
        this.bind('MembershipUpgradeLabel','升级会员',[312,1334,232,55],[269,1334,28,55],56,new Color(255,246,218));

        this.action=hitArea('MembershipUpgradeAction',this.panel,this.x(427),this.y(1366),482,104);tap(this.action,()=>this.upgrade());
        this.notice=uiText('MembershipUpgradeNotice',this.panel,'',this.x(426),this.y(731),27,650,INK);
        if(this.font){this.notice.font=this.font;this.notice.isBold=false;}
        this.notice.node.active=false;this.root.active=false;
        this.align=()=>{
            if(!this.root.activeInHierarchy)return;
            this.syncCanvasSize();const t=this.root.parent.getComponent(UITransform);
            if(this.measureKey(t.width,t.height)!==this.layoutKey)this.layout(t.width,t.height,0);
        };
        director.on(Director.EVENT_BEFORE_DRAW,this.align);
        this.root.once(Node.EventType.NODE_DESTROYED,()=>{director.off(Director.EVENT_BEFORE_DRAW,this.align);this.frames.forEach(f=>f.destroy());});
    }
    private x(x:number){return x-PANEL[0]-WIDTH/2;}
    private y(y:number){return PANEL[1]+HEIGHT/2-y;}
    private slice(rect:number[]){
        const [x,y,w,h]=rect,f=new SpriteFrame();
        f.reset({texture:this.atlas.texture,rect:new Rect(this.atlas.rect.x+x,this.atlas.rect.y+y,w,h),originalSize:new Size(w,h)});
        f.packable=false;this.frames.push(f);return f;
    }
    private image(name:string,parent:Node,source:number[],target:number[],local=false){
        const [x,y,w,h]=target,n=uiNode(name,parent,local?x:this.x(x+w/2),local?y:this.y(y+h/2),w,h),s=n.addComponent(Sprite);
        s.spriteFrame=this.slice(source);s.sizeMode=Sprite.SizeMode.CUSTOM;s.trim=false;n.getComponent(UITransform).setContentSize(w,h);return n;
    }
    private bind(name:string,reference:string,target:number[],paper:number[],size:number,color:Color,serif=false){
        const patch=this.image(name+'Paper',this.panel,paper,target);
        const [x,y,w,h]=target,label=uiText(name,this.panel,reference,this.x(x+w/2),this.y(y+h/2),size,w+4,color);
        label.node.getComponent(UITransform).setContentSize(w+4,size*1.8);label.enableWrapText=false;
        if(serif){label.fontFamily='Georgia';label.isBold=true;}
        else if(this.font){label.font=this.font;label.isBold=false;}
        if(name==='MembershipUpgradeLabel'){label.enableOutline=true;label.outlineColor=new Color(22,67,94);label.outlineWidth=2;}
        this.values.set(name,{label,patch,reference,value:reference});
        this.setText(name,reference);
    }
    /** Exact source glyphs when equal; otherwise replace just that field with its current live value. */
    private setText(name:string,value:string,color?:Color){
        const binding=this.values.get(name);binding.value=value;binding.label.string=value;
        const changed=value!==binding.reference||!!color;binding.label.node.active=changed;binding.patch.active=changed;
        if(color)binding.label.color=color;
    }
    get active(){return this.root.active;}
    setModalTemplate(assets:ModalTemplateAssets|null){
        if(!assets)return;
        if(!this.modal){
            this.modal=new ModalPanelSkin(this.panel,assets,{width:WIDTH,height:HEIGHT,title:'',onClose:this.onBack});
            const template=this.modal.template;
            // This member page has its own approved raster skin; all other common modal instances stay unchanged.
            template.root.getChildByName('ModalSurface').active=false;template.heading.node.active=false;
            template.close.getChildByName('ModalCloseArtwork').active=false;
            this.closeArtwork=uiNode('MembershipSelectedClose',template.close,0,0,108,108);
            const clip=this.closeArtwork.addComponent(Mask);clip.type=Mask.Type.GRAPHICS_ELLIPSE;clip.segments=128;
            this.image('MembershipOriginalClosePixels',this.closeArtwork,[373,1494,108,108],[0,0,108,108],true);
        }
        this.modal.setEnabled(true);
    }
    show(){this.hide();this.refresh();this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);}
    refresh(){
        const e=this.economy,next=e?.nextMembership,current=e?.membershipBonus,value=e?e.wallet.yuanbao:this.readYuanbao();
        this.amount=Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
        this.setText('MembershipLevel',e?'Lv.'+e.vip:'未开通');this.setText('MembershipNextLevel',next?'Lv.'+next.level:e?'已满级':'待配置');
        BONUS_KEYS.forEach((key,i)=>{this.setText('MembershipCurrent-'+i,current?'+'+current[key]/100+'%':'—');this.setText('MembershipNext-'+i,next?'+'+next[key]/100+'%':'—');});
        const red=new Color(177,49,31);
        this.setText('MembershipGoldValue',(next?next.gold:0)+'/'+(e?e.wallet.gold:'—'),next&&e.wallet.gold<next.gold?red:undefined);
        this.setText('MembershipYuanbaoValue',(next?next.yuanbao:0)+'/'+this.amount,next&&this.amount<next.yuanbao?red:undefined);
        // Reset a previous insufficient-balance color as the authoritative wallet changes.
        if(!next||this.amount>=next.yuanbao)this.values.get('MembershipYuanbaoValue').label.color=COST;
        if(!next||e.wallet.gold>=next.gold)this.values.get('MembershipGoldValue').label.color=COST;
        this.setText('MembershipUpgradeLabel',next?'升级会员':e?'已满级':'暂未开放');
    }
    private measureKey(width:number,height:number){const b=document.getElementById('GameCanvas')?.getBoundingClientRect();return[width,height,b?.width,b?.height].join('/');}
    private syncCanvasSize(){
        const canvas=document.getElementById('GameCanvas') as HTMLCanvasElement;if(!canvas)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&bufferMatches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&bufferMatches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');this.layoutKey='';
    }
    layout(width:number,height:number,_bottomInset:number){
        this.layoutKey=this.measureKey(width,height);resizeShade(this.backdrop,width,height,100);
        const bounds=document.getElementById('GameCanvas')?.getBoundingClientRect(),css=bounds?Math.min(bounds.width/width,bounds.height/height):1;
        const scale=Math.min(width/REFERENCE[0],height/REFERENCE[1]);
        this.panel.setScale(scale,scale,1);this.panel.setPosition((PANEL[0]+WIDTH/2-REFERENCE[0]/2)*scale,height/2-(PANEL[1]+HEIGHT/2)*scale);
        this.action.getComponent(UITransform).setContentSize(482,Math.max(104,44.5/(scale*css)));
        if(this.modal){
            const close=this.modal.template.close;close.setPosition(this.x(427),this.y(1548));
            const hit=Math.max(108,44.5/(scale*css));close.getComponent(UITransform).setContentSize(hit,hit);
        }
    }
    private upgrade(){
        if(this.economy){try{this.economy.upgradeMembership(this.economy.vip);this.notice.string='升级成功 · 当前会员 Lv.'+this.economy.vip;this.notice.color=GREEN;}
            catch(error){this.notice.string=error.message;this.notice.color=new Color(176,59,39);}}
        else this.notice.string='会员升级暂未开放';
        this.refresh();this.notice.node.active=true;if(this.timer)clearTimeout(this.timer);
        this.timer=setTimeout(()=>{if(this.notice.isValid)this.notice.node.active=false;this.timer=null;},2400);
    }
    hide(){this.root.active=false;this.notice.node.active=false;if(this.timer){clearTimeout(this.timer);this.timer=null;}}
    snapshot(){
        const values:Record<string,{value:string;sourceGlyphs:boolean}>={};
        this.values.forEach((v,name)=>{values[name]={value:v.value,sourceGlyphs:v.value===v.reference&&!v.patch.active};});
        return{open:this.active,revision:REV,configured:!!this.economy,level:this.economy?.vip??null,nextLevel:this.economy?.nextMembership?.level??null,
        bonuses:BONUS_KEYS.map((key,i)=>({id:['attack','defense','experience','equipmentDrop'][i],current:this.economy?.membershipBonus[key]??null,next:this.economy?.nextMembership?.[key]??null})),
        probability:this.economy?.nextMembership?this.economy.nextMembership.successBps/10000:this.economy?1:null,
        yuanbaoCost:this.economy?.nextMembership?.yuanbao??null,yuanbao:this.amount,goldCost:this.economy?.nextMembership?.gold??null,
        permanentProbabilityLineVisible:false,costOwnedCaptionVisible:false,resourceOrder:'cost/owned',noticeVisible:this.notice.node.active,topRightClose:false,
        values};}
    destroy(){this.hide();this.root.destroy();}
}
