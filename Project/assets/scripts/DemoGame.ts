import {trimResources} from './runtime/ResourceManager';
import { ViewPool } from './render/FrameBudget';
import { EquipmentIcons } from './EquipmentIcons';
import { AssetScope } from './AssetScope';
import { MonsterLease } from './MonsterAssetLeases';
import { EquipmentDropEffects } from './EquipmentDropEffects';
import { EconomyStore } from './core/EconomyStore';
import { SaveStorage } from './core/PlayerSaveStorage';
import { PkNameColor } from './core/PkRules';
import { OnlineSaveSession } from './OnlineSaveSession';
import { BottomNavigation } from './BottomNavigation';
import { PopupPresentation } from './PopupPresentation';
import { InventoryStore } from './core/InventoryStore';
import { TopHud } from './TopHud';
import { CombatMinimap } from './CombatMinimap';
import { PlayerLifeOrb } from './PlayerLifeOrb';
import { ChatHud } from './ChatHud';
import { ChatStore } from './ChatStore';
import { EquipmentStore, CombatSettingsStore, PauseController } from './core/ProjectUIState';
import { PopupManager } from './PopupManager';
import { DeathRecoveryPopup } from './DeathRecoveryPopup';
import { PkStatusPopup } from './PkStatusPopup';
import { SoundSettingsPopup } from './SoundSettingsPopup';
import type { ModalTemplateAssets } from './ModalTemplate';
import { _decorator, Component, Node, SpriteFrame, Sprite, Label, Graphics, UIOpacity, sp, AudioClip, AudioSource, Texture2D, EffectAsset, BitmapFont } from 'cc';
import { ParalysisAppearance } from './ParalysisAppearance';
import { Battle, Unit, Point, MapConfig, PreparedSwordAbility } from './core/Battle';
import { SwordEffectRenderer } from './SwordEffectRenderer';
import { BackAccessoryConfig } from './OutfitBackAccessory';
import { SharedMapScene } from './SharedMapScene';
import { MapCatalogData, MapDefinition } from './MapCatalog';
import { MapSelection } from './MapSelection';
import { TopMessageToast } from './TopMessageToast';
import { ReturnToTown } from './ReturnToTown';
import { AutoBattleButton } from './AutoBattleButton';
import { AttackerListModel } from './AttackerListModel';
import { AttackerListHud } from './AttackerListHud';
import { RandomScrollControls } from './RandomScrollControls';
import { RandomTeleportEffect } from './RandomTeleportEffect';
import { MengzhongNpcDialogue } from './MengzhongNpcDialogue';
import { MengzhongWorldMap } from './MengzhongWorldMap';
import { LevelRankingPopup } from './LevelRankingPopup';
import { TownRemotePlayers } from './TownRemotePlayers';
import { OverheadChat } from './OverheadChat';
import { FieldMultiplayerController } from './FieldMultiplayerController';
import { MonsterOption } from './core/MonsterRoster';
import { P, movementKeys, ActorView, Floating, OutfitOption, WeaponOption, MonsterPixels } from './runtime/GameTypes';
import { removeAudioGestureListeners, toggleMuted, spatialSoundGain, playSpatialSound, stopAllSounds, sound } from './runtime/AudioController';
import { renamePlayer, readPkMode, writePkMode, handlePkModeChanged, applyLocalPkPoints, isTownNpcVisible, applyLocalPkNameColor } from './runtime/PlayerController';
import { startRuntime, onDestroyRuntime } from './runtime/GameRuntime';
import { load, loadMonster, acquireMonsterPreview, monsterMemoryOwners, acquireMapMonsters } from './runtime/ResourceManager';
import { persistedMapLocationId, prepareMapScene, returnToMengzhong, setScrollPurchase, useRandomScroll, readTownMap, switchMap } from './runtime/SceneTransition';
import { buildLocalFieldCombatStats, consumeEvents, reviveInPlace, restart, canUseFieldControls, updateRuntime, fieldUiContains, monsterAt, lockOrToggleRemotePlayerById, lockOrToggleRemotePlayer } from './runtime/BattleController';
import { refreshTopHud, refreshPkStatus, setTownModal, openPkStatusPopup, openSoundSettings, redeemGiftCode, openNavigationPage, openPopup, alignHud, makeNode, setupCanvas, panel, text, sprite, showLoading, loadingProgress, showDeathRecovery, hideDeathRecovery, resolveBossOwnerName, updateBossHealth, createChatHooks } from './runtime/HudController';
import { prepareAppearance, loadAppearance, appearanceLoaded, setOutfit, setWeapon, applyWeapon, restoreMonsterChoice, setMonster, frameMonsterPreview } from './runtime/AppearanceManager';
import { createMap, actorDisplayScale, heroDisplayScale, monsterBodyWidth, updateTargetRing, fillTargetArc, actorArtY, createActor, removeActor, disposeActor, updateFieldActorWindow, bindAnimationListeners, face, play, isWorldPointInView, updateLivingAnimation, sortDepthIfNeeded, cameraTarget, updateWorld } from './runtime/WorldRenderer';
import { floatingDamage, ensureHitSparkFrames, recycleFloat, spawnFloatingNumberAt, spawnImpactAt, spawnHeroHitSparkAt, hitFx, captureWeaponFxPose, lockReleasedSwordFx, syncWeaponLights, syncKaitianBlade, syncGongshaFx, spawnGongshaFx, updateGongshaFx, clearGongshaFx, spawnLiehuoFx, updateLiehuoFx, clearLiehuoFx, spawnSwordFx, updateSwordFx, clearSwordFx } from './runtime/CombatEffects';
import { pointerStart, pointerMove, resetPointer, onKeyDown, onKeyUp, onMouseDown, movePointerIfOwned, releasePointerIfOwned, finishPointer, onMouseMove, onMouseUp, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel, bindInput } from './runtime/InputController';

