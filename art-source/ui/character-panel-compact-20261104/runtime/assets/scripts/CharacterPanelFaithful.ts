import { BlockInputEvents, Color, Label, Mask, Node, Rect, ScrollView, Size, Sprite, SpriteFrame, UITransform, Vec2 } from 'cc';
import { CharacterPreview } from './EquipmentViews';
import { PopupSkin, uiNode, uiText } from './PopupSkin';
import { characterStats } from './CharacterStats';

const DENSITY=720/853,CONTENT_SCALE=704/828,TOP_INSET=44,BOTTOM_INSET=68;
const PORTRAIT_HEIGHT=520,SCENE_END=757,STATS_TOP=822,ROW_HEIGHT=96,CONTENT_END=1180;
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
    readonly attributesLayoutRevision='character-panel-compact-20261104';
    readonly scroll:ScrollView;
    private viewport:Node;
    private content:Node;
    private artwork:Node;
    private backing:Node[]=[];
    private courtyard:Node;
    private courtyardEdge:Node;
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
        this.courtyard=uiNode('CharacterCourtyard',this.artwork);this.courtyard.addComponent(Sprite);
        this.courtyardEdge=uiNode('CharacterCourtyardEdge',this.artwork);this.courtyardEdge.addComponent(Sprite);
        for(const name of ['Top','Bottom','Left','Right']){const node=uiNode('CharacterFixedFrame'+name,this.root);node.addComponent(Sprite);this.borders.push(node);}
        const header=this.image('CharacterTitlePlaque','header',this.root);header.addComponent(BlockInputEvents);
        this.staticText.push({name:'CharacterTitle',text:'人物',size:48});
        this.preview=new CharacterPreview(this.artwork,this.game);this.preview.root.name='CharacterPanelPreview';
        // Same independent native avatar as the equipment page; only its showcase pose is positioned here.
        this.preview.root.setPosition(-14/DENSITY,181-650);this.preview.root.setScale(1.24/DENSITY,1.24/DENSITY,1);
        this.image('CharacterIdentityLeft','identity-left');this.image('CharacterIdentityRight','identity-right');
        this.identity=this.valueLabel('CharacterIdentity','identity','',new Color(120,65,22),'Microsoft YaHei');
        this.identity.fontSize=30;
        const track=this.image('CharacterExperienceTrack','experience-track');
        track.setPosition(427-426.5,181-718);track.getComponent(UITransform).height=34;
        const fill=this.skin.image('CharacterExperienceFill',track,'character-experience-fill',0,0,616,18);
        this.experienceFill=fill.getComponent(Sprite);this.experienceFill.type=Sprite.Type.FILLED;
        this.experienceFill.fillType=Sprite.FillType.HORIZONTAL;this.experienceFill.fillStart=0;
        this.experience=this.valueLabel('CharacterExperience','experience','',new Color(255,248,224),'Microsoft YaHei');
        this.experience.node.setPosition(427-426.5,181-718);this.experience.fontSize=25;this.experience.lineHeight=30;
        this.experience.node.getComponent(UITransform).height=34;
        this.experience.enableOutline=true;this.experience.outlineWidth=1;this.experience.outlineColor=new Color(78,36,10);
        const definitions=[['maxHp','生命值','heart'],['hpRegen','生命恢复','compact-hp-regen'],
            ['attack','攻击','attack'],['defense','防御','defense'],['critical','暴击率','critical'],
            ['criticalDamage','暴击伤害','compact-critical-damage'],['attackSpeed','攻击速度','attack-speed'],['dropRate','装备爆率加成','compact-equipment-drop']];
        const rows=definitions.map(([key,text,icon],i)=>this.stat(key,text,icon,i%2,Math.floor(i/2)));
        const health=rows.shift();this.healthLabel=health.label;this.healthValue=health.value;this.rows.push(...rows);
        for(let i=0;i<4;i++){
            this.image('CharacterDivider-'+i,'divider-'+i).setPosition(1,181-STATS_TOP-i*ROW_HEIGHT-48);
            const line=this.image('CharacterColumnDivider-'+i,'vertical-0');line.setPosition(426-426.5,181-STATS_TOP-i*ROW_HEIGHT);line.getComponent(UITransform).height=72;
        }
        this.refresh();
    }
    private stat(key:string,text:string,iconKey:string,column:number,row:number){
        const x=70+column*380,y=181-STATS_TOP-row*ROW_HEIGHT,newIcon=iconKey.startsWith('compact-');
        const icon=this.skin.image(key==='maxHp'?'CharacterMaxHpIcon':'CharacterIcon-'+key,this.artwork,'character-'+iconKey,x+28-426.5,y,64,64);
        const frame=icon.getComponent(Sprite).spriteFrame,side=newIcon?64:58,ratio=side/Math.max(frame.rect.width,frame.rect.height);
        icon.getComponent(UITransform).setContentSize(frame.rect.width*ratio,frame.rect.height*ratio);
        const name=key==='maxHp'?'CharacterMaxHpLabel':'CharacterLabel-'+key;
        const label=uiText(name,this.artwork,text,x+68+75-426.5,y,25,150,new Color(90,47,22));
        label.horizontalAlign=Label.HorizontalAlign.LEFT;this.staticText.push({name,text,size:25});
        const value=uiText('CharacterValue-'+key,this.artwork,'',(column?734:350)-426.5,y,key==='hpRegen'?22:key==='attackSpeed'?24:29,column?102:112,new Color(75,39,18));
        value.horizontalAlign=Label.HorizontalAlign.RIGHT;
        return {key,icon,label:label.node,value};
    }
    private image(name:string,key:string,parent=this.artwork){
        const [x,y,w,h]=this.skin.characterDefinition.frames[key].referenceRect;
        return this.skin.image(name,parent,'character-'+key,x+w/2-426.5,181-y-h/2,w,h);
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
        const contentHeight=Math.max(viewHeight,CONTENT_END-181-TOP_INSET);
        this.content.getComponent(UITransform).height=contentHeight;
        this.content.setPosition(0,viewHeight/2);this.scroll.scrollToOffset(new Vec2(0,Math.min(offset,this.scroll.getMaxScrollOffset().y)),0);
        const oldFrames=this.borderFrames;this.borderFrames=[];
        const pieces=[
            {rect:[0,0,828,TOP_INSET],x:.5,y:-TOP_INSET/2,w:828,h:TOP_INSET},
            {rect:[0,1527-BOTTOM_INSET,828,BOTTOM_INSET],x:.5,y:-sourceHeight+BOTTOM_INSET/2,w:828,h:BOTTOM_INSET},
            {rect:[0,TOP_INSET,27,1527-TOP_INSET-BOTTOM_INSET],x:-400,y:-TOP_INSET-viewHeight/2,w:27,h:viewHeight},
            {rect:[800,TOP_INSET,28,1527-TOP_INSET-BOTTOM_INSET],x:400.5,y:-TOP_INSET-viewHeight/2,w:28,h:viewHeight},
            // Crop the courtyard before its baked-in experience bar; use unprinted parchment below.
            {rect:[0,0,828,SCENE_END-181],x:.5,y:-(SCENE_END-181)/2,w:828,h:SCENE_END-181},
            {rect:[0,1219,828,240],x:.5,y:181-SCENE_END-Math.max(1,contentHeight+TOP_INSET-SCENE_END+181)/2,w:828,h:Math.max(1,contentHeight+TOP_INSET-SCENE_END+181)},
            {source:'portrait-background',rect:[0,0,782,PORTRAIT_HEIGHT],x:-.5,y:181-237-PORTRAIT_HEIGHT/2,w:782,h:PORTRAIT_HEIGHT},
            {source:'portrait-background',rect:[0,631,782,18],x:-.5,y:181-SCENE_END+9,w:782,h:18},
        ];
        const targets=[...this.borders,...this.backing,this.courtyard,this.courtyardEdge];
        pieces.forEach((p,i)=>{
            const base=this.skin.frames['character-'+(p.source||'panel-body')];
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
