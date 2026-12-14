import { BlockInputEvents, Color, director, Label, Mask, Node, screen, ScrollView, Sprite, UITransform, Vec2, view } from 'cc';
import { CharacterPreview } from './EquipmentViews';
import { PopupSkin, uiNode, uiText } from './PopupSkin';
import { characterStats } from './CharacterStats';
import { popupPageLayout } from './BottomPopup';

const SOURCE_WIDTH=852, PAGE_WIDTH=704, SCALE=PAGE_WIDTH/SOURCE_WIDTH;
const CONTENT_TOP=75, CONTENT_BOTTOM=28, SCENE_HEIGHT=623, STATS_TOP=759, ROW_HEIGHT=96;
const INK=new Color(87,45,22),GREEN=new Color(50,132,24);

/** Width and the shared navigation stay fixed; a short viewport scrolls the interior. */
export function characterPanelLayout(visibleHeight:number,bottomInset=96){
    return popupPageLayout(visibleHeight,bottomInset);
}

/** Selected first design, with an independent native avatar and read-only live data. */
export class CharacterPanel {
    readonly root:Node;
    readonly preview:CharacterPreview;
    readonly staticText:{name:string;text:string;size:number}[]=[];
    readonly healthLabel:Node;
    readonly healthValue:Label;
    readonly rows:{icon:Node;label:Node;value:Label;key:string;text:string;column:number;row:number}[]=[];
    readonly layoutRevision='character-detail-first-installed-20261113';
    readonly attributesLayoutRevision='character-detail-first-installed-20261113';
    readonly scroll:ScrollView;
    private paper:Node;
    private viewport:Node;
    private content:Node;
    private artwork:Node;
    private identity:Label;
    private experience:Label;
    private experienceFill:Sprite;
    private attributesTitle:Label;
    private rowArtwork:Node[]=[];
    private values:ReturnType<typeof characterStats>;
    private labelSize=34;
    private valueSize=36;
    private minimumFont=32;
    private rowStep=ROW_HEIGHT;
    private signature='';
    private canvasCssSize='';

