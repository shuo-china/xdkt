import { acquireMonster, MonsterLease, monsterLeaseSnapshot } from './MonsterAssetLeases';
import { actorPixelDensity, sceneEffectDensity } from './DisplaySettings';
import { EquipmentDropEffects } from './EquipmentDropEffects';
import { attributeTrialMap, ATTRIBUTE_TRIAL_LOOT } from './AttributeTrial';
import { EquipmentLoot } from './EquipmentLoot';
import { EconomyStore, ECONOMY_KEY } from './EconomyStore';
import { installDebug } from './ProjectDebug';
import { BottomNavigation, NavigationPage } from './BottomNavigation';
import { PopupPresentation } from './PopupPresentation';
import { InventoryStore } from './InventoryStore';
import { TopHud } from './TopHud';
import { EquipmentStore, CombatSettingsStore, PauseController, PopupPage, readProject, saveProject } from './ProjectUIState';
import { WarriorProgression, PROGRESSION_STORAGE_KEY } from './WarriorProgression';
import { PopupManager } from './PopupManager';
import { _decorator, Component, Director, director, Node, Canvas, Camera, UITransform, Layers, Color, Vec3, Size,

    view, ResolutionPolicy, resources, SpriteFrame, Sprite, Label, Graphics, UIOpacity, sp,

    input, Input, EventKeyboard, KeyCode, EventMouse, EventTouch, JsonAsset, AudioClip, AudioSource,

    Rect, profiler, Texture2D, gfx, Material, EffectAsset, Vec4 } from 'cc';

import { Battle, Unit, Point, MapConfig, clamp, LIEHUO, PreparedSwordAbility } from './Battle';

import { GONGSHA_LIGHT, gongshaSample, gongshaDirection, gongshaAtlasIndex, GONGSHA_FX_SECONDS } from './GongshaEffect';

import { CISHA_EXTENSION, cishaExtensionSample, cishaExtensionAnchor, cishaExtensionIndex, cishaExtensionSegment, cishaExtensionNativePerPixel } from './CishaExtensionEffect';

import { LIEHUO_LIGHT, LIEHUO_SEGMENTS, liehuoSample, LIEHUO_FX_SECONDS } from './LiehuoEffect';

import { SWORD_LIGHT, SWORD_LAYERS, SWORD_SKILL_LAYERS, SwordLayer, swordLayerSeconds, swordLayerSample, swordLayerAnchor, swordNativeScale } from './SwordSkillEffects';

import { SWORD_CAST_HEIGHT, swordOrientation } from './SkillEffectGeometry';
import { WEAPON_VFX_TIPS, WEAPON_VFX_AXES, weaponTipOnQuad } from './WeaponVfxTips';
import { GONGSHA_SEGMENTS } from './GongshaRegistration';
import { SWORD_LIGHT_PALETTE } from './SwordLightPalette';


import { OutfitBackAccessory, BackAccessoryConfig } from './OutfitBackAccessory';

import { SharedMapScene } from './SharedMapScene';
import { MapCatalogData, MapDefinition, parseMapCatalog, loadConfiguredMap, mapUrl } from './MapCatalog';
import { MapSelection } from './MapSelection';
import { ReturnToTown } from './ReturnToTown';
import { MengzhongNpcDialogue } from './MengzhongNpcDialogue';
import { MengzhongWorldMap } from './MengzhongWorldMap';

import { MonsterOption, copyMonsterMap, mapForMonster, APPROVED_DISPLAY_MONSTERS, approvedDisplayMap } from './MonsterRoster';
import { MONSTER_MOVE } from './MonsterConfig';


import { HERO_ATTACK_SECONDS, HERO_ATTACK_MIX_SECONDS, HERO_ATTACK_ANIMATIONS, heroAttackName, isHeroAttack } from './HeroBasicAttack';

const { ccclass } = _decorator;

const P = 1280 / 26; // Original home-map orthographic camera size 13.

// Original 724px cells: keep their longitudinal registration, but align the
// measured bright-wave center (not the old weapon segment) to the strike line.
// Measurement receipt: art-source/skills/cisha-hitline-20261101/wave-center-registration.json.
const CISHA_WAVE_ANCHORS = [
    [350.7449333333334,390.1966677830981],
    [248.96317757009348,370.889292382376],
    [128.35561403508774,372.589253141994],
] as const;

function configureHeroAttack(skeleton:sp.Skeleton){
    // Only the default brown-head rig provides this independent facial track.
    // Tracks 0/1 remain reserved for locomotion and combat.
    if(skeleton.findAnimation('face_blink'))skeleton.setAnimation(2,'face_blink',true);
    for(const name of HERO_ATTACK_ANIMATIONS){
        if(!skeleton.findAnimation(name))throw new Error('Missing authored hero attack: '+name);
        skeleton.setMix(name,'idle',HERO_ATTACK_MIX_SECONDS);
    }
}

type ActorView = {root:Node; body:Node; shadow:Node; skeleton:sp.Skeleton; health:Node; bar:Sprite; label:Label; animation:string; deathAge:number; hitAge:number};

type Floating = {node:Node; age:number; duration:number; x:number; y:number; sprite?:Sprite; hit?:boolean};

type WeaponFxPose = {gx:number;gy:number;dx:number;dy:number;tipDX:number;tipDY:number;mirror:number;displayScale:number};

type SwordFx = {weaponPose?:WeaponFxPose;node:Node;age:number;duration:number;sprite:Sprite;frame:number;groundY:number};

type DirectedSwordFx = SwordFx & {aimDirection:Readonly<Point>;attackOrigin:Readonly<Point>};

type NormalSwordFx = DirectedSwordFx & {gongsha:boolean;cisha:boolean;direction:number;extension:{node:Node;sprite:Sprite;frame:number;direction:number}};

type LayeredSwordFx = SwordFx & {layer:SwordLayer;groundY:number};

type OutfitOption = {id:string;name:string;skeleton:string;backAccessory:BackAccessoryConfig};

type WeaponOption = {id:string;name:string;texture:string};

type MonsterPixels = {height:number;width:number;shadowX:number;shadowWidth:number;previewBounds:number[]};




@ccclass('DemoGame')

export class DemoGame extends Component {

    private canvas:Node; private world:Node; private ground:Node; private objects:Node; private overlay:Node;

    private hud:Node; private veil:Node; private message:Label; private health:Sprite; private hpText:Label;

    private progress:Label; private objective:Label; private joystick:Node; private thumb:Node; private resultPanel:Node;

    private sprites:Record<string,SpriteFrame>={}; private skeletons:Record<string,sp.SkeletonData>={};

    private sharedMapScene:SharedMapScene|null=null;
    public mapCatalog:MapCatalogData; public mapDefinition:MapDefinition;
    private mapSelection:MapSelection;
    private returnToTown:ReturnToTown;
    private npcDialogue:MengzhongNpcDialogue;
    private worldMap:MengzhongWorldMap;
    private townHiddenHud=new Map<Node,boolean>();
    get townModalOpen(){return !!(this.npcDialogue?.isOpen||this.worldMap?.isOpen);}

    private clips:Record<string,AudioClip>={}; private audio:AudioSource; private actors=new Map<number,ActorView>();

    private floats:Floating[]=[]; private keys=new Set<number>(); private battle:Battle; private map:MapConfig;

    private accumulator=0; private cameraPos:Point={x:0,y:0}; private pointer=false; private pointerId=-1;

    private stick:Point={x:0,y:0}; private readonly stickOrigin={x:-218,y:-430}; private audioReady=false;

    private paused=false; private finishedAge=0; private tipTime=0; private hiddenHandler:()=>void;

    private equipmentItems:any[]=[];
    private equipmentDrops:EquipmentDropEffects;
    private bottomNavigation:BottomNavigation;
    private readonly bottomDockedPopup:PopupPresentation={anchor:'bottom',topInset:100,bottomInset:()=>this.bottomNavigation.height};
    inventory:InventoryStore;
    economy:EconomyStore|null=null;
    private economyCleanup:(()=>void)|null=null;private economyReady=false;
    private topHud:TopHud;
    private progressionCleanup:(()=>void)|null=null;
    private experienceSerial=0;
    private equipmentStore:EquipmentStore;
    private combatSettings:CombatSettingsStore;
    private pauseController:PauseController;
    private popups:PopupManager;
    private backpackSpeeds=new Map<sp.Skeleton,number>();
    private backpackKeyHeld=false;

    private testing=false;

    private gongshaFx:NormalSwordFx[]=[];private gongshaFrames:SpriteFrame[]=[];


    private cishaExtensionFrames:SpriteFrame[]=[];
    private swordPaletteMaterials:Partial<Record<'gongsha'|'cisha',Material>>={};

    private liehuoFx:SwordFx[]=[];private liehuoFrames:SpriteFrame[]=[];

    private liehuoButton:Node;private liehuoStatus:Label;private liehuoRing:Graphics;

    private swordFx:LayeredSwordFx[]=[];private swordFrames:Partial<Record<SwordLayer,SpriteFrame[]>>={};

    private swordButtons:Partial<Record<PreparedSwordAbility,{node:Node;status:Label}>>={};
    private settingsOverlay:Node;private settingsOpen=false;
    private skillSwitches:Record<'gongsha'|'cisha',{node:Node;status:Label}>;

    private outfitBack:BackAccessoryConfig;

    private outfits:OutfitOption[]=[];private outfitId='';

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

    private monsterPixels:Record<string,MonsterPixels>={};


    private readonly monsterPageSize=4;private monsterMenu:Node;private monsterHint:Label;

    private monsterSlots:{node:Node;label:Label}[]=[];private monsterButtons:Record<string,{node:Node;label:Label}>={};

