import { statIcon } from './StatIconSkin';
import { BlockInputEvents, Color, director, Graphics, Label, Mask, Node, screen, ScrollView, Sprite, UITransform, Vec2, view } from 'cc';
import { CharacterPreview } from './EquipmentViews';
import { PopupSkin, uiNode, uiText } from './PopupSkin';
import { characterStats } from './CharacterStats';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';

const PANEL_WIDTH=892,MAX_WIDTH_FRACTION=.88,ART_SCALE=.9,SCENE_TOP=18,SCENE_HEIGHT=536,STATS_TOP=634;
const INK=new Color(87,45,22),GREEN=new Color(50,132,24);

/** The shared modal owns its frame and return control; this page supplies only live content. */
export class CharacterPanel {
    readonly root:Node;
    readonly preview:CharacterPreview;
    readonly staticText:{name:string;text:string;size:number}[]=[];
    readonly healthLabel:Node;
    readonly healthValue:Label;
    readonly rows:{icon:Node;label:Node;value:Label;key:string;text:string;column:number;row:number}[]=[];
    readonly layoutRevision='character-detail-public-modal-20261113';
    readonly attributesLayoutRevision='character-detail-public-modal-20261113';
    readonly geometryRevision='character-detail-public-narrow-auto-20261113';
    private panelHeight=1248;
    private desiredPanelHeight=1248;
    private contentCapped=false;
    readonly scroll:ScrollView;
    readonly modal:ModalTemplate;
    private viewport:Node;
    private content:Node;
    private artwork:Node;
    private scene:Node;
    private lines:Graphics;
    private identity:Label;
    private experience:Label;
    private experienceFill:Sprite;
    private attributesTitle:Label;
    private values:ReturnType<typeof characterStats>;
    private labelSize=43;
    private valueSize=43;
    private minimumFont=43;
    private rowStep=117;
    private singleColumn=false;
    private signature='';
    private canvasCssSize='';
    private measureContext=document.createElement('canvas').getContext('2d');

