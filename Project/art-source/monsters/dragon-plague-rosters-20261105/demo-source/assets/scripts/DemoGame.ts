import { _decorator, Component, Director, director, Node, Canvas, Camera, UITransform, Layers, Color, Vec3, Size,

    view, ResolutionPolicy, resources, SpriteFrame, Sprite, Label, Graphics, UIOpacity, sp,

    input, Input, EventKeyboard, KeyCode, EventMouse, EventTouch, JsonAsset, AudioClip, AudioSource,

    Rect, profiler, Texture2D, gfx, Material, EffectAsset, Vec4 } from 'cc';

import { Battle, Unit, Point, MapConfig, clamp, LIEHUO, PreparedSwordAbility, SwordSkill, SWORD_SKILLS, SWORD_LEVELS, ACTIVE_SWORD_RULES } from './Battle';

import { GONGSHA_LIGHT, gongshaSample, gongshaDirection, gongshaAtlasIndex, GONGSHA_FX_SECONDS } from './GongshaEffect';

import { CISHA_EXTENSION, cishaExtensionSample, cishaExtensionAnchor, cishaExtensionIndex, cishaExtensionSegment, cishaExtensionNativePerPixel } from './CishaExtensionEffect';

import { LIEHUO_LIGHT, LIEHUO_SEGMENTS, liehuoSample, LIEHUO_FX_SECONDS } from './LiehuoEffect';

import { SWORD_LIGHT, SWORD_LAYERS, SWORD_SKILL_LAYERS, SwordLayer, swordLayerSeconds, swordLayerSample, swordLayerAnchor, swordLayerHeight, swordNativeScale } from './SwordSkillEffects';

import { SWORD_CAST_HEIGHT, swordOrientation } from './SkillEffectGeometry';
import { WEAPON_VFX_TIPS, WEAPON_VFX_AXES, weaponTipOnQuad } from './WeaponVfxTips';
import { GONGSHA_SEGMENTS } from './GongshaRegistration';
import { SWORD_LIGHT_PALETTE } from './SwordLightPalette';


import { OutfitBackAccessory, BackAccessoryConfig } from './OutfitBackAccessory';

import { SharedMapScene } from './SharedMapScene';

import { MonsterOption, copyMonsterMap, mapForMonster } from './MonsterRoster';

import { BackpackPanel } from './BackpackPanel';
import { MengzhongNpcDialogue } from './MengzhongNpcDialogue';
import { MengzhongWorldMap } from './MengzhongWorldMap';
import { ReturnToTown } from './ReturnToTown';
import { EquipmentDropEffects } from './EquipmentDropEffects';
import { HERO_ATTACK_SECONDS, HERO_ATTACK_MIX_SECONDS, HERO_ATTACK_ANIMATIONS, heroAttackName, isHeroAttack } from './HeroBasicAttack';

const { ccclass } = _decorator;

const P = 1280 / 26; // Original home-map orthographic camera size 13.

// Characters, equipment and pixel-calibrated monsters share this display scale.

const ACTOR_DISPLAY_SCALE = .6;

function configureHeroAttack(skeleton:sp.Skeleton){
    for(const name of HERO_ATTACK_ANIMATIONS){
        if(!skeleton.findAnimation(name))throw new Error('Missing authored hero attack: '+name);
        skeleton.setMix(name,'idle',HERO_ATTACK_MIX_SECONDS);
    }
}

type ActorView = {root:Node; body:Node; shadow:Node; skeleton:sp.Skeleton; health:Node; bar:Sprite; label:Label; animation:string; deathAge:number; hitAge:number};

type Floating = {node:Node; age:number; duration:number; x:number; y:number; sprite?:Sprite; hit?:boolean};

type SwordFx = {node:Node;age:number;duration:number;sprite:Sprite;frame:number;groundY:number};

type NormalSwordFx = SwordFx & {gongsha:boolean;cisha:boolean;direction:number;extension:{node:Node;sprite:Sprite;frame:number}};

type LayeredSwordFx = SwordFx & {layer:SwordLayer;groundY:number};

type OutfitOption = {id:string;name:string;skeleton:string;backAccessory:BackAccessoryConfig};

type WeaponOption = {id:string;name:string;texture:string};

type MonsterPixels = {height:number;width:number;shadowX:number;shadowWidth:number;previewBounds:number[]};

type ActorScaleMode = 'current'|'topHeroes';

type ActorScaleProfiles = {heroModelScale:number;spineImportScale:number};



@ccclass('DemoGame')

export class DemoGame extends Component {

    private canvas:Node; private world:Node; private ground:Node; private objects:Node; private overlay:Node;

    private hud:Node; private veil:Node; private message:Label; private health:Sprite; private hpText:Label;

    private progress:Label; private objective:Label; private joystick:Node; private thumb:Node; private resultPanel:Node;

    private sprites:Record<string,SpriteFrame>={}; private skeletons:Record<string,sp.SkeletonData>={};

    private sharedMapScene:SharedMapScene|null=null;

    private clips:Record<string,AudioClip>={}; private audio:AudioSource; private actors=new Map<number,ActorView>();

    private floats:Floating[]=[]; private keys=new Set<number>(); private battle:Battle; private map:MapConfig;

    private accumulator=0; private cameraPos:Point={x:0,y:0}; private pointer=false; private pointerId=-1;

    private stick:Point={x:0,y:0}; private readonly stickOrigin={x:-218,y:-430}; private audioReady=false;

    private paused=false; private finishedAge=0; private tipTime=0; private hiddenHandler:()=>void;

    private backpack:BackpackPanel;
    private npcDialogue:MengzhongNpcDialogue;
    private worldMap:MengzhongWorldMap;
    private returnToTown:ReturnToTown;
    private npcSpeeds=new Map<sp.Skeleton,number>();
    private npcJoystickVisible=true;
    private lootEffects:EquipmentDropEffects;
    private lootSpeeds=new Map<sp.Skeleton,number>();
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
    private skillLevelLabels:Partial<Record<SwordSkill,Label>>={};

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

    private actorScaleMode:ActorScaleMode='current';private actorScaleProfiles:ActorScaleProfiles;

    private actorScaleButton:Node;private actorScaleLabel:Label;

    private readonly monsterPageSize=4;private monsterMenu:Node;private monsterHint:Label;

    private monsterSlots:{node:Node;label:Label}[]=[];private monsterButtons:Record<string,{node:Node;label:Label}>={};

    private monsterPageLabel:Label;private monsterPreviousPage:Node;private monsterNextPage:Node;

    private itemMenuMode:'weapon'|'monster'|'outfit'='weapon';private monsterRequest=0;private monsterPending='';private monsterError=false;

    private monsterLoads:Record<string,Promise<sp.SkeletonData>>={};private baseMap:MapConfig;private combatData:any;

    private monsterSpawnMode:'legacy'|'all'='all';



