import { Color, EditBox, Graphics, Label, Node, Sprite, SpriteFrame, UIOpacity, UITransform } from 'cc';
import { ModalTemplate, ModalTemplateAssets } from './ModalTemplate';
import { MODAL_PAPER, modalAssemblyLayout } from './PopupPresentation';
import { hitArea, popupAction, resizeShade, shade, tap, uiNode, uiText } from './PopupSkin';
import { POPUP_THEME } from './PopupTheme';
import { CloudSaveSession } from './CloudSaveSession';

// Gunner's compact settings card and wider redeem layout, with room for the gold trim.
const WIDTH=641, HEIGHT=450, BUTTON=150, MUTE_SCALE=.76;
const REDEEM_WIDTH=933, FIELD_HEIGHT=98, ACTION_HEIGHT=108, CONTROL_GAP=38;
const PAPER_PADDING=48;
const SETTINGS_ROW_HEIGHT=216;
export interface SaveArt {
    gift:SpriteFrame;
    cloud?:{confirmed:SpriteFrame; upload:SpriteFrame; primary:SpriteFrame; secondary:SpriteFrame; ribbon:SpriteFrame;};
}
function art(name:string,parent:Node,frame:SpriteFrame|null,x:number,y:number,w:number,h:number){
    const node=uiNode(name,parent,x,y,w,h),sprite=node.addComponent(Sprite);
    sprite.spriteFrame=frame;sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.trim=false;
    node.getComponent(UITransform).setContentSize(w,h);
    return node;
}
function paperRow(parent:Node,w:number,h:number,highlight=false){
    const g=parent.addComponent(Graphics);
    if(highlight){
        g.fillColor=new Color(255,219,137);g.strokeColor=new Color(217,164,88);g.lineWidth=2;
        g.roundRect(-w/2,-h/2,w,h,18);g.fill();g.stroke();
    }else{
        g.strokeColor=new Color(203,160,112,135);g.lineWidth=2;
        g.moveTo(-w/2,-h/2);g.lineTo(w/2,-h/2);g.stroke();
    }
}
function leftText(name:string,parent:Node,text:string,x:number,y:number,size:number,w:number){
    const label=uiText(name,parent,text,x,y,size,w);
    label.node.getComponent(UITransform).setAnchorPoint(0,.5);label.horizontalAlign=Label.HorizontalAlign.LEFT;
    return label;
}
const paperTop=REDEEM_WIDTH*MODAL_PAPER.top, paperBottom=REDEEM_WIDTH*MODAL_PAPER.bottom;
const REDEEM_HEIGHT=paperTop+paperBottom+2*PAPER_PADDING+FIELD_HEIGHT+CONTROL_GAP+ACTION_HEIGHT;
const fieldY=REDEEM_HEIGHT/2-paperTop-PAPER_PADDING-FIELD_HEIGHT/2;
const actionY=-REDEEM_HEIGHT/2+paperBottom+PAPER_PADDING+ACTION_HEIGHT/2;

export class SoundSettingsPopup {
    readonly root:Node;
    private readonly template:ModalTemplate;
    private readonly settingsPage:Node;
    private readonly settingsHeight:number;
    private giftPage:Node;
    private giftInput:EditBox;
    private cloudPage:Node;
    private cloudAccount:Label;
    private cloudState:Label;
    private cloudTime:Label;
    private cloudBackup:ReturnType<typeof popupAction>;
    private cloudRestore:Node;
    private cloudReturn:Node;
    private undoRestore:Node;
    private recoverOld:Node;
    private confirmedArt:Node;
    private neutralArt:Node;
    private stateRibbon:Node;
    private backupBusy=false;
    private cloudTick=-1;
    private cloudError='';
    private unsubscribe:()=>void;
    private readonly face:Sprite;
    private readonly speaker:Graphics;
    private readonly state:Label;
    private bounds='';
    private readonly escape=(event:KeyboardEvent)=>{
        if(event.key!=='Escape'||!this.root.active)return;
        event.preventDefault();event.stopImmediatePropagation();this.back();
    };