    private monsterPageLabel:Label;private monsterPreviousPage:Node;private monsterNextPage:Node;

    private itemMenuMode:'weapon'|'monster'|'outfit'='weapon';private monsterRequest=0;private monsterPending='';private monsterError=false;

    private monsterCatalogOptions:MonsterOption[]=[]; private mapLeases:MonsterLease[]=[]; private pendingMapLeases:MonsterLease[]=[]; private monsterDisposed=false;private baseMap:MapConfig;private combatData:any;

    private monsterSpawnMode:'legacy'|'all'='all';



    private debugCleanup:()=>void;
    async start(){

        view.setDesignResolutionSize(720,1280,ResolutionPolicy.SHOW_ALL);profiler.hideStats();

        this.setupCanvas();this.showLoading('正在加载战斗场景…');

        try {

            const names=['shadow','slash','hit','hp','hp-red','hp-bg','gongsha-frames','cisha-extension','liehuo-frames',...Object.keys(SWORD_LAYERS)];

            let loaded=0;await Promise.all(names.map(async name=>{this.sprites[name]=await this.load('art/'+name+'/spriteFrame',SpriteFrame);this.message.string=`载入原作素材 ${++loaded}/${names.length}`;}));

            const [human,data,catalog,outfit]=await Promise.all([this.load('spine/human/human',sp.SkeletonData),this.load('data/original',JsonAsset),this.load('data/map-catalog',JsonAsset),this.load('data/outfit-art',JsonAsset)]);
            this.skeletons={hero:human};
            this.mapCatalog=parseMapCatalog(catalog.json);
            const requestedMap=new URLSearchParams(window.location.search).get('map');
            if(requestedMap==='attributeTrial')this.mapCatalog={...this.mapCatalog,maps:[...this.mapCatalog.maps,
                {id:'attributeTrial',name:'属性试验场',resource:'data/maps/attribute-trial',mode:'field',description:'战士成长公式 · 独立等级与装备保存 · 20经验参考羊与10%木剑测试掉率'}]};
            const selected=await loadConfiguredMap(this.mapCatalog,requestedMap,async resource=>resource==='data/maps/attribute-trial'?attributeTrialMap():(await this.load(resource,JsonAsset)).json as MapConfig);
            this.map=approvedDisplayMap(selected.map);this.mapDefinition=selected.definition;
            
            const mapLocation=new URL(window.location.href);mapLocation.searchParams.set('map',selected.definition.id);window.history.replaceState({},'',mapLocation);
            this.baseMap=this.map;this.combatData=data.json;
            if(this.map.scene){this.sharedMapScene=new SharedMapScene(this.map.scene);await this.sharedMapScene.load();}
            const [monsterCatalog,monsterPixels]=await Promise.all([this.load('data/monster-catalog',JsonAsset),this.load('data/monster-pixels',JsonAsset)]);

            this.monsterCatalogOptions=monsterCatalog.json.monsters||[];
            this.monsters=(monsterCatalog.json.monsters||[]).filter(m=>m.id==='mixed'||(m.id==='corpseKing'&&new URLSearchParams(window.location.search).get('monster')==='corpseKing')||APPROVED_DISPLAY_MONSTERS.includes(m.id)||(m.id==='zumaStatue'&&new URLSearchParams(window.location.search).get('monster')==='zumaStatue')||(m.id==='orc'&&new URLSearchParams(window.location.search).get('monster')==='orc')||(m.id==='evilCentipede'&&new URLSearchParams(window.location.search).get('monster')==='evilCentipede')||(m.id==='demonDragonBladesman'&&new URLSearchParams(window.location.search).get('monster')==='demonDragonBladesman')||(m.id==='womaWarlord'&&new URLSearchParams(window.location.search).get('monster')==='womaWarlord')||(m.id==='whiteBoar'&&new URLSearchParams(window.location.search).get('monster')==='whiteBoar')||(m.id==='womaGuard'&&new URLSearchParams(window.location.search).get('monster')==='womaGuard'));

            (this as any).monsterPreviewOptions=(monsterCatalog.json.monsters||[]).filter(m=>m.skeleton&&(this.monsters.some(existing=>existing.id===m.id)||['whiteBoar','womaGuard','womaWarlord','demonDragonBladesman','bloodZombie','sheep','steelFangSpiderNew','blackJawSpider','demonDragonBruiser','corpseKing'].includes(m.id))&&!['scarecrow','centipede','zumaLeader'].includes(m.id));
            this.monsterPixels=monsterPixels.json.monsters;


            // Load only the restored map roster, not every preview option.
            if(this.map.id!=='attributeTrial')await this.restoreMonsterChoice(new URLSearchParams(window.location.search).get('monster'));
            const initial=this.acquireMapMonsters(this.map);this.pendingMapLeases=initial.leases;
            try{await initial.ready;}catch(error){initial.leases.forEach(l=>l.release());throw error;}
            if(this.monsterDisposed){initial.leases.forEach(l=>l.release());return;}
            this.mapLeases=initial.leases;this.pendingMapLeases=[];Object.assign(this.skeletons,initial.assets);
            const trial=this.map.id==='attributeTrial';
            this.battle=new Battle(data.json,this.map,trial?'classic':'legacy',new WarriorProgression(trial?readProject(PROGRESSION_STORAGE_KEY,null):undefined));
            if(trial)this.progressionCleanup=this.battle.subscribeProgression(save=>{
                saveProject(PROGRESSION_STORAGE_KEY,save);
                this.topHud?.setValues({experienceProgress:this.battle.progression.progress});
            });

            this.outfitBack=outfit.json.backAccessory;

            this.outfits=outfit.json.outfits||[];

            if(this.outfits.length){

                await Promise.all(this.outfits.map(async option=>{

                    const [data,back]=await Promise.all([this.load(option.skeleton,sp.SkeletonData),

                        option.backAccessory?this.load(option.backAccessory.texture+'/spriteFrame',SpriteFrame):Promise.resolve(null)]);

                    this.outfitSkeletons[option.id]=data;this.outfitBackFrames[option.id]=back;

                }));

                const requested=typeof window!=='undefined'?new URLSearchParams(window.location.search).get('outfit'):null;

                this.setOutfit(this.outfits.some(o=>o.id===requested)?requested:(outfit.json.defaultId||this.outfits[0].id),false);

            }else if(this.outfitBack)this.sprites['outfit-back']=await this.load(this.outfitBack.texture+'/spriteFrame',SpriteFrame);

            const weaponCatalog=await this.load('data/weapon-catalog',JsonAsset);

            this.weapons=weaponCatalog.json.weapons||[];

            await Promise.all(this.weapons.map(async option=>{

                this.weaponTextures[option.id]=await this.load(option.texture+'/texture',Texture2D);

            }));

            const requestedWeapon=new URLSearchParams(window.location.search).get('weapon');

            let savedWeapon:string|null=null;

            try{savedWeapon=window.localStorage.getItem(this.map.id==='attributeTrial'?'project.attributeTrial.weapon':'project.weapon');}catch{/* Storage may be disabled. */}

            const selectedWeapon=[requestedWeapon,savedWeapon,weaponCatalog.json.defaultId,this.weapons[0]?.id]

                .find(id=>this.weapons.some(w=>w.id===id));

            if(selectedWeapon)this.setWeapon(selectedWeapon,false);

            await Promise.all(['hit','swing','hero-die','wolf-die'].map(async n=>this.clips[n]=await this.load('audio/'+n,AudioClip)));

            for(const name of ['hp','hp-red','hp-bg']){const f=this.sprites[name];f.insetLeft=3;f.insetRight=3;f.insetTop=2;f.insetBottom=2;}

            const swordPalette=await this.load('art/sword-light-palette',EffectAsset);
            for(const skill of ['gongsha','cisha'] as const){
                const settings=SWORD_LIGHT_PALETTE[skill],material=new Material();
                material.initialize({effectAsset:swordPalette,defines:{USE_TEXTURE:true}});
                material.setProperty('lightTint',new Vec4(settings.tint[0],settings.tint[1],settings.tint[2],1));
                material.setProperty('lightAdjust',new Vec4(settings.whiten,settings.opacity,0,0));
                this.swordPaletteMaterials[skill]=material;
            }
            this.prepareGongshaFrames();this.prepareCishaExtensionFrames();this.prepareLiehuoFrames();this.prepareSwordFrames();this.createMap();
            this.equipmentItems=(await this.load('data/backpack-catalog',JsonAsset)).json.items;
            this.bindInput();director.on(Director.EVENT_BEFORE_DRAW,this.syncGongshaFx,this);this.restart();this.veil.destroy();

            this.testing=typeof window!=='undefined'&&(new URLSearchParams(window.location.search).get('test')==='1'||new URLSearchParams(window.location.search).get('map')==='monsterShowcase');

            if(this.testing)(window as any).__demo={snapshot:()=>this.battle.snapshot(),input:(x:number,y:number)=>this.battle.setInput(x,y),

                game:this, battle:this.battle, pause:(value:boolean)=>this.paused=value, restart:()=>this.restart()};

            (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus();

            // Legacy scene HUD is retired once; new popup nodes retain their own lifecycle.
            for(const node of this.hud.children)node.active=false;
            const recoveryStones=(await this.load('data/recovery-stones',JsonAsset)).json.items;
            if(!trial){
                const config=(await this.load('data/economy-config',JsonAsset)).json;
                this.economy=new EconomyStore(config,this.equipmentItems,recoveryStones,window.localStorage,readProject('equipment',{}),this.testing?'project.qa.economy.v1':ECONOMY_KEY);
                const query=new URLSearchParams(window.location.search);
                this.battle.attachEconomy(this.economy,this.baseMap,this.mapDefinition.mode==='field'&&this.monsterId==='mixed'&&!query.has('loot'));
            }
            this.equipmentStore=new EquipmentStore(this.equipmentItems,this,recoveryStones,this.economy||undefined);
            const inventoryCatalog=(await this.load('data/inventory-catalog',JsonAsset)).json;
            this.inventory=new InventoryStore(inventoryCatalog.items,new Set([...this.equipmentItems,...recoveryStones].map(i=>i.id)),
                this.battle.attributeProfile==='classic'?'project.attributeTrial.inventory.v1':'project.inventory.v1');
            this.combatSettings=new CombatSettingsStore(this);
            this.pauseController=new PauseController(this);
            const trialLoot=this.battle.attributeProfile==='classic'?new EquipmentLoot(this.map.seed):null;
            const dropIds=new Set(this.equipmentItems.filter(i=>i.kind!=='bloodstone').map(i=>i.id));
            this.equipmentDrops=await EquipmentDropEffects.create(this.objects,this.overlay,this.hud,{
                hero:()=>({x:this.battle.hero.x*P,y:this.battle.hero.y*P}),scale:()=>sceneEffectDensity(),
                ...(trialLoot?{rollDrops:(id:number)=>trialLoot.died(id,ATTRIBUTE_TRIAL_LOOT,this.battle.characterAttributes.dropRateBonusBps,dropIds),
                    spawned:(id:number)=>trialLoot.spawned(id),resetLoot:()=>trialLoot.reset()}:this.economy?{rollDrops:()=>[]}:{})});
            this.debugCleanup=await installDebug(this,this.equipmentStore,this.combatSettings,this.pauseController);
            this.bottomNavigation=new BottomNavigation(this.hud,
                await this.load('art/navigation-copper-strip/texture',Texture2D),
                await this.load('art/navigation-tab-art/texture',Texture2D),
                await this.load('art/bottom-navigation/texture',Texture2D),
                page=>void this.openNavigationPage(page));
            this.topHud=new TopHud(this.hud,await this.load('art/top-hud/texture',Texture2D));
            if(this.battle.attributeProfile==='classic')this.topHud.setValues({experienceProgress:this.battle.progression.progress});
            if(this.map.id!=='mengzhong')this.returnToTown=new ReturnToTown(this.hud,
                await this.load('art/return-to-town/portal/spriteFrame',SpriteFrame),
                ()=>!this.paused&&!this.pauseController.active&&!this.settingsOpen&&this.battle.result==='playing',
                ()=>this.returnToMengzhong(),()=>this.bottomNavigation.height);
            this.popups=new PopupManager(this,this.equipmentStore,this.combatSettings,this.pauseController,
                ()=>(window as any).__project.closeDebug(),
                (page,opener)=>this.bottomNavigation.setOverride(opener==='navigation'?page:null,()=>this.popups.back()));
            (window as any).__project.ui=this.popups;
            this.mapSelection=new MapSelection(this,this.mapCatalog,this.mapDefinition,this.pauseController);
            if(this.economy){
                const refresh=()=>{this.battle.refreshEconomy();this.topHud.setValues({...this.economy.wallet,experienceProgress:this.battle.progression.progress});this.topHud.setBossStatus(this.economy.remainingBossRewards);this.popups?.refresh();};
                this.economyCleanup=this.economy.subscribe(refresh);refresh();this.restart();
            }
            if(this.map.id==='mengzhong'){
                const canOpen=()=>!this.paused&&!this.pauseController.active&&!this.settingsOpen&&this.battle.result==='playing';
                this.npcDialogue=await MengzhongNpcDialogue.create(this.hud,this.objects,{
                    canOpen,changed:open=>this.setTownModal(open),
                    openFunction:id=>{if(id==='strengthen'||id==='bloodstone'||id==='membership'||id==='recycle'){
                        void this.popups.openTownFunction(id,{origin:'npc'});return true;
                    }if(id==='shop'){void this.popups.open('shop',{origin:'npc'});return true;}return false;}
                });
                this.worldMap=await MengzhongWorldMap.create(this.hud,this.objects,{canOpen,wallet:()=>this.economy?.wallet||null,changed:open=>this.setTownModal(open)});
            }
            this.economyReady=true;
            (window as any).__demoReady=true;



        }catch(e){this.message.node.active=true;this.message.string='载入失败\n'+e.message;console.error('Forest initialization failed',e);}

    }

    private load<T>(path:string,type:new(...args:any[])=>T):Promise<T>{return new Promise((resolve,reject)=>resources.load(path,type as any,(err:any,asset:any)=>err?reject(err):resolve(asset)));}

    private setTownModal(open:boolean){
        this.pauseController.set('town-modal',open);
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

    private returnToMengzhong(){
        if(this.map.id==='mengzhong')return;
        const url=new URL(mapUrl(this.mapCatalog,'mengzhong',window.location.href));
        // Return through the existing Project loader; never import preview enemies or overlays.
        for(const key of ['monster','spawn','bag','loot'])url.searchParams.delete(key);
        this.keys.clear();this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
        window.location.assign(url.toString());
    }

    openNavigationPage(page:NavigationPage,presentation:PopupPresentation=this.bottomDockedPopup){
        return this.popups?.open(page,presentation,'navigation');
    }
    openPopup(page:PopupPage,presentation:PopupPresentation={}){
        return this.popups?.open(page,presentation);
    }

    private alignHud(){
        const camera=this.canvas.getComponent(Canvas).cameraComponent;if(!camera.camera)return;
        const height=camera.orthoHeight*2,width=height*camera.camera.aspect,t=this.hud.getComponent(UITransform);
        if(Math.abs(t.width-width)>.01||Math.abs(t.height-height)>.01)t.setContentSize(width,height);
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

        this.hud=this.makeNode('HUD',this.canvas);this.audio=this.node.addComponent(AudioSource);this.audio.volume=.32;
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

        this.text('Title',this.veil,'战斗测试',0,60,44);this.message=this.text('LoadingText',this.veil,content,0,-25,22,new Color(196,206,166));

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
    /** One approved pixel density for the hero and every calibrated monster. */
    private actorDisplayScale(){return actorPixelDensity();}
    /** The player is slightly larger without changing monster or map scale. */
    private heroDisplayScale(){return this.actorDisplayScale()*1.1;}

    private createActor(u:Unit){

        const root=this.makeNode(u.kind+'-'+u.id,this.objects,u.x*P,u.y*P);

        const generated=u.kind==='corpseKing'||u.kind==='womaWarlord'||u.kind==='womaGuard'||u.kind==='huangquanLeader'||u.kind==='scorpion'||u.kind==='fireDragonGod'||u.kind==='demonDragonBladesman'||u.kind==='womaLeader'||u.kind==='magicDragonLord'||u.kind==='zumaLeader'||u.kind==='blackMaggot'||u.kind==='centipede'||u.kind==='sheep'||u.kind==='giantWorm'||u.kind==='flowerKissSpider'||u.kind==='evilCentipede'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='niumoKing'||u.kind==='redSnake'||u.kind==='chicken'||u.kind==='deer'||u.kind==='zumaStatue'||u.kind==='orc'||u.kind==='womaWarrior'||u.kind==='scarecrow'||u.kind==='hongmoPigGuard'||u.kind==='hongmoLeader'||u.kind==='bloodZombie'||u.kind==='demonDragonBruiser'||u.kind==='wolf'||u.kind==='redBoar'||u.kind==='zumaGuardian'||u.kind==='whiteBoar'||u.kind==='blackBoar'||u.kind==='scorpionSnake'||u.kind==='hookCat';

        const pixels=this.monsterPixels[u.kind],displayScale=this.actorDisplayScale(),ratio=sceneEffectDensity(displayScale),shadowWidth=pixels?pixels.shadowWidth*displayScale:55*ratio;

        const shadow=this.sprite('Shadow',root,'shadow',0,u.kind==='hero'?-3:0,shadowWidth,pixels?Math.min(18*ratio,shadowWidth*.14):25*ratio).node;

        shadow.addComponent(UIOpacity).opacity=generated?155:130;

        const body=this.makeNode('Spine',root);const skeleton=body.addComponent(sp.Skeleton);skeleton.skeletonData=this.skeletons[u.kind];

        // Original atlases use PMA; generated monster pixels retain straight alpha.

        skeleton.premultipliedAlpha=!generated;
        if(u.kind==='hero')configureHeroAttack(skeleton);
        skeleton.setAnimation(0,'idle',true);

        if(u.kind==='hero')this.applyWeapon(skeleton);

        if(u.kind==='hero'&&this.outfitBack){

            const back=this.makeNode('OutfitBackAccessory',root);back.setSiblingIndex(body.getSiblingIndex());

            back.addComponent(OutfitBackAccessory).configure(body,skeleton,this.sprites['outfit-back'],this.outfitBack);

        }

        const barY=pixels?pixels.height*displayScale+14:91*ratio,health=this.makeNode('Health',root,0,barY,65,8);

        health.active=u.kind!=='hero';

        this.sprite('BG',health,'hp-bg',0,0,68,9).type=Sprite.Type.SLICED;const bar=this.sprite('Fill',health,u.kind==='hero'?'hp':'hp-red',-32,0,64,6);

        bar.type=Sprite.Type.SLICED;bar.node.getComponent(UITransform).anchorX=0;

        const label=this.text('Name',root,u.kind==='corpseKing'?'尸王':u.kind==='womaWarlord'?'沃玛战将':u.kind==='womaGuard'?'沃玛卫士':u.kind==='huangquanLeader'?'黄泉教主':u.kind==='fireDragonGod'?'火龙神':u.kind==='demonDragonBladesman'?'魔龙刀兵':u.kind==='womaLeader'?'沃玛教主':u.kind==='magicDragonLord'?'魔龙教主':u.kind==='zumaLeader'?'祖玛教主':u.kind==='blackMaggot'?'黑色恶蛆':u.kind==='centipede'?'蜈蚣':u.kind==='sheep'?'羊':u.kind==='giantWorm'?'巨型蠕虫':u.kind==='flowerKissSpider'?'花吻蜘蛛':u.kind==='evilCentipede'?'邪恶钳虫':u.kind==='steelFangSpiderNew'?'新钢牙蜘蛛':u.kind==='niumoKing'?'牛魔王':u.kind==='redSnake'?'红蛇':u.kind==='chicken'?'鸡':u.kind==='deer'?'鹿':u.kind==='hero'?'战士':u.kind==='zumaStatue'?'祖玛雕像':u.kind==='orc'?'半兽人':u.kind==='womaWarrior'?'沃玛战士':u.kind==='scarecrow'?'稻草人':u.kind==='hongmoPigGuard'?'虹魔猪卫':u.kind==='hongmoLeader'?'虹魔教主':u.kind==='bloodZombie'?'血僵尸':u.kind==='demonDragonBruiser'?'魔龙力士':u.kind==='hookCat'?'多钩猫':u.kind==='scorpion'?'蝎子':u.kind==='scorpionSnake'?'蝎蛇':u.kind==='redBoar'?'红野猪':u.kind==='zumaGuardian'?'祖玛卫士':u.kind==='whiteBoar'?'白野猪':u.kind==='blackBoar'?'黑野猪':'狼',0,barY+18,13,u.kind==='hero'?new Color(240,233,180):new Color(247,213,166),100);

        label.node.active=u.kind!=='hero';

        const view:ActorView={root,body,shadow,skeleton,health,bar,label,animation:'idle',deathAge:0,hitAge:0};

        if(generated)skeleton.setMix('attack','idle',(u.kind==='bloodZombie'||u.kind==='huangquanLeader'||u.kind==='scarecrow'||u.kind==='deer'||u.kind==='niumoKing'||u.kind==='scorpion'||u.kind==='womaLeader'||u.kind==='centipede'||u.kind==='evilCentipede'||u.kind==='zumaGuardian')?0:.06);
        if(u.kind!=='hero'){
            if(u.kind==='zumaStatue'){skeleton.setMix('idle','move',.08);skeleton.setMix('move','idle',.08);}
        }

        this.bindAnimationListeners(view);

        root.addComponent(UIOpacity);this.actors.set(u.id,view);this.face(u,view);

    }

    private bindAnimationListeners(view:ActorView){

        const skeleton=view.skeleton;

        skeleton.setStartListener(entry=>{if(entry.trackIndex===0)view.animation=entry.animation.name;});

        skeleton.setCompleteListener(entry=>{if(entry.trackIndex===1)skeleton.clearTrack(1);});

    }

    /** Replace only the hero's render assets; battle state and animation phase continue. */

    public setOutfit(id:string,updateUrl=true){

        const index=this.outfits.findIndex(o=>o.id===id),option=this.outfits[index];if(!option||!this.outfitSkeletons[id])return false;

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

            const speed=v.skeleton.timeScale;

            // Replacing native Spine data can dispatch queued start events for

            // disposed tracks. Drain replacement events before rebinding readers.

            v.skeleton.setStartListener(null);v.skeleton.setCompleteListener(null);

            v.skeleton.clearTracks();

            for(const child of [...v.root.children])if(child.name==='OutfitBackAccessory'){

                child.active=false;child.removeFromParent();child.destroy();

            }

            v.skeleton.skeletonData=this.skeletons.hero;v.skeleton.premultipliedAlpha=true;

            configureHeroAttack(v.skeleton);v.skeleton.timeScale=speed;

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

            this.bindAnimationListeners(v);

            this.applyWeapon(v.skeleton);

            if(this.outfitBack){

                const back=this.makeNode('OutfitBackAccessory',v.root);back.setSiblingIndex(v.body.getSiblingIndex());

                back.addComponent(OutfitBackAccessory).configure(v.body,v.skeleton,this.sprites['outfit-back'],this.outfitBack);

            }

        }

        

        if(updateUrl&&typeof window!=='undefined'){

            const url=new URL(window.location.href);url.searchParams.set('outfit',id);window.history.replaceState(null,'',url.toString());

        }

        return true;

    }

    /** Swap the texture on the existing weighted attachment; keep tracks and battle state. */

    public setWeapon(id:string,remember=true){

        const index=this.weapons.findIndex(weapon=>weapon.id===id);

        if(index<0||!this.weaponTextures[id])return false;

        if(id!==this.weaponId){

            this.weaponId=id;

            const hero=this.actors.get(0);if(hero)this.applyWeapon(hero.skeleton);

        }

        this.weaponPage=Math.floor(index/this.weaponPageSize);

        

        if(remember){

            const url=new URL(window.location.href);url.searchParams.set('weapon',id);

            window.history.replaceState(null,'',url.toString());

            try{window.localStorage.setItem(this.map?.id==='attributeTrial'?'project.attributeTrial.weapon':'project.weapon',id);}catch{/* The URL still preserves selection. */}

            

        }

        return true;

    }

    private applyWeapon(skeleton:sp.Skeleton){

        const texture=this.weaponTextures[this.weaponId];

        if(texture)skeleton.setSlotTexture('archer24',texture,true);

    }

    public acquireMonsterPreview(option:MonsterOption):MonsterLease {
        if(!option.skeleton)throw new Error('Missing monster skeleton: '+option.id);
        return acquireMonster(option.skeleton+'Pixels');
    }
    public monsterMemoryOwners(){return monsterLeaseSnapshot();}
    private acquireMapMonsters(map:MapConfig){
        const assets:Record<string,sp.SkeletonData>={};
        const options=this.monsterCatalogOptions.filter(m=>m.id!=='mixed'&&m.skeleton&&Array.isArray(map[m.spawnKey])&&map[m.spawnKey].length>0);
        const leases=options.map(m=>this.acquireMonsterPreview(m));
        const ready=Promise.all(leases.map((l,i)=>l.ready.then(asset=>{assets[options[i].id]=asset;})));
        return {leases,ready,assets};
    }

    private async restoreMonsterChoice(requested:string|null){
        if(this.mapDefinition.mode==='safe'||this.map.id==='monsterShowcase'){this.monsterId='mixed';return;}

        const params=new URLSearchParams(window.location.search);let saved:string|null=null,tab:string|null=null;

        try{saved=window.localStorage.getItem('project.monster');tab=window.localStorage.getItem('project.catalogTab');}catch{/* URL selection still works. */}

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
            if(this.economy){battle.attachEconomy(this.economy,this.baseMap,this.mapDefinition.mode==='field'&&id==='mixed'&&!new URLSearchParams(window.location.search).has('loot'));this.equipmentStore?.sync();this.combatSettings?.sync();}

            this.monsterPage=Math.floor(this.monsters.findIndex(m=>m.id===id)/this.monsterPageSize);

            this.restart();
            this.mapLeases=pending.leases;this.pendingMapLeases=[];committed=true;
            for(const key of Object.keys(this.skeletons))if(key!=='hero'&&!pending.assets[key])delete this.skeletons[key];
            oldLeases.forEach(l=>l.release());

            if(remember){

                const url=new URL(window.location.href);url.searchParams.set('monster',id);url.searchParams.set('spawn','all');

                window.history.replaceState(null,'',url.toString());

                try{window.localStorage.setItem('project.monster',id);}catch{/* The URL retains selection. */}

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

    private face(u:Unit,v:ActorView){

        const forward=(u.kind==='corpseKing'||u.kind==='demonDragonBruiser'||u.kind==='deer'||u.kind==='orc'||u.kind==='evilCentipede'||u.kind==='womaWarlord'||u.kind==='whiteBoar'||u.kind==='womaGuard'||u.kind==='redBoar'||u.kind==='zumaLeader'||u.kind==='huangquanLeader'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='flowerKissSpider'||u.kind==='fireDragonGod'||u.kind==='zumaStatue'||u.kind==='demonDragonBladesman'||u.kind==='magicDragonLord'||u.kind==='hero'||u.kind==='sheep'||u.kind==='redSnake'||u.kind==='zumaGuardian'||u.kind==='niumoKing')?1:-1;

        const displayScale=u.kind==='hero'?this.heroDisplayScale():this.actorDisplayScale();

        v.body.setScale(displayScale*u.facing*forward,displayScale,1);

        const pixels=this.monsterPixels[u.kind];

        if(pixels)v.shadow.setPosition(pixels.shadowX*v.body.scale.x,0);

    }

    /** Frame the complete native motion range by moving the preview camera. */

    public frameMonsterPreview(u:Unit){

        const v=this.actors.get(u.id),bounds=this.monsterPixels[u.kind]?.previewBounds;if(!v||!bounds)return;

        const scale=this.actorDisplayScale(),width=(bounds[2]-bounds[0])*scale,height=(bounds[3]-bounds[1])*scale;

        const zoom=Math.min(1,600/width,950/height);

        const x=v.root.position.x+(bounds[0]+bounds[2])*.5*v.body.scale.x;

        const y=v.root.position.y+(bounds[1]+bounds[3])*.5*scale;

        this.world.setScale(zoom,zoom,1);this.world.setPosition(-x*zoom,-y*zoom);

    }

    private play(u:Unit,name:string,loop:boolean){
        if(u.kind==='hero'&&name==='attack')name=heroAttackName();
        const v=this.actors.get(u.id);if(!v||v.animation===name&&loop)return;

        if(name==='die')v.skeleton.clearTrack(1);

        v.animation=name;const entry=v.skeleton.setAnimation(0,name,loop);
        if(u.kind==='redBoar'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,4/3);}
        if(u.kind==='whiteBoar'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}

        if(u.kind==='hero'&&isHeroAttack(name)){
            entry.animationEnd=HERO_ATTACK_SECONDS;
            const speed=this.battle.attributeProfile==='classic'?(u.castSpeedBps||10000)/10000:1;
            entry.timeScale=speed;v.skeleton.addAnimation(0,'idle',true,HERO_ATTACK_SECONDS);
        }

        if(u.kind==='zumaGuardian'&&name==='attack'){

            // New Guardian art contact at 467ms reaches the unchanged 500ms combat hit.

            entry.timeScale=467/500;v.skeleton.addAnimation(0,'idle',true,0);

        }

        // Authored 2D bruiser clip uses its calibrated contact time; combat data unchanged.
        if(u.kind==='demonDragonBruiser'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,0);}
        if(u.kind==='orc'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}
        if(u.kind==='blackBoar'&&name==='attack'){

            // Keep the native Ogre motion intact. Uniform playback speed maps

            // its 16/30s club contact to the existing 400ms combat event.

            entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,4/3);

        }

        // Approved statue impact .54s maps to the unchanged 400ms combat event.
        if(u.kind==='zumaStatue'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}
        if(u.kind==='corpseKing'&&name==='attack'){entry.timeScale=1.25;v.skeleton.addAnimation(0,'idle',true,0);}
        if(u.kind==='bloodZombie'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}

        if(u.kind==='hongmoPigGuard'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='hongmoLeader'&&name==='attack'){entry.timeScale=13/6;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='scarecrow'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}

        if(u.kind==='womaWarlord'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}
        if(u.kind==='womaGuard'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}
        if(u.kind==='womaWarrior'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='scorpionSnake'&&name==='attack'){

            entry.timeScale=1.5;v.skeleton.addAnimation(0,'idle',true,0);

        }

        if(u.kind==='demonDragonBladesman'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration); }if((u.kind==='magicDragonLord'||u.kind==='zumaLeader'||u.kind==='blackMaggot'||u.kind==='redSnake'||u.kind==='blackJawSpider'||u.kind==='steelFangSpiderNew'||u.kind==='flowerKissSpider'||u.kind==='giantWorm'||u.kind==='sheep')&&name==='attack'){v.skeleton.addAnimation(0,'idle',true,0);}

        // Authored fire impact .8s / 2 = existing 400ms damage event.
        if(u.kind==='fireDragonGod'&&name==='attack'){entry.timeScale=2;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='magicDragonLord'&&name==='attack')entry.timeScale=1.18;
        if(u.kind==='huangquanLeader'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}

        if(u.kind==='chicken'&&name==='attack'){entry.timeScale=.75;v.skeleton.addAnimation(0,'idle',true,0);}
        if(u.kind==='deer'&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}
        if((u.kind==='niumoKing'||u.kind==='scorpion'||u.kind==='womaLeader'||u.kind==='centipede'||u.kind==='evilCentipede')&&name==='attack'){entry.timeScale=1;v.skeleton.addAnimation(0,'idle',true,entry.animation.duration);}
        if(u.kind==='hookCat'&&name==='attack'){

            entry.timeScale=17/12;v.skeleton.addAnimation(0,'idle',true,0);

        }

    }

