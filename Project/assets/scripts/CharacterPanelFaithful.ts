import { UI_FONT } from './UiTypography';
import { statIcon } from './StatIconSkin';
import { BlockInputEvents, Color, director, Graphics, Label, Mask, Node, screen, ScrollView, Sprite, UITransform, Vec2, view } from 'cc';
import { CharacterPreview } from './EquipmentViews';
import { PopupSkin, popupAction, sizeActionFace, uiNode, uiText } from './PopupSkin';
import { characterStats } from './CharacterStats';
import { layoutDockedPanel, ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { actionButtonMetrics, modalContentWidth, MODAL_MIN_ACTION_HIT, popupBounds, PopupPresentation } from './PopupPresentation';
import { isImeViewportLocked } from './ImeViewportGuard';

const PANEL_WIDTH=892,ART_SCALE=.9,SCENE_TOP=18,SCENE_HEIGHT=536,STATS_TOP=634;
const DETAIL_HALF_WIDTH=438,EXPERIENCE_Y=-494,IDENTITY_Y=-43,LEVEL_PLAQUE_WIDTH=328;
const COMPACT_STAT_FONT_SCALE=.9;
const INK=new Color(87,45,22);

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
    private readonly navigationFrame:Sprite;
    private viewport:Node;
    private content:Node;
    private artwork:Node;
    private scene:Node;
    private lines:Graphics;
    private identity:Label;
    private renameButton:Node;
    private experience:Label;
    private level:Label;
    private experienceFill:Sprite;
    private attributesTitle:Label;
    private values:ReturnType<typeof characterStats>;
    private statFontSize=43;
    private minimumFont=43;
    private rowStep=117;
    private fullWidthRows=0;
    private signature='';
    private canvasCssSize='';
    private measureContext=document.createElement('canvas').getContext('2d');

    constructor(parent:Node,private skin:PopupSkin,private game:any,assets:ModalTemplateAssets,onBack:()=>void,onRename:()=>void){
        this.root=uiNode('CharacterPage',parent,0,0,PANEL_WIDTH,this.panelHeight);this.root.addComponent(BlockInputEvents);
        this.navigationFrame=skin.attachNavigationPaper(this.root);
        this.modal=new ModalTemplate(this.root,assets,'人物',onBack);this.modal.resize(PANEL_WIDTH,this.panelHeight);
        this.modal.heading.node.active=true;
        this.viewport=uiNode('CharacterViewport',this.modal.content,0,0,800,1180);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('CharacterScrollContent',this.viewport,0,0,800,1180);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.artwork=uiNode('CharacterArtwork',this.content);this.artwork.setScale(ART_SCALE,ART_SCALE,1);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        this.scene=uiNode('CharacterShowcase',this.artwork,0,-SCENE_TOP-SCENE_HEIGHT/2,804,SCENE_HEIGHT);
        const mask=this.scene.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const clipping=mask.subComp as Graphics;clipping.clear();clipping.roundRect(-402,-SCENE_HEIGHT/2,804,SCENE_HEIGHT,26);clipping.fill();
        this.preview=new CharacterPreview(this.scene,this.game);this.preview.root.name='CharacterPanelPreview';
        this.experienceFill=this.createExperienceBar();
        skin.image('CharacterLevelPlaque',this.artwork,'character-level-selected',0,IDENTITY_Y,LEVEL_PLAQUE_WIDTH,52);
        this.level=uiText('CharacterLevel',this.artwork,'',0,IDENTITY_Y,30,180,new Color(255,247,223));
        this.identity=uiText('CharacterIdentity',this.artwork,'',0,IDENTITY_Y,40,220,INK,true);
        this.identity.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.identity.enableWrapText=false;this.identity.overflow=Label.Overflow.SHRINK;
        this.renameButton=uiNode('CharacterRename',this.artwork,0,IDENTITY_Y,160,68);
        popupAction(this.renameButton,assets.actions,'改名',onRename,{role:'secondary',size:'small'});
        this.identity.node.active=this.renameButton.active=false;
        this.level.enableOutline=true;this.level.outlineColor=new Color(80,42,18);this.level.outlineWidth=1;
        this.experience=uiText('CharacterExperience',this.artwork,'',0,EXPERIENCE_Y,30,290,new Color(255,247,223));
        this.experience.enableOutline=true;this.experience.outlineColor=new Color(80,42,18);this.experience.outlineWidth=1;
        this.attributesTitle=uiText('CharacterAttributesTitle',this.artwork,'基础属性',0,-680,43,360,INK,true);
        this.attributesTitle.node.active=false;
        this.lines=uiNode('CharacterAttributeDividers',this.artwork).addComponent(Graphics);
        const definitions=[['maxHp','生命值'],['hpRegen','生命恢复'],['attack','攻击'],['defense','防御'],
            ['critical','暴击率'],['criticalDamage','暴击伤害'],['attackSpeed','攻击速度'],['moveSpeed','移速'],
            ['monsterDamage','对怪增伤'],['dropRate','装备爆率']];
        for(const [i,[key,text]] of definitions.entries()){
            const icon=statIcon(skin,'CharacterIcon-'+key,this.artwork,key,0,0,64);
            const label=uiText(key==='maxHp'?'CharacterMaxHpLabel':'CharacterLabel-'+key,this.artwork,text,0,0,43,260,INK);
            label.horizontalAlign=Label.HorizontalAlign.LEFT;label.enableWrapText=false;
            const value=uiText('CharacterValue-'+key,this.artwork,'',0,0,43,260,INK);
            value.horizontalAlign=Label.HorizontalAlign.RIGHT;value.enableWrapText=false;
            this.rows.push({key,text,column:i%2,row:Math.floor(i/2),icon,label:label.node,value});
            this.staticText.push({name:label.node.name,text,size:43});
        }
        this.healthLabel=this.rows[0].label;this.healthValue=this.rows[0].value;this.refresh();
    }
    private createExperienceBar(){
        const width=DETAIL_HALF_WIDTH*2,height=42;
        const bar=uiNode('CharacterExperienceBar',this.artwork,0,EXPERIENCE_Y,width,height);
        const background=bar.addComponent(Graphics);
        background.fillColor=new Color(92,66,36);background.strokeColor=new Color(184,132,54);background.lineWidth=6;
        background.roundRect(-width/2,-height/2,width,height,20);background.fill();background.stroke();

        const innerWidth=width-12,innerHeight=32,radius=15;
        const well=uiNode('CharacterExperienceWell',bar,0,0,innerWidth,innerHeight);
        const mask=well.addComponent(Mask);mask.type=Mask.Type.GRAPHICS_STENCIL;
        const clip=mask.subComp as Graphics;
        clip.clear();clip.roundRect(-innerWidth/2,-innerHeight/2,innerWidth,innerHeight,radius);clip.fill();
        const fill=this.skin.image('CharacterExperienceFill',well,'character-experience-fill',0,0,innerWidth,innerHeight).getComponent(Sprite);
        fill.type=Sprite.Type.FILLED;fill.fillType=Sprite.FillType.HORIZONTAL;fill.fillStart=0;

        // Stroke the same curve over the fill so both rounded ends meet the rim at any scale.
        const rim=uiNode('CharacterExperienceRim',bar).addComponent(Graphics);
        rim.strokeColor=new Color(236,185,94);rim.lineWidth=2;
        rim.roundRect(-innerWidth/2,-innerHeight/2,innerWidth,innerHeight,radius);rim.stroke();
        return fill;
    }
    layout(screenWidth:number,screenHeight:number,presentation:PopupPresentation){
        const canvas=document.querySelector('canvas')?.getBoundingClientRect();
        const cssPerWorld=canvas?Math.min(canvas.width/screenWidth,canvas.height/screenHeight):390/720;
        const navigation=presentation.origin==='navigation',area=popupBounds(screenHeight,presentation);
        const scale=Math.max(.01,navigation?screenWidth/PANEL_WIDTH:(screenWidth-32/cssPerWorld)/PANEL_WIDTH);
        const viewWidth=navigation?800:modalContentWidth(PANEL_WIDTH);
        const artScale=navigation?ART_SCALE:viewWidth/(2*DETAIL_HALF_WIDTH+6);
        this.artwork.setScale(artScale,artScale,1);
        const cssPerSource=cssPerWorld*scale*artScale;
        this.minimumFont=Math.ceil(10/cssPerSource);
        this.statFontSize=Math.max(30,this.minimumFont);
        // Narrow canvases give the leading stats a whole row. The two speed and farming pairs stay together.
        this.fullWidthRows=804*cssPerSource<200?this.rows.findIndex(row=>row.key==='attackSpeed'):0;
        this.rows.forEach((row,i)=>{
            const pairedIndex=i-this.fullWidthRows;
            row.column=pairedIndex<0?0:pairedIndex%2;
            row.row=pairedIndex<0?i:this.fullWidthRows+Math.floor(pairedIndex/2);
        });
        this.rowStep=Math.max(112,Math.ceil(this.minimumFont*(this.fullWidthRows?2.8:2.3)));
        const edge=Math.min(DETAIL_HALF_WIDTH,viewWidth/(2*artScale)-4);
        const nameWidth=Math.max(1,edge-LEVEL_PLAQUE_WIDTH/2-20);
        this.identity.node.active=this.renameButton.active=navigation;
        this.identity.fontSize=Math.max(40,this.minimumFont);this.identity.lineHeight=this.identity.fontSize*1.2;
        this.identity.node.getComponent(UITransform).setContentSize(nameWidth,this.identity.fontSize*1.4);
        this.identity.node.setPosition(-edge+nameWidth/2,IDENTITY_Y);
        const action=actionButtonMetrics(canvas?.width??390,'small');
        const buttonWidth=Math.min(nameWidth,action.width/cssPerSource),buttonHeight=action.height/cssPerSource;
        this.renameButton.getComponent(UITransform).setContentSize(
            Math.min(nameWidth,Math.max(buttonWidth,MODAL_MIN_ACTION_HIT/cssPerSource)),
            Math.max(buttonHeight,MODAL_MIN_ACTION_HIT/cssPerSource));
        this.renameButton.setPosition(edge-buttonWidth/2,IDENTITY_Y);
        sizeActionFace(this.renameButton,buttonWidth,buttonHeight,'small');
        this.attributesTitle.fontSize=Math.max(43,this.minimumFont);this.attributesTitle.lineHeight=this.attributesTitle.fontSize*1.2;
        this.attributesTitle.node.getComponent(UITransform).setContentSize(360,this.attributesTitle.fontSize*1.4);
        this.experience.fontSize=Math.max(28,Math.ceil(10/cssPerSource));this.experience.lineHeight=this.experience.fontSize*1.2;
        this.experience.node.getComponent(UITransform).setContentSize(290,this.experience.fontSize*1.4);
        this.level.fontSize=this.experience.fontSize;this.level.lineHeight=this.experience.lineHeight;
        this.level.node.getComponent(UITransform).setContentSize(180,this.level.fontSize*1.4);
        const rowCount=this.rows[this.rows.length-1].row+1;
        const artTop=navigation?0:Math.min(17,43-this.level.node.getComponent(UITransform).height/2);
        this.artwork.setPosition(0,artTop*artScale);
        // The centre diamond extends seven units below the last table border.
        const contentHeight=(STATS_TOP+(rowCount-1)*this.rowStep+this.rowStep/2+(navigation?24:7)-artTop)*artScale;
        // Height follows the rendered content. Only a viewport cap introduces scrolling.
        this.modal.setPixelScale(scale*cssPerWorld);
        const verticalPadding=this.modal.padding.top+this.modal.padding.bottom;
        this.desiredPanelHeight=contentHeight+(navigation?175:verticalPadding);
        const nav=this.root.parent?.name==='PopupLayer'?this.root.parent.parent?.getChildByName('BottomNavigation'):null;
        const footer=nav?.activeInHierarchy?Math.max(0,nav.getComponent(UITransform).height-20/cssPerWorld):0;
        const maximumHeight=Math.max(160,navigation?area.height/scale:(screenHeight-footer-(2*24+14+52)/cssPerWorld)/scale);
        this.panelHeight=Math.min(this.desiredPanelHeight,maximumHeight);
        this.contentCapped=this.panelHeight+1e-5<this.desiredPanelHeight;
        this.root.getComponent(UITransform).setContentSize(PANEL_WIDTH,this.panelHeight);
        this.navigationFrame.enabled=navigation;
        this.viewport.setParent(navigation?this.root:this.modal.content);
        this.modal.root.active=!navigation;
        const offset=this.scroll.getScrollOffset().y;
        if(navigation){
            layoutDockedPanel(this.root,screenWidth,screenHeight,presentation);
        }else{
            this.modal.resize(PANEL_WIDTH,maximumHeight);this.modal.layout(screenWidth,screenHeight,1,contentHeight);
            this.panelHeight=this.root.getComponent(UITransform).height;
            this.contentCapped=this.modal.content.getComponent(UITransform).height+.01<contentHeight;
        }
        const viewHeight=navigation?Math.max(1,this.panelHeight-95):this.modal.content.getComponent(UITransform).height;
        this.viewport.setPosition(0,navigation?this.panelHeight/2-55-viewHeight/2:-viewHeight/2);this.viewport.getComponent(UITransform).setContentSize(viewWidth,viewHeight);
        this.content.getComponent(UITransform).setContentSize(viewWidth,Math.max(viewHeight,contentHeight));
        this.content.setPosition(0,viewHeight/2);
        this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        this.arrangeRows();this.placeAvatar();
    }
    private arrangeRows(){
        this.lines.clear();this.lines.lineWidth=4;this.lines.strokeColor=new Color(163,116,46,255);
        const lastRow=this.rows[this.rows.length-1].row;
        for(const row of this.rows){
            const {column,row:index}=row,fullWidth=index<this.fullWidthRows;
            const y=-STATS_TOP-index*this.rowStep,start=column===0?113-DETAIL_HALF_WIDTH:96;
            const right=fullWidth||column===1?DETAIL_HALF_WIDTH-39:-20;
            const estimate=(size:number)=>{
                if(this.measureContext){this.measureContext.font=size+'px '+UI_FONT;return this.measureContext.measureText(row.value.string).width*1.08+8;}
                return Array.from(row.value.string).reduce((sum,ch)=>sum+(/[\u3400-\u9fff–—]/.test(ch)?size:size*.68),0)+8;
            };
            const fits=(size:number)=>row.text.length*size+4+estimate(size)+14<=right-start;
            let fontSize=this.statFontSize;
            let stacked=!fits(fontSize);
            if(stacked&&fontSize>this.minimumFont){fontSize=this.minimumFont;stacked=!fits(fontSize);}
            if(stacked){
                const compactSize=Math.round(fontSize*COMPACT_STAT_FONT_SCALE);
                if(fits(compactSize)){fontSize=compactSize;stacked=false;}
            }
            const labelWidth=row.text.length*fontSize+4;
            const label=row.label.getComponent(Label);label.fontSize=fontSize;label.lineHeight=fontSize*1.15;
            row.value.fontSize=fontSize;row.value.lineHeight=fontSize*1.15;
            row.icon.setPosition(start-42,y+(stacked?this.rowStep*.23:0));
            row.label.setPosition(start+labelWidth/2,y+(stacked?this.rowStep*.23:0));
            row.label.getComponent(UITransform).setContentSize(labelWidth,fontSize*1.25);
            const valueLeft=stacked?start-(fullWidth?0:78):start+labelWidth+12;
            row.value.node.setPosition((valueLeft+right)/2,y-(stacked?this.rowStep*.23:0));
            row.value.node.getComponent(UITransform).setContentSize(right-valueLeft,fontSize*1.25);
            if(column===0&&index<lastRow){this.lines.moveTo(18-DETAIL_HALF_WIDTH,y-this.rowStep/2);this.lines.lineTo(DETAIL_HALF_WIDTH-18,y-this.rowStep/2);}
        }
        this.lines.stroke();
        const top=-STATS_TOP+this.rowStep/2,bottom=-STATS_TOP-lastRow*this.rowStep-this.rowStep/2;
        const outline=(inset:number)=>{const x=DETAIL_HALF_WIDTH-inset,t=top-inset,b=bottom+inset,c=13;this.lines.moveTo(-x+c,t);this.lines.lineTo(x-c,t);this.lines.lineTo(x,t-c);this.lines.lineTo(x,b+c);this.lines.lineTo(x-c,b);this.lines.lineTo(-x+c,b);this.lines.lineTo(-x,b+c);this.lines.lineTo(-x,t-c);this.lines.close();this.lines.stroke();};outline(0);outline(7);
        this.lines.fillColor=new Color(190,145,65);const diamond=(y:number)=>{this.lines.moveTo(0,y+7);this.lines.lineTo(7,y);this.lines.lineTo(0,y-7);this.lines.lineTo(-7,y);this.lines.close();this.lines.fill();};diamond(top);diamond(bottom);
        for(let i=this.fullWidthRows;i<=lastRow;i++){const y=-STATS_TOP-i*this.rowStep;this.lines.moveTo(0,y-this.rowStep*.29);this.lines.lineTo(0,y+this.rowStep*.29);this.lines.stroke();if(i<lastRow)diamond(y-this.rowStep/2);}
    }
    private placeAvatar(){
        this.preview.fitToWidth(644/1.85);const fit=this.preview.root.scale.x*1.85;
        this.preview.root.setScale(fit,fit,1);this.preview.root.setPosition(-14*fit,SCENE_HEIGHT/2-375);
    }
    private syncCanvasSize(){
        if(isImeViewportLocked())return;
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
        this.identity.string=this.game.playerNickname??'';
        this.level.string=this.values.identity.replace(/^.*?·\s*/,'');this.experience.string=this.values.experience.replace(/^经验\s+/, '经验    ');this.experienceFill.fillRange=this.values.progress;
        for(const row of this.rows)row.value.string=String(this.values[row.key]);
        const signature=JSON.stringify(this.values);if(signature!==this.signature){this.signature=signature;this.arrangeRows();}
    }
    snapshot(){return {...this.values};}
}
