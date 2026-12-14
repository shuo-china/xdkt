import type { DemoGame } from '../DemoGame';
import { UI_FONT } from '../UiTypography';
import { PkNameColor, resolvePkBannerState } from '../core/PkRules';
import type { FieldDeathDropSummary } from '../core/FieldPresenceTypes';
import { OnlineSaveSession } from '../OnlineSaveSession';
import { isNavigationPage } from '../BottomNavigation';
import { PopupPresentation } from '../PopupPresentation';
import type { ChatChannel } from '../ChatHud';
import type { ChatChannelId } from '../ChatStore';
import { PopupPage } from '../core/ProjectUIState';
import { DeathRecoveryShowOptions } from '../DeathRecoveryPopup';
import { PkStatusPopup } from '../PkStatusPopup';
import { SoundSettingsPopup } from '../SoundSettingsPopup';
import { readAnnouncement } from '../AnnouncementBody';
import { Director, director, Node, Canvas, Camera, UITransform, Layers, Color, view, SpriteFrame, Sprite, Label, Graphics, JsonAsset, AudioSource } from 'cc';
import { Unit } from '../core/Battle';
import { mapUrl } from '../MapCatalog';
import { MONSTER_TEMPLATES } from '../core/MonsterTemplates';
import { replacePageUrl } from './GameTypes';

export function refreshTopHud(this: DemoGame) {
    if (!this.topHud) return;
    const progression = this.battle.progression;
    this.topHud.setValues({ ...this.economy?.wallet, experienceProgress: progression.progress });
    this.topHud.setRanks(progression.level, this.economy?.vip ?? 0);
    this.topHud.setPkPoints(this.localPkPoints, this.localPkNameColor);
    this.townRemotePlayers?.syncLocalState();
    this.fieldMultiplayer?.syncLocalState();
}

export function refreshPkStatus(this: DemoGame) {
    this.topHud?.setPkPoints(this.localPkPoints, this.localPkNameColor);
    this.pkStatusPopup?.refresh(this.localPkPoints, this.localPkNameColor);
}