    constructor(parent:Node,private assets:ModalTemplateAssets,private getMuted:()=>boolean,
        toggle:()=>void,private changed:(open:boolean)=>void,redeem:((code:string)=>boolean)|null,
        private cloud?:CloudSaveSession,saveArt?:SaveArt){
        this.root=shade('SoundSettingsPopup',parent,720,1280);
        tap(this.root,()=>this.back());
        const card=uiNode('SoundSettingsCard',this.root,0,0,WIDTH,HEIGHT);
        this.template=new ModalTemplate(card,assets,'设置',()=>this.back());
        this.template.resize(WIDTH,HEIGHT);
        const surface=this.settingsPage=uiNode('SettingsControls',this.template.root);
        const ink=new Color().fromHEX(POPUP_THEME.ink);
        const cloudArt=saveArt?.cloud;
        const rows=1+Number(!!redeem)+Number(!!cloudArt);
        this.settingsHeight=cloud?352+rows*SETTINGS_ROW_HEIGHT:HEIGHT;
        const rowY=(index:number)=>-56+((rows-1)/2-index)*SETTINGS_ROW_HEIGHT;
        const buttonX=cloud?-292:redeem?-90:0, buttonY=cloud?rowY(0):redeem?30:-34;
        const controls=uiNode('MuteContent',surface,0,buttonY);
        controls.setScale(cloud?1:MUTE_SCALE,cloud?1:MUTE_SCALE,1);
        if(cloud)leftText('MuteLabel',controls,'静音',-146,21,53,430);
        else uiText('MuteLabel',controls,'静音',redeem?92:0,redeem?27:104,42,230,ink);
        const face=uiNode('MuteButtonFace',controls,buttonX,0,BUTTON,BUTTON);
        this.face=face.addComponent(Sprite);
        this.face.spriteFrame=assets.actions.primary;
        this.face.sizeMode=Sprite.SizeMode.CUSTOM;this.face.type=Sprite.Type.SLICED;
        face.getComponent(UITransform).setContentSize(BUTTON,BUTTON);
        this.speaker=uiNode('SpeakerSymbol',face,0,4,84,80).addComponent(Graphics);
        this.state=cloud?leftText('MuteState',controls,'',-146,-39,39,460):uiText('MuteState',controls,'',redeem?92:0,redeem?-30:-119,36,230,ink);
        const button=hitArea('MuteToggle',surface,cloud?0:buttonX,buttonY,cloud?802:BUTTON+10,cloud?206:BUTTON+10);
        if(cloud&&rows>1)paperRow(button,802,206);
        tap(button,()=>{toggle();this.refresh();});
        if(redeem){
            const entry=hitArea('GiftCodeEntry',surface,0,cloud?rowY(1):-124,cloud?802:250,cloud?202:120);
            if(cloud){
                if(cloudArt)paperRow(entry,802,202);
                art('GiftIcon',entry,saveArt.gift,-292,0,150,150);
                leftText('GiftTitle',entry,'礼包码',-146,0,53,440);
                uiText('GiftChevron',entry,'›',334,0,66,70,ink);tap(entry,()=>this.showGiftPage(true));
            }else popupAction(entry,assets.actions,'礼包码',()=>this.showGiftPage(true),{size:40,faceWidth:230,faceHeight:102});
            this.giftPage=uiNode('GiftCodeControls',this.template.root);
            this.giftPage.active=false;
            this.giftInput=this.createGiftInput(this.giftPage);
            const submit=hitArea('GiftCodeSubmit',this.giftPage,0,actionY,276,144);
            popupAction(submit,assets.actions,'兑换',()=>{
                this.giftInput.blur();
                if(redeem(this.giftInput.string))this.giftInput.string='';
            },{size:43,faceWidth:250,faceHeight:ACTION_HEIGHT});
        }
        if(cloudArt){
            const entry=hitArea('CloudSaveEntry',surface,0,rowY(1+Number(!!redeem)),802,210);
            paperRow(entry,802,210,true);art('SaveIcon',entry,cloudArt.upload,-292,0,150,150);
            leftText('SaveEntryTitle',entry,'存档管理',-146,0,53,450);
            uiText('SaveChevron',entry,'›',334,0,66,70,ink);tap(entry,()=>this.showCloud(true));
            this.cloudPage=uiNode('CloudSaveControls',this.template.root);this.cloudPage.active=false;
            this.confirmedArt=art('BackupReceipt',this.cloudPage,cloudArt.confirmed,0,308,630,315);
            this.neutralArt=art('LocalProgress',this.cloudPage,cloudArt.upload,0,308,150,150);
            this.stateRibbon=art('ReceiptStatusRibbon',this.cloudPage,cloudArt.ribbon,0,91,670,105);
            this.stateRibbon.getComponent(Sprite).type=Sprite.Type.SLICED;
            this.cloudState=uiText('CloudState',this.cloudPage,'',0,91,58,811,ink);
            this.cloudTime=uiText('CloudTime',this.cloudPage,'',0,-15,45,790,ink);
            const rule=uiNode('ReceiptRule',this.cloudPage,0,-79);paperRow(rule,738,0);
            this.cloudAccount=uiText('CloudAccount',this.cloudPage,'',0,-140,44,800,ink);
            this.cloudBackup=popupAction(hitArea('CloudBackup',this.cloudPage,0,0,640,146),{...assets.actions,primary:cloudArt.primary},'立即备份',()=>this.runCloud('backup'),{size:52,faceWidth:620,faceHeight:126});
            const quiet=(name:string,caption:string,action:()=>void)=>{
                const row=hitArea(name,this.cloudPage,0,0,640,146);
                art('QuietActionFace',row,cloudArt.secondary,0,0,620,115).getComponent(Sprite).type=Sprite.Type.SLICED;
                uiText('Text',row,caption,0,0,46,580,ink);tap(row,action);return row;
            };
            this.cloudRestore=quiet('CloudRestore','从云端恢复',()=>this.runCloud('restore'));
            this.recoverOld=quiet('RecoverOldRole','找回旧档',()=>this.runCloud('old'));
            this.undoRestore=quiet('UndoCloudRestore','撤销云恢复',()=>this.runCloud('undo'));
            this.cloudReturn=quiet('SaveBack','返回设置',()=>this.showCloud(false));
            const visibility=this.root.addComponent(UIOpacity);
            this.unsubscribe=cloud.subscribe(()=>{
                visibility.opacity=cloud.showingDialog?0:255;
                this.cloudTick=-1;
            });
        }
        this.root.active=false;
        document.addEventListener('keydown',this.escape,true);
    }