    async start(){

        view.setDesignResolutionSize(720,1280,ResolutionPolicy.SHOW_ALL);profiler.hideStats();

        this.setupCanvas();this.showLoading('正在进入林间营地…');

        try {

            const names=['ground','road','tree','bush','grass','rock','shadow','slash','hit','head','joystick','thumb','button','hp','hp-red','hp-bg','gongsha-frames','cisha-extension','liehuo-frames',...Object.keys(SWORD_LAYERS)];

            let loaded=0;await Promise.all(names.map(async name=>{this.sprites[name]=await this.load('art/'+name+'/spriteFrame',SpriteFrame);this.message.string=`载入原作素材 ${++loaded}/${names.length}`;}));

            const [human,wolf,redBoar,zumaGuardian,whiteBoar,blackBoar,data,map,outfit]=await Promise.all([this.load('spine/human/human',sp.SkeletonData),this.loadMonster('spine/mir-wolf/MirWolf'),this.loadMonster('spine/red-boar/RedBoar'),this.loadMonster('spine/zuma-guardian/ZumaGuardian'),this.loadMonster('spine/white-boar/WhiteBoar'),this.loadMonster('spine/black-boar/BlackBoar'),this.load('data/original',JsonAsset),this.load('data/map',JsonAsset),this.load('data/outfit-art',JsonAsset)]);

            this.skeletons={hero:human,wolf,redBoar,zumaGuardian,whiteBoar,blackBoar};this.map=map.json as MapConfig;

            const requestedMap=typeof window!=='undefined'?new URLSearchParams(window.location.search).get('map'):null;

            if(requestedMap!=='forest'){

                const mapResource=({mengzhong:'mengzhong',stoneTomb:'stone-tomb',zumaRuins:'zuma-ruins',dragonMarsh:'dragon-marsh',fireDragonHall:'fire-dragon-hall',stoneTomb7:'stone-tomb-seven',mistSanctum:'mist-sanctum',centipedeCave:'centipede-cave',plagueLand:'plague-land',lostDesert:'lost-desert',scorchingCanyon:'scorching-canyon',westernWilderness:'western-wilderness',demonDragonWasteland:'demon-dragon-wasteland',womaTemple:'woma-temple'} as Record<string,string>)[requestedMap||'']||'novice-camp';
                this.map=(await this.load('data/maps/'+mapResource,JsonAsset)).json as MapConfig;

                this.sharedMapScene=new SharedMapScene(this.map.scene);await this.sharedMapScene.load();if(typeof document!=='undefined')document.title='Top Heroes \u00b7 '+this.map.name;

            }

            this.baseMap=copyMonsterMap(this.map);this.combatData=data.json;

            const [monsterCatalog,monsterPixels,actorScaleProfiles]=await Promise.all([this.load('data/monster-catalog',JsonAsset),this.load('data/monster-pixels',JsonAsset),this.load('data/actor-scale-profiles',JsonAsset)]);

            this.monsters=monsterCatalog.json.monsters||[];

            this.monsterPixels=monsterPixels.json.monsters;

            this.actorScaleProfiles=actorScaleProfiles.json as ActorScaleProfiles;this.restoreActorScaleChoice();

            // The monster preview substitutes one existing spawn and preserves

            // the regular camp's count, balance, and map resource.

            const monster=typeof window!=='undefined'?new URLSearchParams(window.location.search).get('monster'):null;

            if(monster==='scarecrow'||Boolean(this.map.scarecrowSpawns?.length))this.skeletons.scarecrow=await this.loadMonster('spine/scarecrow/Scarecrow');

            if(monster==='redSnake'||Boolean(this.map.redSnakeSpawns?.length))this.skeletons.redSnake=await this.loadMonster('spine/red-snake/RedSnake');

            if(monster==='chicken'||Boolean(this.map.chickenSpawns?.length))this.skeletons.chicken=await this.loadMonster('spine/chicken/Chicken');
            if(monster==='deer'||Boolean(this.map.deerSpawns?.length))this.skeletons.deer=await this.loadMonster('spine/deer/Deer');
            if(monster==='orc')this.skeletons.orc=await this.loadMonster('spine/orc/Orc');
            if(monster==='zumaStatue'||Boolean(this.map.zumaStatueSpawns?.length))this.skeletons.zumaStatue=await this.loadMonster('spine/zuma-statue/ZumaStatue');
            if(monster==='niumoKing'||Boolean(this.map.niumoKingSpawns?.length))this.skeletons.niumoKing=await this.loadMonster('spine/niumo-king/NiumoKing');

            if(monster==='demonDragonBruiser'||Boolean(this.map.demonDragonBruiserSpawns?.length))this.skeletons.demonDragonBruiser=await this.loadMonster('spine/demon-dragon-bruiser/DemonDragonBruiser');

            if(monster==='bloodZombie')this.skeletons.bloodZombie=await this.loadMonster('spine/blood-zombie/BloodZombie');

            if(monster==='hongmoPigGuard')this.skeletons.hongmoPigGuard=await this.loadMonster('spine/hongmo-pig-guard/HongmoPigGuard');

            if(monster==='hongmoLeader'||Boolean(this.map.hongmoLeaderSpawns?.length))this.skeletons.hongmoLeader=await this.loadMonster('spine/hongmo-leader/HongmoLeader');

            if(monster==='womaWarrior'||Boolean(this.map.womaWarriorSpawns?.length))this.skeletons.womaWarrior=await this.loadMonster('spine/woma-warrior/WomaWarrior');

            if(monster==='scorpionSnake')this.skeletons.scorpionSnake=await this.loadMonster('spine/scorpion-snake/ScorpionSnake');

            if(monster==='hookCat'||Boolean(this.map.hookCatSpawns?.length))this.skeletons.hookCat=await this.loadMonster('spine/hook-cat/HookCat');

            const hasDefaultWoma=monster==='womaWarrior'&&Boolean(this.map.womaWarriorSpawns?.length);

            const hasDefaultZuma=monster==='zumaGuardian'&&Boolean(this.map.zumaGuardianSpawns?.length);

            const hasDefaultScarecrow=monster==='scarecrow'&&Boolean(this.map.scarecrowSpawns?.length);

            const hasDefaultHookCat=monster==='hookCat'&&Boolean(this.map.hookCatSpawns?.length);
            const hasDefaultBoar=(monster==='redBoar'&&Boolean(this.map.redBoarSpawns?.length))||(monster==='whiteBoar'&&Boolean(this.map.whiteBoarSpawns?.length))||(monster==='blackBoar'&&Boolean(this.map.blackBoarSpawns?.length));

            if(!hasDefaultBoar&&!hasDefaultWoma&&!hasDefaultZuma&&!hasDefaultScarecrow&&!hasDefaultHookCat&&(monster==='niumoKing'||monster==='redSnake'||monster==='deer'||monster==='zumaStatue'||monster==='orc'||monster==='womaWarrior'||monster==='scarecrow'||monster==='hongmoPigGuard'||monster==='hongmoLeader'||monster==='bloodZombie'||monster==='demonDragonBruiser'||monster==='zumaGuardian'||monster==='redBoar'||monster==='blackBoar'||monster==='scorpionSnake'||monster==='hookCat')){

                const whites=[...(this.map.whiteBoarSpawns||[])],reds=[...(this.map.redBoarSpawns||[])];

                const spawn=whites.shift()||reds.shift();

                if(spawn)this.map={...this.map,redSnakeSpawns:monster==='redSnake'?[...(this.map.redSnakeSpawns||[]),spawn]:this.map.redSnakeSpawns,deerSpawns:monster==='deer'?[...(this.map.deerSpawns||[]),spawn]:this.map.deerSpawns,zumaStatueSpawns:monster==='zumaStatue'?[...(this.map.zumaStatueSpawns||[]),spawn]:this.map.zumaStatueSpawns,orcSpawns:monster==='orc'?[...(this.map.orcSpawns||[]),spawn]:this.map.orcSpawns,womaWarriorSpawns:monster==='womaWarrior'?[...(this.map.womaWarriorSpawns||[]),spawn]:this.map.womaWarriorSpawns,scarecrowSpawns:monster==='scarecrow'?[...(this.map.scarecrowSpawns||[]),spawn]:this.map.scarecrowSpawns,hongmoPigGuardSpawns:monster==='hongmoPigGuard'?[...(this.map.hongmoPigGuardSpawns||[]),spawn]:this.map.hongmoPigGuardSpawns,hongmoLeaderSpawns:monster==='hongmoLeader'?[...(this.map.hongmoLeaderSpawns||[]),spawn]:this.map.hongmoLeaderSpawns,bloodZombieSpawns:monster==='bloodZombie'?[...(this.map.bloodZombieSpawns||[]),spawn]:this.map.bloodZombieSpawns,demonDragonBruiserSpawns:monster==='demonDragonBruiser'?[...(this.map.demonDragonBruiserSpawns||[]),spawn]:this.map.demonDragonBruiserSpawns,whiteBoarSpawns:whites,redBoarSpawns:monster==='redBoar'?[spawn,...reds]:reds,

                    zumaGuardianSpawns:monster==='zumaGuardian'?[...(this.map.zumaGuardianSpawns||[]),spawn]:this.map.zumaGuardianSpawns,

                    blackBoarSpawns:monster==='blackBoar'?[...(this.map.blackBoarSpawns||[]),spawn]:this.map.blackBoarSpawns,

                    scorpionSnakeSpawns:monster==='scorpionSnake'?[...(this.map.scorpionSnakeSpawns||[]),spawn]:this.map.scorpionSnakeSpawns,

                    hookCatSpawns:monster==='hookCat'?[...(this.map.hookCatSpawns||[]),spawn]:this.map.hookCatSpawns,
                    niumoKingSpawns:monster==='niumoKing'?[...(this.map.niumoKingSpawns||[]),spawn]:this.map.niumoKingSpawns};

            }

            await this.restoreMonsterChoice(monster);

            this.battle=new Battle(data.json,this.map);this.restoreSkillSettings();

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

            try{savedWeapon=window.localStorage.getItem('demo.weapon');}catch{/* Storage may be disabled. */}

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
            this.prepareGongshaFrames();this.prepareCishaExtensionFrames();this.prepareLiehuoFrames();this.prepareSwordFrames();this.createMap();this.createHud();
            if(this.map.id!=='mengzhong'){
                this.returnToTown=await ReturnToTown.create(this.hud,
                    ()=>!this.paused&&!this.settingsOpen&&!this.backpack?.isOpen&&!this.lootEffects?.previewOpen&&this.battle.result==='playing',
                    ()=>this.returnToMengzhong());
                this.returnToTown.root.setSiblingIndex(this.resultPanel.getSiblingIndex());
            }
            this.backpack=await BackpackPanel.create(this.hud,{
                onOpen:open=>{
                    if(open)this.npcDialogue?.close();
                    if(open)this.worldMap?.close();
                    if(open)this.lootEffects?.closePreview();
                    this.keys.clear();this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
                    if(open){
                        this.backpackSpeeds.clear();
                        for(const actor of this.actors.values()){
                            this.backpackSpeeds.set(actor.skeleton,actor.skeleton.timeScale);actor.skeleton.timeScale=0;
                        }
                    }else{
                        for(const [skeleton,speed] of this.backpackSpeeds)if(skeleton.isValid)skeleton.timeScale=speed;
                        this.backpackSpeeds.clear();
                    }
                },
                equip:item=>{if(item.kind==='weapon')this.setWeapon(item.equipId);else if(item.kind==='outfit')this.setOutfit(item.equipId);},
                equipped:item=>item.kind==='weapon'?this.weaponId===item.equipId:item.kind==='outfit'&&this.outfitId===item.equipId,
            });
            this.lootEffects=await EquipmentDropEffects.create(this.objects,this.overlay,this.hud,{
                hero:()=>({x:this.battle.hero.x*P,y:this.battle.hero.y*P}),
                scale:()=>this.actorDisplayScale('hero')/ACTOR_DISPLAY_SCALE,
                canPreview:()=>!this.settingsOpen&&!this.backpack?.isOpen&&!this.npcDialogue?.isOpen&&!this.worldMap?.isOpen&&!this.resultPanel.active,
                previewChanged:open=>{
                    this.keys.clear();this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
                    if(open){this.lootSpeeds.clear();for(const actor of this.actors.values()){this.lootSpeeds.set(actor.skeleton,actor.skeleton.timeScale);actor.skeleton.timeScale=0;}}
                    else {for(const [skeleton,speed]of this.lootSpeeds)if(skeleton.isValid)skeleton.timeScale=speed;this.lootSpeeds.clear();}
                },
            });
            if(this.map.id==='mengzhong')this.npcDialogue=await MengzhongNpcDialogue.create(this.hud,this.objects,{
                canOpen:()=>!this.settingsOpen&&!this.backpack?.isOpen&&!this.lootEffects?.previewOpen&&!this.worldMap?.isOpen&&this.battle.result==='playing',
                changed:open=>this.setTownModal(open),
            });
            if(this.map.id==='mengzhong')this.worldMap=await MengzhongWorldMap.create(this.hud,this.objects,{
                canOpen:()=>!this.settingsOpen&&!this.backpack?.isOpen&&!this.lootEffects?.previewOpen&&!this.npcDialogue?.isOpen&&this.battle.result==='playing',
                changed:open=>this.setTownModal(open),
            });
            this.bindInput();director.on(Director.EVENT_BEFORE_DRAW,this.syncGongshaFx,this);this.restart();this.veil.destroy();

            this.testing=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('test')==='1';

            if(this.testing)(window as any).__demo={snapshot:()=>this.battle.snapshot(),input:(x:number,y:number)=>this.battle.setInput(x,y),

                game:this, battle:this.battle, pause:(value:boolean)=>this.paused=value, restart:()=>this.restart()};

            (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus();

            (window as any).__demoReady=true;

            if(new URLSearchParams(window.location.search).get('bag')==='1')this.backpack.open();
            else if(new URLSearchParams(window.location.search).get('loot')==='1')this.lootEffects.togglePreview();

        }catch(e){this.message.string='素材加载失败\n请查看控制台，刷新后重试';console.error('Forest initialization failed',e);}

    }

    private load<T>(path:string,type:new(...args:any[])=>T):Promise<T>{return new Promise((resolve,reject)=>resources.load(path,type as any,(err:any,asset:any)=>err?reject(err):resolve(asset)));}

    private returnToMengzhong(){
        if(this.map.id==='mengzhong')return;
        const url=new URL(window.location.href);url.searchParams.set('map','mengzhong');
        // A normal safe-town arrival must not inherit a monster-preview or popup URL.
        for(const key of ['monster','spawn','bag','loot'])url.searchParams.delete(key);
        this.keys.clear();this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
        window.location.assign(url.toString());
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

        this.text('Title',this.veil,'林间试炼',0,60,44);this.message=this.text('LoadingText',this.veil,content,0,-25,22,new Color(196,206,166));

    }

    private createMap(){

        if(this.sharedMapScene){

            const color=this.map.scene.background;

            this.canvas.getComponent(Canvas).cameraComponent.clearColor=new Color(color[0],color[1],color[2],255);

            this.sharedMapScene.render(this.ground,this.objects);return;

        }

        const width=this.map.width*P,height=this.map.height*P;

        for(let row=0,y=-height/2-120;y<height/2+180;y+=60,row++)for(let x=-width/2-200;x<width/2+300;x+=200){

            this.sprite('GrassTile',this.ground,'ground',x+(row%2)*100,y,202,122);

        }

        // Original transparent soil tiles form a softly edged, winding route through the clearing.

        for(let y=-20;y<=21;y+=.32){const x=Math.sin(y*.18)*2;

            this.sprite('Soil',this.ground,'road',x*P,y*P,180,108);

        }

        let seed=2026;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};

        for(let y=-20;y<=21;y+=3.1)for(const side of [-1,1]){

            this.decoration('tree',side*(14.5+rand()*1.6),y+rand(),.7+rand()*.22);

            this.decoration('bush',side*(12.2+rand()*1.8),y-1,.65+rand()*.4);

        }

        for(let x=-14;x<=14;x+=3){this.decoration('tree',x+rand(),20,.8);this.decoration('tree',x+rand(),-20.5,.8);}

        for(const ob of this.map.obstacles)this.decoration(ob.kind,ob.x,ob.y,ob.kind==='tree'?.78:.7);

        for(let i=0;i<36;i++){

            const x=(rand()-.5)*26,y=(rand()-.5)*36;

            if(Math.abs(x-Math.sin(y*.18)*2)>2.5)this.decoration(i%4===0?'bush':'grass',x,y,i%4===0?.42:.16+rand()*.12);

        }

    }