    constructor(parent:Node,private skin:PopupSkin,private game:any,assets:ModalTemplateAssets,onBack:()=>void){
        this.root=uiNode('CharacterPage',parent,0,0,PANEL_WIDTH,this.panelHeight);this.root.addComponent(BlockInputEvents);
        this.modal=new ModalTemplate(this.root,assets,'',onBack);this.modal.resize(PANEL_WIDTH,this.panelHeight);
        this.modal.heading.node.active=true;
        this.viewport=uiNode('CharacterViewport',this.modal.content,0,0,760,1180);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('CharacterScrollContent',this.viewport,0,0,760,1180);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.artwork=uiNode('CharacterArtwork',this.content);this.artwork.setScale(ART_SCALE,ART_SCALE,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.identity=uiText('CharacterIdentity',this.artwork,'',0,-30,43,380,INK);this.identity.node.active=false;
        this.scene=uiNode('CharacterShowcase',this.artwork,0,-SCENE_TOP-SCENE_HEIGHT/2,804,SCENE_HEIGHT);
        const mask=this.scene.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const clipping=mask.subComp as Graphics;clipping.clear();clipping.roundRect(-402,-SCENE_HEIGHT/2,804,SCENE_HEIGHT,26);clipping.fill();
        skin.image('CharacterCourtyard',this.scene,'character-approved-arcade',0,0,804,SCENE_HEIGHT);
        this.preview=new CharacterPreview(this.scene,this.game);this.preview.root.name='CharacterPanelPreview';
        const bar=uiNode('CharacterExperienceBar',this.artwork,0,-516,638,42),bg=bar.addComponent(Graphics);bg.fillColor=new Color(92,66,36);bg.strokeColor=new Color(184,132,54);bg.lineWidth=6;bg.roundRect(-319,-21,638,42,20);bg.fill();bg.stroke();bg.strokeColor=new Color(236,185,94);bg.lineWidth=2;bg.roundRect(-313,-16,626,32,15);bg.stroke();
        const fill=skin.image('CharacterExperienceFill',bar,'character-experience-fill',0,0,618,28);
        this.experienceFill=fill.getComponent(Sprite);this.experienceFill.type=Sprite.Type.FILLED;
        this.experienceFill.fillType=Sprite.FillType.HORIZONTAL;this.experienceFill.fillStart=0;
        this.experience=uiText('CharacterExperience',this.artwork,'',0,-516,30,638,new Color(255,247,223));
        this.experience.enableOutline=true;this.experience.outlineColor=new Color(80,42,18);this.experience.outlineWidth=1;
        this.attributesTitle=uiText('CharacterAttributesTitle',this.artwork,'基础属性',0,-680,43,360,INK);
        this.attributesTitle.node.active=false;
        this.lines=uiNode('CharacterAttributeDividers',this.artwork).addComponent(Graphics);
        const definitions=[['maxHp','生命值'],['hpRegen','生命恢复'],['attack','攻击'],['defense','防御'],
            ['critical','暴击率'],['criticalDamage','暴击伤害'],['attackSpeed','攻击速度'],['dropRate','装备爆率']];
        for(const [i,[key,text]] of definitions.entries()){
            const icon=statIcon(skin,'CharacterIcon-'+key,this.artwork,key,0,0,64);
            const label=uiText(key==='maxHp'?'CharacterMaxHpLabel':'CharacterLabel-'+key,this.artwork,text,0,0,43,260,INK);
            label.horizontalAlign=Label.HorizontalAlign.LEFT;label.enableWrapText=false;
            const value=uiText('CharacterValue-'+key,this.artwork,'',0,0,43,260,key==='dropRate'?GREEN:INK);
            value.horizontalAlign=Label.HorizontalAlign.RIGHT;value.enableWrapText=false;
            this.rows.push({key,text,column:i%2,row:Math.floor(i/2),icon,label:label.node,value});
            this.staticText.push({name:label.node.name,text,size:43});
        }
        this.healthLabel=this.rows[0].label;this.healthValue=this.rows[0].value;this.refresh();
    }
    layout(screenWidth:number,screenHeight:number,bottomInset=96){
        const canvas=document.querySelector('canvas')?.getBoundingClientRect();
        const cssPerWorld=canvas?Math.min(canvas.width/screenWidth,canvas.height/screenHeight):390/720;
        const scale=Math.max(.01,Math.min((screenWidth-32)/PANEL_WIDTH,screenWidth*MAX_WIDTH_FRACTION/PANEL_WIDTH));
        const cssPerSource=cssPerWorld*scale*ART_SCALE;
        this.minimumFont=Math.ceil(11/cssPerSource);
        this.labelSize=Math.max(30,this.minimumFont);this.valueSize=Math.max(30,this.minimumFont);
        this.singleColumn=804*cssPerSource<200;
        this.rowStep=this.singleColumn?Math.max(96,Math.ceil(this.minimumFont*1.8)):Math.max(112,Math.ceil(this.minimumFont*2.3));
        this.identity.fontSize=Math.max(43,this.minimumFont);this.identity.lineHeight=this.identity.fontSize*1.2;
        this.identity.node.getComponent(UITransform).setContentSize(380,this.identity.fontSize*1.4);
        this.identity.node.setPosition(0,-Math.max(30,this.identity.fontSize*.65));
        this.attributesTitle.fontSize=Math.max(43,this.minimumFont);this.attributesTitle.lineHeight=this.attributesTitle.fontSize*1.2;
        this.attributesTitle.node.getComponent(UITransform).setContentSize(360,this.attributesTitle.fontSize*1.4);
        this.experience.fontSize=Math.max(28,Math.ceil(10/cssPerSource));this.experience.lineHeight=this.experience.fontSize*1.2;
        this.experience.node.getComponent(UITransform).setContentSize(638,this.experience.fontSize*1.4);
        const rowCount=this.singleColumn?8:4;
        const contentHeight=(STATS_TOP+(rowCount-1)*this.rowStep+this.rowStep/2+24)*ART_SCALE;
        // Height follows the rendered content. Only a viewport cap introduces scrolling.
        this.desiredPanelHeight=135+contentHeight+40;
        const closeSize=52/(cssPerWorld*scale);
        const closeCenterY=-screenHeight/2+60/cssPerWorld,usableBottom=closeCenterY+26/cssPerWorld+20/cssPerWorld,usableTop=screenHeight/2-24/cssPerWorld;
        const maximumHeight=Math.max(160,(usableTop-usableBottom)/scale);
        this.panelHeight=Math.min(this.desiredPanelHeight,maximumHeight);
        this.contentCapped=this.panelHeight+1e-5<this.desiredPanelHeight;
        this.modal.resize(PANEL_WIDTH,this.panelHeight);this.modal.heading.node.active=true;
        this.root.getComponent(UITransform).setContentSize(PANEL_WIDTH,this.panelHeight);
        this.modal.layout(screenWidth,screenHeight-bottomInset);
        const close=this.modal.close;close.getComponent(UITransform).setContentSize(closeSize,closeSize);
        close.getChildByName('ModalCloseArtwork').setScale(closeSize/132,closeSize/132,1);
        close.setPosition(0,(closeCenterY-(usableTop+usableBottom)/2)/scale);
        this.root.setScale(scale,scale,1);this.root.setPosition(0,(usableTop+usableBottom)/2);
        const viewHeight=Math.max(1,this.panelHeight-175),offset=this.scroll.getScrollOffset().y;
        this.modal.content.setPosition(0,this.panelHeight/2-135);
        this.modal.content.getComponent(UITransform).setContentSize(760,viewHeight);
        this.viewport.setPosition(0,-viewHeight/2);this.viewport.getComponent(UITransform).setContentSize(760,viewHeight);
        this.content.getComponent(UITransform).setContentSize(760,Math.max(viewHeight,contentHeight));
        this.content.setPosition(0,viewHeight/2);
        this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        this.arrangeRows();this.placeAvatar();
    }
    private arrangeRows(){
        this.lines.clear();this.lines.lineWidth=4;this.lines.strokeColor=new Color(163,116,46,255);
        for(const [i,row] of this.rows.entries()){
            const column=this.singleColumn?0:i%2,index=this.singleColumn?i:Math.floor(i/2);
            row.column=column;row.row=index;
            const y=-STATS_TOP-index*this.rowStep,start=-312+column*396,right=this.singleColumn?386:-20+column*406;
            let labelSize=this.labelSize,valueSize=this.valueSize;
            const estimate=(size:number)=>{
                if(this.measureContext){this.measureContext.font='bold '+size+'px "Microsoft YaHei"';return this.measureContext.measureText(row.value.string).width*1.08+8;}
                return Array.from(row.value.string).reduce((sum,ch)=>sum+(/[\u3400-\u9fff–—]/.test(ch)?size:size*.68),0)+8;
            };
            if(row.text.length*labelSize+4+estimate(valueSize)+14>right-start){labelSize=this.minimumFont;valueSize=this.minimumFont;}
            const labelWidth=row.text.length*labelSize+4,stacked=labelWidth+estimate(valueSize)+14>right-start;
            const label=row.label.getComponent(Label);label.fontSize=labelSize;label.lineHeight=labelSize*1.15;
            row.value.fontSize=valueSize;row.value.lineHeight=valueSize*1.15;
            row.icon.setPosition(-354+column*396,y+(stacked?this.rowStep*.23:0));
            row.label.setPosition(start+labelWidth/2,y+(stacked?this.rowStep*.23:0));
            row.label.getComponent(UITransform).setContentSize(labelWidth,labelSize*1.25);
            const valueLeft=stacked?(this.singleColumn?start:-390+column*396):start+labelWidth+12;
            row.value.node.setPosition((valueLeft+right)/2,y-(stacked?this.rowStep*.23:0));
            row.value.node.getComponent(UITransform).setContentSize(right-valueLeft,valueSize*1.25);
            if((this.singleColumn||column===0)&&index<(this.singleColumn?7:3)){this.lines.moveTo(-382,y-this.rowStep/2);this.lines.lineTo(382,y-this.rowStep/2);}
        }
        this.lines.stroke();
        const top=-STATS_TOP+this.rowStep/2,bottom=-STATS_TOP-(this.singleColumn?7:3)*this.rowStep-this.rowStep/2;
        const outline=(inset:number)=>{const x=400-inset,t=top-inset,b=bottom+inset,c=13;this.lines.moveTo(-x+c,t);this.lines.lineTo(x-c,t);this.lines.lineTo(x,t-c);this.lines.lineTo(x,b+c);this.lines.lineTo(x-c,b);this.lines.lineTo(-x+c,b);this.lines.lineTo(-x,b+c);this.lines.lineTo(-x,t-c);this.lines.close();this.lines.stroke();};outline(0);outline(7);
        this.lines.fillColor=new Color(190,145,65);const diamond=(y:number)=>{this.lines.moveTo(0,y+7);this.lines.lineTo(7,y);this.lines.lineTo(0,y-7);this.lines.lineTo(-7,y);this.lines.close();this.lines.fill();};diamond(top);diamond(bottom);
        if(!this.singleColumn){for(let i=0;i<4;i++){const y=-STATS_TOP-i*this.rowStep;this.lines.moveTo(0,y-this.rowStep*.29);this.lines.lineTo(0,y+this.rowStep*.29);this.lines.stroke();if(i<3)diamond(y-this.rowStep/2);}}
    }
    private placeAvatar(){
        this.preview.fitToWidth(644/1.85);const fit=this.preview.root.scale.x*1.85;
        this.preview.root.setScale(fit,fit,1);this.preview.root.setPosition(-14*fit,SCENE_HEIGHT/2-375);
    }
    private syncCanvasSize(){
        const canvas=document.querySelector('canvas');if(!canvas||!this.root.activeInHierarchy)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&bufferMatches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&bufferMatches)return;
        const design=view.getDesignResolutionSize();director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());view.emit('canvas-resize');
    }
    show(){this.scroll.stopAutoScroll();this.scroll.scrollToTop(0);}
    stop(){this.scroll.stopAutoScroll();}
    destroy(){this.stop();}
    refresh(){
        this.syncCanvasSize();this.preview.refresh();this.placeAvatar();
        this.values=characterStats(this.game.battle,this.game.topHud.values.experienceProgress);
        this.identity.string=this.values.identity.replace(/^.*?·\s*/,'');
        this.modal.heading.string=this.identity.string;this.experience.string=this.values.experience;this.experienceFill.fillRange=this.values.progress;
        for(const row of this.rows)row.value.string=String(this.values[row.key]);
        const signature=JSON.stringify(this.values);if(signature!==this.signature){this.signature=signature;this.arrangeRows();}
    }
    snapshot(){return {...this.values};}
}