export function setTownModal(this: DemoGame, open:boolean,hideHud=true){
    this.pauseController.setModal('town-modal',open);
    if(open){
        (window as any).__project?.closeDebug();
        if(hideHud)for(const node of [this.bottomNavigation?.root,this.topHud?.root])if(node){this.townHiddenHud.set(node,node.active);node.active=false;}
    }else{
        for(const [node,active]of this.townHiddenHud)if(node.isValid)node.active=active;
        this.townHiddenHud.clear();
        (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus?.();
    }
    (window as any).__project?.setPopupVisible(open||!!this.popups?.state.page);
}

export function openPkStatusPopup(this: DemoGame){
    if(!resolvePkBannerState(this.localPkPoints,this.localPkNameColor)||this.paused||this.switchingMap||this.battle.result==='defeat'||this.townModalOpen)return;
    if(this.pauseController.inputBlocked&&!this.popups?.state.page)return;
    if(this.popups?.state.page)this.popups.close();
    if(!this.pkStatusPopup){
        if(!this.settingsAssets)return;
        this.pkStatusPopup=new PkStatusPopup(this.hud,this.settingsAssets,this.sprites,open=>{
            this.pauseController.setModal('pk-status',open);
            (window as any).__project?.setPopupVisible(open);
        });
    }
    this.pkStatusPopup.open(this.localPkPoints,this.localPkNameColor);
}

export async function openSoundSettings(this: DemoGame){
    if(!this.economyReady||this.settingsOpen||this.paused||this.switchingMap||this.battle.result==='defeat'||this.townModalOpen)return;
    if(this.pauseController.inputBlocked&&!this.popups?.state.page)return;
    if(this.popups?.state.page)this.popups.close();
    const hasCloud=!!this.cloudSession;
    if(this.soundSettings){
        this.soundSettings.open();return;
    }
    this.settingsLoading=true;
    this.pauseController.setModal('settings',true);
    try{
        const loadArt=(name:string)=>this.load('art/save-receipt-20261129/'+name+'/spriteFrame',SpriteFrame);
        const loadAnnouncement=async ()=>{
            if(this.cloudSession instanceof OnlineSaveSession){
                const live=await this.cloudSession.fetchAnnouncement();
                if(live)return live;
            }
            return this.load('data/game-announcement',JsonAsset).then(asset=>readAnnouncement(asset.json),()=>readAnnouncement(null));
        };
        const [gift,announcement,qqArt]=await Promise.all([
            hasCloud?loadArt('gift'):null,
            loadAnnouncement(),
            this.load('art/announcement-qq/spriteFrame',SpriteFrame).catch(()=>undefined),
        ]);
        if(this.cleanedUp||!this.isValid||this.deathRecovery?.root.active||this.switchingMap)return;
        this.soundSettings=new SoundSettingsPopup(this.hud,this.settingsAssets,()=>this.muted,()=>this.toggleMuted(),open=>{
            this.pauseController.setModal('settings',open);
            (window as any).__project?.setPopupVisible(open);
        },this.economy?code=>this.redeemGiftCode(code):null,this.cloudSession,
            gift||undefined,announcement,qqArt);
        this.soundSettings.open();
    }catch{
        if(!this.cleanedUp)this.messages.show(this,'设置加载失败，请重试',{icon:'warning'});
    }finally{
        this.settingsLoading=false;
        if(!this.cleanedUp&&!this.soundSettings?.root.active)this.pauseController.setModal('settings',false);
    }
}

export async function redeemGiftCode(this: DemoGame, code:string):Promise<boolean>{
    try{
        let reward:{gold:number;yuanbao:number};
        if(!this.economy)throw Error('角色尚未加载');
        if(this.economy.isServerAuthoritative){
            const out=await this.economy.performOnlineAction<{reward:{gold:number;yuanbao:number}}>('redeem_gift_code',{code});
            reward=out.reward;
        }else{
            reward=this.economy.redeemGiftCode(code);
        }
        this.messages.showReward(this,reward);
        return true;
    }catch(error){
        this.messages.show(this,error instanceof Error?error.message:'兑换失败，请重试',{icon:'warning'});
        return false;
    }
}

export function openNavigationPage(this: DemoGame, page:PopupPage,presentation?:PopupPresentation){
    if(this.settingsOpen||this.randomScroll?.purchaseOpen||this.randomTeleportPending)return;
    if(this.battle?.result==='defeat')return;
    if(isNavigationPage(page))return this.popups?.open(page,presentation??this.bottomDockedPopup,'navigation');
    return this.popups?.open(page,presentation);
}

export function openPopup(this: DemoGame, page:PopupPage,presentation:PopupPresentation={}){
    if(this.settingsOpen||this.randomScroll?.purchaseOpen||this.randomTeleportPending)return;
    if(this.battle?.result==='defeat')return;
    return this.popups?.open(page,presentation);
}

export function alignHud(this: DemoGame){
    const camera=this.canvas.getComponent(Canvas)!.cameraComponent;if(!camera?.camera)return;
    const height=camera.orthoHeight*2,width=height*camera.camera.aspect,t=this.hud.getComponent(UITransform)!;
    if(Math.abs(t.width-width)>.01||Math.abs(t.height-height)>.01)t.setContentSize(width,height);
    // The orb reads the navigation height; both must use the same HUD size this frame.
    this.bottomNavigation?.alignToScreen();
    const inputBlocked=!!this.pauseController?.inputBlocked;
    const hudVisible=!this.switchingMap&&(!inputBlocked||!!this.deathRecovery?.root.active||!!this.randomScroll?.purchaseOpen||this.randomTeleportPending);
    if(this.battle?.hero&&this.bottomNavigation)this.lifeOrb?.sync(this.battle.hero,this.bottomNavigation.height,hudVisible);
    if(this.lifeOrb&&this.bottomNavigation)this.chatHud?.sync(this.lifeOrb.rightX,this.bottomNavigation.height,hudVisible,inputBlocked,this.returnToTown?.iconLeftInset);
    this.deathRecovery?.layout();
    this.soundSettings?.layout();
    this.pkStatusPopup?.layout();
    this.levelRanking?.layout();
    this.overheadChat.pinToScreen(camera);
}

export function makeNode(this: DemoGame, name:string,parent:Node,x=0,y=0,w=0,h=0){

    const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);n.addComponent(UITransform).setContentSize(w,h);return n;

}