    private createGiftInput(parent:Node){
        const field=uiNode('GiftCodeFrame',parent,0,fieldY,668,FIELD_HEIGHT);
        const frame=field.addComponent(Graphics);
        // An inset paper well, with the warm rim and ivory highlight of the card.
        for(const [y,width,height,color] of [
            [-2,668,98,'#fff0ce'],[1,668,96,'#996b3d'],[1,660,88,'#d3b487'],[-2,652,79,'#fff2d9'],
        ] as const){
            frame.fillColor=new Color().fromHEX(color);
            frame.roundRect(-width/2,y-height/2,width,height,15);frame.fill();
        }
        const host=uiNode('GiftCodeInput',parent,0,fieldY,654,128);
        const input=host.addComponent(EditBox);
        input.inputMode=EditBox.InputMode.SINGLE_LINE;
        input.inputFlag=EditBox.InputFlag.DEFAULT;
        input.returnType=EditBox.KeyboardReturnType.DONE;
        input.maxLength=16;
        input.placeholder='请输入礼包码';
        for(const label of [input.textLabel,input.placeholderLabel]){
            label.node.getComponent(UITransform).setAnchorPoint(0,1);
            label.fontFamily='Microsoft YaHei';label.fontSize=43;label.lineHeight=56;
            label.overflow=Label.Overflow.CLAMP;
            label.horizontalAlign=Label.HorizontalAlign.CENTER;label.verticalAlign=Label.VerticalAlign.CENTER;
            label.color=new Color().fromHEX(label===input.textLabel?POPUP_THEME.ink:'#886747');
        }
        return input;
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

    private back(){
        if(this.cloudPage?.active)this.showCloud(false);
        else if(this.giftPage?.active)this.showGiftPage(false);
        else this.close();
    }

    private showCloud(show:boolean){
        if(show){this.cloudRestore.active=this.cloud.supportsCloud;this.recoverOld.active=this.cloud.hasOldRole();this.cloudBackup.node.active=this.cloud.supportsCloud&&!this.cloud.localOnlyCopy;this.undoRestore.active=this.cloud.hasRestoreHistory();}
        this.settingsPage.active=!show;this.cloudPage.active=show;
        this.template.heading.string=show?'存档管理':'设置';this.cloudError='';this.cloudTick=-1;this.bounds='';this.layout();
    }
    private async runCloud(action:'backup'|'restore'|'undo'|'old'){
        if(this.backupBusy)return;
        this.backupBusy=true;this.cloudError='';this.cloudTick=-1;
        try{
            if(action==='backup')await this.cloud.manual();
            else if(action==='old')await this.cloud.recoverOldRole();
            else if(action==='undo')await this.cloud.undoCloudRestore();
            else await this.cloud.restoreCloud();
        }catch(e){this.cloudError=e instanceof Error?e.message:'请稍后重试';}
        finally{this.backupBusy=false;this.cloudTick=-1;}
    }
    private refreshCloud(){
        const tick=Math.floor(Date.now()/1000);
        if(this.cloudTick===tick)return;this.cloudTick=tick;
        const s=this.cloud,confirmed=s.status==='已备份';
        const message=this.cloudError||(confirmed?'云端已备份':s.status);
        this.cloudState.string=message;this.confirmedArt.active=confirmed&&!this.cloudError;
        this.neutralArt.active=!this.confirmedArt.active;
        this.stateRibbon.active=confirmed&&!this.cloudError;
        this.cloudAccount.string=s.accountLabel;
        this.cloudTime.string=s.lastBackup==='尚无云备份'?s.lastBackup:'最近备份　'+s.lastBackup;
        const waiting=!confirmed&&!s.hasConflict&&s.waitSeconds>0;
        this.cloudBackup.label.string=s.working?'正在处理…':waiting?'约 '+s.waitSeconds+' 秒后备份':'立即备份';
        this.cloudBackup.setState(s.working||waiting?'disabled':'enabled');
    }

    private refresh(){
        const muted=this.getMuted(),g=this.speaker;
        this.face.spriteFrame=muted?this.assets.actions.primary:this.assets.actions.secondary;
        this.state.string=muted?'已开启':'已关闭';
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

    get hasCloudEntry(){return !!this.cloudPage;}

    open(){
        if(this.root.active)return;
        this.root.active=true;this.root.setSiblingIndex(this.root.parent.children.length-1);
        this.refresh();this.layout();this.changed(true);
    }

    layout(){
        if(!this.root.active)return;
        if(this.cloudPage?.active)this.refreshCloud();
        const {width,height}=this.root.parent.getComponent(UITransform);
        const canvas=document.getElementById('GameCanvas')?.getBoundingClientRect();
        if(!canvas?.width||!canvas.height)return;
        const key=[width,height,canvas.width,canvas.height].join('/');
        if(this.bounds===key)return;
        this.bounds=key;resizeShade(this.root,width,height);
        const pixels=Math.min(canvas.width/width,canvas.height/height);
        const gift=this.giftPage?.active,cloud=this.cloudPage?.active,wide=gift||cloud;
        const modern=!!this.cloud&&!gift;
        const w=wide||modern?REDEEM_WIDTH:WIDTH;
        const short=canvas.height<650;
        const spacing=short?154:139,trim=short?100:0;
        const actions=cloud?[this.cloudBackup.node,this.cloudRestore,this.recoverOld,this.undoRestore,this.cloudReturn].filter(n=>n.active):[];
        const h=cloud?1220+spacing*(actions.length-2)-trim:gift?REDEEM_HEIGHT:this.settingsHeight;
        if(cloud){
            this.cloudPage.setPosition(0,(spacing*(actions.length-2)+trim)/2);
            this.confirmedArt.setScale(short?.75:1,short?.75:1,1);
            this.confirmedArt.setPosition(0,308-trim/2);this.neutralArt.setPosition(0,308-trim/2);
            actions.forEach((n,index)=>n.setPosition(0,-273-index*spacing));
        }
        const fit=modalAssemblyLayout(w,h,width,height,pixels).scale;
        const cardWidth=wide||modern?Math.min(464,canvas.width*.93):Math.min(320,canvas.width*.75);
        this.template.panel.getComponent(UITransform).setContentSize(w,h);
        this.template.resize(w,h);
        this.template.layout(width,height,Math.min(1,cardWidth/(w*fit*pixels)));
        const heading=this.template.heading;
        heading.fontSize=wide||modern?55:46;heading.lineHeight=heading.fontSize*1.25;
    }

    close(){
        if(!this.root.active)return;
        this.root.active=false;
        if(this.giftPage?.active)this.showGiftPage(false);
        if(this.cloudPage?.active)this.showCloud(false);
        this.changed(false);
    }

    destroy(){
        this.unsubscribe?.();document.removeEventListener('keydown',this.escape,true);
        this.close();this.root.destroy();
    }
}