    private sound(name:string){if(this.audioReady&&this.clips[name])this.audio.playOneShot(this.clips[name],name==='hit'?.22:.35);}

    private consumeEvents(){
        for(const e of this.battle.events){if(e.type==='spawn'){this.equipmentDrops?.enemySpawned(e.unit);const old=this.actors.get(e.unit);if(old){old.root.destroy();this.actors.delete(e.unit);}this.createActor(this.battle.units[e.unit]);}}


        for(const e of this.battle.events){const u=this.battle.units[e.unit],v=this.actors.get(e.unit);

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

            if(e.type==='attack-cancel'&&u.kind==='hero'){this.clearGongshaFx();this.clearLiehuoFx();this.clearSwordFx();}

            if(e.type==='hit'){

                const target=this.battle.units[e.target],tv=this.actors.get(e.target);tv.hitAge=.12;
                // Damage flash, hit effects and numbers remain; no monster hurt clip interrupts its action.

                this.floatingDamage(target,e.amount,e.critical);this.hitFx(target);this.sound('hit');

            }

            if(e.type==='death'){
                if(u.kind!=='hero'){
                    if(this.economy){if(e.reward){
                        for(const id of e.reward.items)this.equipmentDrops?.spawn(id,{x:u.x*P,y:u.y*P});
                        this.equipmentDrops?.feed.notifyRewards('economy-'+e.reward.eventId,[{kind:'gold',amount:e.reward.gold},{kind:'yuanbao',amount:e.reward.yuanbao}].filter(r=>r.amount>0) as any);
                    }}else this.equipmentDrops?.enemyDied(u.id,{x:u.x*P,y:u.y*P});
                }
                this.play(u,'die',false);v.health.active=false;v.label.node.active=false;this.sound(u.kind==='hero'?'hero-die':'wolf-die');if(u.kind==='hero'){this.clearGongshaFx();this.clearLiehuoFx();this.clearSwordFx();}
            }

            if(e.type==='end'){this.finishedAge=.001;this.keys.clear();this.resetPointer();}

        }

        this.battle.events.length=0;

    }