    private decoration(kind:string,x:number,y:number,scale:number){

        const root=this.makeNode('Decoration',this.objects,x*P,y*P);const frame=this.sprites[kind];

        const s=this.sprite(kind,root,kind,0,frame.originalSize.height*scale*.43,frame.originalSize.width*scale,frame.originalSize.height*scale);

        if(kind==='rock')s.node.setPosition(0,13);(root as any).depth=y*P;

    }

    private createHud(){

        const top=this.panel('TopBar',this.hud,0,570,680,104,new Color(37,49,31,235),20);

        this.panel('PortraitFrame',top,-274,0,86,86,new Color(177,146,70),12);

        this.sprite('Portrait',top,'head',-274,0,80,80);

        this.text('HeroName',top,'初始战士',-121,24,25,new Color(255,246,215),200);

        this.text('Level',top,'Lv.1',91,25,20,new Color(220,199,126),90);

        this.sprite('HealthBG',top,'hp-bg',-69,-16,285,20).type=Sprite.Type.SLICED;

        this.health=this.sprite('Health',top,'hp',-209,-16,280,16);this.health.type=Sprite.Type.SLICED;this.health.node.getComponent(UITransform).anchorX=0;

        this.hpText=this.text('HP',top,'200 / 200',-69,-17,16,Color.WHITE,220);

        const restart=this.sprite('Restart',top,'button',251,0,125,57).node;

        this.text('RestartText',restart,'重开',0,0,23,Color.WHITE,110);restart.on(Node.EventType.TOUCH_END,()=>this.restart());

        this.progress=this.text('Objective',this.hud,this.map.safeZone&&this.battle.enemyCount===0?'安全区域 · 自由探索':`清除怪物  0 / ${this.battle.enemyCount}`,0,474,28,new Color(255,238,179));

        this.objective=this.text('Location',this.hud,this.map.name||'林间营地 · 向前探索',0,430,19,new Color(231,237,200));

        this.createWeaponMenu();

        this.createMonsterMenu();

        this.createOutfitMenu();this.createActorScaleButton();

        this.joystick=this.makeNode('VirtualJoystick',this.hud,this.stickOrigin.x,this.stickOrigin.y,176,176);

        this.sprite('Base',this.joystick,'joystick',0,0,176,176).node.addComponent(UIOpacity).opacity=190;

        this.thumb=this.sprite('Thumb',this.joystick,'thumb',0,0,78,78).node;

        const note=this.panel('Controls',this.hud,54,-567,520,80,new Color(31,47,27,215),16);

        this.text('ControlHint',note,'WASD / 方向键 / 拖动摇杆',0,14,20,new Color(247,235,200));

        this.text('AutoHint',note,'松手自动普攻 · 设置中可切换攻杀与刺杀',0,-15,18,new Color(180,209,145));
        const settingsButton=this.panel('SettingsButton',this.hud,285,466,112,54,new Color(54,66,42,245),11);
        this.text('SettingsButtonLabel',settingsButton,'设置',0,0,22,new Color(255,232,170),100);
        settingsButton.on(Node.EventType.TOUCH_END,()=>this.showSettings(true));

        this.liehuoButton=this.panel('LiehuoButton',this.hud,222,-425,118,118,new Color(76,40,25,245),28);

        const rim=this.makeNode('LiehuoFrame',this.liehuoButton).addComponent(Graphics);

        rim.lineWidth=3;rim.strokeColor=new Color(222,162,67);rim.roundRect(-56,-56,112,112,26);rim.stroke();

        this.liehuoButton.addComponent(UIOpacity);

        this.text('LiehuoTitle',this.liehuoButton,'烈火',0,14,32,new Color(255,216,127),108);

        this.liehuoStatus=this.text('LiehuoStatus',this.liehuoButton,'就绪',0,-26,18,new Color(255,234,190),108);

        this.text('LiehuoKey',this.hud,'F / 点击蓄势',222,-501,15,new Color(236,216,167),132);

        this.liehuoRing=this.makeNode('LiehuoCooldown',this.liehuoButton).addComponent(Graphics);

        this.liehuoButton.on(Node.EventType.TOUCH_END,()=>{this.audioReady=true;this.battle.requestLiehuo();});

        this.createSwordButton('kaitian','开天','Q',-54,-425,new Color(42,65,87),new Color(177,221,255));

        this.createSwordButton('zhuri','逐日','E',84,-425,new Color(79,53,29),new Color(255,221,143));

        this.resultPanel=this.panel('ResultShade',this.hud,0,0,720,1280,new Color(16,24,17,165),0);this.resultPanel.active=false;
        this.createSettingsPanel();

    }