const { ccclass } = _decorator;

@ccclass('DemoGame')

export class DemoGame extends Component {
    releasePressure:(()=>void)|null=null;
    readonly trimResources=trimResources;

    canvas:Node; world:Node; ground:Node; objects:Node; overlay:Node;

    hud:Node; veil:Node; message:Label; private health:Sprite; private hpText:Label;

    private progress:Label; private objective:Label; private joystick:Node; thumb:Node; private resultPanel:Node;

    sprites:Record<string,SpriteFrame>={}; skeletons:Record<string,sp.SkeletonData>={};
    combatFont:BitmapFont;

    sceneArt=new AssetScope();
    appearanceRequest={outfit:0,weapon:0};
    appearanceArt={
        weapon:new Map<string,{owner:AssetScope;ready:Promise<void>}>(),
        outfit:new Map<string,{owner:AssetScope;ready:Promise<void>}>()
    };
    static incoming:{id:string;multi?:boolean;url:string;cost?:{gold:number;yuanbao:number};map:MapConfig;scene:SharedMapScene|null;monsters:ReturnType<DemoGame['acquireMapMonsters']>;arrival?:Point}|null=null;
    sharedMapScene:SharedMapScene|null=null;
    public mapCatalog:MapCatalogData; public mapDefinition:MapDefinition;
    public isMultiplayerField=false;
    public isServerField=false;
    readonly paralysisAppearance = new ParalysisAppearance();
    swordPaletteAsset:EffectAsset|undefined;
    mapSelection:MapSelection;
    returnToTown:ReturnToTown;
    randomScroll:RandomScrollControls;
    randomTeleport:RandomTeleportEffect;
    randomTeleportPending=false;
    get randomScrollBlockReason(){
        return this.isMultiplayerField&&this.battle.autoBattleEnabled?'请先关闭自动挂机，再使用随机卷轴':'';
    }
    autoBattleButton:AutoBattleButton;
    targetRing:{root:Node;arcs:Graphics}|null=null;
    targetRingRadius=0;
    deathRecovery:DeathRecoveryPopup|null=null;
    npcDialogue:MengzhongNpcDialogue;
    worldMap:MengzhongWorldMap;
    levelRanking:LevelRankingPopup;
    public townRemotePlayers:TownRemotePlayers|null=null;
    public fieldMultiplayer:FieldMultiplayerController|null=null;
    townHiddenHud=new Map<Node,boolean>();
    mapSwitch:object|null=null;
    get switchingMap(){return this.mapSwitch!==null;}
    defeatFieldUrl:string|null=null;
    cleanedUp=false;
    localDeathHandled=false;
    get townModalOpen(){return !!(this.npcDialogue?.isOpen||this.worldMap?.isOpen||this.levelRanking?.isOpen);}