    private floatingDamage(u:Unit,amount:number,crit:boolean){

        const label=this.text('Damage',this.overlay,String(amount),u.x*P+(Math.random()-.5)*20,u.y*P+(u.kind==='fireDragonGod'?1119:u.kind==='demonDragonBladesman'?500:u.kind==='womaLeader'?518:u.kind==='magicDragonLord'?754:u.kind==='zumaLeader'?500:u.kind==='blackMaggot'?100:u.kind==='centipede'?250:u.kind==='scorpionSnake'?200:u.kind==='sheep'?100:u.kind==='giantWorm'?145:u.kind==='flowerKissSpider'?245:u.kind==='evilCentipede'?460:u.kind==='blackJawSpider'?180:u.kind==='steelFangSpiderNew'?190:u.kind==='deer'?140:u.kind==='zumaStatue'?325:u.kind==='womaWarlord'?472:u.kind==='womaGuard'?520:u.kind==='womaWarrior'?310:u.kind==='hongmoPigGuard'?160:u.kind==='hongmoLeader'?345:u.kind==='corpseKing'?328:u.kind==='bloodZombie'?170:u.kind==='redBoar'?98:u.kind==='zumaGuardian'?115:u.kind==='whiteBoar'?113:u.kind==='blackBoar'?113:70)*sceneEffectDensity(),crit?34:27,

            u.kind==='hero'?new Color(255,121,86):new Color(255,241,187),120);

        label.node.addComponent(UIOpacity);this.floats.push({node:label.node,age:0,duration:.75,x:label.node.position.x,y:label.node.position.y});

    }

