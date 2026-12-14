import { createPaperInput, PAPER_INPUT_HEIGHT } from './PaperInput';
import { Color, EditBox, Graphics, Label, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { MODAL_MIN_ACTION_HIT, MODAL_PAPER, modalAssemblyLayout } from './PopupPresentation';
import { actionDensity, fitActionFace, hitArea, popupAction, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { POPUP_THEME } from './PopupTheme';
import { ANNOUNCEMENT_FALLBACK, ANNOUNCEMENT_PANEL_WIDTH, AnnouncementBody, AnnouncementData, drawAnnouncementEntry } from './AnnouncementBody';
import type { OnlineSaveSession } from './OnlineSaveSession';

// Gunner's compact settings card and wider redeem layout, with room for the gold trim.
const WIDTH=641, HEIGHT=450, BUTTON=150, MUTE_SCALE=.76;
const REDEEM_WIDTH=933, FIELD_HEIGHT=PAPER_INPUT_HEIGHT, ACTION_HEIGHT=108, CONTROL_GAP=38;
const PAPER_PADDING=48,ACTION_BOTTOM_PADDING=24;
const SETTINGS_ROW_HEIGHT=216,SETTINGS_HOME_PADDING=34;
function art(name:string,parent:Node,frame:SpriteFrame|null,x:number,y:number,w:number,h:number){
    const node=uiNode(name,parent,x,y,w,h),sprite=node.addComponent(Sprite);
    sprite.spriteFrame=frame;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
    node.getComponent(UITransform).setContentSize(w,h);
    return node;
}
function paperRow(parent:Node,w:number,h:number){
    const g=parent.addComponent(Graphics);
    g.strokeColor=new Color(203,160,112,135);g.lineWidth=2;
    g.moveTo(-w/2,-h/2);g.lineTo(w/2,-h/2);g.stroke();
}
function leftText(name:string,parent:Node,text:string,x:number,y:number,size:number,w:number){
    const label=uiText(name,parent,text,x,y,size,w,undefined,true);
    label.node.getComponent(UITransform).setAnchorPoint(0,.5);label.horizontalAlign=Label.HorizontalAlign.LEFT;
    return label;
}
const paperTop=REDEEM_WIDTH*MODAL_PAPER.top, paperBottom=REDEEM_WIDTH*MODAL_PAPER.bottom;
const REDEEM_HEIGHT=paperTop+paperBottom+PAPER_PADDING+ACTION_BOTTOM_PADDING+FIELD_HEIGHT+CONTROL_GAP+ACTION_HEIGHT;
const fieldY=REDEEM_HEIGHT/2-paperTop-PAPER_PADDING-FIELD_HEIGHT/2;
const actionY=-REDEEM_HEIGHT/2+paperBottom+ACTION_BOTTOM_PADDING+ACTION_HEIGHT/2;

export class SoundSettingsPopup {
    readonly root:Node;
    private readonly template:ModalTemplate;
    private readonly settingsPage:Node;
    private readonly settingsHeight:number;
    private readonly settingsCenter:number;
    private readonly announcement:AnnouncementBody;
    private giftPage:Node;
    private giftEntryButton:Node;
    private giftSubmit:Node;
    private giftInput:EditBox;
    private unsubscribe:()=>void;
    private readonly listLayout:boolean;
    private readonly face:Sprite;
    private readonly speaker:Graphics;
    private readonly muteLabel:Label;
    private bounds='';
    private readonly escape=(event:KeyboardEvent)=>{
        if(event.key!=='Escape'||!this.root.active)return;
        event.preventDefault();event.stopImmediatePropagation();this.back();
    };

    constructor(parent:Node,private assets:ModalTemplateAssets,private getMuted:()=>boolean,
        toggle:()=>void,private changed:(open:boolean)=>void,redeem:((code:string)=>boolean|Promise<boolean>)|null,
        cloud?:OnlineSaveSession,giftArt?:SpriteFrame,announcement=ANNOUNCEMENT_FALLBACK as AnnouncementData,qqArt?:SpriteFrame){
        this.root=shade('SoundSettingsPopup',parent,720,1280);
        tap(this.root,()=>this.back());
        const card=uiNode('SoundSettingsCard',this.root,0,0,WIDTH,HEIGHT);
        this.template=new ModalTemplate(card,assets,'设置',()=>this.back());
        this.template.resize(WIDTH,HEIGHT);
        const surface=this.settingsPage=uiNode('SettingsControls',this.template.root);
        const ink=new Color().fromHEX(POPUP_THEME.ink);
        const listLayout=this.listLayout=!!giftArt;
        const rows=2+Number(!!redeem);
        const rowY=(index:number)=>-56+((rows-1)/2-index)*SETTINGS_ROW_HEIGHT;
        const buttonX=listLayout?-292:redeem?-90:0, buttonY=listLayout?rowY(0):redeem?30:-34;
        const top=listLayout?rowY(0)+BUTTON/2:buttonY+(redeem?BUTTON/2:104+42/2)*MUTE_SCALE;
        const announcementY=listLayout?rowY(rows-1):redeem?-248:-189;
        const bottom=announcementY-(listLayout?BUTTON/2:57);
        this.settingsHeight=top-bottom;
        this.settingsCenter=(top+bottom)/2;
        const controls=uiNode('MuteContent',surface,0,buttonY);
        controls.setScale(listLayout?1:MUTE_SCALE,listLayout?1:MUTE_SCALE,1);
        this.muteLabel=listLayout
            ? leftText('MuteLabel',controls,'',-146,0,53,430)
            : uiText('MuteLabel',controls,'',redeem?92:0,redeem?0:104,42,230,ink,true);
        const face=uiNode('MuteButtonFace',controls,buttonX,0,BUTTON,BUTTON);
        this.face=face.addComponent(Sprite);
        this.face.spriteFrame=assets.soundSwitch;
        this.face.sizeMode=Sprite.SizeMode.CUSTOM;this.face.type=Sprite.Type.SLICED;
        face.getComponent(UITransform).setContentSize(BUTTON,BUTTON);
        this.speaker=uiNode('SpeakerSymbol',face,0,4,84,80).addComponent(Graphics);
        const button=hitArea('MuteToggle',surface,listLayout?0:buttonX,buttonY,listLayout?802:BUTTON+10,listLayout?206:BUTTON+10);
        if(listLayout&&rows>1)paperRow(button,802,206);
        tap(button,()=>{toggle();this.refresh();});
        if(redeem){
            const entry=hitArea('GiftCodeEntry',surface,0,listLayout?rowY(1):-124,listLayout?802:250,listLayout?202:120);
            if(listLayout){
                paperRow(entry,802,202);
                art('GiftIcon',entry,giftArt,-292,0,150,150);
                leftText('GiftTitle',entry,'礼包码',-146,0,53,440);
                tap(entry,()=>this.showGiftPage(true));
            }else {
                popupAction(entry,assets.actions,'礼包码',()=>this.showGiftPage(true));
                this.giftEntryButton=entry;
            }
            this.giftPage=uiNode('GiftCodeControls',this.template.root);
            this.giftPage.active=false;
            this.giftInput=createPaperInput(this.giftPage,'GiftCode',fieldY,'请输入礼包码',16);
            const submit=this.giftSubmit=hitArea('GiftCodeSubmit',this.giftPage,0,actionY,276,144);
            popupAction(submit,assets.actions,'兑换',()=>{
                this.giftInput.blur();
                void Promise.resolve(redeem(this.giftInput.string)).then(ok=>{
                    if(ok)this.giftInput.string='';
                });
            });
        }
        if(cloud){
            const visibility=this.root.addComponent(UIOpacity);
            this.unsubscribe=cloud.subscribe(()=>{
                visibility.opacity=cloud.showingDialog?0:255;
            });
        }
        const notice=hitArea('GameAnnouncementEntry',surface,0,announcementY,listLayout?802:485,listLayout?204:120);
        drawAnnouncementEntry(notice,listLayout?-292:-173,0);
        leftText('GameAnnouncementEntryTitle',notice,'游戏公告',listLayout?-146:-81,0,listLayout?53:43,listLayout?450:310);
        tap(notice,()=>this.showAnnouncement(true));
        this.announcement=new AnnouncementBody(this.template.content,announcement,qqArt);
        this.announcement.root.active=false;
        this.root.active=false;
        document.addEventListener('keydown',this.escape,true);
    }

    private showGiftPage(show:boolean){
        if(!this.giftPage)return;
        if(!show)this.giftInput.blur();
        this.giftInput.string='';
        this.settingsPage.active=!show;
        this.giftPage.active=show;
        this.template.heading.string=show?'礼包码':'设置';
        this.bounds='';
        this.layout();
    }

    private showAnnouncement(show:boolean){
        this.settingsPage.active=!show;
        this.announcement.root.active=show;
        this.template.heading.string=show?'游戏公告':'设置';
        this.bounds='';
        this.layout();
    }

    private back(){
        if(this.announcement.root.active)this.showAnnouncement(false);
        else if(this.giftPage?.active)this.showGiftPage(false);
        else this.close();
    }

    private refresh(){
        const muted=this.getMuted(),g=this.speaker;
        this.face.spriteFrame=muted?this.assets.soundSwitch:this.assets.soundSwitchOn;
        this.muteLabel.string=muted?'声音关闭':'声音开启';
        const outline=new Color().fromHEX(muted?POPUP_THEME.outlines.primary:POPUP_THEME.outlines.secondary);
        const ivory=new Color().fromHEX(POPUP_THEME.caption);
        g.clear();g.lineJoin=Graphics.LineJoin.ROUND;g.lineCap=Graphics.LineCap.ROUND;
        g.fillColor=ivory;g.strokeColor=outline;g.lineWidth=5;
        g.moveTo(-33,-12);g.lineTo(-20,-12);g.lineTo(-2,-28);g.lineTo(-2,28);
        g.lineTo(-20,12);g.lineTo(-33,12);g.close();g.fill();g.stroke();
        // A second contour keeps the speaker legible on both colored button faces.
        for(const [width,color] of [[11,outline],[5,ivory]] as const){
            g.strokeColor=color;g.lineWidth=width;
            if(muted){
                g.moveTo(11,-10);g.lineTo(30,10);g.moveTo(11,10);g.lineTo(30,-10);
            }else{
                g.moveTo(10,12);g.quadraticCurveTo(22,0,10,-12);
                g.moveTo(21,22);g.quadraticCurveTo(42,0,21,-22);
            }
            g.stroke();
        }
    }

    open(){
        if(this.root.active)return;
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.refresh();this.layout();this.changed(true);
    }

    layout(){
        if(!this.root.active)return;
        const {width,height}=this.root.parent.getComponent(UITransform);
        const canvas=document.getElementById('GameCanvas')?.getBoundingClientRect();
        if(!canvas?.width||!canvas.height)return;
        const key=[width,height,canvas.width,canvas.height].join('/');
        if(this.bounds===key)return;
        this.bounds=key;resizeShade(this.root,width,height);
        const pixels=Math.min(canvas.width/width,canvas.height/height);
        if(this.announcement.root.active){
            const w=ANNOUNCEMENT_PANEL_WIDTH,cardWidth=Math.min(464,canvas.width*.86);
            const size=(h:number)=>{
                const fit=modalAssemblyLayout(w,h,width,height,pixels).scale;
                this.template.panel.getComponent(UITransform).setContentSize(w,h);
                this.template.resize(w,h);
                this.template.layout(width,height,Math.min(1,cardWidth/(w*fit*pixels)));
            };
            size(Math.min(1250,this.announcement.naturalHeight+paperTop+paperBottom+55));
            const padding=this.template.padding;
            size(Math.min(1250,this.announcement.naturalHeight+padding.top+padding.bottom+2));
            this.announcement.layout(this.template.content.getComponent(UITransform).height,true);
            return;
        }
        const gift=this.giftPage?.active;
        const wide=gift||this.listLayout;
        const w=wide?REDEEM_WIDTH:WIDTH;
        const cardWidth=wide?Math.min(464,canvas.width*.93):Math.min(320,canvas.width*.75);
        const h=gift?REDEEM_HEIGHT:this.settingsHeight+w*(MODAL_PAPER.top+MODAL_PAPER.bottom)+2*SETTINGS_HOME_PADDING;
        if(!gift)this.settingsPage.setPosition(0,w*(MODAL_PAPER.bottom-MODAL_PAPER.top)/2-this.settingsCenter);
        const fit=modalAssemblyLayout(w,h,width,height,pixels).scale;
        this.template.panel.getComponent(UITransform).setContentSize(w,h);
        this.template.resize(w,h);
        this.template.layout(width,height,Math.min(1,cardWidth/(w*fit*pixels)));
        for(const node of gift?[this.giftSubmit]:this.giftEntryButton?[this.giftEntryButton]:[]){
            const {width,height}=fitActionFace(node,this.giftEntryButton===node?'compact':'regular');
            const hit=node.getComponent(UITransform),minimum=MODAL_MIN_ACTION_HIT/actionDensity(node);
            hit.setContentSize(Math.max(hit.width,width,minimum),Math.max(hit.height,height,minimum));
        }
    }

    close(){
        if(!this.root.active)return;
        this.root.active=false;
        if(this.giftPage?.active)this.showGiftPage(false);
        if(this.announcement.root.active)this.showAnnouncement(false);
        this.changed(false);
    }

    destroy(){
        this.unsubscribe?.();document.removeEventListener('keydown',this.escape,true);
        this.close();this.root.destroy();
    }
}
