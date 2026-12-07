import { DEBUG } from 'cc/env';
import { EquipmentIcons } from './EquipmentIcons';
import { tap } from './UiControls';
import { AssetScope } from './AssetScope';
import { acquireMonster, MonsterLease, monsterLeaseSnapshot } from './MonsterAssetLeases';
import { actorPixelDensity, sceneEffectDensity } from './DisplaySettings';
import { EquipmentDropEffects } from './EquipmentDropEffects';
import { attributeTrialMap, ATTRIBUTE_TRIAL_LOOT } from './AttributeTrial';
import { EquipmentLoot } from './EquipmentLoot';
import { EconomyStore, ECONOMY_KEY } from './EconomyStore';
import { exportPlayerSave, PLAYER_SAVE_KEY, PlayerSaveError, PlayerSaveStorage, SaveStorage, unpackPlayerSave } from './PlayerSaveStorage';
import { AccountVerificationError, CloudSaveSession } from './CloudSaveSession';
import { TapArchive } from './TapArchive';
import { installDebug } from './ProjectDebug';
import { BottomNavigation, isNavigationPage } from './BottomNavigation';
import { PopupPresentation } from './PopupPresentation';
import { InventoryStore } from './InventoryStore';
import { GAME_DESIGN_SIZE, TopHud } from './TopHud';
import { CombatMinimap } from './CombatMinimap';
import { PlayerLifeOrb } from './PlayerLifeOrb';
import { CURRENCY_ART } from './CurrencyArt';
import { POPUP_THEME } from './PopupTheme';
import { EquipmentStore, CombatSettingsStore, PauseController, PopupPage, projectStorage, projectStorageMode, readProject, restoredEquipmentItem, saveProject } from './ProjectUIState';
import { WarriorProgression, PROGRESSION_STORAGE_KEY } from './WarriorProgression';
import { PopupManager } from './PopupManager';
import { DeathRecoveryPopup } from './DeathRecoveryPopup';
import { SoundSettingsPopup } from './SoundSettingsPopup';
import { readAnnouncement } from './AnnouncementBody';
import type { ModalTemplateAssets } from './ModalTemplate';
import { Asset, _decorator, Component, Director, director, Node, Canvas, Camera, UITransform, Layers, Color, Vec3, Size,

    view, ResolutionPolicy, SpriteFrame, Sprite, Label, Graphics, UIOpacity, sp,

    input, Input, EventKeyboard, KeyCode, EventMouse, EventTouch, JsonAsset, AudioClip, AudioSource,

    Rect, profiler, Texture2D, EffectAsset, BitmapFont } from 'cc';

import { Battle, Unit, Point, MapConfig, clamp, PreparedSwordAbility } from './Battle';

import { SWORD_EFFECT_TEXTURES, SwordEffectRenderer } from './SwordEffectRenderer';

import { OutfitBackAccessory, BackAccessoryConfig } from './OutfitBackAccessory';
import { bindOutfitWeapon, createOutfitSkeleton, replaceOutfitSkeleton } from './HeroAppearance';

import { SharedMapScene } from './SharedMapScene';
import { MapCatalogData, MapDefinition, parseMapCatalog, loadConfiguredMap, resolveMap, mapUrl } from './MapCatalog';
import { MapSelection } from './MapSelection';
import { TOP_MESSAGE_ART, TopMessageToast } from './TopMessageToast';
import { ReturnToTown } from './ReturnToTown';
import { AutoBattleButton } from './AutoBattleButton';
import { RandomScrollControls } from './RandomScrollControls';
import { RANDOM_TELEPORT_DEPARTURE_MS, RandomTeleportEffect } from './RandomTeleportEffect';
import { MengzhongNpcDialogue } from './MengzhongNpcDialogue';
import { MengzhongWorldMap } from './MengzhongWorldMap';

import { MonsterOption, copyMonsterMap, mapForMonster, APPROVED_DISPLAY_MONSTERS, approvedDisplayMap } from './MonsterRoster';
import { MONSTER_TEMPLATES } from './MonsterTemplates';
import { MONSTER_MOVE, isStationaryMonster, monsterAttackPlaybackRate } from './MonsterConfig';


import { HERO_ATTACK_SECONDS, HERO_ATTACK_MIX_SECONDS, HERO_ATTACK_ANIMATIONS, heroAttackName, heroAttackPlaybackRate, isHeroAttack } from './HeroBasicAttack';

const { ccclass } = _decorator;

const P = 1280 / 26; // Original home-map orthographic camera size 13.
const FIELD_ACTOR_THRESHOLD = 32;
const FIELD_TAP_SLOP = 12;
const TOWN_MAP_READ_TIMEOUT_MS = 15000;
const TELEPORT_SOUND_VOLUME = .20;
const CORPSE_FADE_END:Partial<Record<Unit['kind'],number>> = {
    niutoumo:2.4, niumoGuard:2.4, corpseKing:2.4, orc:2.4, womaWarlord:2.4, whiteBoar:2.4, womaGuard:2.4,
    huangquanLeader:2.4, fireDragonGod:3, zumaLeader:2.5, zumaStatue:2.2,
    womaLeader:2.4, magicDragonLord:2.8, zumaGuardian:2.6,
};

function replacePageUrl(url:string|URL,state?:unknown){
    try{window.history.replaceState(state===undefined?window.history.state:state,'',url);}
    catch{/* Embedded WebViews can restrict History API writes. */}
}

// Calibrate the pale bitmap face to Top Heroes' dmg_1 and dmg fill colors.
const INCOMING_DAMAGE_TINT = new Color(244,84,41);
const OUTGOING_DAMAGE_TINT = new Color(253,249,253);
// Proportions of the final overhead design, relative to the 68-unit health bar.
const BOSS_BADGE = { art: 'boss-overhead-badge', width: 106, height: 106*61/228, aboveName: 31 };
// Resting support centers in source sprite coordinates, independent of shadow art.
const BOSS_TARGET_RING_ANCHORS:Partial<Record<Unit['kind'],readonly [number,number]>>={
    evilCentipede:[-45,17], corpseKing:[-2,9], womaLeader:[-4,18],
    zumaLeader:[13,6], niumoKing:[-10,8], magicDragonLord:[86,26],
    fireDragonGod:[-3,19],
};
const TARGET_RING_TURN_SECONDS=3.6;
const TARGET_RING_EDGE=new Color(72,19,21,240);
const TARGET_RING_ARCS=[
    {start:198,end:342,width:1,body:new Color(217,60,55),highlight:new Color(255,125,108)},
    {start:32,end:148,width:.64,body:new Color(175,44,46),highlight:new Color(238,98,83)},
];

// Actors supported by the legacy maps but absent from the selectable monster catalog.
const NON_CATALOG_NAMES:Partial<Record<Unit['kind'],string>>={hero:'战士',blackMaggot:'黑色恶蛆',hongmoLeader:'虹魔教主'};

const movementKeys:Record<string,KeyCode>={
    KeyW:KeyCode.KEY_W,KeyA:KeyCode.KEY_A,KeyS:KeyCode.KEY_S,KeyD:KeyCode.KEY_D,
    ArrowUp:KeyCode.ARROW_UP,ArrowLeft:KeyCode.ARROW_LEFT,ArrowDown:KeyCode.ARROW_DOWN,ArrowRight:KeyCode.ARROW_RIGHT
};

function configureHeroAttack(skeleton:sp.Skeleton){
    // Only the default brown-head rig provides this independent facial track.
    // Tracks 0/1 remain reserved for locomotion and combat.
    if(skeleton.findAnimation('face_blink'))skeleton.setAnimation(2,'face_blink',true);
    // Keep the outgoing running pose visible while a canceled chase settles into idle.
    skeleton.setMix('run','idle',.12);
    for(const name of HERO_ATTACK_ANIMATIONS){
        if(!skeleton.findAnimation(name))throw new Error('Missing authored hero attack: '+name);
        skeleton.setMix(name,'idle',HERO_ATTACK_MIX_SECONDS);
    }
}

declare global {
    interface Window {
        prepareGameResources?:(progress:(percent:number)=>void)=>Promise<void>;
        gameLoading?:{
            progress(percent:number,message:string):void;
            travel(destination:string):void;
            ready():void;
            fail(code:string,detail?:string,exportSave?:()=>void,repair?:()=>Promise<void>):void;
        };
    }
}

type ActorView = {root:Node; body:Node; shadow:Node; skeleton:sp.Skeleton; health:Node; bar:Sprite; label:Label; damageAnchorY:number; animation:string; deathAge:number; hitAge:number};

type Floating = {node:Node; age:number; duration:number; x:number; y:number; sprite?:Sprite; hit?:boolean};

type OutfitOption = {id:string;name:string;skeleton:string;backAccessory:BackAccessoryConfig};

type WeaponOption = {id:string;name:string;texture:string};

type MonsterPixels = {height:number;width:number;shadowX:number;shadowWidth:number;previewBounds:number[]};




@ccclass('DemoGame')

export class DemoGame extends Component {

    private canvas:Node; private world:Node; private ground:Node; private objects:Node; private overlay:Node;

    private hud:Node; private veil:Node; private message:Label; private health:Sprite; private hpText:Label;

    private progress:Label; private objective:Label; private joystick:Node; private thumb:Node; private resultPanel:Node;

    private sprites:Record<string,SpriteFrame>={}; private skeletons:Record<string,sp.SkeletonData>={};
    private combatFont:BitmapFont;

    private sceneArt=new AssetScope();
    private appearanceRequest={outfit:0,weapon:0};
    private appearanceArt={
        weapon:new Map<string,{owner:AssetScope;ready:Promise<void>}>(),
        outfit:new Map<string,{owner:AssetScope;ready:Promise<void>}>()
    };
    private static incoming:{id:string;url:string;cost?:{gold:number;yuanbao:number};map:MapConfig;scene:SharedMapScene|null;monsters:ReturnType<DemoGame['acquireMapMonsters']>;arrival?:Point}|null=null;
    private sharedMapScene:SharedMapScene|null=null;
    public mapCatalog:MapCatalogData; public mapDefinition:MapDefinition;
    private mapSelection:MapSelection;
    private returnToTown:ReturnToTown;
    private randomScroll:RandomScrollControls;
    private randomTeleport:RandomTeleportEffect;
    private randomTeleportPending=false;
    private autoBattleButton:AutoBattleButton;
    private targetRing:{root:Node;arcs:Graphics}|null=null;
    private targetRingRadius=0;
    private deathRecovery:DeathRecoveryPopup|null=null;
    private npcDialogue:MengzhongNpcDialogue;
    private worldMap:MengzhongWorldMap;
    private townHiddenHud=new Map<Node,boolean>();
    private mapSwitch:object|null=null;
    private get switchingMap(){return this.mapSwitch!==null;}
    private defeatFieldUrl:string|null=null;
    private cleanedUp=false;
    get townModalOpen(){return !!(this.npcDialogue?.isOpen||this.worldMap?.isOpen);}

    private clips:Record<string,AudioClip>={}; private actors=new Map<number,ActorView>();
    private streamFieldActors=false;
    private actorViewPadding=0;
    private actorViewTime=0;
    private actorActionTime=new WeakMap<Unit,number>();
    private readonly soundVoices:AudioSource[]=[];
    private readonly busyVoices=new Set<AudioSource>();
    private muted=false;

    private floats:Floating[]=[]; private keys=new Set<number>(); private battle:Battle; private map:MapConfig;

    private accumulator=0; private cameraPos:Point={x:0,y:0}; private pointer=false; private pointerId=-1;
    private pointerDragged=false;

    private stick:Point={x:0,y:0}; private readonly stickOrigin={x:-218,y:-430}; private audioReady=false;
    private static audioActivated=false;
    private readonly audioGestures=['pointerup','touchend','keydown'] as const;
    private readonly unlockAudio=(event:Event)=>{
        if(!event.isTrusted)return;
        this.audioReady=DemoGame.audioActivated=true;
        this.removeAudioGestureListeners();
    };
    private removeAudioGestureListeners(){
        for(const name of this.audioGestures)document.removeEventListener(name,this.unlockAudio,true);
    }

    private paused=false; private finishedAge=0; private tipTime=0; private hiddenHandler:()=>void;

    private equipmentItems:any[]=[];
    private equipmentIcons=new EquipmentIcons();
    private equipmentDrops:EquipmentDropEffects;
    private bottomNavigation:BottomNavigation;
    private readonly bottomDockedPopup:PopupPresentation={anchor:'bottom',topInset:100,bottomInset:()=>this.bottomNavigation.height};
    inventory:InventoryStore;
    economy:EconomyStore|null=null;
    private economyCleanup:(()=>void)|null=null;private economyReady=false;
    private saveStorage:SaveStorage;
    private topHud:TopHud;
    private lifeOrb:PlayerLifeOrb;
    private minimap:CombatMinimap|null=null;
    private lastHitBoss:Unit|null=null;
    private messages:TopMessageToast;
    private progressionCleanup:(()=>void)|null=null;
    private experienceSerial=0;
    private equipmentStore:EquipmentStore;
    private combatSettings:CombatSettingsStore;
    private pauseController:PauseController;
    private popups:PopupManager;
    private backpackSpeeds=new Map<sp.Skeleton,number>();
    private backpackKeyHeld=false;

    private testing=false;

    private swordEffectLayer: Node;
    private readonly swordEffects = new SwordEffectRenderer({
        hero: () => this.battle.hero,
        actor: () => this.actors.get(0),
        weaponId: () => this.weaponId,
        displayScale: () => this.heroDisplayScale(),
        createNode: (name, x, y, width, height) => this.makeNode(name, this.swordEffectLayer, x, y, width, height),
    }, P);

    private liehuoButton:Node;private liehuoStatus:Label;private liehuoRing:Graphics;