export function setupCanvas(this: DemoGame){

    this.canvas=this.makeNode('Canvas',this.node,360,640,720,1280);

    const c=this.canvas.addComponent(Canvas);const camNode=new Node('Camera');this.canvas.addChild(camNode);camNode.setPosition(0,0,1000);

    const camera=camNode.addComponent(Camera);camera.projection=Camera.ProjectionType.ORTHO;camera.orthoHeight=640;

    camera.near=1;camera.far=2000;camera.clearFlags=Camera.ClearFlag.SOLID_COLOR;camera.clearColor=new Color(78,104,43,255);

    camera.visibility=Layers.Enum.UI_2D;c.cameraComponent=camera;c.alignCanvasWithScreen=true;

    this.world=this.makeNode('World',this.canvas);this.ground=this.makeNode('Ground',this.world);this.objects=this.makeNode('DepthSorted',this.world);this.overlay=this.makeNode('WorldEffects',this.world);

    this.hud=this.makeNode('HUD',this.canvas);
    this.node.on(AudioSource.EventType.ENDED,(voice:AudioSource)=>this.busyVoices.delete(voice));
    this.alignHud();director.on(Director.EVENT_BEFORE_DRAW,this.alignHud,this);

}

export function panel(this: DemoGame, name:string,parent:Node,x:number,y:number,w:number,h:number,color:Color,radius=16){

    const n=this.makeNode(name,parent,x,y,w,h);const g=n.addComponent(Graphics);g.fillColor=color;g.roundRect(-w/2,-h/2,w,h,radius);g.fill();return n;

}

export function text(this: DemoGame, name:string,parent:Node,content:string,x:number,y:number,size=22,color=new Color(255,247,219),width=500){

    const n=this.makeNode(name,parent,x,y,width,size*2.8);const l=n.addComponent(Label);l.string=content;l.fontSize=size;l.lineHeight=size*1.35;

    l.fontFamily=UI_FONT;l.color=color;l.horizontalAlign=Label.HorizontalAlign.CENTER;l.verticalAlign=Label.VerticalAlign.CENTER;

    l.isBold=name!=='LoadingText';l.enableOutline=true;l.outlineColor=new Color(29,42,26,230);l.outlineWidth=2;return l;

}

export function sprite(this: DemoGame, name:string,parent:Node,key:string,x:number,y:number,w?:number,h?:number){

    const f=this.sprites[key],n=this.makeNode(name,parent,x,y,w??f.originalSize.width,h??f.originalSize.height);

    const s=n.addComponent(Sprite);s.spriteFrame=f;s.sizeMode=Sprite.SizeMode.CUSTOM;

    n.getComponent(UITransform)!.setContentSize(w??f.originalSize.width,h??f.originalSize.height);return s;

}

export function showLoading(this: DemoGame, content:string){

    this.veil=this.panel('Loading',this.canvas,0,0,720,1280,new Color(30,44,30),0);

    this.message=this.text('LoadingText',this.veil,content,0,0,25,new Color(255,241,213));

}

export function loadingProgress(this: DemoGame, percent:number,message:string){
    if(this.message?.isValid)this.message.string=message;
    window.gameLoading?.progress(percent,message);
}

export function showDeathRecovery(this: DemoGame, killerName?:string,droppedItems?:readonly FieldDeathDropSummary[],options?:DeathRecoveryShowOptions){
    if(!this.deathRecovery||this.deathRecovery.root.active)return;
    const fallbackKiller=!options&&!killerName?this.battle?.lastDefeatKiller:null;
    const resolvedName=killerName||fallbackKiller?.name;
    const resolvedOptions:DeathRecoveryShowOptions|undefined=options||(fallbackKiller?{killerKind:'monster',killerIsBoss:fallbackKiller.isBoss}:undefined);
    this.randomScroll?.close();
    this.soundSettings?.close();
    this.pkStatusPopup?.close();
    this.mapSelection?.close();
    if(this.popups?.state.page)this.popups.close();
    (window as any).__project?.closeDebug();
    if(this.mapDefinition.mode==='field'){
        if(!this.economy?.isServerAuthoritative){
            try{this.economy?.recordDefeat();}
            catch(error){this.battle.economyError=String(error);}
        }
        // Trial has no wallet. A failed save must also leave this tab a free way home on reload.
        if(!this.economy?.pendingDefeat&&!this.economy?.isServerAuthoritative){
            this.defeatFieldUrl=window.location.href;
            replacePageUrl(mapUrl(this.mapCatalog,'mengzhong',this.defeatFieldUrl));
        }
    }
    this.pauseController.set('death-recovery',true);
    // Let the hero finish falling while the rest of the scene waits for the decision.
    this.actors.get(this.battle.hero.id)!.skeleton.paused=false;
    (window as any).__project?.setPopupVisible(true);
    this.deathRecovery.show(resolvedName,droppedItems,resolvedOptions);
}