    private restoreSkillSettings(){
        try{
            const saved=JSON.parse(window.localStorage.getItem('demo.skillSettings')||'{}');
            if(typeof saved.gongsha==='boolean')this.battle.gongshaEnabled=saved.gongsha;
            if(typeof saved.cisha==='boolean')this.battle.cishaEnabled=saved.cisha;
            for(const skill of SWORD_SKILLS)if(saved.levels&&Object.prototype.hasOwnProperty.call(saved.levels,skill))this.battle.setSkillLevel(skill,saved.levels[skill]);
        }catch{/* Storage may be unavailable; keep existing combat defaults. */}
    }
    private saveSkillSettings(){
        try{window.localStorage.setItem('demo.skillSettings',JSON.stringify({version:2,gongsha:this.battle.gongshaEnabled,cisha:this.battle.cishaEnabled,levels:this.battle.skillLevels}));}catch{/* Optional preference. */}
    }
    private createSettingsPanel(){
        this.settingsOverlay=this.panel('SettingsOverlay',this.hud,0,0,720,1280,new Color(13,20,15,205),0);
        const box=this.panel('SettingsDialog',this.settingsOverlay,0,20,580,970,new Color(37,49,31,250),22);
        this.text('SettingsTitle',box,'技能与战斗设置',0,435,30,new Color(255,232,170),520);
        this.text('SettingsHint',box,'最高4级 · 0级未学习 · 调整对下一刀生效',0,393,18,new Color(205,218,185),540);
        this.skillSwitches={} as typeof this.skillSwitches;
        for(const [ability,title,y] of [['gongsha','攻杀',325],['cisha','刺杀',235]] as const){
            const node=this.panel(ability+'Switch',box,0,y,450,76,new Color(51,68,46),12);
            this.text(ability+'SwitchTitle',node,title,-105,13,24,new Color(255,247,219),170);
            this.text(ability+'SwitchHint',node,ability==='gongsha'?'普攻概率增伤':'普攻直线范围＋增伤',-105,-17,17,new Color(205,218,185),210);
            const status=this.text(ability+'SwitchStatus',node,'',135,0,23,new Color(255,232,170),130);
            this.skillSwitches[ability]={node,status};
            node.on(Node.EventType.TOUCH_END,()=>{
                const key=ability==='gongsha'?'gongshaEnabled':'cishaEnabled';
                this.battle[key]=!this.battle[key];
                this.saveSkillSettings();
                this.refreshSkillSwitches();
            });
        }
        const names={basic:'基本剑术',gongsha:'攻杀剑术',cisha:'刺杀剑术',liehuo:'烈火剑法',kaitian:'开天斩',zhuri:'逐日剑法'};
        SWORD_SKILLS.forEach((skill,index)=>{
            const row=this.panel(skill+'LevelRow',box,0,140-index*82,520,74,new Color(46,60,40),10);
            this.text(skill+'LevelName',row,names[skill],-155,15,21,new Color(255,247,219),190);
            this.skillLevelLabels[skill]=this.text(skill+'LevelInfo',row,'',-67,-17,16,new Color(205,218,185),360);
            for(const [delta,x,suffix,label] of [[-1,133,'Down','−'],[1,218,'Up','＋']] as const){
                const button=this.panel(skill+'Level'+suffix,row,x,0,70,64,new Color(90,81,48),9);
                this.text(skill+'Level'+suffix+'Text',button,label,0,0,27,new Color(255,239,190),65);
                button.on(Node.EventType.TOUCH_END,()=>{
                    if(this.battle.setSkillLevel(skill,this.battle.skillLevels[skill]+delta)){this.saveSkillSettings();this.refreshSkillSwitches();this.updateHud();}
                });
            }
        });
        this.text('SkillRulesHint',box,'攻杀与刺杀加算；烈火、开天、逐日独立结算',0,-338,17,new Color(205,218,185),540);
        this.text('SkillBalanceHint',box,'当前为参考传奇制定的项目数值',0,-369,16,new Color(185,198,170),530);
        const close=this.panel('SettingsClose',box,0,-426,175,54,new Color(101,80,39),10);
        this.text('SettingsCloseLabel',close,'返回游戏',0,0,21,new Color(255,247,219),160);
        close.on(Node.EventType.TOUCH_END,()=>this.showSettings(false));
        this.refreshSkillSwitches();this.settingsOverlay.active=false;
    }
    private refreshSkillSwitches(){
        for(const skill of SWORD_SKILLS){
            const level=this.battle.skillLevels[skill],value=SWORD_LEVELS[skill][level],label=this.skillLevelLabels[skill];
            if(!label)continue;
            const detail=level===0?'未学习':skill==='gongsha'?`${SWORD_LEVELS.gongshaChance[level]/100}%触发 / 增伤${value/100}%`:
                skill==='basic'||skill==='cisha'?`普攻增伤${value/100}%`:`伤害${value/100}% / 冷却${ACTIVE_SWORD_RULES[skill].cooldownMs/1000}秒`;
            label.string=`${level}/4级 · ${detail}`;
        }
        for(const ability of ['gongsha','cisha'] as const){
            const enabled=ability==='gongsha'?this.battle.gongshaEnabled:this.battle.cishaEnabled;
            const control=this.skillSwitches[ability],g=control.node.getComponent(Graphics);
            g.clear();g.fillColor=enabled?new Color(72,103,55):new Color(62,65,58);g.roundRect(-225,-38,450,76,12);g.fill();
            control.status.string=enabled?'已开启':'已关闭';control.status.color=enabled?new Color(255,232,170):new Color(190,193,182);
        }
    }
    private showSettings(open:boolean){
        if(!this.settingsOverlay||open&&(this.backpack?.isOpen||this.npcDialogue?.isOpen||this.worldMap?.isOpen))return;
        if(open)this.lootEffects?.closePreview();
        this.settingsOpen=open;this.settingsOverlay.active=open;
        if(open)this.settingsOverlay.setSiblingIndex(this.hud.children.length-1);
        this.keys.clear();this.resetPointer();this.accumulator=0;this.battle?.setInput(0,0);
        if(open)this.refreshSkillSwitches();
    }
    private restoreActorScaleChoice(){

        const requested=new URLSearchParams(window.location.search).get('scale');let saved:string|null=null;

        try{saved=window.localStorage.getItem('demo.actorScale');}catch{/* Optional preference. */}

        const mode=[requested,saved].find(value=>value==='current'||value==='topHeroes');

        this.actorScaleMode=mode==='topHeroes'?'topHeroes':'current';

    }

    private actorDisplayScale(_kind:string){

        if(this.actorScaleMode==='current')return ACTOR_DISPLAY_SCALE;

        const profile=this.actorScaleProfiles; // Preserve approved Pixels dimensions at one shared scale.

        return profile.heroModelScale/100*profile.spineImportScale*P;

    }

    private createActorScaleButton(){

        this.actorScaleButton=this.panel('ActorScaleToggle',this.hud,234,-67,202,68,new Color(37,56,40,245),14);

        this.text('ActorScaleTitle',this.actorScaleButton,'人物 / 怪物比例',0,17,16,new Color(211,222,191),184);

        this.actorScaleLabel=this.text('ActorScaleValue',this.actorScaleButton,'',0,-12,21,new Color(255,232,170),184);

        this.actorScaleButton.on(Node.EventType.TOUCH_END,()=>{

            this.audioReady=true;this.setActorScaleMode(this.actorScaleMode==='current'?'topHeroes':'current');

        });

        this.refreshActorScaleButton();

    }

    private refreshActorScaleButton(){

        if(!this.actorScaleButton)return;

        const g=this.actorScaleButton.getComponent(Graphics);g.clear();

        g.fillColor=this.actorScaleMode==='topHeroes'?new Color(108,76,36,245):new Color(37,56,40,245);

        g.roundRect(-101,-34,202,68,14);g.fill();g.lineWidth=2;g.strokeColor=new Color(180,155,89,230);

        g.roundRect(-100,-33,200,66,13);g.stroke();

        this.actorScaleLabel.string=this.actorScaleMode==='topHeroes'?'Top Heroes ↔':'当前比例 ↔';

    }

    public setActorScaleMode(mode:ActorScaleMode,remember=true){

        if(mode!=='current'&&mode!=='topHeroes')return false;

        this.actorScaleMode=mode;

        for(const u of this.battle.units){const v=this.actors.get(u.id);if(v)this.syncActorSize(u,v);}

        this.rescaleSwordFx();this.refreshActorScaleButton();

        if(remember){

            const url=new URL(window.location.href);url.searchParams.set('scale',mode);window.history.replaceState(null,'',url.toString());

            try{window.localStorage.setItem('demo.actorScale',mode);}catch{/* URL still retains the selection. */}

        }

        return true;

    }

    private syncActorSize(u:Unit,v:ActorView){

        this.face(u,v);const pixels=this.monsterPixels[u.kind],scale=this.actorDisplayScale(u.kind),ratio=scale/ACTOR_DISPLAY_SCALE;

        const width=pixels?pixels.shadowWidth*scale:55*ratio;

        v.shadow.getComponent(UITransform).setContentSize(width,pixels?Math.min(18*ratio,width*.14):25*ratio);

        const y=pixels?pixels.height*scale+14:91*ratio;

        v.health.setPosition(0,y);v.label.node.setPosition(0,y+18);

    }

    private rescaleSwordFx(){

        const factor=this.actorDisplayScale('hero')/ACTOR_DISPLAY_SCALE;

        const resize=(node:Node,groundY:number,height:number)=>{

            node.setScale(Math.sign(node.scale.x)*factor,factor,1);node.setPosition(node.position.x,groundY+height*factor);

        };

        for(const f of this.gongshaFx){resize(f.node,f.groundY,0);resize(f.extension.node,f.groundY,SWORD_CAST_HEIGHT);}

        for(const f of this.liehuoFx)resize(f.node,f.groundY,SWORD_CAST_HEIGHT);

        const nativeScale=swordNativeScale(this.actorDisplayScale('hero'));
        for(const f of this.swordFx){f.node.setScale(Math.sign(f.node.scale.x)*nativeScale,nativeScale,1);f.node.setPosition(f.node.position.x,f.groundY);}

        if(this.liehuoFx.length)this.syncGongshaFx();

    }

    private createSwordButton(ability:PreparedSwordAbility,title:string,key:string,x:number,y:number,bg:Color,fg:Color){

        const node=this.panel(ability+'Button',this.hud,x,y,118,118,bg,28);

        const rim=this.makeNode(ability+'Frame',node).addComponent(Graphics);

        rim.lineWidth=3;rim.strokeColor=fg;rim.roundRect(-56,-56,112,112,26);rim.stroke();node.addComponent(UIOpacity);

        this.text(ability+'Title',node,title,0,14,32,fg,108);

        const status=this.text(ability+'Status',node,'就绪',0,-26,18,new Color(245,235,208),108);

        this.text(ability+'Key',this.hud,key+' / 点击蓄势',x,y-76,15,new Color(236,216,167),132);

        node.on(Node.EventType.TOUCH_END,()=>{this.audioReady=true;this.battle.requestSwordSkill(ability);});

        this.swordButtons[ability]={node,status};

    }

