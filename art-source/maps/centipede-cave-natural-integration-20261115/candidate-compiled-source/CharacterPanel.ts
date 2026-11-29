import { Label, Mask, Node, Sprite, UITransform, Color } from 'cc';
import { CharacterPreview } from './EquipmentViews';
import { PopupSkin, uiNode, uiText } from './PopupSkin';
import { characterStats } from './CharacterStats';

/** A live, independent avatar and read-only attributes inside the shared popup shell. */
export class CharacterPanel {
    readonly root:Node;
    readonly preview:CharacterPreview;
    private backdrop:Node;
    private courtyard:Node;
    private title:Node;
    private identity:Label;
    private experience:Label;
    private experienceTrack:Node;
    private experienceFill:Sprite;
    private attributesTitle:Label;
    private healthIcon:Node;
    private healthLabel:Label;
    private healthValue:Label;
    private separators:Node[]=[];
    private rows:{icon:Node;label:Label;value:Label;key:string}[]=[];
    private values:ReturnType<typeof characterStats>;

    constructor(parent:Node,private skin:PopupSkin,private game:any){
        this.root=uiNode('CharacterPage',parent);
        this.backdrop=uiNode('CharacterBackdrop',this.root);this.backdrop.addComponent(Mask).type=Mask.Type.GRAPHICS_RECT;
        this.courtyard=skin.image('CharacterCourtyard',this.backdrop,'courtyard',0,0,656,600);
        this.preview=new CharacterPreview(this.root,this.game);
        this.preview.root.name='CharacterPanelPreview';
        this.title=skin.icon('CharacterTitlePlaque',this.root,'character-title',0,-24,380);
        const title=uiText('CharacterTitle',this.title,'人物',0,-7,40,270,new Color(255,243,208));
        title.enableOutline=true;title.outlineColor=new Color(85,42,13);title.outlineWidth=2;
        this.identity=uiText('CharacterIdentity',this.root,'',0,-145,28,420);
        this.experienceTrack=skin.image('CharacterExperienceTrack',this.root,'character-experience-track',0,0,592,44,true);
        const fill=skin.image('CharacterExperienceFill',this.experienceTrack,'character-experience-fill',0,0,574,28,true);
        this.experienceFill=fill.getComponent(Sprite);this.experienceFill.type=Sprite.Type.FILLED;
        this.experienceFill.fillType=Sprite.FillType.HORIZONTAL;this.experienceFill.fillStart=0;
        this.experience=uiText('CharacterExperience',this.experienceTrack,'',0,0,25,540,new Color(255,247,220));
        this.experience.enableOutline=true;this.experience.outlineColor=new Color(83,44,19);this.experience.outlineWidth=2;
        this.attributesTitle=uiText('CharacterAttributesTitle',this.root,'基础属性',0,0,34,500);
        this.healthIcon=skin.icon('CharacterMaxHpIcon',this.root,'character-heart',-274,0,58);
        this.healthLabel=uiText('CharacterMaxHpLabel',this.root,'最大生命值',-116,0,30,240);
        this.healthLabel.horizontalAlign=Label.HorizontalAlign.LEFT;
        this.healthValue=uiText('CharacterValue-maxHp',this.root,'',217,0,35,156);
        this.healthValue.horizontalAlign=Label.HorizontalAlign.RIGHT;
        const definitions=[['attack','攻击','attack'],['defense','防御','defense'],
            ['critical','暴击率','critical'],['criticalDamage','暴击伤害','critical-damage'],
            ['attackSpeed','攻击速度','attack-speed'],['moveSpeed','移动速度','move-speed']];
        for(const [key,text,iconKey] of definitions){
            const icon=skin.icon('CharacterIcon-'+key,this.root,'character-'+iconKey,0,0,48);
            const label=uiText('CharacterLabel-'+key,this.root,text,0,0,26,142);label.horizontalAlign=Label.HorizontalAlign.LEFT;
            const value=uiText('CharacterValue-'+key,this.root,'',0,0,key==='attackSpeed'?23:30,key==='attackSpeed'?119:106);
            value.horizontalAlign=Label.HorizontalAlign.RIGHT;
            this.rows.push({key,icon,label,value});
        }
        for(let i=0;i<4;i++)this.separators.push(skin.image('CharacterDivider-'+i,this.root,'character-divider',0,0,616,3));
        this.refresh();
    }

    layout(height:number){
        // Keep the same viewport width/density as equipment; only vertical spacing adapts.
        const split=Math.round(height*.455),backHeight=split-18;
        this.root.getComponent(UITransform).setContentSize(656,height);
        this.backdrop.setPosition(0,-18-backHeight/2);this.backdrop.getComponent(UITransform).setContentSize(656,backHeight);
        const frame=this.skin.frames.courtyard,scale=Math.max(656/frame.rect.width,backHeight/frame.rect.height);
        this.courtyard.getComponent(UITransform).setContentSize(frame.rect.width*scale,frame.rect.height*scale);
        this.courtyard.setPosition(0,(backHeight-frame.rect.height*scale)/2);
        this.identity.node.setPosition(0,-Math.max(124,split*.20));
        const avatarScale=Math.min(1.48,(split-210)/230);
        this.preview.root.setScale(avatarScale,avatarScale,1);this.preview.root.setPosition(-14,-split+102);
        this.experienceTrack.setPosition(0,-split+35);
        const remainder=height-split;
        this.attributesTitle.node.setPosition(0,-split-44);
        const healthY=-split-117;
        this.healthIcon.setPosition(-274,healthY);this.healthLabel.node.setPosition(-116,healthY);this.healthValue.node.setPosition(284-78,healthY);
        const start=-split-220,step=86;
        this.rows.forEach((row,i)=>{
            const offset=i%2===0?0:324,y=start-Math.floor(i/2)*step;
            row.icon.setPosition(-282+offset,y);row.label.node.setPosition(-238+71+offset,y);
            row.value.node.setPosition(-58+offset,y);
        });
        this.separators.forEach((line,i)=>line.setPosition(0,i===0?(healthY+start)/2:start-(i-.5)*step));
    }

    refresh(){
        this.preview.refresh();
        this.values=characterStats(this.game.battle,this.game.topHud.values.experienceProgress);
        this.identity.string=this.values.identity;this.experience.string=this.values.experience;
        this.experienceFill.fillRange=this.values.progress;this.healthValue.string=this.values.maxHp;
        for(const row of this.rows)row.value.string=String(this.values[row.key]);
    }

    snapshot(){return {...this.values};}
}