    clips:Record<string,AudioClip>={}; actors=new Map<number,ActorView>();
    streamFieldActors=false;
    readonly actorPool=new ViewPool<Unit['kind'],ActorView>(24,8);
    nextWindowScan=0;
    windowX=Infinity;
    windowY=Infinity;
    actorViewPadding=0;
    actorViewTime=0;
    actorActionTime=new WeakMap<Unit,number>();
    readonly soundVoices:AudioSource[]=[];
    readonly busyVoices=new Set<AudioSource>();
    readonly lastSoundAt=new Map<string,{at:number;volume:number}>();
    muted=false;

    floats:Floating[]=[]; damagePool:{node:Node;label:Label;opacity:UIOpacity}[]=[]; impactPool:{node:Node;sprite:Sprite}[]=[]; hitSparkFrames:SpriteFrame[]|null=null; minimapSyncTimer=0; keys=new Set<number>(); battle:Battle; map:MapConfig;

    accumulator=0; cameraPos:Point={x:0,y:0}; pointer=false; pointerId=-1;
    pointerDragged=false;

    stick:Point={x:0,y:0}; readonly stickOrigin={x:-218,y:-430}; audioReady=false;
    static audioActivated=false;
    readonly audioGestures=['pointerup','touchend','keydown'] as const;
    readonly unlockAudio=(event:Event)=>{
        if(!event.isTrusted)return;
        this.audioReady=DemoGame.audioActivated=true;
        this.removeAudioGestureListeners();
    };
    readonly removeAudioGestureListeners = removeAudioGestureListeners;

    paused=false; finishedAge=0; tipTime=0; hiddenHandler:()=>void;

    equipmentItems:any[]=[];
    equipmentIcons=new EquipmentIcons();
    equipmentDrops:EquipmentDropEffects;
    bottomNavigation:BottomNavigation;
    readonly bottomDockedPopup:PopupPresentation={anchor:'bottom',topInset:100,bottomInset:()=>this.bottomNavigation.height};
    inventory:InventoryStore;
    economy:EconomyStore|null=null;
    economyCleanup:(()=>void)|null=null;economyReady=false;
    saveStorage:SaveStorage;
    topHud:TopHud;
    lifeOrb:PlayerLifeOrb;
    chatHud:ChatHud;
    chatEditing=false;
    chatBlurGuardUntil=0;
    readonly overheadChat = new OverheadChat();
    chatBubbleCleanup:(()=>void)|null=null;
    chatRejectCleanup:(()=>void)|null=null;
    // Offline / local-save sessions have no server; the chat box simply stays empty.
    private static readonly offlineChat=new ChatStore();
    minimap:CombatMinimap|null=null;
    readonly attackerListModel = new AttackerListModel();
    attackerListHud:AttackerListHud|null=null;
    lastHitBoss:Unit|null=null;
    messages:TopMessageToast;
    progressionCleanup:(()=>void)|null=null;
    experienceSerial=0;
    equipmentStore:EquipmentStore;
    combatSettings:CombatSettingsStore;
    pauseController:PauseController;
    popups:PopupManager;
    private backpackSpeeds=new Map<sp.Skeleton,number>();
    backpackKeyHeld=false;