    private createActor(u:Unit){

        const root=this.makeNode(u.kind+'-'+u.id,this.objects,u.x*P,u.y*P);

        const generated=u.kind==='niumoKing'||u.kind==='redSnake'||u.kind==='chicken'||u.kind==='deer'||u.kind==='zumaStatue'||u.kind==='orc'||u.kind==='womaWarrior'||u.kind==='scarecrow'||u.kind==='hongmoPigGuard'||u.kind==='hongmoLeader'||u.kind==='bloodZombie'||u.kind==='demonDragonBruiser'||u.kind==='wolf'||u.kind==='redBoar'||u.kind==='zumaGuardian'||u.kind==='whiteBoar'||u.kind==='blackBoar'||u.kind==='scorpionSnake'||u.kind==='hookCat';

        const pixels=this.monsterPixels[u.kind],displayScale=this.actorDisplayScale(u.kind),ratio=displayScale/ACTOR_DISPLAY_SCALE,shadowWidth=pixels?pixels.shadowWidth*displayScale:55*ratio;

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

        const label=this.text('Name',root,u.kind==='niumoKing'?'牛魔王':u.kind==='redSnake'?'红蛇':u.kind==='chicken'?'鸡':u.kind==='deer'?'鹿':u.kind==='hero'?'战士':u.kind==='zumaStatue'?'祖玛雕像':u.kind==='orc'?'半兽人':u.kind==='womaWarrior'?'沃玛战士':u.kind==='scarecrow'?'稻草人':u.kind==='hongmoPigGuard'?'虹魔猪卫':u.kind==='hongmoLeader'?'虹魔教主':u.kind==='bloodZombie'?'血僵尸':u.kind==='demonDragonBruiser'?'魔龙力士':u.kind==='hookCat'?'多钩猫':u.kind==='scorpionSnake'?'蝎蛇':u.kind==='redBoar'?'红野猪':u.kind==='zumaGuardian'?'祖玛卫士':u.kind==='whiteBoar'?'白野猪':u.kind==='blackBoar'?'黑野猪':'狼',0,barY+18,13,u.kind==='hero'?new Color(240,233,180):new Color(247,213,166),100);

        label.node.active=u.kind!=='hero';

        const view:ActorView={root,body,shadow,skeleton,health,bar,label,animation:'idle',deathAge:0,hitAge:0};

        if(generated)skeleton.setMix('attack','idle',.06);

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

        if(id===this.outfitId){this.refreshOutfitMenu();return true;}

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

        this.refreshOutfitMenu();

        if(updateUrl&&typeof window!=='undefined'){

            const url=new URL(window.location.href);url.searchParams.set('outfit',id);window.history.replaceState(null,'',url.toString());

        }

        return true;

    }

    private refreshOutfitButtons(){

        for(const id of Object.keys(this.outfitButtons)){

            const button=this.outfitButtons[id];

            const active=id===this.outfitId;const g=button.node.getComponent(Graphics);g.clear();

            g.fillColor=active?new Color(101,80,39,245):new Color(34,48,35,225);g.roundRect(-76,-23,152,46,10);g.fill();

            button.label.color=active?new Color(255,232,170):new Color(212,216,196);

        }

    }

    private changeOutfitPage(direction:number){

        const pages=Math.max(1,Math.ceil(this.outfits.length/this.outfitPageSize));

        this.outfitPage=clamp(this.outfitPage+direction,0,pages-1);this.refreshOutfitMenu();

    }

    private createOutfitMenu(){

        if(this.outfitMenu){this.outfitMenu.active=false;this.outfitMenu.removeFromParent();this.outfitMenu.destroy();}

        const row=this.createCatalogRow('Outfit',`衣服 · ${this.outfits.length} 套`,130,'选择即换装',

            direction=>this.changeOutfitPage(direction),index=>{

                const outfit=this.outfits[this.outfitPage*this.outfitPageSize+index];

                if(outfit)this.setOutfit(outfit.id);

            });

        this.outfitMenu=row.menu;this.outfitSlots=row.slots;this.outfitPageLabel=row.pageLabel;

        this.outfitPreviousPage=row.previous;this.outfitNextPage=row.next;this.refreshOutfitMenu();

    }

    private refreshOutfitMenu(){

        const pages=Math.max(1,Math.ceil(this.outfits.length/this.outfitPageSize));

        this.outfitPage=clamp(this.outfitPage,0,pages-1);this.outfitButtons={};

        this.outfitSlots.forEach((button,index)=>{

            const outfit=this.outfits[this.outfitPage*this.outfitPageSize+index];button.node.active=!!outfit;

            button.node.name=outfit?'Outfit-'+outfit.id:'OutfitSlot-'+index;button.label.string=outfit?.name||'';

            if(outfit)this.outfitButtons[outfit.id]=button;

        });

        if(this.outfitPageLabel)this.outfitPageLabel.string=`${this.outfitPage+1} / ${pages} 页`;

        if(this.outfitPreviousPage)this.outfitPreviousPage.getComponent(UIOpacity).opacity=this.outfitPage>0?255:90;

        if(this.outfitNextPage)this.outfitNextPage.getComponent(UIOpacity).opacity=this.outfitPage<pages-1?255:90;

        this.refreshOutfitButtons();

    }

    /** A fixed single row keeps all three catalogs visible without covering the play area. */

    private createCatalogRow(prefix:'Weapon'|'Monster'|'Outfit',title:string,y:number,hintText:string,

        onPage:(direction:number)=>void,onPick:(index:number)=>void){

        const menu=this.makeNode(prefix+'Menu',this.hud,0,y,664,104);

        this.panel(prefix+'Bar',menu,0,0,664,104,new Color(26,42,29,200),12);

        const mode=prefix.toLowerCase() as 'weapon'|'monster'|'outfit';

        const heading=this.text(prefix+'Tab',menu,title,-238,29,19,new Color(255,232,170),164);

        heading.node.getComponent(UITransform).height=28;

        heading.node.on(Node.EventType.TOUCH_END,()=>this.showItemMenu(mode));

        const hint=this.text(prefix+'Hint',menu,hintText,-48,29,15,new Color(229,231,196),208);

        hint.node.getComponent(UITransform).height=24;

        const slots:{node:Node;label:Label}[]=[];

        for(let index=0;index<4;index++){

            const node=this.panel(prefix+'Slot-'+index,menu,(index-1.5)*160,-20,152,46,new Color(34,48,35,225),10);

            const label=this.text(prefix+'Name',node,'',0,0,20,new Color(212,216,196),142);

            label.node.getComponent(UITransform).setContentSize(142,40);label.overflow=Label.Overflow.SHRINK;label.enableWrapText=false;

            node.on(Node.EventType.TOUCH_END,()=>onPick(index));slots.push({node,label});

        }

        const pageLabel=this.text(prefix+'Page',menu,'',204,29,17,new Color(222,218,184),88);

        pageLabel.node.getComponent(UITransform).height=30;

        const arrows=[-1,1].map(direction=>{

            const node=this.panel(prefix+(direction<0?'PreviousPage':'NextPage'),menu,direction<0?116:288,29,68,40,new Color(54,66,42,245),8);

            node.addComponent(UIOpacity);

            const label=this.text('PageName',node,direction<0?'上一页':'下一页',0,0,17,new Color(229,231,196),62);

            label.node.getComponent(UITransform).height=30;node.on(Node.EventType.TOUCH_END,()=>onPage(direction));return node;

        });

        return {menu,slots,pageLabel,previous:arrows[0],next:arrows[1],hint};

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

        this.refreshWeaponMenu();

        if(remember){

            const url=new URL(window.location.href);url.searchParams.set('weapon',id);

            window.history.replaceState(null,'',url.toString());

            try{window.localStorage.setItem('demo.weapon',id);}catch{/* The URL still preserves selection. */}

            this.showItemMenu('weapon');

        }

        return true;

    }

    private applyWeapon(skeleton:sp.Skeleton){

        const texture=this.weaponTextures[this.weaponId];

        if(texture)skeleton.setSlotTexture('archer24',texture,true);

    }

    public cycleWeapon(direction:number){

        if(!this.weapons.length)return;

        const index=this.weapons.findIndex(w=>w.id===this.weaponId);

        this.setWeapon(this.weapons[(index+direction+this.weapons.length)%this.weapons.length].id);

    }

    private changeWeaponPage(direction:number){

        const lastPage=Math.max(0,Math.ceil(this.weapons.length/this.weaponPageSize)-1);

        const page=clamp(this.weaponPage+direction,0,lastPage);

        if(page===this.weaponPage)return;

        this.weaponPage=page;this.refreshWeaponMenu();

    }

    private createWeaponMenu(){

        if(this.weaponMenu){this.weaponMenu.active=false;this.weaponMenu.removeFromParent();this.weaponMenu.destroy();}

        const row=this.createCatalogRow('Weapon',`武器 · ${this.weapons.length} 件`,354,'J / K 切换',

            direction=>this.changeWeaponPage(direction),index=>{

                const weapon=this.weapons[this.weaponPage*this.weaponPageSize+index];

                if(weapon)this.setWeapon(weapon.id);

            });

        this.weaponMenu=row.menu;this.weaponSlots=row.slots;this.weaponPageLabel=row.pageLabel;

        this.weaponPreviousPage=row.previous;this.weaponNextPage=row.next;

        this.refreshWeaponMenu();

    }

    private refreshWeaponMenu(){

        const pages=Math.max(1,Math.ceil(this.weapons.length/this.weaponPageSize));

        this.weaponPage=clamp(this.weaponPage,0,pages-1);

        this.weaponButtons={};

        this.weaponSlots.forEach((button,index)=>{

            const weapon=this.weapons[this.weaponPage*this.weaponPageSize+index];

            button.node.active=!!weapon;

            button.node.name=weapon?'Weapon-'+weapon.id:'WeaponSlot-'+index;

            button.label.string=weapon?.name||'';

            if(weapon)this.weaponButtons[weapon.id]=button;

        });

        if(this.weaponPageLabel)this.weaponPageLabel.string=`${this.weaponPage+1} / ${pages} 页`;

        if(this.weaponPreviousPage)this.weaponPreviousPage.getComponent(UIOpacity).opacity=this.weaponPage>0?255:90;

        if(this.weaponNextPage)this.weaponNextPage.getComponent(UIOpacity).opacity=this.weaponPage<pages-1?255:90;

        this.refreshWeaponButtons();

    }