    private hitFx(u:Unit){

        const frame=this.sprites.hit.clone();frame.rect=new Rect(0,0,128,128);frame.originalSize=new Size(128,128);

        const n=this.makeNode('Impact',this.overlay,u.x*P,u.y*P+(u.kind==='fireDragonGod'?500:u.kind==='demonDragonBladesman'?240:u.kind==='womaLeader'?245:u.kind==='magicDragonLord'?350:u.kind==='zumaLeader'?240:u.kind==='blackMaggot'?45:u.kind==='centipede'?120:u.kind==='scorpionSnake'?95:u.kind==='giantWorm'?65:u.kind==='flowerKissSpider'?110:u.kind==='evilCentipede'?210:u.kind==='blackJawSpider'?85:u.kind==='steelFangSpiderNew'?90:u.kind==='deer'?65:u.kind==='zumaStatue'?155:u.kind==='womaWarlord'?230:u.kind==='womaGuard'?250:u.kind==='womaWarrior'?150:u.kind==='hongmoPigGuard'?75:u.kind==='hongmoLeader'?170:u.kind==='corpseKing'?164.0:u.kind==='bloodZombie'?85:u.kind==='redBoar'?42:u.kind==='zumaGuardian'?50:u.kind==='whiteBoar'?50:u.kind==='blackBoar'?50:26)*sceneEffectDensity(),70,70);const s=n.addComponent(Sprite);s.spriteFrame=frame;s.sizeMode=Sprite.SizeMode.CUSTOM;n.getComponent(UITransform).setContentSize(70,70);

        const factor=sceneEffectDensity();n.setScale(factor,factor,1);

        this.floats.push({node:n,age:0,duration:.5,x:n.position.x,y:n.position.y,sprite:s,hit:true});

    }

    private prepareGongshaFrames(){

        const size=GONGSHA_LIGHT.framePixels;

        for(let i=0;i<GONGSHA_LIGHT.frames*GONGSHA_LIGHT.directions;i++){

            const frame=new SpriteFrame();frame.texture=this.sprites['gongsha-frames'].texture;

            frame.rect=new Rect(i%GONGSHA_LIGHT.columns*size,Math.floor(i/GONGSHA_LIGHT.columns)*size,size,size);

            frame.originalSize=new Size(size,size);frame.packable=false;this.gongshaFrames.push(frame);

        }

    }