    testing=false;

    swordEffectLayer: Node;
    readonly swordEffects = new SwordEffectRenderer({
        hero: () => this.battle.hero,
        actor: () => this.actors.get(0),
        weaponId: () => this.weaponId,
        displayScale: () => this.heroDisplayScale(),
        createNode: (name, x, y, width, height) => this.makeNode(name, this.swordEffectLayer, x, y, width, height),
    }, P);

    private liehuoButton:Node;private liehuoStatus:Label;private liehuoRing:Graphics;

    private swordButtons:Partial<Record<PreparedSwordAbility,{node:Node;status:Label}>>={};
    soundSettings:SoundSettingsPopup;
    pkStatusPopup:PkStatusPopup;
    localPkPoints=0;
    settingsAssets:ModalTemplateAssets;
    settingsLoading=false;
    static playerSession:OnlineSaveSession;
    static playerScene:DemoGame|null=null;
    cloudSession:OnlineSaveSession;
    get playerNickname(){return this.cloudSession?.nickname?.trim()??'';}
    readonly renamePlayer = renamePlayer;
    cloudCleanup:()=>void;
    get settingsOpen(){return this.settingsLoading||!!this.soundSettings?.root.active;}
    private skillSwitches:Record<'gongsha'|'cisha',{node:Node;status:Label}>;

    outfitBack:BackAccessoryConfig;

    outfits:OutfitOption[]=[];outfitId='';defaultOutfitId='';

    outfitSkeletons:Record<string,sp.SkeletonData>={};

    outfitBackFrames:Record<string,SpriteFrame|null>={};

    private outfitButtons:Record<string,{node:Node;label:Label}>={};

    readonly outfitPageSize=4;outfitPage=0;private outfitMenu:Node;

    private outfitSlots:{node:Node;label:Label}[]=[];

    private outfitPageLabel:Label;private outfitPreviousPage:Node;private outfitNextPage:Node;

    weapons:WeaponOption[]=[];weaponId='';

    weaponTextures:Record<string,Texture2D>={};private weaponMenu:Node;

    private weaponButtons:Record<string,{node:Node;label:Label}>={};

    readonly weaponPageSize=4;weaponPage=0;

    private weaponSlots:{node:Node;label:Label}[]=[];

    private weaponPageLabel:Label;private weaponPreviousPage:Node;private weaponNextPage:Node;

    monsters:MonsterOption[]=[];monsterId='mixed';monsterPage=0;
    monsterPreviewOptions:MonsterOption[]=[];

    monsterPixels:Record<string,MonsterPixels>={};


    readonly monsterPageSize=4;private monsterMenu:Node;private monsterHint:Label;

    private monsterSlots:{node:Node;label:Label}[]=[];private monsterButtons:Record<string,{node:Node;label:Label}>={};

    private monsterPageLabel:Label;private monsterPreviousPage:Node;private monsterNextPage:Node;

    itemMenuMode:'weapon'|'monster'|'outfit'='weapon';monsterRequest=0;monsterPending='';monsterError=false;

    monsterCatalogOptions:MonsterOption[]=[]; mapLeases:MonsterLease[]=[]; pendingMapLeases:MonsterLease[]=[]; monsterDisposed=false;baseMap:MapConfig;combatData:any;

    monsterSpawnMode:'legacy'|'all'='all';



    debugCleanup:()=>void;
    roleNameCleanup:(()=>void)|null=null;
    roleNameEditing=false;
    async start(){await startRuntime.call(this);}

    readonly load = load;

    readonly readPkMode = readPkMode;

    readonly writePkMode = writePkMode;

    readonly handlePkModeChanged = handlePkModeChanged;

    readonly persistedMapLocationId = persistedMapLocationId;

    readonly buildLocalFieldCombatStats = buildLocalFieldCombatStats;

    readonly refreshTopHud = refreshTopHud;