    private refreshWeaponButtons(){

        for(const id of Object.keys(this.weaponButtons)){

            const button=this.weaponButtons[id],active=id===this.weaponId;

            const g=button.node.getComponent(Graphics);g.clear();

            g.fillColor=active?new Color(116,82,36,250):new Color(34,48,35,225);g.roundRect(-76,-23,152,46,10);g.fill();

            button.label.color=active?new Color(255,232,170):new Color(212,216,196);

        }

    }

    public showItemMenu(mode:'weapon'|'monster'|'outfit',remember=true){

        if(mode!=='weapon'&&mode!=='monster'&&mode!=='outfit')return;

        this.itemMenuMode=mode;

        // Retain the existing selection API while all three independent rows stay visible.

        for(const menu of [this.weaponMenu,this.monsterMenu,this.outfitMenu])if(menu)menu.active=true;

        if(remember)try{window.localStorage.setItem('demo.catalogTab',mode);}catch{/* Optional preference. */}

    }

    private async ensureMonsterLoaded(option:MonsterOption){

        if(option.id==='mixed'||this.skeletons[option.id])return;

        if(!option.skeleton)throw new Error('Missing monster skeleton: '+option.id);

        if(!this.monsterLoads[option.id])this.monsterLoads[option.id]=this.loadMonster(option.skeleton)

            .then(asset=>{this.skeletons[option.id]=asset;return asset;})

            .catch(error=>{delete this.monsterLoads[option.id];throw error;});

        await this.monsterLoads[option.id];

    }

    private async restoreMonsterChoice(requested:string|null){

        const params=new URLSearchParams(window.location.search);let saved:string|null=null,tab:string|null=null;

        try{saved=window.localStorage.getItem('demo.monster');tab=window.localStorage.getItem('demo.catalogTab');}catch{/* URL selection still works. */}

        this.itemMenuMode=params.get('spawn')==='all'?'monster':tab==='monster'||tab==='outfit'?tab:'weapon';

        const explicit=this.monsters.find(m=>m.id===requested);

        // Town exploration starts empty; only an explicit preview choice creates enemies.
        if(this.baseMap.safeZone){
            const option=explicit||this.monsters.find(m=>m.id==='mixed');
            if(option){await this.ensureMonsterLoaded(option);this.map=mapForMonster(this.baseMap,option);this.monsterId=option.id;}
            this.monsterSpawnMode='all';
            this.monsterPage=Math.max(0,Math.floor(this.monsters.findIndex(m=>m.id===this.monsterId)/this.monsterPageSize));
            return;
        }

        // Existing monster preview links retain their one-spawn substitution.

        if(explicit&&explicit.id!=='mixed'&&params.get('spawn')!=='all'){

            this.monsterId=explicit.id;this.monsterSpawnMode='legacy';

        }else{

            const option=explicit||(!requested?this.monsters.find(m=>m.id===saved):null)||this.monsters.find(m=>m.id==='mixed');

            if(option){await this.ensureMonsterLoaded(option);this.map=mapForMonster(this.baseMap,option);this.monsterId=option.id;}

            this.monsterSpawnMode='all';

        }

        this.monsterPage=Math.max(0,Math.floor(this.monsters.findIndex(m=>m.id===this.monsterId)/this.monsterPageSize));

    }

    /** Each click starts a fresh round with the chosen kind at the camp's existing positions. */

    public async setMonster(id:string,remember=true):Promise<boolean>{

        const option=this.monsters.find(m=>m.id===id);if(!option)return false;

        const request=++this.monsterRequest;this.monsterPending=id;this.monsterError=false;

        this.showItemMenu('monster',remember);this.refreshMonsterMenu();

        try{

            await this.ensureMonsterLoaded(option);

            if(request!==this.monsterRequest)return false;

            const map=mapForMonster(this.baseMap,option),battle=new Battle(this.combatData,map);
            battle.gongshaEnabled=this.battle.gongshaEnabled;battle.cishaEnabled=this.battle.cishaEnabled;
            for(const skill of SWORD_SKILLS)battle.setSkillLevel(skill,this.battle.skillLevels[skill]);

            this.map=map;this.battle=battle;this.monsterId=id;this.monsterSpawnMode='all';

            this.monsterPage=Math.floor(this.monsters.findIndex(m=>m.id===id)/this.monsterPageSize);

            this.restart();

            if(remember){

                const url=new URL(window.location.href);url.searchParams.set('monster',id);url.searchParams.set('spawn','all');

                window.history.replaceState(null,'',url.toString());

                try{window.localStorage.setItem('demo.monster',id);}catch{/* The URL retains selection. */}

            }

            return true;

        }catch(error){

            if(request===this.monsterRequest){this.monsterError=true;console.error('Monster generation failed',error);}

            return false;

        }finally{

            if(request===this.monsterRequest){this.monsterPending='';this.refreshMonsterMenu();}

        }

    }

    private changeMonsterPage(direction:number){

        const pages=Math.max(1,Math.ceil(this.monsters.length/this.monsterPageSize));

        this.monsterPage=clamp(this.monsterPage+direction,0,pages-1);this.refreshMonsterMenu();

    }

    private createMonsterMenu(){

        if(this.monsterMenu){this.monsterMenu.active=false;this.monsterMenu.removeFromParent();this.monsterMenu.destroy();}

        const row=this.createCatalogRow('Monster',`怪物 · ${Math.max(0,this.monsters.length-1)} 种`,242,'选择即重新开始',

            direction=>this.changeMonsterPage(direction),index=>{

                const option=this.monsters[this.monsterPage*this.monsterPageSize+index];

                if(option){this.audioReady=true;void this.setMonster(option.id);}

            });

        this.monsterMenu=row.menu;this.monsterSlots=row.slots;this.monsterPageLabel=row.pageLabel;this.monsterHint=row.hint;

        this.monsterPreviousPage=row.previous;this.monsterNextPage=row.next;this.refreshMonsterMenu();

    }

    private refreshMonsterMenu(){

        if(!this.monsterMenu)return;

        const pages=Math.max(1,Math.ceil(this.monsters.length/this.monsterPageSize));

        this.monsterPage=clamp(this.monsterPage,0,pages-1);this.monsterButtons={};

        this.monsterSlots.forEach((button,index)=>{

            const option=this.monsters[this.monsterPage*this.monsterPageSize+index];button.node.active=!!option;

            button.node.name=option?'Monster-'+option.id:'MonsterSlot-'+index;button.label.string=option?.name||'';

            const active=option?.id===this.monsterId,g=button.node.getComponent(Graphics);g.clear();

            g.fillColor=active?new Color(116,82,36,250):new Color(34,48,35,225);g.roundRect(-76,-23,152,46,10);g.fill();

            button.label.color=active?new Color(255,232,170):new Color(212,216,196);

            if(option)this.monsterButtons[option.id]=button;

        });

        this.monsterPageLabel.string=`${this.monsterPage+1} / ${pages} 页`;

        this.monsterPreviousPage.getComponent(UIOpacity).opacity=this.monsterPage>0?255:90;

        this.monsterNextPage.getComponent(UIOpacity).opacity=this.monsterPage<pages-1?255:90;

        this.monsterHint.string=this.monsterPending?'正在生成…':this.monsterError?'生成失败，请重试':'选择即重新开始';

    }

    private face(u:Unit,v:ActorView){

        const forward=(u.kind==='hero'||u.kind==='scarecrow'||u.kind==='redSnake')?1:-1;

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
        const v=this.actors.get(u.id);if(!v||v.animation===name&&loop)return;

        if(name==='die')v.skeleton.clearTrack(1);

        v.animation=name;const entry=v.skeleton.setAnimation(0,name,loop);
        if((u.kind==='redBoar'||u.kind==='whiteBoar')&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,4/3);}

        if(u.kind==='hero'&&isHeroAttack(name)){
            entry.animationEnd=HERO_ATTACK_SECONDS;
            v.skeleton.addAnimation(0,'idle',true,HERO_ATTACK_SECONDS);
        }

        if(u.kind==='zumaGuardian'&&name==='attack'){

            // Native Troll frame 16/30 reaches the existing 500ms hit.

            entry.timeScale=16/15;v.skeleton.addAnimation(0,'idle',true,1.25);

        }