    private swordButtons:Partial<Record<PreparedSwordAbility,{node:Node;status:Label}>>={};
    private soundSettings:SoundSettingsPopup;
    private settingsAssets:ModalTemplateAssets;
    private settingsLoading=false;
    private static playerSession:CloudSaveSession;
    private static playerScene:DemoGame;
    private cloudSession:CloudSaveSession;
    private cloudCleanup:()=>void;
    private get settingsOpen(){return this.settingsLoading||!!this.soundSettings?.root.active;}
    private skillSwitches:Record<'gongsha'|'cisha',{node:Node;status:Label}>;

    private outfitBack:BackAccessoryConfig;

    private outfits:OutfitOption[]=[];private outfitId='';defaultOutfitId='';

    private outfitSkeletons:Record<string,sp.SkeletonData>={};

    private outfitBackFrames:Record<string,SpriteFrame>={};

    private outfitButtons:Record<string,{node:Node;label:Label}>={};

    private readonly outfitPageSize=4;private outfitPage=0;private outfitMenu:Node;

    private outfitSlots:{node:Node;label:Label}[]=[];

    private outfitPageLabel:Label;private outfitPreviousPage:Node;private outfitNextPage:Node;

    private weapons:WeaponOption[]=[];private weaponId='';

    private weaponTextures:Record<string,Texture2D>={};private weaponMenu:Node;

    private weaponButtons:Record<string,{node:Node;label:Label}>={};

    private readonly weaponPageSize=4;private weaponPage=0;

    private weaponSlots:{node:Node;label:Label}[]=[];

    private weaponPageLabel:Label;private weaponPreviousPage:Node;private weaponNextPage:Node;

    private monsters:MonsterOption[]=[];private monsterId='mixed';private monsterPage=0;
    private monsterPreviewOptions:MonsterOption[]=[];

    private monsterPixels:Record<string,MonsterPixels>={};


    private readonly monsterPageSize=4;private monsterMenu:Node;private monsterHint:Label;

    private monsterSlots:{node:Node;label:Label}[]=[];private monsterButtons:Record<string,{node:Node;label:Label}>={};

    private monsterPageLabel:Label;private monsterPreviousPage:Node;private monsterNextPage:Node;

    private itemMenuMode:'weapon'|'monster'|'outfit'='weapon';private monsterRequest=0;private monsterPending='';private monsterError=false;

    private monsterCatalogOptions:MonsterOption[]=[]; private mapLeases:MonsterLease[]=[]; private pendingMapLeases:MonsterLease[]=[]; private monsterDisposed=false;private baseMap:MapConfig;private combatData:any;

    private monsterSpawnMode:'legacy'|'all'='all';



    private debugCleanup:()=>void;
    async start(){

        view.setDesignResolutionSize(GAME_DESIGN_SIZE.width,GAME_DESIGN_SIZE.height,ResolutionPolicy.SHOW_ALL);profiler.hideStats();

        const incoming=DemoGame.incoming;
        this.setupCanvas();this.hud.active=false;
        if(!window.gameLoading)this.showLoading(incoming?'正在进入地图…':'正在准备游戏资源…');

        try {

            if(!incoming&&window.prepareGameResources){
                await window.prepareGameResources(percent=>this.loadingProgress(percent*.75,'正在下载游戏资源…'));
            }
            this.loadingProgress(incoming?67:75,'正在准备场景…');
            const launchUrl=new URL(incoming?.url??window.location.href);
            const query=launchUrl.searchParams;
            const [data,catalog,outfit]=await Promise.all([this.load('data/original',JsonAsset),
                this.load('data/map-catalog',JsonAsset),this.load('data/outfit-art',JsonAsset)]);
            const requestedMap=query.get('map'),trial=requestedMap==='attributeTrial';
            this.testing=query.get('test')==='1'||requestedMap==='monsterShowcase';
            const previewCatalog=query.get('test')==='1'?await this.load('data/preview-map-catalog',JsonAsset):null;
            this.mapCatalog=previewCatalog?parseMapCatalog({...catalog.json,maps:[...catalog.json.maps,...previewCatalog.json.maps]},true):
                parseMapCatalog(catalog.json);
            const useTestSave=DEBUG||this.testing;
            const browserStorage=projectStorage(!useTestSave&&!trial);
            this.muted=readProject('sound.muted',false,browserStorage)===true;
            const [bag,stones,config,inventoryAsset]=await Promise.all([this.load('data/backpack-catalog',JsonAsset),
                this.load('data/recovery-stones',JsonAsset),trial?null:this.load('data/economy-config',JsonAsset),this.load('data/inventory-catalog',JsonAsset)]);
            this.equipmentItems=bag.json.items;
            const recoveryStones=stones.json.items;
            if(!useTestSave&&!trial){
                if(!DemoGame.playerSession){
                    const tap=(globalThis as any).tap;
                    const archive=tap||browserStorage.getItem('project.taptap.v1.last-account')?new TapArchive(tap):null;
                    const persistent=projectStorageMode()==='localStorage';
                    const files=archive?.localFiles();
                    const disk=files&&(!persistent||files.getItem('project.taptap.v1.last-account')||
                        files.getItem(PLAYER_SAVE_KEY)||files.getItem(PLAYER_SAVE_KEY+'.backup'))?files:browserStorage;
                    const items=bag.json.items,settings=config.json,inventory=inventoryAsset.json.items;
                    const ids=new Set<string>([...items,...recoveryStones].map(item=>item.id));
                    const validate=(raw:string)=>{
                        const source=unpackPlayerSave(raw);
                        if(!source?.records[ECONOMY_KEY])throw new PlayerSaveError('缺少角色记录，请保留原存档。');
                        const values=new Map([[PLAYER_SAVE_KEY,raw]]);
                        const scratch=new PlayerSaveStorage({getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);}});
                        const economy=new EconomyStore(settings,items,recoveryStones,scratch);
                        new InventoryStore(inventory,ids,'project.inventory.v1',scratch).destroy();
                        const combat=scratch.getItem('project.combat');
                        if(combat!==null){const value=JSON.parse(combat);if(!value||typeof value!=='object'||Array.isArray(value))throw new PlayerSaveError('角色设置无法读取。');}
                        economy.destroy();
                    };
                    const session=this.cloudSession=new CloudSaveSession({disk,browser:browserStorage,cloud:archive,
                        durable:persistent||disk!==browserStorage,validate,offerLegacy:true,restart:()=>{
                            const current=DemoGame.playerScene;
                            DemoGame.playerSession?.stop();DemoGame.playerSession=null;DemoGame.incoming=null;
                            (window as any).__demoReady=false;window.gameLoading?.travel('正在读取角色');
                            if(current)current.mapSwitch={};
                            if(persistent||disk!==browserStorage||projectStorageMode()==='sessionStorage'){window.location.reload();return;}
                            // In-memory storage survives scene changes only. Dispose controls before Creator destroys their nodes.
                            current?.onDestroy();
                            if(!director.loadScene('Forest',e=>{if(e)window.gameLoading?.fail('H5-SCENE');}))window.gameLoading?.fail('H5-SCENE');
                        }});
                    await session.open();DemoGame.playerSession=session;
                }
                this.cloudSession=DemoGame.playerSession;
                DemoGame.playerScene=this;
            }
            const storage=this.saveStorage=this.cloudSession?.store||browserStorage;
            if(config)this.economy=new EconomyStore(config.json,this.equipmentItems,recoveryStones,storage,
                {},useTestSave?'project.qa.economy.v1':ECONOMY_KEY);
            if(trial)this.mapCatalog={...this.mapCatalog,maps:[...this.mapCatalog.maps,
                {id:'attributeTrial',name:'属性试验场',resource:'data/maps/attribute-trial',mode:'field',description:'战士成长公式 · 独立等级与装备保存 · 20经验参考羊与10%木剑测试掉率'}]};
            const startMap=!incoming?.cost&&this.economy?.pendingDefeat?'mengzhong':requestedMap;
            const selected=incoming && incoming.id===startMap
                ? {definition:resolveMap(this.mapCatalog,startMap),map:incoming.map}
                : await loadConfiguredMap(this.mapCatalog,startMap,async resource=>resource==='data/maps/attribute-trial'?attributeTrialMap():(await this.load(resource,JsonAsset)).json as MapConfig);
            this.map=approvedDisplayMap(selected.map);this.mapDefinition=selected.definition;
            
            const mapLocation=new URL(!incoming?.cost&&this.economy?.pendingDefeat?mapUrl(this.mapCatalog,'mengzhong',launchUrl.href):launchUrl.href);
            mapLocation.searchParams.set('map',selected.definition.id);
            if(!incoming?.cost)replacePageUrl(mapLocation,{});
            this.baseMap=this.map;this.combatData=data.json;
            DemoGame.incoming=null;
            const arrival=incoming?.id===this.map.id?incoming.arrival:undefined;
            if(incoming?.id===this.map.id){
                this.sharedMapScene=incoming.scene;this.pendingMapLeases=incoming.monsters.leases;
            }else{
                incoming?.scene?.destroy();incoming?.monsters.leases.forEach(l=>l.release());
                this.sharedMapScene=await this.prepareMapScene(this.map);
            }
            const combat=this.mapDefinition.mode!=='safe'||query.get('test')==='1';
            const names=['shadow','hp','hp-red','hp-bg'];
            if(combat)names.push(BOSS_BADGE.art,'slash','hit',...SWORD_EFFECT_TEXTURES);
            await Promise.all(names.map(async name=>this.sprites[name]=await this.sceneArt.load('art/'+name+'/spriteFrame',SpriteFrame)));
            if(combat)this.combatFont=await this.sceneArt.load('art/combat-type/combat-type',BitmapFont);
            const [monsterCatalog,monsterPixels]=await Promise.all([this.load('data/monster-catalog',JsonAsset),this.load('data/monster-pixels',JsonAsset)]);

            this.monsterCatalogOptions=monsterCatalog.json.monsters||[];
            this.monsters=this.monsterCatalogOptions.filter(m=>m.id==='mixed'||(!this.mapDefinition.previewOnly&&m.skeleton&&!m.previewOnly&&APPROVED_DISPLAY_MONSTERS.includes(m.id)
                &&(this.map.id!=='scorchingCanyon'||(m.id!=='demonDragonBladesman'&&m.id!=='demonDragonBruiser'))));
            this.monsterPreviewOptions=this.monsterCatalogOptions.filter(m=>m.skeleton&&(m.id==='fireDragonGod'||m.previewOnly||APPROVED_DISPLAY_MONSTERS.includes(m.id)));
            this.monsterPixels=monsterPixels.json.monsters;


            // Load only the restored map roster, not every preview option.
            if(this.map.id!=='attributeTrial')await this.restoreMonsterChoice(query.get('monster'));
            const initial=incoming?.id===this.map.id?incoming.monsters:this.acquireMapMonsters(this.map);this.pendingMapLeases=initial.leases;
            try{await initial.ready;}catch(error){initial.leases.forEach(l=>l.release());throw error;}
            if(this.monsterDisposed){initial.leases.forEach(l=>l.release());return;}
            this.mapLeases=initial.leases;this.pendingMapLeases=[];Object.assign(this.skeletons,initial.assets);
            this.loadingProgress(83,'正在准备人物…');
            this.battle=new Battle(data.json,this.map,trial?'classic':'legacy',new WarriorProgression(trial?readProject(PROGRESSION_STORAGE_KEY,null):undefined));
            if(trial)this.progressionCleanup=this.battle.subscribeProgression(save=>{
                saveProject(PROGRESSION_STORAGE_KEY,save);
                this.refreshTopHud();
            });

            if(this.economy){
                this.battle.attachEconomy(this.economy,this.baseMap,this.mapDefinition.mode==='field'&&!this.mapDefinition.previewOnly&&this.monsterId==='mixed'&&!query.has('loot'));
            }
            this.outfitBack=outfit.json.backAccessory;
            this.outfits=outfit.json.outfits||[];
            this.defaultOutfitId=outfit.json.defaultId;
            this.weapons=(await this.load('data/weapon-catalog',JsonAsset)).json.weapons||[];
            const saved=trial?readProject('attributeTrial.equipment',{}):{};
            const appearance=(kind:'weapon'|'outfit')=>{
                if(this.economy)return this.economy.ownedItem(this.economy.equipped[kind])?.equipId;
                return restoredEquipmentItem(kind,saved[kind],this.equipmentItems,this.battle.progression.level)?.equipId;
            };
            const outfitId=appearance('outfit')||(!this.economy&&saved.outfit!==null&&query.get('outfit'))||this.defaultOutfitId;
            const weaponId=appearance('weapon')||(this.economy||saved.weapon===null?'':query.get('weapon')||this.weapons[0]?.id);
            if(this.outfits.length)await this.prepareAppearance('outfit',outfitId);
            else {
                this.skeletons.hero=await this.sceneArt.load('spine/human/human',sp.SkeletonData);
                if(this.outfitBack)this.sprites['outfit-back']=await this.sceneArt.load(this.outfitBack.texture+'/spriteFrame',SpriteFrame);
            }
            if(weaponId)await this.prepareAppearance('weapon',weaponId);
            // The explicit QA catalogue exposes synchronous switches for every authored appearance.
            if(query.get('test')==='1')await Promise.all([
                ...this.outfits.map(o=>this.prepareAppearance('outfit',o.id)),
                ...this.weapons.map(w=>this.prepareAppearance('weapon',w.id))
            ]);
            if(this.outfits.length)this.setOutfit(outfitId,false);
            if(weaponId)this.setWeapon(weaponId,false);

            const soundNames=combat?['hit','swing','hero-die','wolf-die']:[];
            if(this.mapDefinition.mode==='field'&&this.economy)soundNames.push('teleport-departure','teleport-arrival');
            await Promise.all(soundNames.map(async n=>this.clips[n]=await this.sceneArt.load('audio/'+n,AudioClip)));
            for(const name of ['hp','hp-red','hp-bg']){const f=this.sprites[name];f.insetLeft=3;f.insetRight=3;f.insetTop=2;f.insetBottom=2;}