    readonly applyLocalPkPoints = applyLocalPkPoints;

    readonly refreshPkStatus = refreshPkStatus;

    readonly isTownNpcVisible = isTownNpcVisible;

    readonly prepareMapScene = prepareMapScene;

    readonly prepareAppearance = prepareAppearance;
    readonly loadAppearance = loadAppearance;
    readonly appearanceLoaded = appearanceLoaded;

    readonly setTownModal = setTownModal;

    readonly returnToMengzhong = returnToMengzhong;

    readonly setScrollPurchase = setScrollPurchase;

    readonly useRandomScroll = useRandomScroll;

    readonly readTownMap = readTownMap;

    readonly switchMap = switchMap;

    readonly openPkStatusPopup = openPkStatusPopup;

    readonly openSoundSettings = openSoundSettings;
    readonly redeemGiftCode = redeemGiftCode;

    readonly openNavigationPage = openNavigationPage;
    readonly openPopup = openPopup;

    readonly alignHud = alignHud;

    readonly loadMonster = loadMonster;

    readonly makeNode = makeNode;

    readonly setupCanvas = setupCanvas;

    readonly panel = panel;

    readonly text = text;

    readonly sprite = sprite;

    readonly showLoading = showLoading;

    readonly loadingProgress = loadingProgress;

    readonly createMap = createMap;
    readonly actorDisplayScale = actorDisplayScale;
    readonly heroDisplayScale = heroDisplayScale;

    readonly monsterBodyWidth = monsterBodyWidth;

    readonly updateTargetRing = updateTargetRing;

    readonly fillTargetArc = fillTargetArc;

    readonly actorArtY = actorArtY;

    readonly createActor = createActor;

    readonly removeActor = removeActor;

    readonly disposeActor = disposeActor;

    readonly updateFieldActorWindow = updateFieldActorWindow;

    readonly bindAnimationListeners = bindAnimationListeners;

    /** Replace only the hero's render assets; battle state and animation phase continue. */

    readonly setOutfit = setOutfit;

    /** Swap the texture on the existing weighted attachment; keep tracks and battle state. */

    readonly setWeapon = setWeapon;

    readonly applyWeapon = applyWeapon;

    readonly acquireMonsterPreview = acquireMonsterPreview;
    readonly monsterMemoryOwners = monsterMemoryOwners;
    readonly acquireMapMonsters = acquireMapMonsters;

    readonly restoreMonsterChoice = restoreMonsterChoice;

    /** Each click starts a fresh round with the chosen kind at the camp's existing positions. */

    readonly setMonster = setMonster;

    readonly face = face;

    /** Frame the complete native motion range by moving the preview camera. */

    readonly frameMonsterPreview = frameMonsterPreview;

    readonly play = play;

    readonly toggleMuted = toggleMuted;

    readonly isWorldPointInView = isWorldPointInView;

    readonly spatialSoundGain = spatialSoundGain;

    readonly playSpatialSound = playSpatialSound;

    readonly stopAllSounds = stopAllSounds;

    readonly sound = sound;

    readonly consumeEvents = consumeEvents;

    readonly floatingDamage = floatingDamage;

    readonly ensureHitSparkFrames = ensureHitSparkFrames;

    readonly recycleFloat = recycleFloat;

    readonly spawnFloatingNumberAt = spawnFloatingNumberAt;

    readonly spawnImpactAt = spawnImpactAt;

    readonly spawnHeroHitSparkAt = spawnHeroHitSparkAt;

    readonly hitFx = hitFx;