    constructor(parent:Node,private skin:PopupSkin,private game:any){
        this.root=uiNode('CharacterPage',parent,0,0,SOURCE_WIDTH,1560);
        this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        this.root.addComponent(BlockInputEvents);
        this.paper=skin.image('CharacterPaper',this.root,'character-first-paper',0,-800,SOURCE_WIDTH,1520,true);
        this.viewport=uiNode('CharacterViewport',this.root,0,0,804,1400);
        this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('CharacterScrollContent',this.viewport,0,0,804,1148);
        this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.artwork=uiNode('CharacterArtwork',this.content);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;
        this.scroll.horizontal=false;this.scroll.vertical=true;this.scroll.elastic=false;
        this.scroll.inertia=true;this.scroll.brake=.65;
        skin.image('CharacterCourtyard',this.artwork,'character-first-scene',0,-SCENE_HEIGHT/2,804,SCENE_HEIGHT);
        this.preview=new CharacterPreview(this.artwork,this.game);this.preview.root.name='CharacterPanelPreview';
        this.identity=uiText('CharacterIdentity',this.artwork,'',0,-89,42,260,new Color(127,69,25));
        const fill=skin.image('CharacterExperienceFill',this.artwork,'character-experience-fill',0,-573,638,27);
        this.experienceFill=fill.getComponent(Sprite);this.experienceFill.type=Sprite.Type.FILLED;
        this.experienceFill.fillType=Sprite.FillType.HORIZONTAL;this.experienceFill.fillStart=0;
        this.experience=uiText('CharacterExperience',this.artwork,'',0,-573,32,630,new Color(255,247,223));
        this.experience.enableOutline=true;this.experience.outlineColor=new Color(80,42,18);this.experience.outlineWidth=1;
        skin.image('CharacterAttributeHeadingArt',this.artwork,'character-first-attribute-heading',0,-675,804,96);
        this.attributesTitle=uiText('CharacterAttributesTitle',this.artwork,'基础属性',0,-675,42,270,INK);
        this.staticText.push({name:this.attributesTitle.node.name,text:'基础属性',size:42});
        const definitions=[['maxHp','生命值'],['hpRegen','生命恢复'],['attack','攻击'],['defense','防御'],
            ['critical','暴击率'],['criticalDamage','暴击伤害'],['attackSpeed','攻击速度'],['dropRate','装备爆率加成']];
        for(let row=0;row<4;row++)this.rowArtwork.push(skin.image('CharacterAttributeRowArt-'+row,this.artwork,'character-first-row-'+row,0,-STATS_TOP-row*ROW_HEIGHT,804,ROW_HEIGHT));
        for(const [i,[key,text]] of definitions.entries()){
            const column=i%2,row=Math.floor(i/2),icon=uiNode('CharacterIcon-'+key,this.artwork);
            const label=uiText(key==='maxHp'?'CharacterMaxHpLabel':'CharacterLabel-'+key,this.artwork,text,0,0,34,210,INK);
            label.horizontalAlign=Label.HorizontalAlign.LEFT;
            const value=uiText('CharacterValue-'+key,this.artwork,'',0,0,36,160,key==='dropRate'?GREEN:INK);
            value.horizontalAlign=Label.HorizontalAlign.RIGHT;
            this.rows.push({key,text,column,row,icon,label:label.node,value});
            this.staticText.push({name:label.node.name,text,size:34});
        }
        this.healthLabel=this.rows[0].label;this.healthValue=this.rows[0].value;
        // The original nav and HUD never become pixels in this page's skin.
        skin.image('CharacterHeaderLeft',this.root,'character-first-header-left',-322,-63,208,42);
        skin.image('CharacterHeaderRight',this.root,'character-first-header-right',322,-63,208,42);
        skin.image('CharacterTitleArt',this.root,'character-first-header',0,-49.5,436,99);
        const title=uiText('CharacterTitle',this.root,'人物',0,-49,56,300,INK);
        this.staticText.push({name:'CharacterTitle',text:'人物',size:title.fontSize});
        this.refresh();
    }

