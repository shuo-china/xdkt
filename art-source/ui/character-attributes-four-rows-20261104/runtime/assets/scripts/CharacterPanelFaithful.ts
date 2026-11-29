import { BlockInputEvents, Color, Label, Mask, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import { CharacterPreview } from './EquipmentViews';
import { PopupSkin, uiNode, uiText } from './PopupSkin';
import { characterStats } from './CharacterStats';

const DENSITY=720/853,CONTENT_SCALE=704/828,TOP_INSET=44,BOTTOM_INSET=68;
/** Keep the same 704-unit popup width at every height; short screens scroll the original content. */
export function characterPanelLayout(visibleHeight:number){
    const top=visibleHeight/2-181*DENSITY,bottom=-visibleHeight/2+96;
    return {height:top-bottom,width:704,centerY:(top+bottom)/2};
}

/** Original approved artwork is split into real sprites, with live Spine and independent value labels. */
export class CharacterPanel {
    readonly root:Node;
    readonly preview:CharacterPreview;
    readonly staticText:{name:string;text:string;size:number}[]=[];
    readonly healthLabel:Node;
    readonly healthValue:Label;
    readonly rows:{icon:Node;label:Node;value:Label;key:string}[]=[];
    readonly layoutRevision='character-panel-layout-fixed-20261104';
    readonly attributesLayoutRevision='character-attributes-four-rows-20261104';
    readonly scroll:ScrollView;
    private viewport:Node;
    private content:Node;
    private artwork:Node;
    private backing:Node[]=[];
    private statRepairs:Node[]=[];
    private borders:Node[]=[];
    private borderFrames:SpriteFrame[]=[];
    private identity:Label;
    private experience:Label;
    private experienceFill:Sprite;
    private values:ReturnType<typeof characterStats>;
    constructor(parent:Node,private skin:PopupSkin,private game:any){
        this.root=uiNode('CharacterPage',parent,0,0,828,1527);this.root.getComponent(UITransform).setAnchorPoint(.5,1);
        this.root.addComponent(BlockInputEvents);
        this.viewport=uiNode('CharacterViewport',this.root,0,0,773,1000);this.viewport.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.content=uiNode('CharacterScrollContent',this.viewport,0,0,773,1195);this.content.getComponent(UITransform).setAnchorPoint(.5,1);
        this.artwork=uiNode('CharacterArtwork',this.content,0,TOP_INSET);
        this.scroll=this.viewport.addComponent(ScrollView);this.scroll.content=this.content;this.scroll.horizontal=false;this.scroll.vertical=true;
        this.scroll.elastic=false;this.scroll.inertia=true;this.scroll.brake=.65;
        for(const name of ['Main','Paper']){const n=uiNode('CharacterBacking'+name,this.artwork);n.addComponent(Sprite);this.backing.push(n);}
        this.image('CharacterCourtyard','portrait-background');
        for(const name of ['Top','Bottom','Left','Right']){const node=uiNode('CharacterFixedFrame'+name,this.root);node.addComponent(Sprite);this.borders.push(node);}
        const header=this.image('CharacterTitlePlaque','header',this.root);header.addComponent(BlockInputEvents);
        this.staticText.push({name:'CharacterTitle',text:'人物',size:48});
        this.preview=new CharacterPreview(this.artwork,this.game);this.preview.root.name='CharacterPanelPreview';
        // Same independent native avatar as the equipment page; only its showcase pose is positioned here.
        this.preview.root.setPosition(-14/DENSITY,181-744);this.preview.root.setScale(1.48/DENSITY,1.48/DENSITY,1);
        this.image('CharacterIdentityLeft','identity-left');this.image('CharacterIdentityRight','identity-right');
        this.identity=this.valueLabel('CharacterIdentity','identity','',new Color(120,65,22),'Microsoft YaHei');
        const track=this.image('CharacterExperienceTrack','experience-track');
        const fill=this.skin.image('CharacterExperienceFill',track,'character-experience-fill',0,0,616,34);
        this.experienceFill=fill.getComponent(Sprite);this.experienceFill.type=Sprite.Type.FILLED;
        this.experienceFill.fillType=Sprite.FillType.HORIZONTAL;this.experienceFill.fillStart=0;
        this.experience=this.valueLabel('CharacterExperience','experience','',new Color(255,248,224),'Microsoft YaHei');
        this.experience.enableOutline=true;this.experience.outlineWidth=2;this.experience.outlineColor=new Color(78,36,10);
        this.labelImage('CharacterAttributesTitle','attributes-title','基础属性',42);
        this.image('CharacterAttributeLeftLine','attributes-left');this.image('CharacterAttributeRightLine','attributes-right');
        // Cover the baked-in full-width HP and old movement row with this atlas's blank parchment.
        for(const name of ['Health','Drop']){const n=uiNode('Character'+name+'Parchment',this.artwork);n.addComponent(Sprite);this.statRepairs.push(n);}
        const healthIcon=this.image('CharacterMaxHpIcon','heart');healthIcon.setPosition(108-426.5,181-1026);healthIcon.setScale(.8,.8,1);
        const healthLabel=uiText('CharacterMaxHpLabel',this.artwork,'生命值',209-426.5,181-1024,32,122,new Color(90,47,22));
        healthLabel.horizontalAlign=Label.HorizontalAlign.LEFT;this.healthLabel=healthLabel.node;
        this.healthValue=uiText('CharacterValue-maxHp',this.artwork,'',340-426.5,181-1024,36,124,new Color(75,39,18));
        this.healthValue.fontFamily='Arial';this.healthValue.horizontalAlign=Label.HorizontalAlign.RIGHT;
        this.staticText.push({name:'CharacterMaxHpLabel',text:'生命值',size:32});
        for(const [key,text,icon] of [['attack','攻击','attack'],['defense','防御','defense'],['critical','暴击率','critical'],
            ['criticalDamage','暴击伤害','critical-damage'],['attackSpeed','攻击速度','attack-speed']]){
            const image=this.image('CharacterIcon-'+key,icon),label=this.labelImage('CharacterLabel-'+key,icon+'-label',text,36);
            const value=this.valueLabel('CharacterValue-'+key,key,'');this.rows.push({key,icon:image,label,value});
        }
        for(let i=0;i<4;i++)this.image('CharacterDivider-'+i,'divider-'+i);
        for(let i=0;i<3;i++)this.image('CharacterColumnDivider-'+i,'vertical-'+i);
        this.image('CharacterColumnDivider-first','vertical-0').setPosition(426-426.5,181-1026);
        const regenIcon=this.image('CharacterIcon-hpRegen','heart');regenIcon.setPosition(490-426.5,181-1026);regenIcon.setScale(.8,.8,1);
        const regenLabel=uiText('CharacterLabel-hpRegen',this.artwork,'生命恢复',590-426.5,181-1024,30,130,new Color(90,47,22));
        const regenValue=uiText('CharacterValue-hpRegen',this.artwork,'',729-426.5,181-1024,25,116,new Color(75,39,18));regenValue.horizontalAlign=Label.HorizontalAlign.RIGHT;
        this.rows.push({key:'hpRegen',icon:regenIcon,label:regenLabel.node,value:regenValue});
        const dropLabel=uiText('CharacterLabel-dropRate',this.artwork,'装备爆率加成',562-426.5,181-1334,30,220,new Color(90,47,22));dropLabel.horizontalAlign=Label.HorizontalAlign.LEFT;
        const dropValue=uiText('CharacterValue-dropRate',this.artwork,'',735-426.5,181-1334,32,100,new Color(75,39,18));dropValue.horizontalAlign=Label.HorizontalAlign.RIGHT;
        this.rows.push({key:'dropRate',icon:null,label:dropLabel.node,value:dropValue});
        this.staticText.push({name:'CharacterLabel-hpRegen',text:'生命恢复',size:30},{name:'CharacterLabel-dropRate',text:'装备爆率加成',size:30});
        this.refresh();
    }
    private image(name:string,key:string,parent=this.artwork){
        const [x,y,w,h]=this.skin.characterDefinition.frames[key].referenceRect;
        return this.skin.image(name,parent,'character-'+key,x+w/2-426.5,181-y-h/2,w,h);
    }
    private labelImage(name:string,key:string,text:string,size:number){
        this.staticText.push({name,text,size});return this.image(name,key);
    }
    private valueLabel(name:string,key:string,text:string,color=new Color(75,39,18),font='Arial'){
        const d=this.skin.characterDefinition.values[key],label=uiText(name,this.artwork,text,d.center[0]-426.5,181-d.center[1],d.size,d.width,color);
        label.fontFamily=font;label.horizontalAlign=d.align==='center'?Label.HorizontalAlign.CENTER:Label.HorizontalAlign.RIGHT;
        return label;
    }
    layout(height:number){
        const sourceHeight=height/CONTENT_SCALE,viewHeight=Math.max(1,sourceHeight-TOP_INSET-BOTTOM_INSET),offset=this.scroll.getScrollOffset().y;
        this.root.setScale(CONTENT_SCALE,CONTENT_SCALE,1);this.root.getComponent(UITransform).height=sourceHeight;
        this.viewport.setPosition(0,-TOP_INSET-viewHeight/2);this.viewport.getComponent(UITransform).setContentSize(773,viewHeight);
        // End just after the useful stats on short screens instead of scrolling through unused paper.
        const contentHeight=Math.max(viewHeight,1420-181-TOP_INSET);
        this.content.getComponent(UITransform).height=contentHeight;
        this.content.setPosition(0,viewHeight/2);this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        const base=this.skin.frames['character-panel-body'],oldFrames=this.borderFrames;this.borderFrames=[];
        const pieces=[
            {rect:[0,0,828,TOP_INSET],x:.5,y:-TOP_INSET/2,w:828,h:TOP_INSET},
            {rect:[0,1527-BOTTOM_INSET,828,BOTTOM_INSET],x:.5,y:-sourceHeight+BOTTOM_INSET/2,w:828,h:BOTTOM_INSET},
            {rect:[0,TOP_INSET,27,1527-TOP_INSET-BOTTOM_INSET],x:-400,y:-TOP_INSET-viewHeight/2,w:27,h:viewHeight},
            {rect:[800,TOP_INSET,28,1527-TOP_INSET-BOTTOM_INSET],x:400.5,y:-TOP_INSET-viewHeight/2,w:28,h:viewHeight},
            // Keep the illustrated/stat area unchanged; extend only unprinted parchment.
            {rect:[0,0,828,1219],x:.5,y:-1219/2,w:828,h:1219},
            {rect:[0,1219,828,240],x:.5,y:-1219-Math.max(1,contentHeight+TOP_INSET-1219)/2,w:828,h:Math.max(1,contentHeight+TOP_INSET-1219)},
            {rect:[57,1260,715,100],x:1,y:181-1026,w:715,h:100},
            {rect:[432,1260,349,85],x:193,y:181-1337.5,w:349,h:85},
        ];
        const targets=[...this.borders,...this.backing,...this.statRepairs];
        pieces.forEach((p,i)=>{
            const [x,y,w,h]=p.rect,frame=new SpriteFrame();frame.reset({texture:base.texture,rect:new Rect(base.rect.x+x,base.rect.y+y,w,h),originalSize:new Size(w,h)});frame.packable=false;
            this.borderFrames.push(frame);const n=targets[i],sprite=n.getComponent(Sprite);sprite.spriteFrame=frame;sprite.trim=false;sprite.sizeMode=Sprite.SizeMode.CUSTOM;
            n.getComponent(UITransform).setContentSize(p.w,p.h);n.setPosition(p.x,p.y);
        });
        for(const frame of oldFrames)frame.destroy();
    }
    show(){this.scroll.stopAutoScroll();this.scroll.scrollToTop(0);}
    stop(){this.scroll.stopAutoScroll();}
    destroy(){for(const frame of this.borderFrames)frame.destroy();this.borderFrames=[];}
    refresh(){
        this.preview.refresh();this.values=characterStats(this.game.battle,this.game.topHud.values.experienceProgress);
        this.identity.string=this.values.identity;this.experience.string=this.values.experience;
        this.experienceFill.fillRange=this.values.progress;this.healthValue.string=this.values.maxHp;
        for(const row of this.rows)row.value.string=String(this.values[row.key]);
    }
    snapshot(){return {...this.values};}
}