        if((u.kind==='niumoKing'||u.kind==='zumaStatue'||u.kind==='orc'||u.kind==='blackBoar'||u.kind==='demonDragonBruiser')&&name==='attack'){

            // Keep the native Ogre motion intact. Uniform playback speed maps

            // its 16/30s club contact to the existing 400ms combat event.

            entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,4/3);

        }

        if(u.kind==='bloodZombie'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='hongmoPigGuard'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='hongmoLeader'&&name==='attack'){entry.timeScale=13/6;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='scarecrow'&&name==='attack'){entry.timeScale=5/6;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='womaWarrior'&&name==='attack'){entry.timeScale=4/3;v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='scorpionSnake'&&name==='attack'){

            entry.timeScale=1.5;v.skeleton.addAnimation(0,'idle',true,0);

        }

        if(u.kind==='redSnake'&&name==='attack'){v.skeleton.addAnimation(0,'idle',true,0);}

        if(u.kind==='chicken'&&name==='attack'){entry.timeScale=.75;v.skeleton.addAnimation(0,'idle',true,0);}
        if(u.kind==='deer'&&name==='attack'){entry.timeScale=5/6;v.skeleton.addAnimation(0,'idle',true,0);}
        if(u.kind==='hookCat'&&name==='attack'){

            entry.timeScale=17/12;v.skeleton.addAnimation(0,'idle',true,0);

        }

    }

    private sound(name:string){if(this.audioReady&&this.clips[name])this.audio.playOneShot(this.clips[name],name==='hit'?.22:.35);}

    private consumeEvents(){

        for(const e of this.battle.events){const u=this.battle.units[e.unit],v=this.actors.get(e.unit);

            if(e.type==='attack'){

                this.play(u,'attack',false);

                if(u.kind==='hero'){

                    this.sound('swing');

                    if(e.ability==='liehuo')this.spawnLiehuoFx(e.origin,e.direction);

                    else if(e.ability==='kaitian'||e.ability==='zhuri')this.spawnSwordFx(e.ability,e.origin,e.direction);

                    else if(e.gongshaEnabled||e.cishaEnabled)this.spawnGongshaFx(e.origin,e.direction,!!e.gongshaEnabled,!!e.cishaEnabled);

                }

            }

            if(e.type==='attack-cancel'&&u.kind==='hero'){this.clearGongshaFx();this.clearLiehuoFx();this.clearSwordFx();}

            if(e.type==='hit'){

                const target=this.battle.units[e.target],tv=this.actors.get(e.target);tv.hitAge=.12;
                if(target.kind==='chicken'&&target.hp>0&&target.state!=='attack'){this.play(target,'hurt',false);tv.hitAge=.3;tv.skeleton.addAnimation(0,'idle',true,0);}

                this.floatingDamage(target,e.amount,e.critical);this.hitFx(target);this.sound('hit');

            }

            if(e.type==='death'){this.play(u,'die',false);v.health.active=false;v.label.node.active=false;this.sound(u.kind==='hero'?'hero-die':'wolf-die');if(u.kind==='hero'){this.clearGongshaFx();this.clearLiehuoFx();this.clearSwordFx();}else this.lootEffects?.enemyDied(u.id,u.x*P,u.y*P);}

            if(e.type==='end'){this.finishedAge=.001;this.keys.clear();this.resetPointer();}

        }

        this.battle.events.length=0;

    }

    private floatingDamage(u:Unit,amount:number,crit:boolean){

        const label=this.text('Damage',this.overlay,String(amount),u.x*P+(Math.random()-.5)*20,u.y*P+(u.kind==='deer'?140:u.kind==='zumaStatue'?165:u.kind==='womaWarrior'?310:u.kind==='hongmoPigGuard'?160:u.kind==='hongmoLeader'?345:u.kind==='bloodZombie'?170:u.kind==='redBoar'?98:u.kind==='zumaGuardian'?115:u.kind==='whiteBoar'?113:u.kind==='blackBoar'?113:70)*this.actorDisplayScale(u.kind)/ACTOR_DISPLAY_SCALE,crit?34:27,

            u.kind==='hero'?new Color(255,121,86):new Color(255,241,187),120);

        label.node.addComponent(UIOpacity);this.floats.push({node:label.node,age:0,duration:.75,x:label.node.position.x,y:label.node.position.y});

    }

    private hitFx(u:Unit){

        const frame=this.sprites.hit.clone();frame.rect=new Rect(0,0,128,128);frame.originalSize=new Size(128,128);

        const n=this.makeNode('Impact',this.overlay,u.x*P,u.y*P+(u.kind==='deer'?65:u.kind==='zumaStatue'?85:u.kind==='womaWarrior'?150:u.kind==='hongmoPigGuard'?75:u.kind==='hongmoLeader'?170:u.kind==='bloodZombie'?85:u.kind==='redBoar'?42:u.kind==='zumaGuardian'?50:u.kind==='whiteBoar'?50:u.kind==='blackBoar'?50:26)*this.actorDisplayScale(u.kind)/ACTOR_DISPLAY_SCALE,70,70);const s=n.addComponent(Sprite);s.spriteFrame=frame;s.sizeMode=Sprite.SizeMode.CUSTOM;n.getComponent(UITransform).setContentSize(70,70);

        const factor=this.actorDisplayScale(u.kind)/ACTOR_DISPLAY_SCALE;n.setScale(factor,factor,1);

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

    /** Register each native sword trail to the currently animated weapon, at its grip. */
    private syncGongshaFx(){
        const view=this.actors.get(0),tip=WEAPON_VFX_TIPS[this.weaponId];
        if(!view||!tip||(!this.gongshaFx.length&&!this.liehuoFx.length))return;
        const slot=view.skeleton.findSlot('archer24'),attachment=slot?.getAttachment() as any;
        if(!attachment||attachment.worldVerticesLength!==8)return;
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
        // These weapon-bound effects have only left/right art; the animated blade supplies the angle.
        const mirror=this.battle.hero.facing<0?-1:1;
        for(const f of this.liehuoFx){
            const [ax,ay,bx,by]=LIEHUO_SEGMENTS[f.frame],t=f.node.getComponent(UITransform);
            t.setAnchorPoint((LIEHUO_LIGHT.originX+ax)/LIEHUO_LIGHT.nativeCellSize,1-(LIEHUO_LIGHT.originY+ay)/LIEHUO_LIGHT.nativeCellSize);
            // One actor-relative native pixel density for every frame and weapon.
            // Mirror the complete right cell and its grip together, without reversing time.
            const scale=LIEHUO_LIGHT.heroArtHeight/LIEHUO_LIGHT.nativeActorHeight*this.actorDisplayScale('hero');
            f.node.setPosition(gx,gy);f.node.setScale(mirror*scale,scale,1);
            f.node.angle=(Math.atan2(dy,dx)-Math.atan2(ay-by,mirror*(bx-ax)))*180/Math.PI;
        }

        for(const f of this.gongshaFx)if(f.cisha){
            const e=f.extension,[ax,ay,bx,by]=cishaExtensionSegment(f.direction,e.frame),t=e.node.getComponent(UITransform);
            const nativeActorHeight=CISHA_EXTENSION.nativeActorHeights[f.direction===6?6:2];
            const scale=CISHA_EXTENSION.heroArtHeight/nativeActorHeight*this.actorDisplayScale('hero')*cishaExtensionNativePerPixel(e.frame)/(t.width/CISHA_EXTENSION.framePixels);
            const anchor=cishaExtensionAnchor(e.frame,f.direction);t.setAnchorPoint(anchor.x,anchor.y);
            e.node.setScale(scale,scale,1);e.node.angle=(Math.atan2(dy,dx)-Math.atan2(ay-by,bx-ax))*180/Math.PI;
            e.node.setPosition(gx,gy);
        }

        for(const f of this.gongshaFx)if(f.gongsha){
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

        const factor=this.actorDisplayScale('hero')/ACTOR_DISPLAY_SCALE;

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

        this.gongshaFx.push({node:n,age:0,duration:Math.max(gongsha?GONGSHA_FX_SECONDS:0,cisha?CISHA_EXTENSION.duration:0),sprite,frame:0,gongsha,cisha,direction:directionIndex,extension,groundY:origin.y*P});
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

            if(e.frame!==extension.frame){e.frame=extension.frame;e.sprite.spriteFrame=this.cishaExtensionFrames[cishaExtensionIndex(f.direction,e.frame)];const a=cishaExtensionAnchor(e.frame,f.direction);e.node.getComponent(UITransform).setAnchorPoint(a.x,a.y);}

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

        const factor=this.actorDisplayScale('hero')/ACTOR_DISPLAY_SCALE;

        const node=this.makeNode('CishaExtensionLight',this.overlay,origin.x*P,origin.y*P+SWORD_CAST_HEIGHT*factor,size,size);

        const orientation=swordOrientation({x:this.battle.hero.facing,y:0});node.setScale(orientation.mirror*factor,factor,1);node.angle=orientation.angle;

        const directionIndex=gongshaDirection({x:this.battle.hero.facing,y:0});const anchor=cishaExtensionAnchor(0,directionIndex);node.getComponent(UITransform).setAnchorPoint(anchor.x,anchor.y);

        node.addComponent(UIOpacity).opacity=0;node.active=false;

        const sprite=node.addComponent(Sprite);sprite.spriteFrame=this.cishaExtensionFrames[cishaExtensionIndex(directionIndex,0)];sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.customMaterial=this.swordPaletteMaterials.cisha;

        node.getComponent(UITransform).setContentSize(size,size);return {node,sprite,frame:0};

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

        const factor=this.actorDisplayScale('hero')/ACTOR_DISPLAY_SCALE;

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

        const orientation=swordOrientation(direction),factor=swordNativeScale(this.actorDisplayScale('hero'));

        for(const layer of SWORD_SKILL_LAYERS[ability]){

            const groundY=origin.y*P;

            const node=this.makeNode(layer,this.overlay,origin.x*P,groundY+swordLayerHeight(layer,0)*factor,size,size);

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

                f.node.setPosition(f.node.position.x,f.groundY+swordLayerHeight(f.layer,s.frame)*this.actorDisplayScale('hero')/ACTOR_DISPLAY_SCALE);

            }

            f.node.getComponent(UIOpacity).opacity=s.opacity;return true;

        });

    }

    private clearSwordFx(){for(const f of this.swordFx)f.node.destroy();this.swordFx=[];}

    private restart(){

        if(!this.battle)return;this.worldMap?.close();this.npcDialogue?.close();this.lootEffects?.closePreview();this.lootEffects?.clear();this.battle.restart();this.accumulator=0;this.finishedAge=0;this.tipTime=0;this.keys.clear();this.resetPointer();

        for(const v of this.actors.values()){

            v.skeleton.setStartListener(null);v.skeleton.setCompleteListener(null);v.skeleton.clearTracks();

            v.root.active=false;v.root.removeFromParent();v.root.destroy();

        }

        this.actors.clear();

        for(const f of this.floats)f.node.destroy();this.floats=[];

        this.clearGongshaFx();this.clearLiehuoFx();this.clearSwordFx();

        this.resultPanel.active=false;for(const child of [...this.resultPanel.children])child.destroy();

        for(const u of this.battle.units)this.createActor(u);

        this.cameraPos={x:0,y:this.battle.hero.y+3};this.updateWorld(1);this.updateHud();

        if(this.testing)(window as any).__demo.battle=this.battle;

    }

    private showResult(){

        this.resultPanel.active=true;const win=this.battle.result==='victory';

        const box=this.panel('Result',this.resultPanel,0,20,534,370,new Color(42,55,34,255),26);

        this.text('ResultTitle',box,win?'战斗胜利':'战士倒下了',0,108,43,new Color(255,220,122));

        this.text('ResultSubtitle',box,win?((this.map.name||'林地')+'中的怪物已全部清除'):`本次清除了 ${this.battle.kills} 只怪物`,0,39,23,new Color(226,233,194));

        this.text('ResultDetails',box,`击败怪物 ${this.battle.kills} / ${this.battle.enemyCount}   ·   用时 ${Math.floor(this.battle.time/1000)} 秒`,0,-8,20,new Color(181,204,160));

        const btn=this.sprite('PlayAgain',box,'button',0,-100,270,76).node;

        this.text('PlayAgainLabel',btn,'重新开始',0,0,28,Color.WHITE,250);btn.on(Node.EventType.TOUCH_END,()=>this.restart());

    }

    private updateHud(){

        const h=this.battle.hero;this.health.node.active=h.hp>0;this.health.node.getComponent(UITransform).width=280*h.hp/h.maxHp;this.hpText.string=`${h.hp} / ${h.maxHp}`;

        this.progress.string=this.map.safeZone&&this.battle.enemyCount===0?'安全区域 · 自由探索':`清除怪物  ${this.battle.kills} / ${this.battle.enemyCount}`;

        this.objective.string=this.battle.result==='playing'?(this.battle.hero.state==='attack'?'正在交战 · 移动可撤离':(this.map.name||'林间营地 · 向前探索')):(this.map.name||'林间试炼');

        if(this.battle.liehuoReady)this.objective.string='烈火已蓄势 · 下一次挥剑释放';

        const prepared=this.battle.swordVfxReady;

        if(prepared)this.objective.string=(prepared==='kaitian'?'开天斩':'逐日剑法')+'已蓄势 · 下一次挥剑释放';

        const remaining=this.battle.liehuoCooldown,ready=this.battle.liehuoReady,available=this.battle.result==='playing'&&h.hp>0;

        this.liehuoStatus.string=this.battle.skillLevels.liehuo===0?'未学习':ready?'已蓄势':remaining>0?(remaining/1000).toFixed(1)+' s':'就绪';

        this.liehuoStatus.color=ready?new Color(255,229,129):new Color(255,234,190);

        this.liehuoButton.getComponent(UIOpacity).opacity=available&&this.battle.skillLevels.liehuo>0?(ready||remaining<=0?255:180):105;

        this.liehuoRing.clear();

        if(remaining>0){this.liehuoRing.lineWidth=4;this.liehuoRing.strokeColor=new Color(255,169,62,220);this.liehuoRing.arc(0,0,62,Math.PI/2,Math.PI/2-Math.PI*2*remaining/LIEHUO.cooldownMs,false);this.liehuoRing.stroke();}

        for(const ability of ['kaitian','zhuri'] as const){const b=this.swordButtons[ability];

            const cooldown=this.battle.skillCooldown(ability),learned=this.battle.skillLevels[ability]>0;
            b.status.string=!learned?'未学习':prepared===ability?'已蓄势':cooldown>0?(cooldown/1000).toFixed(1)+' s':'就绪';b.status.color=prepared===ability?new Color(255,229,129):new Color(245,235,208);

            b.node.getComponent(UIOpacity).opacity=available&&learned?(cooldown>0&&prepared!==ability?180:255):105;

        }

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

            if(u.hp<=0){v.deathAge+=dt;v.root.getComponent(UIOpacity).opacity=255*clamp((1.8-v.deathAge)/.7,0,1);}

            else if(u.state!=='attack'&&!(u.kind==='chicken'&&v.hitAge>0&&v.animation==='hurt'))this.play(u,u.kind==='chicken'&&u.state==='return'?'walk':u.state==='run'||u.state==='return'?'run':'idle',true);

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
        this.lootEffects?.update(dt);

    }

    update(dt:number){

        if(!this.battle||!this.actors.size||this.paused||this.backpack?.isOpen||this.settingsOpen||this.npcDialogue?.isOpen||this.worldMap?.isOpen)return;

        dt=Math.min(dt,.1);
        if(this.lootEffects?.previewOpen){this.lootEffects.update(dt);return;}

        if(!this.testing||!(window as any).__demo?.externalInput){

            let x=(this.keys.has(KeyCode.KEY_D)||this.keys.has(KeyCode.ARROW_RIGHT)?1:0)-(this.keys.has(KeyCode.KEY_A)||this.keys.has(KeyCode.ARROW_LEFT)?1:0);

            let y=(this.keys.has(KeyCode.KEY_W)||this.keys.has(KeyCode.ARROW_UP)?1:0)-(this.keys.has(KeyCode.KEY_S)||this.keys.has(KeyCode.ARROW_DOWN)?1:0);

            if(this.pointer){x=this.stick.x;y=this.stick.y;}this.battle.setInput(x,y);

        }

        this.accumulator+=dt*1000;while(this.accumulator>=this.battle.stepMs){this.battle.step();this.consumeEvents();this.accumulator-=this.battle.stepMs;}

        this.updateWorld(dt);this.updateHud();

        if(this.finishedAge>0){this.finishedAge+=dt;if(this.finishedAge>1.1&&!this.resultPanel.active)this.showResult();}

    }

    private pointerStart(p:Point,id:number){

        this.audioReady=true;if(!this.battle||this.battle.result!=='playing'||this.pointer||this.backpack?.isOpen||this.settingsOpen||this.lootEffects?.previewOpen||this.npcDialogue?.ownsPoint(p)||this.worldMap?.ownsPoint(p)||this.returnToTown?.ownsPoint(p))return;

        const x=p.x-360,y=p.y-640;if(y>-270||x>0)return;

        // The first skill now reaches the left half of the screen; pressing it must not move the joystick.

        const skillNodes=[this.liehuoButton,this.swordButtons.kaitian.node,this.swordButtons.zhuri.node];

        if(skillNodes.some(node=>{

            const bounds=node.getComponent(UITransform).getBoundingBoxToWorld();

            return p.x>=bounds.x&&p.x<=bounds.x+bounds.width&&p.y>=bounds.y&&p.y<=bounds.y+bounds.height;

        }))return;

        this.pointer=true;this.pointerId=id;this.pointerMove(p);

    }

    private pointerMove(p:Point){if(!this.pointer)return;

        const dx=p.x-360-this.stickOrigin.x,dy=p.y-640-this.stickOrigin.y,len=Math.hypot(dx,dy),scale=len>65?65/len:1;

        this.thumb.setPosition(dx*scale,dy*scale);this.stick={x:dx*scale/65,y:dy*scale/65};

    }

    private resetPointer(){this.pointer=false;this.pointerId=-1;this.stick={x:0,y:0};this.thumb?.setPosition(0,0);}

    private setTownModal(open:boolean){
        this.keys.clear();this.backpackKeyHeld=false;this.resetPointer();this.accumulator=0;this.battle.setInput(0,0);
        if(open){
            this.npcJoystickVisible=this.joystick.active;this.joystick.active=false;this.npcSpeeds.clear();
            for(const actor of this.actors.values()){this.npcSpeeds.set(actor.skeleton,actor.skeleton.timeScale);actor.skeleton.timeScale=0;}
        }else{
            this.joystick.active=this.npcJoystickVisible;
            for(const [skeleton,speed]of this.npcSpeeds)if(skeleton.isValid)skeleton.timeScale=speed;
            this.npcSpeeds.clear();
        }
    }

    private onKeyDown(e:EventKeyboard){
        if(this.worldMap?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.worldMap.close();return;}
        if(this.npcDialogue?.isOpen){if(e.keyCode===KeyCode.ESCAPE)this.npcDialogue.close();return;}
        if(this.settingsOpen){if(e.keyCode===KeyCode.ESCAPE)this.showSettings(false);return;}
        if(e.keyCode===KeyCode.KEY_L&&!this.backpack?.isOpen){if(!this.keys.has(KeyCode.KEY_L)){this.lootEffects?.togglePreview();this.keys.add(KeyCode.KEY_L);}return;}
        if(this.lootEffects?.previewOpen){if(e.keyCode===KeyCode.ESCAPE)this.lootEffects.closePreview();return;}

        if(e.keyCode===KeyCode.KEY_B){
            if(this.backpackKeyHeld)return;
            this.backpackKeyHeld=true;
            if(this.backpack?.isOpen)this.backpack.close();else this.backpack?.open();
            return;
        }

        if(this.backpack?.isOpen){
            if(e.keyCode===KeyCode.ESCAPE)this.backpack.back();
            return;
        }

        this.audioReady=true;const repeated=this.keys.has(e.keyCode);this.keys.add(e.keyCode);

        if(e.keyCode===KeyCode.KEY_R)this.restart();

        if(repeated)return;

        if(e.keyCode===KeyCode.KEY_F)this.battle?.requestLiehuo();

        if(e.keyCode===KeyCode.KEY_Q)this.battle?.requestSwordSkill('kaitian');

        if(e.keyCode===KeyCode.KEY_E)this.battle?.requestSwordSkill('zhuri');

        if(e.keyCode===KeyCode.KEY_J)this.cycleWeapon(-1);

        if(e.keyCode===KeyCode.KEY_K)this.cycleWeapon(1);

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
        director.off(Director.EVENT_BEFORE_DRAW,this.syncGongshaFx,this);
        

        this.worldMap?.destroy();
        this.returnToTown?.destroy();
        this.npcDialogue?.destroy();
        this.backpack?.destroy();
        this.lootEffects?.destroy();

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