    // Existing combat review tools inspect these members through __project.game.
    get gongshaFx() { return this.swordEffects.gongshaFx; }
    get liehuoFx() { return this.swordEffects.liehuoFx; }
    get swordFx() { return this.swordEffects.swordFx; }
    get gongshaFrames() { return this.swordEffects.gongshaFrames; }
    get liehuoFrames() { return this.swordEffects.liehuoFrames; }
    get swordFrames() { return this.swordEffects.swordFrames; }
    readonly captureWeaponFxPose = captureWeaponFxPose;
    readonly lockReleasedSwordFx = lockReleasedSwordFx;
    readonly syncWeaponLights = syncWeaponLights;
    readonly syncKaitianBlade = syncKaitianBlade;
    readonly syncGongshaFx = syncGongshaFx;
    readonly spawnGongshaFx = spawnGongshaFx;
    readonly updateGongshaFx = updateGongshaFx;
    readonly clearGongshaFx = clearGongshaFx;
    readonly spawnLiehuoFx = spawnLiehuoFx;
    readonly updateLiehuoFx = updateLiehuoFx;
    readonly clearLiehuoFx = clearLiehuoFx;
    readonly spawnSwordFx = spawnSwordFx;
    readonly updateSwordFx = updateSwordFx;
    readonly clearSwordFx = clearSwordFx;

    localPkNameColor:PkNameColor='white';
    readonly applyLocalPkNameColor = applyLocalPkNameColor;

    readonly showDeathRecovery = showDeathRecovery;

    readonly hideDeathRecovery = hideDeathRecovery;

    readonly reviveInPlace = reviveInPlace;

    readonly restart = restart;

    readonly updateLivingAnimation = updateLivingAnimation;

    depthChanged=true;
    childCount=-1;
    readonly sortDepthIfNeeded = sortDepthIfNeeded;

    readonly cameraTarget = cameraTarget;

    readonly updateWorld = updateWorld;

    readonly canUseFieldControls = canUseFieldControls;

    readonly resolveBossOwnerName = resolveBossOwnerName;

    readonly updateBossHealth = updateBossHealth;

    flushSpawnClock=()=>{
        try{
            this.economy?.flushSpawnClock();
            // During an authoritative map switch the server already owns the new map id; the outgoing scene must not report its old map.
            if(this.cloudSession instanceof OnlineSaveSession&&this.battle?.hero&&this.map&&!this.switchingMap){
                this.cloudSession.updateLocation(this.persistedMapLocationId(),this.battle.hero.x,this.battle.hero.y,false);
            }
        }catch(error){
            if(this.battle)this.battle.economyError=String(error);
            this.topHud?.setSaveError(true);
        }
    };
    update(dt:number){updateRuntime.call(this,dt);}

    readonly fieldUiContains = fieldUiContains;

    readonly monsterAt = monsterAt;

    readonly pointerStart = pointerStart;

    readonly pointerMove = pointerMove;

    readonly resetPointer = resetPointer;

    readonly onKeyDown = onKeyDown;

    chatStore():ChatStore{
        return this.cloudSession instanceof OnlineSaveSession?this.cloudSession.chat:DemoGame.offlineChat;
    }

    readonly createChatHooks = createChatHooks;

    readonly onKeyUp = onKeyUp;

    // A native dialog or text box can take focus while a movement key is held on the canvas.
    releaseDomKey=(event:KeyboardEvent)=>{
        if(event.target===document.getElementById('GameCanvas'))return;
        this.keys.delete(movementKeys[event.code]);
    };

    readonly onMouseDown = onMouseDown;

    readonly movePointerIfOwned = movePointerIfOwned;

    readonly releasePointerIfOwned = releasePointerIfOwned;

    readonly finishPointer = finishPointer;

    readonly lockOrToggleRemotePlayerById = lockOrToggleRemotePlayerById;

    readonly lockOrToggleRemotePlayer = lockOrToggleRemotePlayer;

    readonly onMouseMove = onMouseMove;

    readonly onMouseUp = onMouseUp;

    readonly onTouchStart = onTouchStart;

    readonly onTouchMove = onTouchMove;

    readonly onTouchEnd = onTouchEnd;
    readonly onTouchCancel = onTouchCancel;

    readonly bindInput = bindInput;

    onDestroy(){onDestroyRuntime.call(this);}

}