    /** Sample once at release; emitted trails must not inherit later actor movement. */
    private captureWeaponFxPose():WeaponFxPose|null{
        const view=this.actors.get(0),tip=WEAPON_VFX_TIPS[this.weaponId];
        if(!view||!tip)return null;
        const slot=view.skeleton.findSlot('archer24'),attachment=slot?.getAttachment() as any;
        if(!attachment||attachment.worldVerticesLength!==8)return null;
        const vertices=new Float32Array(8);attachment.computeWorldVertices(slot,0,8,vertices,0,2);
        const grip=weaponTipOnQuad(vertices,[176/896,288/480]),end=weaponTipOnQuad(vertices,tip);
        const gx=view.root.position.x+grip.x*view.body.scale.x,gy=view.root.position.y+grip.y*view.body.scale.y;
        const tipDX=(end.x-grip.x)*view.body.scale.x,tipDY=(end.y-grip.y)*view.body.scale.y;
        let dx=tipDX,dy=tipDY;
        const axis=WEAPON_VFX_AXES[this.weaponId];
        if(axis){
            // A curved blade's raised tip measures reach, not the direction of its handle.
            const lower=weaponTipOnQuad(vertices,[axis[0],axis[1]]),upper=weaponTipOnQuad(vertices,[axis[2],axis[3]]);
            dx=(upper.x-lower.x)*view.body.scale.x;dy=(upper.y-lower.y)*view.body.scale.y;
        }
        // Keep the weapon pose for grip registration and the unchanged Gongsha base light.
        const mirror=this.battle.hero.facing<0?-1:1;
        return {gx,gy,dx,dy,tipDX,tipDY,mirror,displayScale:this.heroDisplayScale()};
    }

    private lockReleasedSwordFx(){
        const pose=this.captureWeaponFxPose();if(!pose)return;
        for(const f of [...this.gongshaFx,...this.liehuoFx])if(!f.weaponPose)f.weaponPose={...pose};
        this.syncGongshaFx();
    }

    private syncGongshaFx(){
        const live=this.captureWeaponFxPose();
        for(const f of this.liehuoFx){
            const pose=f.weaponPose||live;if(!pose)continue;
            const {gx,gy,dx,dy,mirror,displayScale}=pose;
            const [ax,ay,bx,by]=LIEHUO_SEGMENTS[f.frame],t=f.node.getComponent(UITransform);
            t.setAnchorPoint((LIEHUO_LIGHT.originX+ax)/LIEHUO_LIGHT.nativeCellSize,1-(LIEHUO_LIGHT.originY+ay)/LIEHUO_LIGHT.nativeCellSize);
            // One actor-relative native pixel density for every frame and weapon.
            // Mirror the complete right cell and its grip together, without reversing time.
            const scale=LIEHUO_LIGHT.heroArtHeight/LIEHUO_LIGHT.nativeActorHeight*displayScale;
            f.node.setPosition(gx,gy);f.node.setScale(mirror*scale,scale,1);
            f.node.angle=(Math.atan2(dy,dx)-Math.atan2(ay-by,mirror*(bx-ax)))*180/Math.PI;
        }

        for(const f of this.gongshaFx)if(f.cisha){
            const pose=f.weaponPose||live;if(!pose)continue;
            const {displayScale}=pose;
            const e=f.extension,t=e.node.getComponent(UITransform);
            const nativeActorHeight=CISHA_EXTENSION.nativeActorHeights[e.direction===6?6:2];
            const scale=CISHA_EXTENSION.heroArtHeight/nativeActorHeight*displayScale*cishaExtensionNativePerPixel(e.frame)/(t.width/CISHA_EXTENSION.framePixels);
            const [anchorX,anchorY]=CISHA_WAVE_ANCHORS[e.frame];
            t.setAnchorPoint(e.direction===6?1-anchorX/CISHA_EXTENSION.framePixels:anchorX/CISHA_EXTENSION.framePixels,1-anchorY/CISHA_EXTENSION.framePixels);
            e.node.setScale(scale,scale,1);e.node.angle=swordOrientation(f.aimDirection).angle;
            // Collision uses attack origin + direction. A constant torso-height
            // plane keeps the same visual line through every grounded target.
            e.node.setPosition(f.attackOrigin.x*P,f.attackOrigin.y*P+SWORD_CAST_HEIGHT*sceneEffectDensity(displayScale));
        }

        for(const f of this.gongshaFx)if(f.gongsha){
            const pose=f.weaponPose||live;if(!pose)continue;
            const {gx,gy,dx,dy,tipDX,tipDY}=pose;
            const [ax,ay,bx,by]=GONGSHA_SEGMENTS[f.direction][f.frame];
            // Foreshortened native blades must not magnify a small end-on view into a giant trail.
            const sourceLength=Math.max(48,Math.hypot(bx-ax,by-ay)),t=f.node.getComponent(UITransform);
            t.setAnchorPoint((128+ax)/256,1-(128+ay)/256);
            const scale=Math.hypot(tipDX,tipDY)/(sourceLength*t.width/256);
            f.node.setScale(scale,scale,1);f.node.angle=(Math.atan2(dy,dx)-Math.atan2(ay-by,bx-ax))*180/Math.PI;
            f.node.setPosition(gx,gy);
        }
    }

    private spawnGongshaFx(origin:Point,direction:Point,gongsha:boolean,cisha:boolean){

        const size=GONGSHA_LIGHT.nativeCellSize/GONGSHA_LIGHT.sourcePixelsPerWorld*P;

        const factor=sceneEffectDensity();

        const n=this.makeNode('GongshaBaseLight',this.overlay,origin.x*P,origin.y*P,size,size);
        n.active=gongsha;

        const directionIndex=gongshaDirection({x:this.battle.hero.facing,y:0});n.setScale(factor,factor,1);

        n.getComponent(UITransform).setAnchorPoint(.5,.5);

        n.addComponent(UIOpacity).opacity=gongshaSample(0).opacity;

        const sprite=n.addComponent(Sprite);sprite.spriteFrame=this.gongshaFrames[gongshaAtlasIndex(directionIndex,0)];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.customMaterial=this.swordPaletteMaterials.gongsha;
        // Mir's sword trail is emitted light. Additive blending preserves the
        // authored intensity and cannot paint a dark cloud over pale terrain.
        // Creator 3.8.8 exposes srcBlendFactor but keeps the destination as
        // _dstBlendFactor. Set the actual renderer state, then refresh its pass.
        const emitted=sprite as Sprite&{_srcBlendFactor:gfx.BlendFactor;_dstBlendFactor:gfx.BlendFactor;_updateBlendFunc:()=>void};
        emitted._srcBlendFactor=gfx.BlendFactor.SRC_ALPHA;emitted._dstBlendFactor=gfx.BlendFactor.ONE;emitted._updateBlendFunc();

        n.getComponent(UITransform).setContentSize(size,size);

        // Separate visual node, but one attack instance and clock for both layers.

        const extension=this.createCishaExtension(origin,direction);

        this.gongshaFx.push({node:n,age:0,duration:Math.max(gongsha?GONGSHA_FX_SECONDS:0,cisha?CISHA_EXTENSION.duration:0),sprite,frame:0,gongsha,cisha,direction:directionIndex,extension,aimDirection:Object.freeze({...direction}),attackOrigin:Object.freeze({...origin}),groundY:origin.y*P});
        if(gongsha||cisha){const track=this.actors.get(0)?.skeleton.getCurrent(0);if(isHeroAttack(track?.animation.name)&&track?.next)track.next.delay=Math.max(track.next.delay,Math.max(gongsha?GONGSHA_FX_SECONDS:0,cisha?CISHA_EXTENSION.duration:0));}
        this.syncGongshaFx();

    }

    private updateGongshaFx(dt:number){

        this.gongshaFx=this.gongshaFx.filter(f=>{

            f.age+=dt;

            if(f.age>=f.duration||this.battle.hero.hp<=0){f.extension.node.destroy();f.node.destroy();return false;}

            const sample=gongshaSample(f.age);

            if(sample.frame!==f.frame){f.frame=sample.frame;f.sprite.spriteFrame=this.gongshaFrames[gongshaAtlasIndex(f.direction,f.frame)];}


            const extension=cishaExtensionSample(f.age),e=f.extension;e.node.active=f.cisha&&extension.active;

            if(e.frame!==extension.frame){e.frame=extension.frame;e.sprite.spriteFrame=this.cishaExtensionFrames[cishaExtensionIndex(e.direction,e.frame)];const a=cishaExtensionAnchor(e.frame,e.direction);e.node.getComponent(UITransform).setAnchorPoint(a.x,a.y);}

            e.node.getComponent(UIOpacity).opacity=extension.opacity;
            f.node.getComponent(UIOpacity).opacity=sample.opacity;
            f.node.active=f.gongsha&&f.age<GONGSHA_FX_SECONDS;

            return true;

        });

    }

    private clearGongshaFx(){for(const f of this.gongshaFx){f.extension.node.destroy();f.node.destroy();}this.gongshaFx=[];}

    private prepareCishaExtensionFrames(){

        const size=CISHA_EXTENSION.framePixels;

        for(let i=0;i<CISHA_EXTENSION.frames*CISHA_EXTENSION.directions;i++){

            const frame=new SpriteFrame();frame.texture=this.sprites['cisha-extension'].texture;

            frame.rect=new Rect(i%3*size,Math.floor(i/3)*size,size,size);frame.originalSize=new Size(size,size);frame.packable=false;this.cishaExtensionFrames.push(frame);

        }

    }