            if(combat){
                const palette = await this.sceneArt.load('art/sword-light-palette', EffectAsset);
                this.swordEffects.prepare(this.sprites, palette);
            }
            this.createMap();
            this.loadingProgress(90,'正在准备界面…');
            // The economy path mounts actors after the saved loadout has been applied.
            if(!this.economy)this.restart(arrival,this.map.monsterSpawnSeed);

            if(this.testing)(window as any).__demo={snapshot:()=>this.battle.snapshot(),input:(x:number,y:number)=>this.battle.setInput(x,y),

                game:this, battle:this.battle, pause:(value:boolean)=>this.paused=value, restart:()=>this.restart()};

            (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus();

            // Legacy scene HUD is retired once; new popup nodes retain their own lifecycle.
            for(const node of this.hud.children)node.active=false;
            this.equipmentStore=new EquipmentStore(this.equipmentItems,this,recoveryStones,this.economy||undefined);
            const inventoryCatalog=inventoryAsset.json;
            this.equipmentIcons.register([...this.equipmentItems,...recoveryStones,...inventoryCatalog.items]);
            const inventoryKey=useTestSave?'project.qa.inventory.v1':'project.inventory.v1';
            this.inventory=new InventoryStore(inventoryCatalog.items,new Set([...this.equipmentItems,...recoveryStones].map(i=>i.id)),
                this.battle.attributeProfile==='classic'?'project.attributeTrial.inventory.v1':inventoryKey,storage);
            this.combatSettings=new CombatSettingsStore(this,storage);
            this.pauseController=new PauseController(this);
            const trialLoot=this.battle.attributeProfile==='classic'?new EquipmentLoot(this.map.seed):null;
            const dropIds=new Set(this.equipmentItems.filter(i=>i.kind!=='bloodstone').map(i=>i.id));
            this.equipmentDrops=await EquipmentDropEffects.create(this.objects,this.overlay,this.hud,{
                field:combat,hero:()=>({x:this.battle.hero.x*P,y:this.battle.hero.y*P}),scale:()=>sceneEffectDensity(),
                ...(trialLoot?{rollDrops:(id:number)=>trialLoot.died(id,ATTRIBUTE_TRIAL_LOOT,this.battle.characterAttributes.dropRateBonusBps,dropIds),
                    spawned:(id:number)=>trialLoot.spawned(id),resetLoot:()=>trialLoot.reset()}:this.economy?{rollDrops:()=>[]}:{})},this.equipmentIcons);
            const [strip,tabs,helmet,recycleIcon,navClose,hudTexture,counter,goldIcon,diamondIcon,vipBadge,settingsIcon,hammer,warningIcon,luckIcon,messageBand,orbTexture]=await Promise.all([
                this.load('art/navigation-copper-strip/texture',Texture2D),
                this.load('art/navigation-tab-art/texture',Texture2D),
                this.load('art/bottom-navigation/texture',Texture2D),
                this.load('art/nav-recycle-furnace-20261201/spriteFrame',SpriteFrame),
                this.load(POPUP_THEME.navigationClose,SpriteFrame),
                this.load('art/top-hud/texture',Texture2D),
                this.load(CURRENCY_ART.counter,SpriteFrame),
                this.load(CURRENCY_ART.gold,SpriteFrame),
                this.load(CURRENCY_ART.diamond,SpriteFrame),
                this.load('art/top-hud-vip-20261119/spriteFrame',SpriteFrame),
                this.load('art/top-hud-settings-20261127/spriteFrame',SpriteFrame),
                this.load(TOP_MESSAGE_ART.hammer,SpriteFrame),
                this.load(TOP_MESSAGE_ART.warning,SpriteFrame),this.load(TOP_MESSAGE_ART.luck,SpriteFrame),this.load(TOP_MESSAGE_ART.band,SpriteFrame),
                this.load('art/player-life-orb/texture',Texture2D),
            ]);
            this.bottomNavigation=new BottomNavigation(this.hud,strip,tabs,helmet,recycleIcon,navClose,page=>void this.openNavigationPage(page));
            this.lifeOrb=new PlayerLifeOrb(this.hud,orbTexture);
            this.topHud=new TopHud(this.hud,hudTexture,counter,goldIcon,diamondIcon,vipBadge,settingsIcon,
                ()=>this.openSoundSettings(),text=>this.messages.setPersistent(this.topHud,text,'warning'),
                this.sprites[BOSS_BADGE.art]);
            if(this.mapDefinition.mode==='field'&&this.mapDefinition.minimapTexture){
                const [terrain,skin,collapseTab]=await Promise.all([
                    this.load(this.mapDefinition.minimapTexture+'/spriteFrame',SpriteFrame),
                    this.load('art/combat-minimap/skin/texture',Texture2D),
                    this.load('art/combat-minimap/collapse-tab/spriteFrame',SpriteFrame),
                ]);
                if(this.cleanedUp||!this.isValid)return;
                this.minimap=new CombatMinimap(this.topHud.root,terrain,skin,collapseTab,()=>this.battle,()=>this.canUseFieldControls());
            }
            this.messages=new TopMessageToast(this.hud,{hammer,warning:warningIcon,luck:luckIcon,
                diamond:diamondIcon,gold:goldIcon,recycle:recycleIcon},messageBand);
            if(this.battle.attributeProfile==='classic')this.refreshTopHud();
            const keepFieldActions=()=>this.randomTeleportPending||!!this.randomScroll?.purchaseOpen;
            if(this.map.id!=='mengzhong')this.returnToTown=new ReturnToTown(this.hud,
                await this.load('art/teleport-gateway-20261115/spriteFrame',SpriteFrame),
                ()=>!this.paused&&!this.pauseController.inputBlocked&&this.battle.result==='playing',
                ()=>this.returnToMengzhong(),()=>this.bottomNavigation.height,this.messages,keepFieldActions);
            if(this.mapDefinition.mode==='field'){
                const [idle,active,rim]=await Promise.all([
                    this.load('art/auto-battle-idle/spriteFrame',SpriteFrame),
                    this.load('art/auto-battle-active/spriteFrame',SpriteFrame),
                    this.load('art/auto-battle-active-rim/spriteFrame',SpriteFrame)
                ]);
                if(this.cleanedUp||!this.isValid)return;
                this.autoBattleButton=new AutoBattleButton(this.returnToTown.root,idle,active,rim,
                    ()=>this.battle,()=>this.canUseFieldControls(),keepFieldActions);
            }
            this.popups=new PopupManager(this,this.equipmentStore,this.combatSettings,this.pauseController,this.messages,
                ()=>(window as any).__project.closeDebug(),
                (page,opener)=>this.bottomNavigation.setOverride(opener==='navigation'?page:null,()=>page==='recycle'?this.popups.close():this.popups.back()));
            this.settingsAssets=await this.popups.prepare(this.equipmentIcons);
            if(this.mapDefinition.mode==='field'&&this.economy){
                const [scroll,badges,warp]=await Promise.all([
                    this.load('art/random-teleport-scroll/spriteFrame',SpriteFrame),
                    this.load('art/random-scroll-badges/spriteFrame',SpriteFrame),
                    this.load('art/random-teleport-effect/texture',Texture2D),
                ]);
                if(this.cleanedUp||!this.isValid)return;
                this.randomTeleport=new RandomTeleportEffect(this.overlay,warp);
                const frames=this.popups.skin.frames;
                this.randomScroll=new RandomScrollControls(this.returnToTown.root,
                    {scroll,badges,gold:goldIcon,purple:frames.purple,template:this.settingsAssets},
                    this.economy,this.messages,()=>this.canUseFieldControls(),
                    ()=>this.useRandomScroll(),open=>this.setScrollPurchase(open),keepFieldActions);
            }
            this.loadingProgress(97,'即将进入地图…');
            if(combat)this.deathRecovery=await DeathRecoveryPopup.create(this.hud,this.messages,()=>this.economy?.wallet.yuanbao??null,
                async ()=>{if(this.map.id==='mengzhong')this.restart();else await this.returnToMengzhong();},
                ()=>this.reviveInPlace());
            if(this.economy){
                const refresh=()=>{
                    this.battle.refreshEconomy();this.refreshTopHud();this.topHud.setSaveError(false);
                    this.popups?.refresh();
                    this.worldMap?.refreshTravelCost();
                    this.deathRecovery?.refresh();
                    this.randomScroll?.refresh();
                };
                this.economyCleanup=this.economy.subscribe(refresh);refresh();this.restart(arrival,this.map.monsterSpawnSeed);
            }
            if(this.map.id==='mengzhong'){
                const canOpen=()=>this.economyReady&&!this.paused&&!this.pauseController.inputBlocked&&this.battle.result==='playing';
                this.npcDialogue=await MengzhongNpcDialogue.create(this.hud,this.objects,{
                    canOpen,changed:open=>this.setTownModal(open),
                    openFunction:(id,category)=>{
                    if(id==='bestiary'||id==='recycle'){this.popups.open(id,{origin:'npc'});return true;}
                    if(id==='strengthen'||id==='bloodstone'||id==='membership'||id==='weapon-luck'){
                        void this.popups.openTownFunction(id,{origin:'npc'});return true;
                    }if(id==='shop'&&(category==='weapon'||category==='armor'||category==='accessory')){void this.popups.openEquipmentShop(category);return true;}return false;}
                }, assetId=>this.isTownNpcVisible(this.map,assetId));
                this.worldMap=await MengzhongWorldMap.create(this.hud,this.objects,{
                    messages:this.messages,canOpen,wallet:()=>this.economy?.wallet||null,changed:open=>this.setTownModal(open),
                    canTravelTo:target=>this.mapCatalog.maps.some(map=>map.id===target),
                    travel:(target,cost,signal,name)=>this.switchMap(target,cost,true,signal,name)
                });
                try{this.economy?.finishTownRecovery();}
                catch(error){this.battle.economyError=String(error);}
            }
            this.mapSelection=new MapSelection(this,this.mapCatalog,this.mapDefinition,this.pauseController);
            await this.mapSelection.ready;
            this.debugCleanup=await installDebug(this,this.equipmentStore,this.combatSettings,this.pauseController);
            (window as any).__project.ui=this.popups;
            if(storage instanceof PlayerSaveStorage)storage.finishMigration();
            if(this.cloudSession){
                const session=this.cloudSession;let lastWarning='';
                const refresh=()=>{const warning=session.warning;if(lastWarning!==warning){
                    lastWarning=warning;this.messages.setPersistent(session,warning,'warning');}};
                this.cloudCleanup=session.subscribe(refresh);session.activate();refresh();
                if(session.restoredMessage){this.messages.show(this,session.restoredMessage);session.restoredMessage='';}
            }
            this.bindInput();this.alignHud();this.hud.active=true;this.veil?.destroy();
            const previewMonster=query.get('previewMonster');
            if(query.get('test')==='1'&&previewMonster)(window as any).__project.monsterTest.open(previewMonster);
            director.once(Director.EVENT_AFTER_DRAW,()=>{
                if(this.cleanedUp||this.switchingMap)return;
                if(incoming?.cost){
                    try{
                        const cost=incoming.cost;
                        if(cost.gold||cost.yuanbao||this.economy.pendingDefeat)this.economy.spendTravel(cost);
                    }catch(error){
                        this.hud.active=false;
                        window.gameLoading?.fail('H5-SAVE',error instanceof Error?error.message:'传送费用写入失败，请重试。');
                        return;
                    }
                    replacePageUrl(mapLocation,{});
                }
                this.economyReady=true;
                this.loadingProgress(100,'地图已就绪');
                window.gameLoading?.ready();
                (window as any).__demoReady=true;
            });
            if(!this.cloudSession&&!incoming&&projectStorageMode()!=='localStorage'){
                this.messages.show(this,'当前环境无法永久存档，刷新或退出后进度可能丢失',{icon:'warning'});
            }
        }catch(e){
            const saveFailure=e instanceof PlayerSaveError;
            if(this.veil){
                this.message.string=saveFailure?e.message:'资源加载失败，点击重试';
                tap(this.veil,()=>window.location.reload());
            }
            if(saveFailure)window.gameLoading?.fail('H5-SAVE',e.message,
                e instanceof AccountVerificationError?undefined:()=>this.cloudSession?.exportCopies()||exportPlayerSave(projectStorage()),
                this.cloudSession?.canRepair&&this.cloudSession.supportsCloud?()=>this.cloudSession.restoreCloud():undefined);
            else window.gameLoading?.fail('H5-SCENE');
            console.error('Forest initialization failed',e);
        }

    }

    private load<T extends Asset>(path:string,type:new(...args:any[])=>T):Promise<T>{return this.sceneArt.load(path,type);}

    private refreshTopHud() {
        if (!this.topHud) return;
        const progression = this.battle.progression;
        this.topHud.setValues({ ...this.economy?.wallet, experienceProgress: progression.progress });
        this.topHud.setRanks(progression.level, this.economy?.vip ?? 0);
    }

    private isTownNpcVisible(map:MapConfig,assetId:string){
        return map.scene?.hideTownNpcs!==true||map.scene.visibleTownNpcAssetIds?.includes(assetId)===true;
    }

    private async prepareMapScene(map:MapConfig,arrival=map.heroSpawn){
        if(!map.scene)return null;
        const pins=new Set<string>();
        if(map.id==='mengzhong'){
            pins.add('mengzhong-center-teleport-stone');
            const catalog=await this.load('data/mengzhong-npcs',JsonAsset);
            for(const npc of catalog.json.npcs){
                if(this.isTownNpcVisible(map,npc.assetId))pins.add(npc.assetId);
                for(const extra of npc.additionalHitAssetIds||[])pins.add(extra);
            }
        }
        const scene=new SharedMapScene(map.scene,pins);
        const x=clamp(arrival.x,-Math.max(0,map.width/2-360/P),Math.max(0,map.width/2-360/P));
        const y=clamp(arrival.y+2,-Math.max(0,map.height/2-640/P),Math.max(0,map.height/2-640/P));
        try{await scene.load(x*P,y*P);return scene;}catch(error){scene.destroy();throw error;}
    }

    public prepareAppearance(kind:'outfit'|'weapon',id:string):Promise<void>{
        const cache=this.appearanceArt[kind],previous=cache.get(id);
        if(previous)return previous.ready;
        const owner=new AssetScope();
        const ready=this.loadAppearance(kind,id,owner).then(()=>{
            if(this.cleanedUp||this.testing)return;
            const current=kind==='weapon'?this.weaponId:this.outfitId;
            const loaded=Array.from(cache.keys()).filter(key=>this.appearanceLoaded(kind,key));
            for(const old of loaded.filter(key=>key!==current&&key!==id).slice(0,Math.max(0,loaded.length-2))){
                cache.get(old).owner.close();
                cache.delete(old);
                if(kind==='weapon')delete this.weaponTextures[old];
                else {delete this.outfitSkeletons[old];delete this.outfitBackFrames[old];}
            }
        }).catch(error=>{owner.close();cache.delete(id);throw error;});
        cache.set(id,{owner,ready});
        return ready;
    }
    private async loadAppearance(kind:'outfit'|'weapon',id:string,owner:AssetScope){
        if(kind==='weapon'){
            const weapon=this.weapons.find(option=>option.id===id);
            if(!weapon)throw new Error('未知武器 '+id);
            const texture=await owner.load(weapon.texture+'/texture',Texture2D);
            if(!this.cleanedUp)this.weaponTextures[id]=texture;
        }else{
            const outfit=this.outfits.find(option=>option.id===id);
            if(!outfit)throw new Error('未知外观 '+id);
            const [skeleton,back]=await Promise.all([owner.load(outfit.skeleton,sp.SkeletonData),
                outfit.backAccessory?owner.load(outfit.backAccessory.texture+'/spriteFrame',SpriteFrame):Promise.resolve(null)]);
            if(!this.cleanedUp){this.outfitSkeletons[id]=skeleton;this.outfitBackFrames[id]=back;}
        }
    }
    appearanceLoaded(kind:'weapon'|'outfit',id:string){return !!(kind==='weapon'?this.weaponTextures[id]:this.outfitSkeletons[id]);}

    private setTownModal(open:boolean){
        this.pauseController.setModal('town-modal',open);
        if(open){
            (window as any).__project?.closeDebug();
            for(const node of [this.bottomNavigation?.root,this.topHud?.root])if(node){this.townHiddenHud.set(node,node.active);node.active=false;}
        }else{
            for(const [node,active]of this.townHiddenHud)if(node.isValid)node.active=active;
            this.townHiddenHud.clear();
            (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus();
        }
        (window as any).__project?.setPopupVisible(open||!!this.popups?.state.page);
    }

    private async returnToMengzhong(){
        if(this.map.id==='mengzhong'||this.switchingMap)return;
        await this.switchMap('mengzhong');
    }

    private setScrollPurchase(open:boolean){
        if(this.cleanedUp)return;
        this.pauseController.setModal('random-scroll-purchase',open);
        if(open){
            this.keys.clear();
            this.resetPointer();
            this.battle.setInput(0,0);
        }
        (window as any).__project?.setPopupVisible(open);
        if(!open)document.getElementById('GameCanvas')?.focus();
    }

    private async useRandomScroll(){
        if(!this.canUseFieldControls())return;
        const {destination,commit}=this.battle.prepareRandomScroll();
        const origin=this.actors.get(this.battle.hero.id).root.position;
        this.randomTeleportPending=true;
        this.pauseController.set('random-scroll-travel',true);
        this.randomTeleport.play(origin.x,origin.y,'departure');
        this.sound('teleport-departure',TELEPORT_SOUND_VOLUME);
        const departure=new Promise<void>(resolve=>setTimeout(resolve,RANDOM_TELEPORT_DEPARTURE_MS));
        let prepared:Awaited<ReturnType<SharedMapScene['prepareView']>>|undefined;
        try{
            const camera=this.cameraTarget(destination);
            prepared=await this.sharedMapScene?.prepareView(camera.x*P,camera.y*P);
            await departure;
            if(this.cleanedUp)return;
            commit();
            prepared?.show();
            this.consumeEvents();
            this.updateWorld(0,true);
            this.randomTeleport.play(destination.x*P,destination.y*P,'arrival');
            this.sound('teleport-arrival',TELEPORT_SOUND_VOLUME);
        }catch(error){
            if(this.cleanedUp)return;
            this.randomTeleport.stop();
            throw error;
        }finally{
            prepared?.release();
            this.randomTeleportPending=false;
            if(!this.cleanedUp)this.pauseController.set('random-scroll-travel',false);
        }
    }

    private async readTownMap(resource:string,ticket:object):Promise<MapConfig>{
        for(let attempt=0;;attempt++){
            const owner=new AssetScope();
            let timer:ReturnType<typeof setTimeout>;
            try{
                const timeout=new Promise<never>((_,reject)=>{
                    timer=setTimeout(()=>reject(new Error('回城读取地图超时')),TOWN_MAP_READ_TIMEOUT_MS);
                });
                const asset=await Promise.race([owner.load(resource,JsonAsset),timeout]);
                return asset.json as MapConfig;
            }catch(error){
                if(attempt>0||this.cleanedUp||this.mapSwitch!==ticket)throw error;
                this.loadingProgress(0,'正在重试回城…');
            }finally{
                clearTimeout(timer);
                owner.close();
            }
        }
    }

    private async switchMap(target:string,cost?:{gold:number;yuanbao:number},randomArrival=false,signal?:AbortSignal,destinationName?:string){
        if(signal?.aborted)return;
        if(this.switchingMap)throw new Error('正在切换地图');
        const ticket={};
        let travelVisible=false;
        this.mapSwitch=ticket;
        this.pauseController.set('map-switch',true);
        const release=()=>{
            if(this.mapSwitch!==ticket)return;
            this.mapSwitch=null;
            if(travelVisible)window.gameLoading?.ready();
            if(!this.cleanedUp)this.pauseController.set('map-switch',false);
        };
        signal?.addEventListener('abort',release,{once:true});
        let scene:SharedMapScene|null=null,monsters:ReturnType<DemoGame['acquireMapMonsters']>|null=null;
        try{
            const url=mapUrl(this.mapCatalog,target,window.location.href);
            if(cost){
                if(!this.economy)throw new Error('经济存档尚未就绪');
                if(this.economy.wallet.gold<cost.gold)throw new Error('金币不足');
                if(this.economy.wallet.yuanbao<cost.yuanbao)throw new Error('钻石不足');
            }
            // Validate and warm the target before charging or leaving the current scene.
            window.gameLoading?.travel(destinationName??resolveMap(this.mapCatalog,target).name);
            travelVisible=true;
            const selected=await loadConfiguredMap(this.mapCatalog,target,async resource=>target==='mengzhong'
                ? this.readTownMap(resource,ticket) : (await this.load(resource,JsonAsset)).json as MapConfig);
            if(signal?.aborted||this.cleanedUp)return;
            this.loadingProgress(12,'正在载入地图…');
            const map=approvedDisplayMap(selected.map);
            const arrival=randomArrival&&selected.definition.mode==='field'?new Battle(this.combatData,map).randomArrivalPoint(Math.random,this.economy):undefined;
            scene=await this.prepareMapScene(map,arrival);
            if(signal?.aborted||this.cleanedUp)return;
            this.loadingProgress(42,'正在准备地图角色…');
            monsters=this.acquireMapMonsters(map);await monsters.ready;
            if(signal?.aborted||this.cleanedUp)return;
            this.loadingProgress(60,'正在开启传送门…');
            await new Promise<void>((resolve,reject)=>director.preloadScene('Forest',error=>error?reject(error):resolve()));
            if(signal?.aborted||this.cleanedUp||!this.isValid)return;
            signal?.removeEventListener('abort',release);
            travelVisible=false;
            this.keys.clear();this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
            // Tear down UI subscriptions while their nodes are still alive; scene destruction
            // otherwise destroys child nodes before this component's onDestroy runs.
            DemoGame.incoming={id:target,url,cost,map:selected.map,scene,monsters,arrival};scene=null;monsters=null;
            this.onDestroy();
            (window as any).__demoReady=false;
            const launched=director.loadScene('Forest',error=>{if(error)window.gameLoading?.fail('H5-SCENE');});
            if(!launched)window.gameLoading?.fail('H5-SCENE');
        }finally{
            signal?.removeEventListener('abort',release);
            scene?.destroy();monsters?.leases.forEach(l=>l.release());release();
        }
    }

    async openSoundSettings(){
        if(!this.economyReady||this.settingsOpen||this.paused||this.switchingMap||this.battle.result==='defeat'||this.townModalOpen)return;
        if(this.pauseController.inputBlocked&&!this.popups?.state.page)return;
        if(this.popups?.state.page)this.popups.close();
        const hasCloud=!!this.cloudSession&&(this.cloudSession.supportsCloud||this.cloudSession.hasRestoreHistory());
        if(this.soundSettings){
            if(this.soundSettings.hasCloudEntry===hasCloud){this.soundSettings.open();return;}
            this.soundSettings.destroy();this.soundSettings=null;
        }
        this.settingsLoading=true;
        this.pauseController.setModal('settings',true);
        try{
            const loadArt=(name:string)=>this.load('art/save-receipt-20261129/'+name+'/spriteFrame',SpriteFrame);
            const [gift,cloudArt,announcement,qqArt]=await Promise.all([
                this.cloudSession?loadArt('gift'):null,
                hasCloud?loadArt('upload'):undefined,
                this.load('data/game-announcement',JsonAsset).then(asset=>readAnnouncement(asset.json),()=>readAnnouncement(null)),
                this.load('art/announcement-qq/spriteFrame',SpriteFrame).catch(()=>undefined),
            ]);
            if(this.cleanedUp||!this.isValid||this.deathRecovery?.root.active||this.switchingMap)return;
            this.soundSettings=new SoundSettingsPopup(this.hud,this.settingsAssets,()=>this.muted,()=>this.toggleMuted(),open=>{
                this.pauseController.setModal('settings',open);
                (window as any).__project?.setPopupVisible(open);
            },this.economy?code=>this.redeemGiftCode(code):null,this.messages,this.cloudSession,
                gift?{gift,cloud:cloudArt}:undefined,announcement,qqArt);
            this.soundSettings.open();
        }catch{
            if(!this.cleanedUp)this.messages.show(this,'设置加载失败，请重试',{icon:'warning'});
        }finally{
            this.settingsLoading=false;
            if(!this.cleanedUp&&!this.soundSettings?.root.active)this.pauseController.setModal('settings',false);
        }
    }
    private redeemGiftCode(code:string){
        try{
            const reward=this.economy.redeemGiftCode(code);
            this.messages.showReward(this,reward);
            return true;
        }catch(error){
            this.messages.show(this,error instanceof Error?error.message:'兑换失败，请重试',{icon:'warning'});
            return false;
        }
    }

    openNavigationPage(page:PopupPage,presentation?:PopupPresentation){
        if(this.settingsOpen||this.randomScroll?.purchaseOpen||this.randomTeleportPending)return;
        if(this.battle?.result==='defeat')return;
        if(isNavigationPage(page))return this.popups?.open(page,presentation??this.bottomDockedPopup,'navigation');
        return this.popups?.open(page,presentation);
    }
    openPopup(page:PopupPage,presentation:PopupPresentation={}){
        if(this.settingsOpen||this.randomScroll?.purchaseOpen||this.randomTeleportPending)return;
        if(this.battle?.result==='defeat')return;
        return this.popups?.open(page,presentation);
    }

    private alignHud(){
        const camera=this.canvas.getComponent(Canvas).cameraComponent;if(!camera.camera)return;
        const height=camera.orthoHeight*2,width=height*camera.camera.aspect,t=this.hud.getComponent(UITransform);
        if(Math.abs(t.width-width)>.01||Math.abs(t.height-height)>.01)t.setContentSize(width,height);
        // The orb reads the navigation height; both must use the same HUD size this frame.
        this.bottomNavigation?.alignToScreen();
        this.lifeOrb?.sync(this.battle.hero,this.bottomNavigation.height,
            !this.switchingMap&&(!this.pauseController.inputBlocked||!!this.deathRecovery?.root.active||!!this.randomScroll?.purchaseOpen||this.randomTeleportPending));
        this.deathRecovery?.layout();
        this.soundSettings?.layout();
    }

    private loadMonster(source:string):Promise<sp.SkeletonData>{return this.load(source+'Pixels',sp.SkeletonData);}

    private makeNode(name:string,parent:Node,x=0,y=0,w=0,h=0){

        const n=new Node(name);n.layer=Layers.Enum.UI_2D;parent.addChild(n);n.setPosition(x,y);n.addComponent(UITransform).setContentSize(w,h);return n;

    }

    private setupCanvas(){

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

    private panel(name:string,parent:Node,x:number,y:number,w:number,h:number,color:Color,radius=16){

        const n=this.makeNode(name,parent,x,y,w,h);const g=n.addComponent(Graphics);g.fillColor=color;g.roundRect(-w/2,-h/2,w,h,radius);g.fill();return n;

    }

    private text(name:string,parent:Node,content:string,x:number,y:number,size=22,color=new Color(255,247,219),width=500){

        const n=this.makeNode(name,parent,x,y,width,size*2.8);const l=n.addComponent(Label);l.string=content;l.fontSize=size;l.lineHeight=size*1.35;

        l.fontFamily='Microsoft YaHei';l.color=color;l.horizontalAlign=Label.HorizontalAlign.CENTER;l.verticalAlign=Label.VerticalAlign.CENTER;

        l.isBold=true;l.enableOutline=true;l.outlineColor=new Color(29,42,26,230);l.outlineWidth=2;return l;

    }

    private sprite(name:string,parent:Node,key:string,x:number,y:number,w?:number,h?:number){

        const f=this.sprites[key],n=this.makeNode(name,parent,x,y,w??f.originalSize.width,h??f.originalSize.height);

        const s=n.addComponent(Sprite);s.spriteFrame=f;s.sizeMode=Sprite.SizeMode.CUSTOM;

        n.getComponent(UITransform).setContentSize(w??f.originalSize.width,h??f.originalSize.height);return s;

    }

    private showLoading(content:string){

        this.veil=this.panel('Loading',this.canvas,0,0,720,1280,new Color(30,44,30),0);

        this.message=this.text('LoadingText',this.veil,content,0,0,25,new Color(255,241,213));

    }

    private loadingProgress(percent:number,message:string){
        if(this.message?.isValid)this.message.string=message;
        window.gameLoading?.progress(percent,message);
    }

    private createMap(){
        if(this.mapDefinition.background){
            const [r,g,b]=this.mapDefinition.background;
            this.canvas.getComponent(Canvas).cameraComponent.clearColor=new Color(r,g,b,255);
        }
        if(this.sharedMapScene){this.sharedMapScene.render(this.ground,this.objects);return;}
        const n=this.makeNode('GreenGround',this.ground,0,0,48*P,48*P);
        const g=n.addComponent(Graphics);g.fillColor=new Color(76,154,69);g.rect(-24*P,-24*P,48*P,48*P);g.fill();
    }
    private actorDisplayScale(kind?:MonsterOption['id']|'hero'){return actorPixelDensity(kind);}
    private heroDisplayScale(){return this.actorDisplayScale('hero');}

    private monsterBodyWidth(unit:Unit,actor:ActorView){
        const pixels=this.monsterPixels[unit.kind];
        return pixels?pixels.width*this.actorDisplayScale(unit.kind):actor.shadow.getComponent(UITransform).width;
    }

    private updateTargetRing(dt=0){
        const target=this.battle.lockedTarget,actor=target?this.actors.get(target.id):null;
        if(!actor){
            if(this.targetRing)this.targetRing.root.active=false;
            return;
        }
        if(!this.targetRing){
            const root=this.makeNode('TargetLockRing',this.world);
            root.setSiblingIndex(this.objects.getSiblingIndex());
            // Rotate in ground space before the parent flattens the perspective.
            root.setScale(1,.34,1);
            const arcs=this.makeNode('Arcs',root).addComponent(Graphics);
            this.targetRing={root,arcs};
        }
        const {root,arcs}=this.targetRing,{x,y}=actor.root.position;
        const anchor=BOSS_TARGET_RING_ANCHORS[target.kind];
        const scale=actor.body.scale;
        root.setPosition(x+(anchor?anchor[0]*scale.x:actor.shadow.position.x),y+(anchor?anchor[1]*scale.y:0));
        arcs.node.angle=root.active?(arcs.node.angle-dt*360/TARGET_RING_TURN_SECONDS)%360:0;
        root.active=true;
        // The authored shadow measures the footprint, excluding tails and weapons.
        const footprint=actor.shadow.getComponent(UITransform).width;
        const radius=clamp(footprint*.78+6,22,90);
        if(radius===this.targetRingRadius)return;
        this.targetRingRadius=radius;
        arcs.clear();
        const thickness=clamp(radius*.19,9,17),center=radius-thickness/2;
        for(const arc of TARGET_RING_ARCS){
            const width=thickness*arc.width;
            this.fillTargetArc(arcs,center,arc.start,arc.end,width+4,TARGET_RING_EDGE);
            this.fillTargetArc(arcs,center,arc.start,arc.end,width,arc.body);
            this.fillTargetArc(arcs,center+width*.26,arc.start+2,arc.end-2,width*.29,arc.highlight);
        }
    }

    private fillTargetArc(graphics:Graphics,radius:number,start:number,end:number,width:number,color:Color){
        const steps=30;
        const point=(step:number,side:number)=>{
            const t=step/steps,angle=(start+(end-start)*t)*Math.PI/180;
            const tapered=radius+side*width/2*Math.pow(Math.sin(Math.PI*t),.72);
            return [tapered*Math.cos(angle),tapered*Math.sin(angle)] as const;
        };
        graphics.fillColor=color;
        graphics.moveTo(...point(0,1));
        for(let step=1;step<=steps;step++)graphics.lineTo(...point(step,1));
        for(let step=steps-1;step>0;step--)graphics.lineTo(...point(step,-1));
        graphics.close();
        graphics.fill();
    }

    private createActor(u:Unit){

        const root=this.makeNode(u.kind+'-'+u.id,this.objects,u.x*P,u.y*P);

        const generated=u.kind==='templeGuard'||u.kind==='giantScytheSpider'||u.kind==='fireLizard'||u.kind==='niumoGuard'||u.kind==='niutoumo'||u.kind==='corpseKing'||u.kind==='womaWarlord'||u.kind==='womaGuard'||u.kind==='huangquanLeader'||u.kind==='scorpion'||u.kind==='fireDragonGod'||u.kind==='demonDragonBladesman'||u.kind==='womaLeader'||u.kind==='magicDragonLord'||u.kind==='zumaLeader'||u.kind==='blackMaggot'||u.kind==='centipede'||u.kind==='sheep'||u.kind==='giantWorm'||u.kind==='flowerKissSpider'||u.kind==='evilCentipede'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='niumoKing'||u.kind==='redSnake'||u.kind==='chicken'||u.kind==='deer'||u.kind==='zumaStatue'||u.kind==='orc'||u.kind==='womaWarrior'||u.kind==='scarecrow'||u.kind==='hongmoPigGuard'||u.kind==='hongmoLeader'||u.kind==='bloodZombie'||u.kind==='demonDragonBruiser'||u.kind==='wolf'||u.kind==='redBoar'||u.kind==='zumaGuardian'||u.kind==='whiteBoar'||u.kind==='blackBoar'||u.kind==='scorpionSnake'||u.kind==='hookCat';

        const pixels=this.monsterPixels[u.kind],displayScale=this.actorDisplayScale(u.kind),ratio=sceneEffectDensity(displayScale),shadowWidth=pixels?pixels.shadowWidth*displayScale:55*ratio;

        const shadow=this.sprite('Shadow',root,'shadow',0,u.kind==='hero'?-3:0,shadowWidth,pixels?Math.min(18*ratio,shadowWidth*.14):25*ratio).node;

        shadow.addComponent(UIOpacity).opacity=generated?155:130;

        const body=this.makeNode('Spine',root);
        const skeleton=u.kind==='hero'?createOutfitSkeleton(body,this.skeletons.hero):body.addComponent(sp.Skeleton);
        if(u.kind!=='hero')skeleton.skeletonData=this.skeletons[u.kind];

        // Original atlases use PMA; generated monster pixels retain straight alpha.

        skeleton.premultipliedAlpha=!generated;
        if(u.kind==='hero')configureHeroAttack(skeleton);
        skeleton.setAnimation(0,'idle',true);

        if(u.kind==='hero')this.applyWeapon(skeleton);

        if(u.kind==='hero'&&this.outfitBack){

            const back=this.makeNode('OutfitBackAccessory',root);back.setSiblingIndex(body.getSiblingIndex());

            back.addComponent(OutfitBackAccessory).configure(body,skeleton,this.sprites['outfit-back'],this.outfitBack);

        }

        // Use the authored overhead HP anchor; the legacy fallback crossed the hero torso.
        const heroBarY=(skeleton.findBone('xuetiao')?.worldY||300)*displayScale+8*ratio;
        const barY=u.kind==='hero'?heroBarY:pixels?pixels.height*displayScale+14:91*ratio,health=this.makeNode('Health',root,0,barY,65,8);

        health.active=u.hp>0;

        this.sprite('BG',health,'hp-bg',0,0,68,9).type=Sprite.Type.SLICED;const bar=this.sprite('Fill',health,u.kind==='hero'?'hp':'hp-red',-32,0,64,6);

        bar.type=Sprite.Type.SLICED;bar.node.getComponent(UITransform).anchorX=0;

        const catalogName=this.monsterCatalogOptions.find(option=>option.id===u.kind)?.name;
        const actorName=catalogName??NON_CATALOG_NAMES[u.kind]??u.kind;
        const category=MONSTER_TEMPLATES[u.kind]?.category;
        const isBoss=category==='boss';
        const nameSize=isBoss?17:category==='normal'?14:13;
        const nameY=barY+(isBoss?22:18);
        const label=this.text('Name',root,actorName,0,nameY,nameSize,u.kind==='hero'?new Color(240,233,180):new Color(247,213,166),100);
        let damageAnchorY=nameY;
        if(isBoss){
            label.color=new Color(255,246,230);
            label.outlineColor=new Color(29,18,14);
            this.sprite('BossBadge',label.node,BOSS_BADGE.art,0,BOSS_BADGE.aboveName,BOSS_BADGE.width,BOSS_BADGE.height);
            damageAnchorY+=BOSS_BADGE.aboveName+BOSS_BADGE.height/2;
        }

        label.node.active=u.kind!=='hero'&&u.hp>0;

        if (u.kind === 'hero') {
            const effects = this.makeNode('SwordEffects', root);
            // Draw with the hero, but keep the map origin for weapon poses and released waves.
            const alignToMap = () => effects.setPosition(-root.position.x, -root.position.y);
            alignToMap();
            root.on(Node.EventType.TRANSFORM_CHANGED, alignToMap);
            this.swordEffectLayer = effects;
        }

        const view:ActorView={root,body,shadow,skeleton,health,bar,label,damageAnchorY,animation:'idle',deathAge:0,hitAge:0};

        if(generated)skeleton.setMix('attack','idle',(u.kind==='bloodZombie'||u.kind==='zumaLeader'||u.kind==='huangquanLeader'||u.kind==='scarecrow'||u.kind==='deer'||u.kind==='niumoKing'||u.kind==='scorpion'||u.kind==='womaLeader'||u.kind==='centipede'||u.kind==='evilCentipede'||u.kind==='zumaGuardian')?0:.06);
        if(u.kind!=='hero'){
            if(u.kind==='zumaStatue'){skeleton.setMix('idle','move',.08);skeleton.setMix('move','idle',.08);}
        }

        this.bindAnimationListeners(view);

        root.addComponent(UIOpacity);this.actors.set(u.id,view);this.face(u,view);
        return view;

    }

    private removeActor(id:number,actor:ActorView){
        const skeleton=actor.skeleton;
        skeleton.setStartListener(null);skeleton.setCompleteListener(null);skeleton.clearTracks();skeleton.skeletonData=null;
        actor.root.active=false;actor.root.removeFromParent();actor.root.destroy();
        this.actors.delete(id);
    }

    private updateFieldActorWindow(){
        const camera=this.canvas.getComponent(Canvas).cameraComponent;
        const halfHeight=camera.orthoHeight/P,halfWidth=camera.camera?halfHeight*camera.camera.aspect:view.getVisibleSize().width/(2*P);
        // Tile streaming can hold the displayed camera short of its requested position.
        const centerX=-this.world.position.x/P,centerY=-this.world.position.y/P;
        for(const unit of this.battle.units){
            if(unit.kind==='hero')continue;
            const actor=this.actors.get(unit.id);
            const padding=this.actorViewPadding+(actor?3:0);
            if(Math.abs(unit.x-centerX)>halfWidth+padding||Math.abs(unit.y-centerY)>halfHeight+padding){
                if(actor)this.removeActor(unit.id,actor);
                continue;
            }
            const started=this.actorActionTime.get(unit);
            const age=started===undefined?Infinity:Math.max(0,this.actorViewTime-started);
            if(unit.hp<=0&&(actor?.deathAge??age)>=(CORPSE_FADE_END[unit.kind]??1.8)){
                if(actor)this.removeActor(unit.id,actor);
                continue;
            }
            if(actor)continue;
            const mounted=this.createActor(unit);
            if(unit.hp<=0||unit.state==='attack'){
                const dying=unit.hp<=0;
                const track=this.play(unit,dying?'die':'attack',false);
                if(Number.isFinite(age))track.trackTime=Math.min(track.animationEnd,age*track.timeScale);
                if(dying){mounted.deathAge=age;mounted.label.node.active=false;}
            }
            mounted.skeleton.paused=this.paused;
        }
    }

    private bindAnimationListeners(view:ActorView){

        const skeleton=view.skeleton;

        skeleton.setStartListener(entry=>{if(entry.trackIndex===0)view.animation=entry.animation.name;});

        skeleton.setCompleteListener(entry=>{if(entry.trackIndex===1)skeleton.clearTrack(1);});

    }

    /** Replace only the hero's render assets; battle state and animation phase continue. */

    public setOutfit(id:string,updateUrl=true){

        const index=this.outfits.findIndex(o=>o.id===id),option=this.outfits[index];if(!option)return false;
        const ticket=++this.appearanceRequest.outfit;
        if(!this.outfitSkeletons[id])return this.prepareAppearance('outfit',id).then(()=>!this.cleanedUp&&ticket===this.appearanceRequest.outfit&&this.setOutfit(id,updateUrl));

        this.outfitPage=Math.floor(index/this.outfitPageSize);

        if(id===this.outfitId){return true;}

        this.outfitId=id;this.skeletons.hero=this.outfitSkeletons[id];this.outfitBack=option.backAccessory;

        this.sprites['outfit-back']=this.outfitBackFrames[id];

        const v=this.actors.get(0);

        if(v){

            const old=v.skeleton.getCurrent(0);

            const outgoing=old?.mixingFrom;
            const recovery=old?.animation.name==='idle'&&isHeroAttack(outgoing?.animation.name)&&old.mixTime<old.mixDuration
                ?{name:outgoing.animation.name,time:outgoing.trackTime,end:outgoing.animationEnd,speed:outgoing.timeScale,mixTime:old.mixTime,mixDuration:old.mixDuration}:null;
            const pose=old?{name:old.animation.name,time:old.trackTime,loop:old.loop,end:old.animationEnd,nextDelay:old.next?.delay,trackSpeed:old.timeScale,recovery}:null;

            const paused=v.skeleton.paused;

            v.skeleton.setStartListener(null);v.skeleton.setCompleteListener(null);

            v.skeleton.clearTracks();

            for(const child of [...v.root.children])if(child.name==='OutfitBackAccessory'){

                child.active=false;child.removeFromParent();child.destroy();

            }

            v.skeleton=replaceOutfitSkeleton(v.skeleton,this.skeletons.hero);
            v.body=v.skeleton.node;

            configureHeroAttack(v.skeleton);

            if(pose){

                if(pose.recovery){
                    const from=v.skeleton.setAnimation(0,pose.recovery.name,false);
                    from.trackTime=pose.recovery.time;from.animationEnd=pose.recovery.end;from.timeScale=pose.recovery.speed;
                    v.skeleton.updateAnimation(0);
                }
                const entry=v.skeleton.setAnimation(0,pose.name,pose.loop);entry.trackTime=pose.time;entry.animationEnd=pose.end;entry.timeScale=pose.trackSpeed;
                if(pose.recovery){entry.mixDuration=pose.recovery.mixDuration;entry.mixTime=pose.recovery.mixTime;}

                if(isHeroAttack(pose.name))v.skeleton.addAnimation(0,'idle',true,pose.nextDelay??HERO_ATTACK_SECONDS);

                v.animation=pose.name;

            }else {v.skeleton.setAnimation(0,'idle',true);v.animation='idle';}

            v.skeleton.updateAnimation(0);
            v.skeleton.paused=paused;

            this.bindAnimationListeners(v);

            this.applyWeapon(v.skeleton);

            if(this.outfitBack){

                const back=this.makeNode('OutfitBackAccessory',v.root);back.setSiblingIndex(v.body.getSiblingIndex());

                back.addComponent(OutfitBackAccessory).configure(v.body,v.skeleton,this.sprites['outfit-back'],this.outfitBack);

            }

        }

        

        if(updateUrl&&typeof window!=='undefined'){

            const url=new URL(window.location.href);url.searchParams.set('outfit',id);replacePageUrl(url,null);

        }

        return true;

    }

    /** Swap the texture on the existing weighted attachment; keep tracks and battle state. */

    public setWeapon(id:string,remember=true){

        const index=this.weapons.findIndex(weapon=>weapon.id===id);

        if(id&&index<0)return false;
        const ticket=++this.appearanceRequest.weapon;
        if(id&&!this.weaponTextures[id])return this.prepareAppearance('weapon',id).then(()=>!this.cleanedUp&&ticket===this.appearanceRequest.weapon&&this.setWeapon(id,remember));

        if(id!==this.weaponId){

            this.weaponId=id;

            const hero=this.actors.get(0);if(hero)this.applyWeapon(hero.skeleton);

        }

        if(index>=0)this.weaponPage=Math.floor(index/this.weaponPageSize);

        

        if(remember){

            const url=new URL(window.location.href);if(id)url.searchParams.set('weapon',id);else url.searchParams.delete('weapon');

            replacePageUrl(url,null);

            try{this.saveStorage.setItem(this.map?.id==='attributeTrial'?'project.attributeTrial.weapon':'project.weapon',id);}catch{/* The URL still preserves selection. */}

            

        }

        return true;

    }

    public applyWeapon(skeleton:sp.Skeleton){
        bindOutfitWeapon(skeleton,this.weaponTextures[this.weaponId]);
    }

    public acquireMonsterPreview(option:MonsterOption):MonsterLease {
        if(!option.skeleton)throw new Error('Missing monster skeleton: '+option.id);
        return acquireMonster(option.skeleton+'Pixels');
    }
    public monsterMemoryOwners(){return monsterLeaseSnapshot();}
    private acquireMapMonsters(map:MapConfig){
        const assets:Record<string,sp.SkeletonData>={};
        const options=this.monsterCatalogOptions.filter(m=>m.skeleton&&!m.previewOnly&&m.spawnKey&&Array.isArray(map[m.spawnKey])&&map[m.spawnKey].length>0);
        const leases=options.map(m=>this.acquireMonsterPreview(m));
        const ready=Promise.all(leases.map((l,i)=>l.ready.then(asset=>{assets[options[i].id]=asset;})));
        return {leases,ready,assets};
    }

    private async restoreMonsterChoice(requested:string|null){
        if(this.mapDefinition.mode==='safe'||this.map.id==='monsterShowcase'){this.monsterId='mixed';return;}

        const params=new URLSearchParams(window.location.search);let saved:string|null=null,tab:string|null=null;

        try{saved=this.saveStorage.getItem('project.monster');tab=this.saveStorage.getItem('project.catalogTab');}catch{/* URL selection still works. */}

        this.itemMenuMode=params.get('spawn')==='all'?'monster':tab==='monster'||tab==='outfit'?tab:'weapon';

        const option=this.monsters.find(m=>m.id===requested)||(this.mapDefinition.mode==='arena'?this.monsters.find(m=>m.id===saved):null)||this.monsters.find(m=>m.id==='mixed');
        this.map=mapForMonster(this.baseMap,option);this.monsterId=option.id;this.monsterSpawnMode='all';
        this.monsterPage=Math.max(0,Math.floor(this.monsters.findIndex(m=>m.id===this.monsterId)/this.monsterPageSize));

    }

    /** Each click starts a fresh round with the chosen kind at the camp's existing positions. */

    public async setMonster(id:string,remember=true):Promise<boolean>{
        if(this.map.id==='attributeTrial'||this.map.id==='monsterShowcase')return false;
        if(this.mapDefinition.mode==='safe')return false;

        const option=this.monsters.find(m=>m.id===id);if(!option)return false;

        const request=++this.monsterRequest;this.monsterPending=id;this.monsterError=false;
        this.pendingMapLeases.forEach(l=>l.release());
        const nextMap=mapForMonster(this.baseMap,option),pending=this.acquireMapMonsters(nextMap);
        this.pendingMapLeases=pending.leases;let committed=false;

        

        try{

            await pending.ready;
            if(request!==this.monsterRequest||this.monsterDisposed)return false;
            const map=nextMap,battle=new Battle(this.combatData,map);
            const oldLeases=this.mapLeases;
            Object.assign(this.skeletons,pending.assets);
            this.map=map;this.battle=battle;this.monsterId=id;this.monsterSpawnMode='all';
            if(this.economy){battle.attachEconomy(this.economy,this.baseMap,this.mapDefinition.mode==='field'&&!this.mapDefinition.previewOnly&&id==='mixed'&&!new URLSearchParams(window.location.search).has('loot'));this.equipmentStore?.sync();this.combatSettings?.sync();}

            this.monsterPage=Math.floor(this.monsters.findIndex(m=>m.id===id)/this.monsterPageSize);

            this.restart();
            this.mapLeases=pending.leases;this.pendingMapLeases=[];committed=true;
            for(const key of Object.keys(this.skeletons))if(key!=='hero'&&!pending.assets[key])delete this.skeletons[key];
            oldLeases.forEach(l=>l.release());

            if(remember){

                const url=new URL(window.location.href);url.searchParams.set('monster',id);url.searchParams.set('spawn','all');

                replacePageUrl(url,null);

                try{this.saveStorage.setItem('project.monster',id);}catch{/* The URL retains selection. */}

            }

            return true;

        }catch(error){

            if(request===this.monsterRequest){this.monsterError=true;console.error('Monster generation failed',error);}

            return false;

        }finally{

            if(!committed)pending.leases.forEach(l=>l.release());
            if(request===this.monsterRequest){this.monsterPending='';this.pendingMapLeases=[];}

        }

    }

    private face(u:{kind:MonsterOption['id']|'hero';facing:number},v:ActorView){

        const forward=(u.kind==='fireLizard'||u.kind==='dragonMoth'||u.kind==='giantScytheSpider'||u.kind==='templeGuard'||u.kind==='niumoGuard'||u.kind==='niutoumo'||u.kind==='corpseKing'||u.kind==='demonDragonBruiser'||u.kind==='deer'||u.kind==='orc'||u.kind==='evilCentipede'||u.kind==='womaWarlord'||u.kind==='whiteBoar'||u.kind==='womaGuard'||u.kind==='redBoar'||u.kind==='zumaLeader'||u.kind==='huangquanLeader'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='flowerKissSpider'||u.kind==='fireDragonGod'||u.kind==='zumaStatue'||u.kind==='demonDragonBladesman'||u.kind==='magicDragonLord'||u.kind==='hero'||u.kind==='sheep'||u.kind==='redSnake'||u.kind==='zumaGuardian'||u.kind==='niumoKing')?1:-1;

        const displayScale=this.actorDisplayScale(u.kind);

        v.body.setScale(displayScale*u.facing*forward,displayScale,1);

        const pixels=this.monsterPixels[u.kind];

        if(pixels)v.shadow.setPosition(pixels.shadowX*v.body.scale.x,0);

    }

    /** Frame the complete native motion range by moving the preview camera. */

    public frameMonsterPreview(u:Unit){

        const v=this.actors.get(u.id),bounds=this.monsterPixels[u.kind]?.previewBounds;if(!v||!bounds)return;

        const scale=this.actorDisplayScale(u.kind),width=(bounds[2]-bounds[0])*scale,height=(bounds[3]-bounds[1])*scale;

        const zoom=Math.min(1,600/width,950/height);

        const x=v.root.position.x+(bounds[0]+bounds[2])*.5*v.body.scale.x;

        const y=v.root.position.y+(bounds[1]+bounds[3])*.5*scale;

        this.world.setScale(zoom,zoom,1);this.world.setPosition(-x*zoom,-y*zoom);

    }

    private play(u:Unit,name:string,loop:boolean){
        if(u.kind==='hero'&&name==='attack')name=heroAttackName();
        const v=this.actors.get(u.id);
        if(!v)return;
        const current=v.skeleton.getCurrent(0);
        if(loop&&current?.animation.name===name&&current.loop)return current;

        if(name==='die')v.skeleton.clearTrack(1);
        const leavingIdle=current?.animation.name==='idle';
        v.animation=name;
        const entry=v.skeleton.setAnimation(0,name,loop);
        if(u.kind!=='hero'){
            if(leavingIdle&&u.target===this.battle.hero.id&&this.battle.hero.hp>0)entry.mixDuration=0;
            if(name==='attack'){
                // Finish chase interpolation before the first attack frame.
                v.root.setPosition(u.x*P,u.y*P);
                entry.timeScale=monsterAttackPlaybackRate(u.kind);
            }
        }

        if(u.kind==='hero'&&isHeroAttack(name)){
            entry.animationEnd=HERO_ATTACK_SECONDS;
            entry.timeScale=heroAttackPlaybackRate(u.castSpeedBps);v.skeleton.addAnimation(0,'idle',true,HERO_ATTACK_SECONDS);
        }

        return entry;
    }

    private toggleMuted(){
        this.muted=!this.muted;
        if(this.muted){
            for(const voice of this.busyVoices){voice.volume=0;voice.stop();}
            this.busyVoices.clear();
        }
        try{projectStorage().setItem('project.sound.muted',JSON.stringify(this.muted));}
        catch{this.messages.show(this,'声音设置仅在本次游戏生效',{icon:'warning'});}
    }

    private sound(name:string,volume=.32*(name==='hit'?.22:.35)){
        const clip=this.clips[name];
        if(!this.audioReady||this.muted||!clip)return;
        // One-shots cannot be silenced after launch. Keep each overlapping voice stoppable.
        let voice=this.soundVoices.find(source=>!this.busyVoices.has(source));
        if(!voice){
            if(this.soundVoices.length>=AudioSource.maxAudioChannel){
                voice=this.busyVoices.values().next().value;
                voice.stop();this.busyVoices.delete(voice);
            }else{
                voice=this.node.addComponent(AudioSource);voice.playOnAwake=false;this.soundVoices.push(voice);
            }
        }
        this.busyVoices.add(voice);voice.clip=clip;voice.volume=volume;voice.play();
    }

    private consumeEvents(){
        let fieldSpawn=false;
        for(const e of this.battle.events)if(e.type==='spawn'){
            this.equipmentDrops?.enemySpawned(e.unit);
            const old=this.actors.get(e.unit);
            if(old)this.removeActor(e.unit,old);
            if(this.streamFieldActors)fieldSpawn=true;
            else this.createActor(this.battle.units[e.unit]);
        }
        if(fieldSpawn)this.updateFieldActorWindow();


        for(const e of this.battle.events){const u=this.battle.units[e.unit],v=this.actors.get(e.unit);
            if(this.streamFieldActors&&(e.type==='attack'||e.type==='death'))this.actorActionTime.set(u,this.actorViewTime);

            if(e.type==='experience')this.equipmentDrops?.feed.notifyRewards('trial-experience-'+this.experienceSerial++,[{kind:'experience',amount:e.amount}]);

            if(e.type==='attack'){

                this.play(u,'attack',false);

                if(u.kind==='hero'){

                    this.sound('swing');

                    if(e.ability==='liehuo')this.spawnLiehuoFx(e.origin,e.direction);

                    else if(e.ability==='kaitian'||e.ability==='zhuri')this.spawnSwordFx(e.ability,e.origin,e.direction);

                    else if(e.gongshaEnabled||e.cishaEnabled)this.spawnGongshaFx(e.origin,e.direction,!!e.gongshaEnabled,!!e.cishaEnabled);

                }

            }

            if(e.type==='attack-release'&&u.kind==='hero')this.lockReleasedSwordFx();

            if(e.type==='attack-cancel'&&u.kind==='hero'){this.swordEffects.clear();}

            if(e.type==='hit'){

                const target=this.battle.units[e.target],tv=this.actors.get(e.target);
                if(u.kind==='hero'&&e.amount>0&&MONSTER_TEMPLATES[target.kind]?.category==='boss')
                    this.lastHitBoss=target;
                if(tv){tv.hitAge=.12;this.floatingDamage(target,e.amount,e.critical);this.hitFx(target);}
                this.sound('hit');

            }

            if(e.type==='death'){
                if(u.kind!=='hero'){
                    if(this.economy){if(e.reward){
                        const recycled=e.reward.autoRecycled;
                        this.equipmentDrops?.spawnRewards(e.reward.items,{x:u.x*P,y:u.y*P},recycled?.items,
                            recycled?()=>this.messages?.showRecycleReward(this.equipmentDrops,recycled):undefined);
                        this.equipmentDrops?.feed.notifyRewards('economy-'+e.reward.eventId,[
                            {kind:'gold',amount:e.reward.gold-(recycled?.gold??0)},
                            {kind:'yuanbao',amount:e.reward.yuanbao-(recycled?.yuanbao??0)}].filter(r=>r.amount>0) as any);
                    }}else this.equipmentDrops?.enemyDied(u.id,{x:u.x*P,y:u.y*P});
                }
                if(v){this.play(u,'die',false);v.health.active=false;v.label.node.active=false;}
                this.sound(u.kind==='hero'?'hero-die':'wolf-die');if(u.kind==='hero'){this.swordEffects.clear();}
            }

            if(e.type==='end'){this.finishedAge=.001;this.keys.clear();this.resetPointer();}

        }

        this.battle.events.length=0;

    }

    private floatingDamage(u:Unit,amount:number,crit:boolean){
        const actor=this.actors.get(u.id);
        if(!actor)return;
        const miss=amount===0, incoming=u.kind==='hero';
        const size=miss?18:crit?26:incoming?17:28;
        const x=u.x*P+(Math.random()-.5)*18;
        const overhead=actor.label.node.active?actor.damageAnchorY:actor.health.position.y;
        const y=u.y*P+overhead+size*.52+6;
        const node=this.makeNode('Damage',this.overlay,x,y);
        const label=node.addComponent(Label);
        label.font=this.combatFont;
        label.fontSize=size;
        label.lineHeight=size;
        label.enableWrapText=false;
        label.overflow=Label.Overflow.NONE;
        label.horizontalAlign=Label.HorizontalAlign.CENTER;
        label.verticalAlign=Label.VerticalAlign.CENTER;
        label.color=incoming?INCOMING_DAMAGE_TINT:crit&&!miss?new Color(255,207,86):OUTGOING_DAMAGE_TINT;
        label.string=miss?'MISS':String(amount);
        node.addComponent(UIOpacity);
        node.setScale(.92,.92,1);
        this.floats.push({node,age:0,duration:miss?.66:crit?.85:.74,x,y});
    }

    private hitFx(u:Unit){

        const frame=this.sprites.hit.clone();frame.rect=new Rect(0,0,128,128);frame.originalSize=new Size(128,128);

        const offsetScale=sceneEffectDensity(this.actorDisplayScale(u.kind));
        const n=this.makeNode('Impact',this.overlay,u.x*P,u.y*P+(u.kind==='fireDragonGod'?500:u.kind==='demonDragonBladesman'?240:u.kind==='womaLeader'?245:u.kind==='magicDragonLord'?350:u.kind==='zumaLeader'?240:u.kind==='blackMaggot'?45:u.kind==='centipede'?120:u.kind==='scorpionSnake'?95:u.kind==='giantWorm'?65:u.kind==='flowerKissSpider'?110:u.kind==='evilCentipede'?210:u.kind==='blackJawSpider'?85:u.kind==='steelFangSpiderNew'?90:u.kind==='deer'?65:u.kind==='zumaStatue'?155:u.kind==='womaWarlord'?230:u.kind==='womaGuard'?250:u.kind==='niutoumo'||u.kind==='niumoGuard'?135:u.kind==='womaWarrior'?150:u.kind==='hongmoPigGuard'?75:u.kind==='hongmoLeader'?170:u.kind==='corpseKing'?164.0:u.kind==='bloodZombie'?85:u.kind==='redBoar'?42:u.kind==='zumaGuardian'?50:u.kind==='whiteBoar'?50:u.kind==='blackBoar'?50:26)*offsetScale,70,70);const s=n.addComponent(Sprite);s.spriteFrame=frame;s.sizeMode=Sprite.SizeMode.CUSTOM;n.getComponent(UITransform).setContentSize(70,70);

        const factor=sceneEffectDensity();n.setScale(factor,factor,1);

        this.floats.push({node:n,age:0,duration:.5,x:n.position.x,y:n.position.y,sprite:s,hit:true});

    }

    // Existing combat review tools inspect these members through __project.game.
    get gongshaFx() { return this.swordEffects.gongshaFx; }
    get liehuoFx() { return this.swordEffects.liehuoFx; }
    get swordFx() { return this.swordEffects.swordFx; }
    get gongshaFrames() { return this.swordEffects.gongshaFrames; }
    get liehuoFrames() { return this.swordEffects.liehuoFrames; }
    get swordFrames() { return this.swordEffects.swordFrames; }
    captureWeaponFxPose(refreshBones=false) { return this.swordEffects.captureWeaponFxPose(refreshBones); }
    lockReleasedSwordFx() { return this.swordEffects.lockReleasedSwordFx(); }
    syncWeaponLights() { return this.swordEffects.syncWeaponLights(); }
    syncKaitianBlade() { return this.swordEffects.syncKaitianBlade(); }
    syncGongshaFx() { return this.swordEffects.syncGongshaFx(); }
    spawnGongshaFx(origin:Point,direction:Point,gongsha:boolean,cisha:boolean) { return this.swordEffects.spawnGongshaFx(origin, direction, gongsha, cisha); }
    updateGongshaFx(dt:number) { return this.swordEffects.updateGongshaFx(dt); }
    clearGongshaFx() { return this.swordEffects.clearGongshaFx(); }
    spawnLiehuoFx(origin:Point,direction:Point) { return this.swordEffects.spawnLiehuoFx(origin, direction); }
    updateLiehuoFx(dt:number) { return this.swordEffects.updateLiehuoFx(dt); }
    clearLiehuoFx() { return this.swordEffects.clearLiehuoFx(); }
    spawnSwordFx(ability:PreparedSwordAbility,origin:Point,direction:Point) { return this.swordEffects.spawnSwordFx(ability, origin, direction); }
    updateSwordFx(dt:number) { return this.swordEffects.updateSwordFx(dt); }
    clearSwordFx() { return this.swordEffects.clearSwordFx(); }

    private showDeathRecovery(){
        if(!this.deathRecovery||this.deathRecovery.root.active)return;
        this.randomScroll?.close();
        this.soundSettings?.close();
        this.mapSelection?.close();
        if(this.popups?.state.page)this.popups.close();
        (window as any).__project?.closeDebug();
        if(this.mapDefinition.mode==='field'){
            try{this.economy?.recordDefeat();}
            catch(error){this.battle.economyError=String(error);}
            // Trial has no wallet. A failed save must also leave this tab a free way home on reload.
            if(!this.economy?.pendingDefeat){
                this.defeatFieldUrl=window.location.href;
                replacePageUrl(mapUrl(this.mapCatalog,'mengzhong',this.defeatFieldUrl));
            }
        }
        this.pauseController.set('death-recovery',true);
        // Let the hero finish falling while the rest of the scene waits for the decision.
        this.actors.get(this.battle.hero.id).skeleton.paused=false;
        (window as any).__project?.setPopupVisible(true);
        this.deathRecovery.show();
    }

    private hideDeathRecovery(){
        if(!this.deathRecovery?.root.active)return;
        this.deathRecovery.hide();
        this.pauseController.set('death-recovery',false);
        (window as any).__project?.setPopupVisible(this.townModalOpen||!!this.popups?.state.page);
        document.getElementById('GameCanvas')?.focus();
    }

    private reviveInPlace(){
        this.battle.reviveInPlace();
        if(this.defeatFieldUrl){replacePageUrl(this.defeatFieldUrl);this.defeatFieldUrl=null;}
        const hero=this.battle.hero,actor=this.actors.get(hero.id);
        actor.deathAge=actor.hitAge=0;
        actor.root.getComponent(UIOpacity).opacity=255;
        actor.health.active=true;
        actor.bar.node.getComponent(UITransform).width=64;
        this.play(hero,'idle',true);
        this.hideDeathRecovery();
    }

    private restart(arrival?:Point,spawnSeed?:number){
        this.randomTeleport?.stop();
        this.worldMap?.close();this.npcDialogue?.close();
        this.hideDeathRecovery();
        this.lastHitBoss=null;this.topHud?.setBossHealth(null);

        if(!this.battle)return;this.equipmentDrops?.clear();this.battle.restart(arrival,spawnSeed);this.minimap?.reset();this.accumulator=0;this.finishedAge=0;this.tipTime=0;this.keys.clear();this.resetPointer();

        for(const [id,actor] of this.actors)this.removeActor(id,actor);
        this.streamFieldActors=this.mapDefinition.mode==='field'&&this.monsterId==='mixed'&&this.battle.units.length-1>FIELD_ACTOR_THRESHOLD;
        if(this.streamFieldActors){
            const extents=Object.values(this.monsterPixels).map(pixels=>Math.max(pixels.height,...pixels.previewBounds.map(Math.abs)));
            // Include the largest authored combat pose, the nameplate and some movement before the edge.
            this.actorViewPadding=Math.max(0,...extents)*this.actorDisplayScale()/P+2;
        }

        for(const f of this.floats)f.node.destroy();this.floats=[];

        this.swordEffects.clear();



        for(const u of this.battle.units){
            if(this.streamFieldActors&&u.kind!=='hero')continue;
            const v=this.createActor(u);
            if(u.hp<=0){v.deathAge=10;v.root.getComponent(UIOpacity).opacity=0;v.health.active=false;v.label.node.active=false;}
        }

        this.cameraPos={x:arrival?.x??0,y:this.battle.hero.y+3};this.updateWorld(1);

        if(this.testing&&(window as any).__demo)(window as any).__demo.battle=this.battle;
        if(this.pauseController?.active)this.pauseController.refresh();

    }

    private updateLivingAnimation(u:Unit,v:ActorView){
        const moving=u.state==='run';
        if(u.kind==='hero'){
            if(u.state!=='attack')this.play(u,moving?'run':'idle',true);
            return;
        }

        const track=v.skeleton.getCurrent(0);
        const attacking=track?.animation.name==='attack';
        if(!moving&&attacking&&track.trackTime<track.animationEnd)return;

        const hero=this.battle.hero;
        const engaged=u.target===hero.id&&hero.hp>0;
        if(isStationaryMonster(u.kind)){
            if(u.state!=='attack'&&track?.animation.name!=='idle')this.play(u,'idle',true);
            return;
        }
        if(!moving&&!engaged){
            if(track?.animation.name!=='idle')this.play(u,'idle',true);
            return;
        }
        // A completed, non-looping attack holds its recovery pose until the next action.
        if(!moving&&attacking)return;

        const move=MONSTER_MOVE[u.kind];
        const motion=track?.animation.name===move ? track : this.play(u,move,true);
        const speed=moving?1:0;
        if(motion&&motion.timeScale!==speed)motion.timeScale=speed;
    }

    private sortDepthIfNeeded(){
        const children=this.objects.children;
        const compare=(a:Node,b:Node)=>((b as any).depth||0)-((a as any).depth||0)
            ||((a as any).mapDrawOrder??Number.MAX_SAFE_INTEGER)-((b as any).mapDrawOrder??Number.MAX_SAFE_INTEGER);
        let dirty=!!this.sharedMapScene?.depthDirty;
        if(this.sharedMapScene)this.sharedMapScene.depthDirty=false;
        if(!dirty)for(const v of this.actors.values()){
            const i=v.root.getSiblingIndex();
            if((i>0&&compare(children[i-1],v.root)>0)||(i+1<children.length&&compare(v.root,children[i+1])>0)){dirty=true;break;}
        }
        if(dirty)[...children].sort(compare).forEach((node,i)=>{if(node.getSiblingIndex()!==i)node.setSiblingIndex(i);});
    }

    private cameraTarget(point:Point){
        const limitX=Math.max(0,this.map.width/2-360/P),limitY=Math.max(0,this.map.height/2-640/P);
        return {x:clamp(point.x,-limitX,limitX),y:clamp(point.y+2,-limitY,limitY)};
    }

    private updateWorld(dt:number,snap=false){

        const target=this.cameraTarget(this.battle.hero);
        const tx=target.x,ty=target.y;

        const a=snap?1:1-Math.exp(-dt*8);this.cameraPos.x+=(tx-this.cameraPos.x)*a;this.cameraPos.y+=(ty-this.cameraPos.y)*a;

        if(this.sharedMapScene)this.sharedMapScene.positionCamera(this.world,this.cameraPos.x*P,this.cameraPos.y*P);
        else this.world.setPosition(-this.cameraPos.x*P,-this.cameraPos.y*P);

        if(this.streamFieldActors)this.updateFieldActorWindow();
        for(const [id,v] of this.actors){const u=this.battle.units[id];

            const pos=v.root.position,alpha=snap?1:1-Math.exp(-dt*28);v.root.setPosition(pos.x+(u.x*P-pos.x)*alpha,pos.y+(u.y*P-pos.y)*alpha);

            (v.root as any).depth=u.y*P;this.face(u,v);v.bar.node.getComponent(UITransform).width=64*u.hp/u.maxHp;

            v.hitAge=Math.max(0,v.hitAge-dt);v.skeleton.color=v.hitAge>0?new Color(255,170,140):Color.WHITE;

            if(u.hp<=0){v.deathAge+=dt;v.root.getComponent(UIOpacity).opacity=255*clamp(((CORPSE_FADE_END[u.kind]??1.8)-v.deathAge)/.7,0,1);}

            else this.updateLivingAnimation(u,v);

        }

        this.updateTargetRing(dt);
        if(this.streamFieldActors)this.actorViewTime+=dt;
        this.sortDepthIfNeeded();

        this.floats=this.floats.filter(f=>{

            f.age+=dt;if(f.age>=f.duration){if(f.hit)f.sprite.spriteFrame.destroy();f.node.destroy();return false;}

            if(f.hit){const idx=Math.min(15,Math.floor(f.age/.5*16));f.sprite.spriteFrame.rect=new Rect(idx%4*128,Math.floor(idx/4)*128,128,128);}

            else{
                const progress=f.age/f.duration;
                const scale=progress<.12?.92+.20*progress/.12:1+.12*clamp(1-(progress-.12)/.24,0,1);
                f.node.setScale(scale,scale,1);
                f.node.setPosition(f.x,f.y+44*progress*(2-progress));
                f.node.getComponent(UIOpacity).opacity=Math.round(255*clamp((1-progress)/.28,0,1));
            }

            return true;

        });

        this.swordEffects.update(dt);
        this.minimap?.sync();

    }

    private canUseFieldControls(){
        return this.economyReady&&!this.paused&&!this.pauseController.inputBlocked&&!this.switchingMap&&this.battle.result==='playing';
    }

    private updateBossHealth(visible:boolean){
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
        this.topHud.setBossHealth(visible&&target?{
            name:MONSTER_TEMPLATES[target.kind].name,hp:target.hp,maxHp:target.maxHp
        }:null,this.minimap?.boundsInTopHud);
    }

    private flushSpawnClock=()=>{
        try{this.economy?.flushSpawnClock();}catch(error){
            if(this.battle)this.battle.economyError=String(error);
            this.topHud?.setSaveError(true);
        }
    };
    update(dt:number){
        if(!this.economyReady)return;
        this.randomTeleport?.update(Math.min(dt,.1));
        const fieldInput=this.canUseFieldControls();
        const fieldControls=fieldInput||!!this.randomScroll?.purchaseOpen||this.randomTeleportPending;
        if(this.minimap){
            const keepExpanded=this.minimap.isExpanded&&(this.switchingMap||isNavigationPage(this.popups.state.page));
            this.minimap.setVisible(fieldControls||keepExpanded,fieldInput);
        }
        this.updateBossHealth(fieldControls);
        this.equipmentDrops?.update(Math.min(dt,.1),this.paused,!!this.popups?.root.active);

        if(!this.battle||!this.actors.size||this.paused)return;

        dt=Math.min(dt,.1);

        if(this.sharedMapScene?.waitingForView){this.updateWorld(dt);return;}
        this.sharedMapScene?.updateAnimations(dt);

        if(!this.testing||!(window as any).__demo?.externalInput){

            let x=(this.keys.has(KeyCode.KEY_D)||this.keys.has(KeyCode.ARROW_RIGHT)?1:0)-(this.keys.has(KeyCode.KEY_A)||this.keys.has(KeyCode.ARROW_LEFT)?1:0);

            let y=(this.keys.has(KeyCode.KEY_W)||this.keys.has(KeyCode.ARROW_UP)?1:0)-(this.keys.has(KeyCode.KEY_S)||this.keys.has(KeyCode.ARROW_DOWN)?1:0);

            if(this.pointer){x=this.stick.x;y=this.stick.y;}this.battle.setInput(x,y);

        }

        this.accumulator+=dt*1000;while(this.accumulator>=this.battle.stepMs){this.battle.step();this.consumeEvents();this.accumulator-=this.battle.stepMs;}
        if(this.economy){this.topHud.setSaveError(!!this.battle.economyError);}

        this.updateWorld(dt);
        if(this.battle.result==='defeat')this.showDeathRecovery();



    }

    private fieldUiContains(p:Point){
        return this.minimap?.contains(p)||this.bottomNavigation?.contains(p)||this.topHud?.contains(p)
            ||this.returnToTown?.contains(p)||this.autoBattleButton?.contains(p)
            ||this.randomScroll?.contains(p)
            ||this.npcDialogue?.ownsPoint(p)||this.worldMap?.ownsPoint(p);
    }

    private monsterAt(p:Point){
        const point=this.objects.getComponent(UITransform).convertToNodeSpaceAR(new Vec3(p.x,p.y));
        let picked:Unit|null=null,frontmost=-1;
        for(const [id,actor] of this.actors){
            const unit=this.battle.units[id];
            if(unit.kind==='hero'||unit.hp<=0||!actor.root.activeInHierarchy)continue;
            const dx=point.x-actor.root.position.x,dy=point.y-actor.root.position.y;
            const barY=actor.health.position.y;
            const overBody=Math.abs(dx-actor.shadow.position.x)<=this.monsterBodyWidth(unit,actor)/2+6
                &&dy>=-10&&dy<=barY;
            const overName=Math.abs(dx)<=34&&dy>=barY-5
                &&dy<=actor.label.node.position.y+actor.label.fontSize/2;
            if(!overBody&&!overName)continue;
            const order=actor.root.getSiblingIndex();
            if(order>frontmost){frontmost=order;picked=unit;}
        }
        return picked;
    }

    private pointerStart(p:Point,id:number){

        this.audioReady=true;if(this.paused||this.pauseController?.inputBlocked||!this.battle||this.battle.result!=='playing'||this.pointer)return;
        if(this.fieldUiContains(p))return;

        const x=p.x-360,y=p.y-640;

        this.stickOrigin.x=x;this.stickOrigin.y=y;
        this.pointer=true;this.pointerId=id;this.pointerMove(p);

    }

    private pointerMove(p:Point){if(!this.pointer)return;

        const dx=p.x-360-this.stickOrigin.x,dy=p.y-640-this.stickOrigin.y,len=Math.hypot(dx,dy);
        if(this.mapDefinition.mode==='field'&&!this.pointerDragged&&len<FIELD_TAP_SLOP)return;
        this.pointerDragged=true;
        const scale=len>65?65/len:1;

        this.thumb?.setPosition(dx*scale,dy*scale);this.stick={x:dx*scale/65,y:dy*scale/65};

    }

    private resetPointer(){this.pointer=false;this.pointerId=-1;this.pointerDragged=false;this.stick={x:0,y:0};this.thumb?.setPosition(0,0);}

    private onKeyDown(e:EventKeyboard){
        if(this.worldMap?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.worldMap.close();return;}
        if(this.npcDialogue?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.npcDialogue.close();return;}
        if(this.paused||this.pauseController?.inputBlocked)return;
        this.audioReady=true;this.keys.add(e.keyCode);
    }

    private onKeyUp(e:EventKeyboard){this.keys.delete(e.keyCode);if(e.keyCode===KeyCode.KEY_B)this.backpackKeyHeld=false;}

    // A native dialog or text box can take focus while a movement key is held on the canvas.
    private releaseDomKey=(event:KeyboardEvent)=>{
        if(event.target===document.getElementById('GameCanvas'))return;
        this.keys.delete(movementKeys[event.code]);
    };

    private onMouseDown(e:EventMouse){if(e.getButton()===0)this.pointerStart(e.getUILocation(),-2);}

    private movePointerIfOwned(point:Point,id:number){if(this.pointerId===id)this.pointerMove(point);}

    private releasePointerIfOwned(id:number){if(this.pointerId===id)this.resetPointer();}

    private finishPointer(point:Point,id:number){
        if(this.pointerId!==id)return;
        const tap=!this.pointerDragged&&Math.hypot(point.x-360-this.stickOrigin.x,point.y-640-this.stickOrigin.y)<FIELD_TAP_SLOP;
        this.resetPointer();
        if(!tap||this.mapDefinition.mode!=='field'||!this.canUseFieldControls()||this.fieldUiContains(point))return;
        const target=this.monsterAt(point);
        if(target&&target!==this.battle.lockedTarget)this.battle.lockTarget(target);
        else this.battle.releaseTargetLock();
        this.updateTargetRing();
        this.updateBossHealth(true);
    }

    private onMouseMove(e:EventMouse){this.movePointerIfOwned(e.getUILocation(),-2);}

    private onMouseUp(e:EventMouse){if(e.getButton()===0)this.finishPointer(e.getUILocation(),-2);}

    private onTouchStart(e:EventTouch){this.pointerStart(e.getUILocation(),e.getID());}

    private onTouchMove(e:EventTouch){this.movePointerIfOwned(e.getUILocation(),e.getID());}

    private onTouchEnd(e:EventTouch){this.finishPointer(e.getUILocation(),e.getID());}
    private onTouchCancel(e:EventTouch){this.releasePointerIfOwned(e.getID());}

    private bindInput(){
        // UI controls consume Cocos input. Capture the page gesture before it reaches the control.
        this.audioReady=DemoGame.audioActivated||!!navigator.userActivation?.hasBeenActive;
        if(!this.audioReady){
            for(const name of this.audioGestures)document.addEventListener(name,this.unlockAudio,{capture:true,passive:true});
        }

        input.on(Input.EventType.KEY_DOWN,this.onKeyDown,this);input.on(Input.EventType.KEY_UP,this.onKeyUp,this);

        input.on(Input.EventType.MOUSE_DOWN,this.onMouseDown,this);input.on(Input.EventType.MOUSE_MOVE,this.onMouseMove,this);input.on(Input.EventType.MOUSE_UP,this.onMouseUp,this);

        input.on(Input.EventType.TOUCH_START,this.onTouchStart,this);input.on(Input.EventType.TOUCH_MOVE,this.onTouchMove,this);input.on(Input.EventType.TOUCH_END,this.onTouchEnd,this);input.on(Input.EventType.TOUCH_CANCEL,this.onTouchCancel,this);

        this.hiddenHandler=()=>{this.flushSpawnClock();this.keys.clear();this.backpackKeyHeld=false;this.resetPointer();this.accumulator=0;};
        document.addEventListener('keyup',this.releaseDomKey,true);
        window.addEventListener('pagehide',this.flushSpawnClock);
        window.addEventListener('blur',this.hiddenHandler);document.addEventListener('visibilitychange',this.hiddenHandler);

    }

    onDestroy(){
        if(this.cleanedUp)return;
        this.flushSpawnClock();this.cleanedUp=true;this.economyReady=false;
        if(DemoGame.playerScene===this)DemoGame.playerScene=null;
        // Scene loading is asynchronous. Stop rendering the outgoing tree before its frames expire.
        if(this.canvas?.isValid)this.canvas.active=false;
        director.off(Director.EVENT_BEFORE_DRAW,this.alignHud,this);
        this.monsterDisposed=true;this.monsterRequest++;
        for(const v of this.actors.values()){v.skeleton.clearTracks();v.skeleton.skeletonData=null;}
        this.pendingMapLeases.forEach(l=>l.release());this.pendingMapLeases=[];
        this.mapLeases.forEach(l=>l.release());this.mapLeases=[];

        this.worldMap?.destroy();this.npcDialogue?.destroy();this.deathRecovery?.destroy();
        this.sharedMapScene?.destroy();this.sharedMapScene=null;
        this.economyCleanup?.();this.economy?.destroy();
        this.randomTeleport?.destroy();this.randomScroll?.destroy();this.autoBattleButton?.destroy();this.returnToTown?.destroy();
        this.mapSelection?.destroy();
        this.equipmentDrops?.destroy();
        this.cloudCleanup?.();this.soundSettings?.destroy();this.popups?.destroy();this.equipmentIcons.destroy();
        this.debugCleanup?.();
        this.equipmentStore?.destroy();this.inventory?.destroy();this.combatSettings?.destroy();this.pauseController?.destroy();
        this.bottomNavigation?.destroy();
        this.lifeOrb?.destroy();
        this.minimap?.destroy();this.messages?.destroy();this.topHud?.destroy();
        this.progressionCleanup?.();this.progressionCleanup=null;
        this.swordEffects.destroy();

        for(const cache of Object.values(this.appearanceArt)){
            cache.forEach(entry=>entry.owner.close());cache.clear();
        }
        this.sceneArt.close();
        input.off(Input.EventType.KEY_DOWN,this.onKeyDown,this);input.off(Input.EventType.KEY_UP,this.onKeyUp,this);

        input.off(Input.EventType.MOUSE_DOWN,this.onMouseDown,this);input.off(Input.EventType.MOUSE_MOVE,this.onMouseMove,this);input.off(Input.EventType.MOUSE_UP,this.onMouseUp,this);

        input.off(Input.EventType.TOUCH_START,this.onTouchStart,this);input.off(Input.EventType.TOUCH_MOVE,this.onTouchMove,this);input.off(Input.EventType.TOUCH_END,this.onTouchEnd,this);input.off(Input.EventType.TOUCH_CANCEL,this.onTouchCancel,this);

        if(this.hiddenHandler){
            this.removeAudioGestureListeners();
            document.removeEventListener('keyup',this.releaseDomKey,true);
            window.removeEventListener('pagehide',this.flushSpawnClock);
            window.removeEventListener('blur',this.hiddenHandler);document.removeEventListener('visibilitychange',this.hiddenHandler);
        }

    }

}