export function hideDeathRecovery(this: DemoGame){
    if(!this.deathRecovery?.root.active)return;
    this.deathRecovery.hide();
    this.pauseController.set('death-recovery',false);
    (window as any).__project?.setPopupVisible(this.townModalOpen||!!this.popups?.state.page);
    document.getElementById('GameCanvas')?.focus?.();
}

export function resolveBossOwnerName(this: DemoGame, target:Unit):string|null{
    if(!this.isMultiplayerField)return null;
    const uid=target.ownerUserId||0;
    if(uid<=0)return null;
    if(this.cloudSession instanceof OnlineSaveSession&&uid===this.cloudSession.userId&&this.cloudSession.nickname){
        return this.cloudSession.nickname.trim()||target.ownerName?.trim()||null;
    }
    const remote=this.fieldMultiplayer?.getRemoteView(uid);
    if(remote?.nickname?.trim())return remote.nickname.trim();
    return target.ownerName?.trim()||null;
}

export function updateBossHealth(this: DemoGame, visible:boolean){
    const {hero,units,result,lockedTarget}=this.battle;
    const recent=this.lastHitBoss;
    if(recent){
        const disengaged=hero.target!==recent.id&&recent.target!==hero.id
            &&Math.hypot(recent.x-hero.x,recent.y-hero.y)>Math.max(hero.alert,recent.alert);
        if(recent.hp<=0||units[recent.id]!==recent||result!=='playing'||disengaged)
            this.lastHitBoss=null;
    }
    const lockedBoss=lockedTarget&&MONSTER_TEMPLATES[lockedTarget.kind]?.category==='boss';
    const target=lockedBoss?lockedTarget:this.lastHitBoss;
    const ownerColor:PkNameColor|undefined=target&&target.ownerUserId
        ?(this.cloudSession instanceof OnlineSaveSession&&target.ownerUserId===this.cloudSession.userId
            ?this.localPkNameColor
            :this.fieldMultiplayer?.getRemoteView(target.ownerUserId)?.nameColor)
        :undefined;
    this.topHud.setBossHealth(visible&&target?{
        name:MONSTER_TEMPLATES[target.kind].name,hp:target.hp,maxHp:target.maxHp,
        ownerName:this.resolveBossOwnerName(target),
        ownerNameColor:ownerColor
    }:null,this.minimap?.boundsInTopHud);
}

export function createChatHooks(this: DemoGame){
    const store=this.chatStore();
    // Each scene starts a fresh current channel; the room history is replayed after town/field enter.
    store.resetLocal();
    this.chatRejectCleanup=store.subscribeRejections(r=>this.messages?.show(this,r.message));
    this.chatBubbleCleanup=store.subscribeLive(entry=>{
        if(entry.channel!=='local')return;
        const session=this.cloudSession;
        if(!(session instanceof OnlineSaveSession)||entry.userId<=0||!this.battle?.hero)return;
        const root=entry.userId===session.userId?this.actors.get(this.battle.hero.id)?.root:
            this.townRemotePlayers?.getRemoteRoot(entry.userId)??this.fieldMultiplayer?.getRemoteView(entry.userId)?.root;
        if(root)this.overheadChat.show(root,entry.text);
    });
    return {
        userId:this.cloudSession?.userId,
        view:(tab:ChatChannel,limit:number)=>store.view(tab,limit),
        subscribe:(fn:()=>void)=>store.subscribe(fn),
        editingChanged:(editing:boolean)=>{
            this.chatEditing=editing;
            if(editing){this.keys.clear();this.backpackKeyHeld=false;this.chatBlurGuardUntil=0;}
            else{this.chatBlurGuardUntil=Date.now()+220;}
        },
        send:async(channel:ChatChannelId,text:string)=>{
            const session=this.cloudSession;
            const toast=(message:string)=>{this.messages?.show(this,message);return false;};
            if(!(session instanceof OnlineSaveSession)||!session.chatConnected)return toast('未连接服务器，无法发言');
            const draft=session.chat.validateDraft(text,channel);
            if(draft.ok===false)return toast(draft.message);
            return session.sendChat(channel,draft.text);
        },
    };
}