    private createCishaExtension(origin:Point,direction:Point){

        const size=CISHA_EXTENSION.nativeCellSize*CISHA_EXTENSION.displayScale/CISHA_EXTENSION.sourcePixelsPerWorld*P;

        const factor=sceneEffectDensity();

        const node=this.makeNode('CishaExtensionLight',this.overlay,origin.x*P,origin.y*P+SWORD_CAST_HEIGHT*factor,size,size);

        const orientation=swordOrientation(direction);node.setScale(orientation.mirror*factor,factor,1);node.angle=orientation.angle;

        const directionIndex=orientation.mirror<0?6:2;const anchor=cishaExtensionAnchor(0,directionIndex);node.getComponent(UITransform).setAnchorPoint(anchor.x,anchor.y);

        node.addComponent(UIOpacity).opacity=0;node.active=false;

        const sprite=node.addComponent(Sprite);sprite.spriteFrame=this.cishaExtensionFrames[cishaExtensionIndex(directionIndex,0)];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.customMaterial=this.swordPaletteMaterials.cisha;

        node.getComponent(UITransform).setContentSize(size,size);return {node,sprite,frame:0,direction:directionIndex};

    }

    private prepareLiehuoFrames(){

        const size=LIEHUO_LIGHT.framePixels;

        for(let i=0;i<LIEHUO_LIGHT.frames;i++){

            const frame=new SpriteFrame();frame.texture=this.sprites['liehuo-frames'].texture;

            frame.rect=new Rect(i%LIEHUO_LIGHT.columns*size,Math.floor(i/LIEHUO_LIGHT.columns)*size,size,size);

            frame.originalSize=new Size(size,size);frame.packable=false;this.liehuoFrames.push(frame);

        }

    }

    private spawnLiehuoFx(origin:Point,direction:Point){

        const size=LIEHUO_LIGHT.nativeCellSize;

        const factor=sceneEffectDensity();

        const n=this.makeNode('LiehuoSwordFlame',this.overlay,origin.x*P,origin.y*P+SWORD_CAST_HEIGHT*factor,size,size);

        const orientation=swordOrientation({x:this.battle.hero.facing,y:0});n.setScale(orientation.mirror*factor,factor,1);n.angle=orientation.angle;

        n.getComponent(UITransform).setAnchorPoint(LIEHUO_LIGHT.originX/size,1-LIEHUO_LIGHT.originY/size);

        n.addComponent(UIOpacity);const sprite=n.addComponent(Sprite);sprite.spriteFrame=this.liehuoFrames[0];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        // Flame is emitted light, using the original native additive intensity.
        const emitted=sprite as Sprite&{_srcBlendFactor:gfx.BlendFactor;_dstBlendFactor:gfx.BlendFactor;_updateBlendFunc:()=>void};
        emitted._srcBlendFactor=gfx.BlendFactor.SRC_ALPHA;emitted._dstBlendFactor=gfx.BlendFactor.ONE;emitted._updateBlendFunc();

        n.getComponent(UITransform).setContentSize(size,size);

        this.liehuoFx.push({node:n,age:0,duration:LIEHUO_FX_SECONDS,sprite,frame:0,groundY:origin.y*P});
        const track=this.actors.get(0)?.skeleton.getCurrent(0);
        if(isHeroAttack(track?.animation.name)&&track?.next)track.next.delay=Math.max(track.next.delay,LIEHUO_FX_SECONDS);
        this.syncGongshaFx();

    }

    private updateLiehuoFx(dt:number){

        this.liehuoFx=this.liehuoFx.filter(f=>{

            f.age+=dt;if(f.age>=f.duration||this.battle.hero.hp<=0){f.node.destroy();return false;}

            const sample=liehuoSample(f.age);

            if(sample.frame!==f.frame){f.frame=sample.frame;f.sprite.spriteFrame=this.liehuoFrames[f.frame];}

            f.node.getComponent(UIOpacity).opacity=sample.opacity;return true;

        });

    }

    private clearLiehuoFx(){for(const f of this.liehuoFx)f.node.destroy();this.liehuoFx=[];}

    private prepareSwordFrames(){

        const size=SWORD_LIGHT.framePixels;

        for(const layer of Object.keys(SWORD_LAYERS) as SwordLayer[]){

            this.swordFrames[layer]=[];

            for(let i=0;i<SWORD_LAYERS[layer].frames;i++){

                const frame=new SpriteFrame();frame.texture=this.sprites[layer].texture;

                frame.rect=new Rect(i%SWORD_LIGHT.columns*size,Math.floor(i/SWORD_LIGHT.columns)*size,size,size);

                frame.originalSize=new Size(size,size);frame.packable=false;this.swordFrames[layer].push(frame);

            }

        }

    }

    private spawnSwordFx(ability:PreparedSwordAbility,origin:Point,direction:Point){

        const size=SWORD_LIGHT.nativeCellSize;

        const orientation=swordOrientation(direction),factor=swordNativeScale(this.actorDisplayScale());

        for(const layer of SWORD_SKILL_LAYERS[ability]){

            const groundY=origin.y*P;

            const node=this.makeNode(layer,this.overlay,origin.x*P,groundY,size,size);

            const anchor=swordLayerAnchor(layer,0);node.setScale(orientation.mirror*factor,factor,1);node.angle=orientation.angle;

            node.getComponent(UITransform).setAnchorPoint(anchor.x,anchor.y);

            node.addComponent(UIOpacity);const sprite=node.addComponent(Sprite);sprite.spriteFrame=this.swordFrames[layer][0];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
            // Original native RGB was additive light. Alpha now carries its exact
            // emission footprint, so pale ground cannot acquire a dark halo.
            const emitted=sprite as Sprite&{_srcBlendFactor:gfx.BlendFactor;_dstBlendFactor:gfx.BlendFactor;_updateBlendFunc:()=>void};
            emitted._srcBlendFactor=gfx.BlendFactor.SRC_ALPHA;emitted._dstBlendFactor=gfx.BlendFactor.ONE;emitted._updateBlendFunc();

            node.getComponent(UITransform).setContentSize(size,size);node.active=SWORD_LAYERS[layer].startSlot===0;

            this.swordFx.push({node,sprite,layer,groundY,age:0,duration:swordLayerSeconds(layer),frame:0});

        }

    }

    private updateSwordFx(dt:number){

        this.swordFx=this.swordFx.filter(f=>{

            f.age+=dt;if(f.age>=f.duration||this.battle.hero.hp<=0){f.node.destroy();return false;}

            const s=swordLayerSample(f.layer,f.age);f.node.active=s.active;

            if(s.frame!==f.frame){

                f.frame=s.frame;f.sprite.spriteFrame=this.swordFrames[f.layer][s.frame];

                const anchor=swordLayerAnchor(f.layer,s.frame);f.node.getComponent(UITransform).setAnchorPoint(anchor.x,anchor.y);

                f.node.setPosition(f.node.position.x,f.groundY);

            }

            f.node.getComponent(UIOpacity).opacity=s.opacity;return true;

        });

    }

    private clearSwordFx(){for(const f of this.swordFx)f.node.destroy();this.swordFx=[];}

    private restart(){
        this.worldMap?.close();this.npcDialogue?.close();

        if(!this.battle)return;this.equipmentDrops?.clear();this.battle.restart();this.accumulator=0;this.finishedAge=0;this.tipTime=0;this.keys.clear();this.resetPointer();

        for(const v of this.actors.values()){

            v.skeleton.setStartListener(null);v.skeleton.setCompleteListener(null);v.skeleton.clearTracks();v.skeleton.skeletonData=null;

            v.root.active=false;v.root.removeFromParent();v.root.destroy();

        }

        this.actors.clear();

        for(const f of this.floats)f.node.destroy();this.floats=[];

        this.clearGongshaFx();this.clearLiehuoFx();this.clearSwordFx();



        for(const u of this.battle.units){this.createActor(u);if(u.hp<=0){const v=this.actors.get(u.id);v.deathAge=10;v.root.getComponent(UIOpacity).opacity=0;v.health.active=false;v.label.node.active=false;}}

        this.cameraPos={x:0,y:this.battle.hero.y+3};this.updateWorld(1);

        if(this.testing)(window as any).__demo.battle=this.battle;
        if(this.pauseController?.active)this.pauseController.refresh();

    }

    // Render-only: ordinary state refresh never truncates a full raster attack.
    // Combat events retain priority and their original timestamps.
    private crystalRasterClipActive(u:Unit,v:ActorView){
        if(u.kind!=='bloodZombie'&&u.kind!=='zumaStatue'&&u.kind!=='orc'&&u.kind!=='demonDragonBladesman'&&u.kind!=='womaWarlord'&&u.kind!=='whiteBoar'&&u.kind!=='womaGuard'&&u.kind!=='huangquanLeader'&&u.kind!=='scarecrow'&&u.kind!=='deer'&&u.kind!=='niumoKing'&&u.kind!=='scorpion'&&u.kind!=='womaLeader'&&u.kind!=='centipede'&&u.kind!=='evilCentipede'&&u.kind!=='zumaGuardian')return false;
        const track=v.skeleton.getCurrent(0);
        return !!track&&track.animation.name==='attack'&&track.trackTime<track.animationEnd;
    }