    layout(screenWidth:number,screenHeight:number,bottomInset=96){
        const area=characterPanelLayout(screenHeight,bottomInset),height=area.height/SCALE;
        this.root.setScale(SCALE,SCALE,1);this.root.setPosition(0,area.centerY+area.height/2);
        this.root.getComponent(UITransform).setContentSize(SOURCE_WIDTH,height);
        this.paper.setPosition(0,-40-(height-40)/2);this.paper.getComponent(UITransform).setContentSize(SOURCE_WIDTH,height-40);
        const canvas=document.querySelector('canvas')?.getBoundingClientRect();
        const cssPerSource=(canvas?.width||390)/screenWidth*SCALE;
        this.minimumFont=Math.ceil(14/cssPerSource);
        this.labelSize=Math.max(34,this.minimumFont);this.valueSize=Math.max(36,this.minimumFont);
        this.rowStep=this.minimumFont>40?Math.ceil(this.minimumFont*2.7):ROW_HEIGHT;
        this.identity.fontSize=Math.max(42,this.minimumFont);this.identity.lineHeight=this.identity.fontSize*1.2;
        this.identity.node.getComponent(UITransform).setContentSize(Math.max(260,this.identity.fontSize*7),this.identity.fontSize*1.4);
        this.attributesTitle.fontSize=Math.max(42,this.minimumFont);this.attributesTitle.lineHeight=this.attributesTitle.fontSize*1.2;
        this.experience.fontSize=Math.max(32,this.minimumFont);this.experience.lineHeight=this.experience.fontSize*1.2;
        const viewHeight=Math.max(1,height-CONTENT_TOP-CONTENT_BOTTOM),offset=this.scroll.getScrollOffset().y;
        this.viewport.setPosition(0,-CONTENT_TOP-viewHeight/2);this.viewport.getComponent(UITransform).setContentSize(804,viewHeight);
        this.content.getComponent(UITransform).setContentSize(804,Math.max(viewHeight,STATS_TOP+3*this.rowStep+ROW_HEIGHT/2+12));
        this.content.setPosition(0,viewHeight/2);
        this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        this.rowArtwork.forEach((node,row)=>node.setPosition(0,-STATS_TOP-row*this.rowStep));
        this.arrangeRows();this.placeAvatar();
    }
    private arrangeRows(){
        for(const row of this.rows){
            const y=-STATS_TOP-row.row*this.rowStep,start=-312+row.column*396,right=-20+row.column*406;
            let labelSize=this.labelSize,valueSize=this.valueSize;
            const label=row.label.getComponent(Label),transform=row.label.getComponent(UITransform);
            const estimate=(size:number)=>Array.from(row.value.string).reduce((sum,ch)=>sum+(/[\u3400-\u9fff]/.test(ch)?size:size*.57),0);
            if(row.text.length*labelSize+4+estimate(valueSize)+14>right-start){labelSize=this.minimumFont;valueSize=this.minimumFont;}
            label.fontSize=labelSize;label.lineHeight=labelSize*1.15;row.value.fontSize=valueSize;row.value.lineHeight=valueSize*1.15;
            const labelWidth=row.text.length*labelSize+4;
            // Long live values use a second baseline rather than shrinking below legibility.
            const stacked=labelWidth+estimate(valueSize)+14>right-start;
            const labelY=y+(stacked?23:0),valueY=y-(stacked?23:0),valueLeft=stacked?start:start+labelWidth+12;
            row.label.setPosition(start+labelWidth/2,labelY);transform.setContentSize(labelWidth,labelSize*1.3);
            row.value.node.setPosition((valueLeft+right)/2,valueY);
            row.value.node.getComponent(UITransform).setContentSize(right-valueLeft,valueSize*1.3);
        }
    }
    private placeAvatar(){
        this.preview.fitToWidth(644/1.85);
        const fit=this.preview.root.scale.x*1.85;
        this.preview.root.setScale(fit,fit,1);this.preview.root.setPosition(-14*fit,-480);
    }
    private syncCanvasSize(){
        const canvas=document.querySelector('canvas');if(!canvas||!this.root.activeInHierarchy)return;
        const bounds=canvas.getBoundingClientRect(),key=bounds.width+':'+bounds.height,size=screen.windowSize;
        const bufferMatches=Math.abs(canvas.width-size.width)<1&&Math.abs(canvas.height-size.height)<1;
        if(key===this.canvasCssSize&&bufferMatches)return;
        const first=!this.canvasCssSize;this.canvasCssSize=key;if(first&&bufferMatches)return;
        // The host uses a responsive CSS expression. Creator observes inline style
        // changes, which can miss its computed-size changes while this sheet is open.
        const design=view.getDesignResolutionSize();
        director.root.resize(size.width,size.height);
        view.setDesignResolutionSize(design.width,design.height,view.getResolutionPolicy());
        view.emit('canvas-resize');
    }
    show(){this.scroll.stopAutoScroll();this.scroll.scrollToTop(0);}
    stop(){this.scroll.stopAutoScroll();}
    destroy(){this.stop();}
    refresh(){
        this.syncCanvasSize();
        this.preview.refresh();this.placeAvatar();
        this.values=characterStats(this.game.battle,this.game.topHud.values.experienceProgress);
        this.identity.string=this.values.identity;this.experience.string=this.values.experience;
        this.experienceFill.fillRange=this.values.progress;
        for(const row of this.rows)row.value.string=String(this.values[row.key]);
        const signature=JSON.stringify(this.values);
        if(signature!==this.signature){this.signature=signature;this.arrangeRows();}
    }
    snapshot(){return {...this.values};}
}