    private updateWorld(dt:number){

        const h=this.battle.hero,halfViewW=360/P,halfViewH=640/P;

        const tx=this.map.width<=2*halfViewW?0:clamp(h.x,-this.map.width/2+halfViewW,this.map.width/2-halfViewW),ty=this.map.height<=2*halfViewH?0:clamp(h.y+2,-this.map.height/2+halfViewH,this.map.height/2-halfViewH);

        const a=1-Math.exp(-dt*8);this.cameraPos.x+=(tx-this.cameraPos.x)*a;this.cameraPos.y+=(ty-this.cameraPos.y)*a;

        this.world.setPosition(-this.cameraPos.x*P,-this.cameraPos.y*P);

        for(const u of this.battle.units){const v=this.actors.get(u.id);if(!v)continue;

            const pos=v.root.position,alpha=1-Math.exp(-dt*28);v.root.setPosition(pos.x+(u.x*P-pos.x)*alpha,pos.y+(u.y*P-pos.y)*alpha);

            (v.root as any).depth=u.y*P;this.face(u,v);v.bar.node.getComponent(UITransform).width=64*u.hp/u.maxHp;

            v.hitAge=Math.max(0,v.hitAge-dt);v.skeleton.color=v.hitAge>0?new Color(255,170,140):Color.WHITE;

            if(u.hp<=0){v.deathAge+=dt;v.root.getComponent(UIOpacity).opacity=255*clamp(((u.kind==='corpseKing'?2.4:u.kind==='orc'?2.4:u.kind==='womaWarlord'?2.4:u.kind==='whiteBoar'?2.4:u.kind==='womaGuard'?2.4:u.kind==='huangquanLeader'?2.4:u.kind==='fireDragonGod'?3:u.kind==='zumaLeader'?2.5:u.kind==='zumaStatue'?2.2:u.kind==='demonDragonBladesman'?1.8:u.kind==='womaLeader'?2.4:u.kind==='magicDragonLord'?2.8:u.kind==='zumaGuardian'?2.6:1.8)-v.deathAge)/.7,0,1);}

            else if(u.state!=='attack'&&!this.crystalRasterClipActive(u,v))this.play(u,u.state==='run'||u.state==='return'?(MONSTER_MOVE[u.kind as keyof typeof MONSTER_MOVE]||'run'):'idle',true);

        }

        const children=[...this.objects.children];children.sort((a,b)=>((b as any).depth||0)-((a as any).depth||0));

        children.forEach((n,i)=>n.setSiblingIndex(i));

        this.floats=this.floats.filter(f=>{

            f.age+=dt;if(f.age>=f.duration){if(f.hit)f.sprite.spriteFrame.destroy();f.node.destroy();return false;}

            if(f.hit){const idx=Math.min(15,Math.floor(f.age/.5*16));f.sprite.spriteFrame.rect=new Rect(idx%4*128,Math.floor(idx/4)*128,128,128);}

            else{f.node.setPosition(f.x,f.y+f.age*65);f.node.getComponent(UIOpacity).opacity=255*clamp((f.duration-f.age)/.25,0,1);}

            return true;

        });

        this.updateGongshaFx(dt);this.updateLiehuoFx(dt);this.updateSwordFx(dt);

    }

    update(dt:number){
        if(!this.economyReady)return;
        this.equipmentDrops?.update(Math.min(dt,.1),this.paused||this.settingsOpen,!!this.popups?.root.active);

        if(!this.battle||!this.actors.size||this.paused||this.settingsOpen)return;

        dt=Math.min(dt,.1);

        this.sharedMapScene?.updateAnimations(dt);

        if(!this.testing||!(window as any).__demo?.externalInput){

            let x=(this.keys.has(KeyCode.KEY_D)||this.keys.has(KeyCode.ARROW_RIGHT)?1:0)-(this.keys.has(KeyCode.KEY_A)||this.keys.has(KeyCode.ARROW_LEFT)?1:0);

            let y=(this.keys.has(KeyCode.KEY_W)||this.keys.has(KeyCode.ARROW_UP)?1:0)-(this.keys.has(KeyCode.KEY_S)||this.keys.has(KeyCode.ARROW_DOWN)?1:0);

            if(this.pointer){x=this.stick.x;y=this.stick.y;}this.battle.setInput(x,y);

        }

        this.accumulator+=dt*1000;while(this.accumulator>=this.battle.stepMs){this.battle.step();this.consumeEvents();this.accumulator-=this.battle.stepMs;}
        if(this.economy){this.topHud.setBossStatus(this.economy.remainingBossRewards,this.battle.economyError,this.battle.nextBossRespawnMs);}

        this.updateWorld(dt);



    }

    private pointerStart(p:Point,id:number){

        this.audioReady=true;if(this.paused||!this.battle||this.battle.result!=='playing'||this.pointer||this.settingsOpen)return;
        if(this.bottomNavigation?.contains(p)||this.topHud?.contains(p)||this.returnToTown?.contains(p))return;
        if(this.npcDialogue?.ownsPoint(p)||this.worldMap?.ownsPoint(p))return;

        const x=p.x-360,y=p.y-640;

        this.stickOrigin.x=x;this.stickOrigin.y=y;
        this.pointer=true;this.pointerId=id;this.pointerMove(p);

    }

    private pointerMove(p:Point){if(!this.pointer)return;

        const dx=p.x-360-this.stickOrigin.x,dy=p.y-640-this.stickOrigin.y,len=Math.hypot(dx,dy),scale=len>65?65/len:1;

        this.thumb?.setPosition(dx*scale,dy*scale);this.stick={x:dx*scale/65,y:dy*scale/65};

    }

    private resetPointer(){this.pointer=false;this.pointerId=-1;this.stick={x:0,y:0};this.thumb?.setPosition(0,0);}

    private onKeyDown(e:EventKeyboard){
        if(this.worldMap?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.worldMap.close();return;}
        if(this.npcDialogue?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.npcDialogue.close();return;}
        if(this.paused)return;
        this.audioReady=true;this.keys.add(e.keyCode);
    }

    private onKeyUp(e:EventKeyboard){this.keys.delete(e.keyCode);if(e.keyCode===KeyCode.KEY_B)this.backpackKeyHeld=false;}

    private onMouseDown(e:EventMouse){if(e.getButton()===0)this.pointerStart(e.getUILocation(),-2);}

    private onMouseMove(e:EventMouse){if(this.pointerId===-2)this.pointerMove(e.getUILocation());}

    private onMouseUp(){if(this.pointerId===-2)this.resetPointer();}

    private onTouchStart(e:EventTouch){this.pointerStart(e.getUILocation(),e.getID());}

    private onTouchMove(e:EventTouch){if(e.getID()===this.pointerId)this.pointerMove(e.getUILocation());}

    private onTouchEnd(e:EventTouch){if(e.getID()===this.pointerId)this.resetPointer();}

    private bindInput(){

        input.on(Input.EventType.KEY_DOWN,this.onKeyDown,this);input.on(Input.EventType.KEY_UP,this.onKeyUp,this);

        input.on(Input.EventType.MOUSE_DOWN,this.onMouseDown,this);input.on(Input.EventType.MOUSE_MOVE,this.onMouseMove,this);input.on(Input.EventType.MOUSE_UP,this.onMouseUp,this);

        input.on(Input.EventType.TOUCH_START,this.onTouchStart,this);input.on(Input.EventType.TOUCH_MOVE,this.onTouchMove,this);input.on(Input.EventType.TOUCH_END,this.onTouchEnd,this);input.on(Input.EventType.TOUCH_CANCEL,this.onTouchEnd,this);

        this.hiddenHandler=()=>{this.keys.clear();this.backpackKeyHeld=false;this.resetPointer();this.accumulator=0;};window.addEventListener('blur',this.hiddenHandler);document.addEventListener('visibilitychange',this.hiddenHandler);

    }

    onDestroy(){
        director.off(Director.EVENT_BEFORE_DRAW,this.alignHud,this);
        this.sharedMapScene?.destroy();this.sharedMapScene=null;
        this.monsterDisposed=true;this.monsterRequest++;
        for(const v of this.actors.values()){v.skeleton.clearTracks();v.skeleton.skeletonData=null;}
        this.pendingMapLeases.forEach(l=>l.release());this.pendingMapLeases=[];
        this.mapLeases.forEach(l=>l.release());this.mapLeases=[];

        this.worldMap?.destroy();this.npcDialogue?.destroy();
        this.economyCleanup?.();this.economy?.destroy();
        this.returnToTown?.destroy();
        this.mapSelection?.destroy();
        this.equipmentDrops?.destroy();
        this.popups?.destroy();
        this.debugCleanup?.();
        this.equipmentStore?.destroy();this.inventory?.destroy();this.combatSettings?.destroy();this.pauseController?.destroy();
        this.bottomNavigation?.destroy();
        this.topHud?.destroy();
        this.progressionCleanup?.();this.progressionCleanup=null;
        director.off(Director.EVENT_BEFORE_DRAW,this.syncGongshaFx,this);
        

        

        this.clearGongshaFx();

        for(const frame of this.gongshaFrames)frame.destroy();this.gongshaFrames=[];
        for(const skill of ['gongsha','cisha'] as const)this.swordPaletteMaterials[skill]?.destroy();this.swordPaletteMaterials={};

        for(const frame of this.cishaExtensionFrames)frame.destroy();this.cishaExtensionFrames=[];

        for(const frame of this.liehuoFrames)frame.destroy();this.liehuoFrames=[];

        for(const layer of Object.keys(this.swordFrames) as SwordLayer[])for(const frame of this.swordFrames[layer])frame.destroy();this.swordFrames={};

        input.off(Input.EventType.KEY_DOWN,this.onKeyDown,this);input.off(Input.EventType.KEY_UP,this.onKeyUp,this);

        input.off(Input.EventType.MOUSE_DOWN,this.onMouseDown,this);input.off(Input.EventType.MOUSE_MOVE,this.onMouseMove,this);input.off(Input.EventType.MOUSE_UP,this.onMouseUp,this);

        input.off(Input.EventType.TOUCH_START,this.onTouchStart,this);input.off(Input.EventType.TOUCH_MOVE,this.onTouchMove,this);input.off(Input.EventType.TOUCH_END,this.onTouchEnd,this);input.off(Input.EventType.TOUCH_CANCEL,this.onTouchEnd,this);

        if(this.hiddenHandler){window.removeEventListener('blur',this.hiddenHandler);document.removeEventListener('visibilitychange',this.hiddenHandler);}

    }

}

