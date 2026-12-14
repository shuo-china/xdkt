import { BOSS_HOME_ID } from '../core/BossHome';
import {platformAdapter} from '../platform/PlatformAdapter';
import { DemoGame } from '../DemoGame';
import { loadUiFonts } from '../UiTypography';
import { DEBUG } from 'cc/env';
import { tap } from '../UiControls';
import { sceneEffectDensity } from '../DisplaySettings';
import { EquipmentDropEffects } from '../EquipmentDropEffects';
import { attributeTrialMap, ATTRIBUTE_TRIAL_LOOT } from '../core/AttributeTrial';
import { EquipmentLoot } from '../core/EquipmentLoot';
import { EconomyStore, ECONOMY_KEY, QA_ECONOMY_KEY, RewardReceipt } from '../core/EconomyStore';
import { PLAYER_SAVE_KEY, PlayerSaveError, PlayerSaveStorage, unpackPlayerSave } from '../core/PlayerSaveStorage';
import { isLocalDevHost } from '../OnlineConfig';
import { resolvePkNameColor } from '../core/PkRules';
import { OnlineSaveSession, OnlineStartupBlockError } from '../OnlineSaveSession';
import { miniGameHost } from '../MiniGameHost';
import { mountWeChatLoading } from '../WeChatLoading';
import { applyUpdateOrReload } from '../OnlinePlatform';
import { installImeViewportGuard } from '../ImeViewportGuard';
import { installDebug } from '../ProjectDebug';
import { BottomNavigation } from '../BottomNavigation';
import { InventoryStore } from '../core/InventoryStore';
import { GAME_DESIGN_SIZE, PkMode, TopHud } from '../TopHud';
import { CombatMinimap } from '../CombatMinimap';
import { PlayerLifeOrb } from '../PlayerLifeOrb';
import { ChatHud } from '../ChatHud';
import { CURRENCY_ART } from '../CurrencyArt';
import { POPUP_THEME } from '../PopupTheme';
import { EquipmentStore, CombatSettingsStore, PauseController, projectStorage, projectStorageMode, readProject, restoredEquipmentItem, saveProject } from '../core/ProjectUIState';
import { WarriorProgression, PROGRESSION_STORAGE_KEY } from '../core/WarriorProgression';
import { PopupManager } from '../PopupManager';
import { DeathRecoveryPopup } from '../DeathRecoveryPopup';
import { mountRoleNamePreview } from '../RoleNamePreview';
import { Director, director, UITransform, Color, view, ResolutionPolicy, SpriteFrame, UIOpacity, sp, input, Input, JsonAsset, AudioClip, Texture2D, EffectAsset, BitmapFont } from 'cc';
import { Battle, MapConfig, clamp } from '../core/Battle';
import { SWORD_EFFECT_TEXTURES } from '../SwordEffectRenderer';
import { parseMapCatalog, loadConfiguredMap, resolveMap, mapUrl } from '../MapCatalog';
import { MapSelection } from '../MapSelection';
import { TOP_MESSAGE_ART, TopMessageToast } from '../TopMessageToast';
import { ReturnToTown } from '../ReturnToTown';
import { AutoBattleButton } from '../AutoBattleButton';
import { AttackerListHud } from '../AttackerListHud';
import { RandomScrollControls } from '../RandomScrollControls';
import { RandomTeleportEffect } from '../RandomTeleportEffect';
import { MengzhongNpcDialogue } from '../MengzhongNpcDialogue';
import { MengzhongWorldMap } from '../MengzhongWorldMap';
import { LevelRankingPopup } from '../LevelRankingPopup';
import { TownRemotePlayers } from '../TownRemotePlayers';
import { FieldMultiplayerController } from '../FieldMultiplayerController';
import { decodeSavedFieldMapId } from '../core/FieldPresenceTypes';
import { APPROVED_DISPLAY_MONSTERS, approvedDisplayMap } from '../core/MonsterRoster';
import { MONSTER_TEMPLATES } from '../core/MonsterTemplates';
import { P, replacePageUrl, BOSS_BADGE, getHdHealthFrames } from './GameTypes';

export async function startRuntime(this: DemoGame){

    const miniGame = miniGameHost();
    if (!miniGame) installImeViewportGuard();
    view.setDesignResolutionSize(GAME_DESIGN_SIZE.width,GAME_DESIGN_SIZE.height,ResolutionPolicy.SHOW_ALL);

    this.releasePressure=platformAdapter().subscribe({
        hide:()=>{},show:()=>{},online:()=>{},memoryWarning:()=>this.trimResources()
    });
    const incoming=DemoGame.incoming;
    this.setupCanvas();this.hud.active=false;
    if(miniGame?.platform==='wechat_mini')mountWeChatLoading(this.canvas);
    if(!window.gameLoading)this.showLoading(incoming?'正在进入地图…':'正在准备游戏资源…');

    try {

        await loadUiFonts();
        if(!incoming&&window.prepareGameResources){
            await window.prepareGameResources(percent=>this.loadingProgress(percent*.75,'正在下载游戏资源…'));
        }
        this.loadingProgress(incoming?67:75,'正在准备场景…');
        const launchUrl=miniGame?null:new URL(incoming?.url??window.location.href);
        const query=launchUrl?.searchParams??new Map<string,string>();
        const [data,catalog,outfit]=await Promise.all([this.load('data/original',JsonAsset),
            this.load('data/map-catalog',JsonAsset),this.load('data/outfit-art',JsonAsset)]);
        const forceOnline=Boolean(miniGame)||query.get('online')==='1';
        const allowLocalQa=(DEBUG||isLocalDevHost())&&!forceOnline;
        const rawRequestedMap=allowLocalQa?query.get('map'):null,trial=allowLocalQa&&rawRequestedMap==='attributeTrial';
        this.testing=allowLocalQa&&(query.get('test')==='1'||rawRequestedMap==='monsterShowcase');
        const previewCatalog=this.testing&&query.get('test')==='1'?await this.load('data/preview-map-catalog',JsonAsset):null;
        this.mapCatalog=previewCatalog?parseMapCatalog({...catalog.json,maps:[...catalog.json!.maps,...previewCatalog.json!.maps]},true):
            parseMapCatalog(catalog.json);
        const useTestSave=!forceOnline&&(DEBUG||this.testing);
        const browserStorage=projectStorage(!useTestSave&&!trial);
        this.muted=readProject('sound.muted',false,browserStorage)===true;
        const [bag,stones,config,inventoryAsset]=await Promise.all([this.load('data/backpack-catalog',JsonAsset),
            this.load('data/recovery-stones',JsonAsset),trial?null:this.load('data/economy-config',JsonAsset),this.load('data/inventory-catalog',JsonAsset)]);
        this.equipmentItems=bag.json!.items;
        const recoveryStones=stones.json!.items;
        if(!useTestSave&&!trial){
            if(!DemoGame.playerSession){
                this.loadingProgress(incoming?69:78,'正在登录服务器…');
                const items=bag.json!.items,settings=config!.json,inventory=inventoryAsset.json!.items;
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
                const session=this.cloudSession=new OnlineSaveSession({browser:browserStorage,validate});
                await session.open();DemoGame.playerSession=session;
            }
            this.cloudSession=DemoGame.playerSession;
            DemoGame.playerScene=this;
        }
        const storage=this.saveStorage=this.cloudSession?.store||browserStorage;
        if(config)this.economy=new EconomyStore(config.json,this.equipmentItems,recoveryStones,storage,
            {},useTestSave?QA_ECONOMY_KEY:ECONOMY_KEY);
        if(this.economy&&this.cloudSession instanceof OnlineSaveSession){
            const onlineSession=this.cloudSession;
            onlineSession.setEconomySyncHandler(snap=>{
                this.economy?.applyAuthoritativeSnapshot(snap,true);
                if(snap?.pendingDefeat&&this.mapDefinition?.mode==='field'&&this.battle?.hero&&!this.localDeathHandled){
                    this.localDeathHandled=true;
                    this.battle.hero.hp=0;
                    this.battle.result='defeat';
                    this.battle.interruptHeroForDefeat();
                    this.battle.setAutoBattle(false);
                    this.battle.releaseTargetLock();
                    this.battle.releaseRemoteTargetLock();
                    this.swordEffects?.clear();
                    this.keys.clear();
                    this.resetPointer();
                    const hv=this.actors.get(this.battle.hero.id);
                    if(hv){
                        hv.deathAge=0;hv.hitAge=0;hv.root.active=true;
                        hv.root.getComponent(UIOpacity)!.opacity=255;
                        hv.skeleton.color=Color.WHITE;
                        this.play(this.battle.hero,'die',false);
                        hv.health.active=false;
                        hv.label.node.active=false;
                    }
                    this.updateTargetRing();
                    this.showDeathRecovery();
                }
            });
            onlineSession.setEconomyDeltaHandler(delta=>this.economy?this.economy.applyAuthoritativeDelta(delta,true):true);
            this.economy.attachOnlineActionHandler((action,params)=>onlineSession.executeRoleAction(action,params));
        }
        if(trial)this.mapCatalog={...this.mapCatalog,maps:[...this.mapCatalog.maps,
            {id:'attributeTrial',name:'属性试验场',resource:'data/maps/attribute-trial',mode:'field',description:'战士成长公式 · 独立等级与装备保存 · 20经验参考羊与10%木剑测试掉率'}]};
        const isOnlineSession=this.cloudSession instanceof OnlineSaveSession;
        const requestedMap=isOnlineSession?(incoming?.id??null):rawRequestedMap;
        const onlineSavedRaw=!incoming&&isOnlineSession?(this.cloudSession as OnlineSaveSession).savedMapId:null;
        const decodedSaved=onlineSavedRaw?decodeSavedFieldMapId(onlineSavedRaw):null;
        const returningDefeat=!incoming?.cost&&Boolean(this.economy?.pendingDefeat);
        const startMap=returningDefeat?'mengzhong':(requestedMap||decodedSaved?.mapId||null);
        const selected=incoming && incoming.id===startMap
            ? {definition:resolveMap(this.mapCatalog,startMap),map:incoming.map}
            : await loadConfiguredMap(this.mapCatalog,startMap,async resource=>resource==='data/maps/attribute-trial'?attributeTrialMap():(await this.load(resource,JsonAsset)).json as MapConfig);
        this.map=approvedDisplayMap(selected.map);this.mapDefinition=selected.definition;
        const requestedMulti=incoming?.multi!==undefined
            ? incoming.multi
            : isOnlineSession
            ? Boolean(decodedSaved?.isMulti)
            : query.get('multi')==='1';
        this.isMultiplayerField=!returningDefeat&&this.mapDefinition.mode==='field'&&requestedMulti&&isOnlineSession;
        this.isServerField=!returningDefeat&&this.mapDefinition.mode==='field'&&isOnlineSession;

        const mapLocation=launchUrl&&new URL(returningDefeat?mapUrl(this.mapCatalog,'mengzhong',launchUrl.href):launchUrl.href);
        if(mapLocation){
            mapLocation.searchParams.set('map',selected.definition.id);
            if(this.isMultiplayerField)mapLocation.searchParams.set('multi','1');
            else mapLocation.searchParams.delete('multi');
            mapLocation.searchParams.delete('_u');
            if(!incoming?.cost)replacePageUrl(mapLocation,{});
        }
        this.baseMap=this.map;this.combatData=data.json;
        DemoGame.incoming=null;
        const savedOnlineArrival=
            !incoming&&!returningDefeat&&isOnlineSession&&
            ((this.cloudSession as OnlineSaveSession).savedPosX!==0||(this.cloudSession as OnlineSaveSession).savedPosY!==0)
                ? {x:(this.cloudSession as OnlineSaveSession).savedPosX,y:(this.cloudSession as OnlineSaveSession).savedPosY}
                : undefined;
        const arrival=incoming&&incoming.id===this.map.id?incoming.arrival:savedOnlineArrival;
        if(incoming&&incoming.id===this.map.id){
            this.sharedMapScene=incoming.scene;this.pendingMapLeases=incoming.monsters.leases;
        }else{
            incoming?.scene?.destroy();incoming?.monsters.leases.forEach(l=>l.release());
            this.sharedMapScene=await this.prepareMapScene(this.map);
        }
        const combat=this.mapDefinition.mode!=='safe'||this.testing;
        const names=['shadow','player-foot-shadow','hp','hp-red','hp-bg','pk-health-frame-gray','pk-health-frame-yellow','pk-health-frame-red',
            'pk-value-icon-gray','pk-value-icon-yellow','pk-value-icon-red'];
        if(combat)names.push(BOSS_BADGE.art,'slash','hit',...SWORD_EFFECT_TEXTURES);
        await Promise.all(names.map(async name=>this.sprites[name]=await this.sceneArt.load('art/'+name+'/spriteFrame',SpriteFrame)));
        if(combat)this.combatFont=await this.sceneArt.load('art/combat-type/combat-type',BitmapFont);
        const [monsterCatalog,monsterPixels]=await Promise.all([this.load('data/monster-catalog',JsonAsset),this.load('data/monster-pixels',JsonAsset)]);

        this.monsterCatalogOptions=monsterCatalog.json!.monsters||[];
        this.monsters=this.monsterCatalogOptions.filter(m=>m.id==='mixed'||(!this.mapDefinition.previewOnly&&m.skeleton&&!m.previewOnly&&APPROVED_DISPLAY_MONSTERS.includes(m.id)
            &&(this.map.id!=='scorchingCanyon'||(m.id!=='demonDragonBladesman'&&m.id!=='demonDragonBruiser'))));
        this.monsterPreviewOptions=this.monsterCatalogOptions.filter(m=>m.skeleton&&(m.id==='fireDragonGod'||m.previewOnly||APPROVED_DISPLAY_MONSTERS.includes(m.id)));
        this.monsterPixels=monsterPixels.json!.monsters;


        // Load only the restored map roster, not every preview option.
        if(this.map.id!=='attributeTrial')await this.restoreMonsterChoice(this.isServerField||!allowLocalQa?null:query.get('monster')??null);
        const initial=incoming&&incoming.id===this.map.id?incoming.monsters:this.acquireMapMonsters(this.map);this.pendingMapLeases=initial.leases;
        try{await initial.ready;}catch(error){initial.leases.forEach(l=>l.release());throw error;}
        if(this.monsterDisposed){initial.leases.forEach(l=>l.release());return;}
        this.mapLeases=initial.leases;this.pendingMapLeases=[];Object.assign(this.skeletons,initial.assets);
        this.loadingProgress(83,'正在准备人物…');
        this.battle=new Battle(data.json,this.map,trial?'classic':'legacy',new WarriorProgression(trial?readProject(PROGRESSION_STORAGE_KEY,null):undefined));
        this.battle.multiplayerAuthoritative=this.isServerField;
        this.battle.setFieldSynchronized(!this.isServerField);
        if(trial)this.progressionCleanup=this.battle.subscribeProgression(save=>{
            saveProject(PROGRESSION_STORAGE_KEY,save);
            this.refreshTopHud();
        });

        if(this.economy){
            this.battle.attachEconomy(this.economy,this.baseMap,!this.isServerField&&this.mapDefinition.mode==='field'&&!this.mapDefinition.previewOnly&&this.monsterId==='mixed'&&!(allowLocalQa&&query.has('loot')));
        }
        this.outfitBack=outfit.json!.backAccessory;
        this.outfits=outfit.json!.outfits||[];
        this.defaultOutfitId=outfit.json!.defaultId;
        this.weapons=(await this.load('data/weapon-catalog',JsonAsset)).json!.weapons||[];
        const saved=trial?readProject('attributeTrial.equipment',{}):{};
        const appearance=(kind:'weapon'|'outfit')=>{
            if(this.economy)return this.economy.equipped[kind]?this.economy.ownedItem(this.economy.equipped[kind]!)?.equipId:undefined;
            return restoredEquipmentItem(kind,saved[kind],this.equipmentItems,this.battle.progression.level)?.equipId;
        };
        const outfitId=appearance('outfit')||(!this.economy&&allowLocalQa&&saved.outfit!==null&&query.get('outfit'))||this.defaultOutfitId;
        const weaponId=appearance('weapon')||(this.economy||saved.weapon===null?'':(allowLocalQa&&query.get('weapon'))||this.weapons[0]?.id);
        if(this.outfits.length)await this.prepareAppearance('outfit',outfitId);
        else {
            this.skeletons.hero=await this.sceneArt.load('spine/human/human',sp.SkeletonData);
            if(this.outfitBack)this.sprites['outfit-back']=await this.sceneArt.load(this.outfitBack.texture+'/spriteFrame',SpriteFrame);
        }
        if(weaponId)await this.prepareAppearance('weapon',weaponId);
        // The explicit QA catalogue exposes synchronous switches for every authored appearance.
        if(this.testing&&query.get('test')==='1')await Promise.all([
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
            const [palette, paralysis] = await Promise.all([
                this.sceneArt.load('art/sword-light-palette', EffectAsset),
                this.sceneArt.load('art/paralysis-lead-gray', EffectAsset),
            ]);
            if (this.cleanedUp) return;
            this.paralysisAppearance.prepare(paralysis);
            this.swordPaletteAsset = palette;
            this.swordEffects.prepare(this.sprites, palette);
        }
        if (this.cleanedUp) return;
        this.createMap();
        this.loadingProgress(90,'正在准备界面…');
        // The economy path mounts actors after the saved loadout has been applied.
        if(!this.economy)this.restart(arrival,this.map.monsterSpawnSeed);

        if(this.testing)(window as any).__demo={snapshot:()=>this.battle.snapshot(),input:(x:number,y:number)=>this.battle.setInput(x,y),

            game:this, battle:this.battle, pause:(value:boolean)=>this.paused=value, restart:()=>this.restart()};

        (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus?.();

        // Legacy scene HUD is retired once; new popup nodes retain their own lifecycle.
        for(const node of this.hud.children)node.active=false;
        this.equipmentStore=new EquipmentStore(this.equipmentItems,this,recoveryStones,this.economy||undefined);
        const inventoryCatalog=inventoryAsset.json!;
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
        const [strip,tabs,helmet,recycleIcon,navClose,hudTexture,counter,goldIcon,diamondIcon,vipBadge,settingsIcon,pkPeaceIcon,pkAllIcon,pkJusticeIcon,hammer,warningIcon,luckIcon,messageBand,orbTexture,bossBacking]=await Promise.all([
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
            this.load('art/top-hud-pk-peace-20261207/spriteFrame',SpriteFrame),
            this.load('art/top-hud-pk-all-20261207/spriteFrame',SpriteFrame),
            this.load('art/top-hud-pk-justice-20261210/spriteFrame',SpriteFrame),
            this.load(TOP_MESSAGE_ART.hammer,SpriteFrame),
            this.load(TOP_MESSAGE_ART.warning,SpriteFrame),this.load(TOP_MESSAGE_ART.luck,SpriteFrame),this.load(TOP_MESSAGE_ART.band,SpriteFrame),
            this.load('art/player-life-orb/texture',Texture2D),
            this.load('art/boss-hud-small-corners/spriteFrame',SpriteFrame).catch(()=>undefined),
        ]);
        this.bottomNavigation=new BottomNavigation(this.hud,strip,tabs,helmet,recycleIcon,navClose,page=>void this.openNavigationPage(page));
        this.lifeOrb=new PlayerLifeOrb(this.hud,orbTexture);
        this.chatHud=new ChatHud(this.hud,this.createChatHooks());
        const savedPkMode:PkMode=this.testing?'peace':this.readPkMode();
        this.topHud=new TopHud(this.hud,hudTexture,counter,goldIcon,diamondIcon,vipBadge,settingsIcon,
            ()=>this.openSoundSettings(),text=>this.messages.setPersistent(this.topHud,text,'warning'),
            this.sprites,this.sprites[BOSS_BADGE.art],{peace:pkPeaceIcon,all:pkAllIcon,justice:pkJusticeIcon},mode=>this.handlePkModeChanged(mode),savedPkMode,
            ()=>this.openPkStatusPopup(),bossBacking);
        if(this.mapDefinition.mode==='field'&&this.mapDefinition.minimapTexture){
            const [terrain,skin,collapseTab]=await Promise.all([
                this.load(this.mapDefinition.minimapTexture+'/spriteFrame',SpriteFrame),
                this.load('art/combat-minimap/skin/texture',Texture2D),
                this.load('art/combat-minimap/collapse-tab/spriteFrame',SpriteFrame),
            ]);
            if(this.cleanedUp||!this.isValid)return;
            this.minimap=new CombatMinimap(this.topHud.root,terrain,skin,collapseTab,()=>this.battle,()=>this.canUseFieldControls(),()=>{if(this.cloudSession instanceof OnlineSaveSession)this.cloudSession.sendFieldMinimapSync();},out=>{if(this.fieldMultiplayer)this.fieldMultiplayer.collectMinimapPlayers(out);else out.length=0;});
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
            const [idle,active,rim,attackerSkin]=await Promise.all([
                this.load('art/auto-battle-idle/spriteFrame',SpriteFrame),
                this.load('art/auto-battle-active/spriteFrame',SpriteFrame),
                this.load('art/auto-battle-active-rim/spriteFrame',SpriteFrame),
                this.load('art/attacker-list/skin/texture',Texture2D)
            ]);
            if(this.cleanedUp||!this.isValid)return;
            this.autoBattleButton=new AutoBattleButton(this.returnToTown.root,idle,active,rim,
                ()=>this.battle,()=>this.canUseFieldControls(),keepFieldActions,()=>!!this.economy);
            this.attackerListHud=new AttackerListHud(
                this.hud,
                attackerSkin,
                ()=>this.minimap&&this.topHud
                    ?this.topHud.root.position.y+this.minimap.expandedBottomInTopHud
                    :this.hud.getComponent(UITransform)!.height/2-280*(GAME_DESIGN_SIZE.width/390),
                ()=>this.autoBattleButton?this.autoBattleButton.root.position.y+50:-this.hud.getComponent(UITransform)!.height/2+464,
                userId=>this.lockOrToggleRemotePlayerById(userId),
                ()=>this.minimap&&this.topHud
                    ?this.topHud.root.position.x+this.minimap.rightEdgeInTopHud
                    :this.hud.getComponent(UITransform)!.width/2-10*(GAME_DESIGN_SIZE.width/390)
            );
        }
        this.popups=new PopupManager(this,this.equipmentStore,this.combatSettings,this.pauseController,this.messages,
            ()=>(window as any).__project?.closeDebug?.(),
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
            const frames=this.popups.skin?.frames;
            if(!frames||!this.popups.skin)throw Error('Missing popup skin');
            this.randomScroll=new RandomScrollControls(this.returnToTown.root,
                {scroll,badges,gold:goldIcon,purple:frames.purple,template:this.settingsAssets},
                this.economy,this.messages,()=>this.canUseFieldControls(),
                ()=>this.randomScrollBlockReason,()=>this.useRandomScroll(),
                open=>this.setScrollPurchase(open),keepFieldActions);
        }
        this.loadingProgress(97,'即将进入地图…');
        if(combat)this.deathRecovery=await DeathRecoveryPopup.create(this.hud,this.messages,()=>this.economy?.wallet.yuanbao??null,
            async ()=>{if(this.map.id==='mengzhong')this.restart();else await this.returnToMengzhong();},
            ()=>this.reviveInPlace(),{
                locationName:this.map.id===BOSS_HOME_ID?'BOSS之家':'野外',
                skin:this.popups.skin!,
                economy:()=>this.economy,
                catalog:()=>this.equipmentItems,
                characterLevel:()=>this.battle?.progression?.level??1,
                attributeProfile:()=>this.battle?.attributeProfile??'classic',
            });
        if(this.economy){
            const refresh=()=>{
                this.battle.refreshEconomy();this.refreshTopHud();this.topHud.setSaveError(false);
                if(this.economy){
                    const eqWeaponId=this.economy.equipped.weapon;
                    const eqOutfitId=this.economy.equipped.outfit;
                    const nextWeapon=eqWeaponId?String(this.economy.ownedItem(eqWeaponId)?.equipId||''):'';
                    const nextOutfit=eqOutfitId?String(this.economy.ownedItem(eqOutfitId)?.equipId||this.defaultOutfitId):this.defaultOutfitId;
                    if(nextWeapon!==this.weaponId)void this.setWeapon(nextWeapon,false);
                    if(nextOutfit&&nextOutfit!==this.outfitId)void this.setOutfit(nextOutfit,false);
                }
                if(this.localPkNameColor!=='white')this.applyLocalPkNameColor(this.localPkNameColor);
                this.popups?.refresh();
                this.worldMap?.refreshTravelCost();
                this.npcDialogue?.refreshTravelCost();
                this.deathRecovery?.refresh();
                this.randomScroll?.refresh();
            };
            this.economyCleanup=this.economy.subscribe(refresh);refresh();this.restart(arrival,this.map.monsterSpawnSeed);
            this.applyLocalPkNameColor(resolvePkNameColor(this.economy.pkPoints,0,Date.now()));
            this.applyLocalPkPoints(this.economy.pkPoints);
        }
        if(this.map.id==='mengzhong'){
            const canOpen=()=>this.economyReady&&!this.paused&&!this.pauseController.inputBlocked&&this.battle.result==='playing';
            this.npcDialogue=await MengzhongNpcDialogue.create(this.hud,this.objects,{
                canOpen,changed:(open,hideHud)=>this.setTownModal(open,hideHud),
                bossHome:{
                    skin:this.popups.skin!,messages:this.messages,balance:()=>this.economy?.wallet.yuanbao??null,
                    travel:(mode,cost,signal)=>this.switchMap(BOSS_HOME_ID,cost,false,signal,'BOSS之家',mode),
                },
                openFunction:(id,category)=>{
                if(id==='bestiary'||id==='recycle'||id==='warehouse'){this.popups.open(id,{origin:'npc'});return true;}
                if(id==='strengthen'||id==='bloodstone'||id==='membership'||id==='weapon-luck'){
                    void this.popups.openTownFunction(id,{origin:'npc'});return true;
                }if(id==='shop'&&(category==='weapon'||category==='armor'||category==='accessory')){void this.popups.openEquipmentShop(category);return true;}return false;}
            }, assetId=>this.isTownNpcVisible(this.map,assetId));
            this.worldMap=await MengzhongWorldMap.create(this.hud,this.objects,{
                messages:this.messages,canOpen,wallet:()=>this.economy?.wallet||null,changed:open=>this.setTownModal(open),
                canTravelTo:target=>this.mapCatalog.maps.some(map=>map.id===target),
                travel:(target,cost,signal,name,travelMode)=>this.switchMap(target,cost,true,signal,name,travelMode)
            });
            this.levelRanking=await LevelRankingPopup.create(this.hud,this.objects,{
                canOpen,
                changed:open=>this.setTownModal(open,false),
                fetchEntries:signal=>this.cloudSession?.fetchLevelRanking(signal) ?? Promise.reject(new Error('未连接游戏服务器')),
            });
            if(this.economy?.pendingDefeat){
                if(this.economy.isServerAuthoritative){
                    await this.economy.performOnlineAction('finish_town_recovery').catch(error=>{this.battle.economyError=String(error);});
                }else{
                    try{this.economy.finishTownRecovery();}
                    catch(error){this.battle.economyError=String(error);}
                }
            }
        }
        if(this.testing){
            this.mapSelection=new MapSelection(this,this.mapCatalog,this.mapDefinition,this.pauseController);
            await this.mapSelection.ready;
        }
        if(this.testing && isLocalDevHost() && !(this.cloudSession instanceof OnlineSaveSession)
            && new URLSearchParams(location.search).get('preview')==='chat-bubble'){
            const root=this.actors.get(this.battle.hero.id)?.root;
            if(root)this.overheadChat.show(root,'一起刷怪吗？',true);
        }
        this.debugCleanup=await installDebug(this,this.equipmentStore,this.combatSettings,this.pauseController);
        if((window as any).__project){
            (window as any).__project.ui=this.popups;
            (window as any).__project.openWarehouse=()=>this.popups.open('warehouse',{origin:'scene'});
            (window as any).__project.setPkPoints=(points:number)=>{this.applyLocalPkPoints(points);this.applyLocalPkNameColor(resolvePkNameColor(points,0,Date.now()));};
            (window as any).__project.openPkStatus=()=>this.openPkStatusPopup();
        }
        if(storage instanceof PlayerSaveStorage)storage.finishMigration();
        let awaitingInitialRoleName=false;
        if(this.cloudSession){
            const session=this.cloudSession;let lastWarning='';
            if(session instanceof OnlineSaveSession){
                session.setFatalHaltHook(halted=>{
                    if(!this.cleanedUp&&this.pauseController)this.pauseController.set('online-halt',halted);
                });
                session.setOfflineHook(offline=>{
                    if(!this.cleanedUp&&this.pauseController)this.pauseController.set('online-offline',offline);
                });
            }
            const refresh=()=>{const warning=session.warning;if(lastWarning!==warning){
                lastWarning=warning;this.messages.setPersistent(session,warning,'warning');}};
            this.cloudCleanup=session.subscribe(refresh);session.activate();refresh();
            const mountOnlinePresence=()=>{
                if(!(session instanceof OnlineSaveSession)||this.cleanedUp||!this.isValid)return;
                if(this.map.id==='mengzhong'&&!this.townRemotePlayers){
                    this.battle.setRemotePlayerBodiesProvider(()=>this.townRemotePlayers?.getCollisionBodies()??[]);
                    this.townRemotePlayers=new TownRemotePlayers(session,{
                        mapId:this.map.id!,
                        objectsLayer:this.objects,
                        shadowFrame:this.sprites['player-foot-shadow'],
                        defaultOutfitId:this.defaultOutfitId,
                        heroDisplayScale:()=>this.heroDisplayScale(),
                        getLocalHeroState:()=>({
                            x:this.battle.hero.x,
                            y:this.battle.hero.y,
                            facing:this.battle.hero.facing<0?-1:1,
                            moving:this.battle.hero.state==='run',
                            outfitId:this.outfitId||this.defaultOutfitId,
                            weaponId:this.weaponId||'',
                            level:this.battle.progression?.level||1,
                        }),
                        hasOutfit:id=>this.outfits.some(o=>o.id===id),
                        hasWeapon:id=>this.weapons.some(w=>w.id===id),
                        getOutfitAssets:id=>({
                            skeleton:this.outfitSkeletons[id],
                            backFrame:this.outfitBackFrames[id],
                            backConfig:this.outfits.find(o=>o.id===id)?.backAccessory,
                        }),
                        getFallbackSkeleton:()=>this.skeletons.hero,
                        getWeaponTexture:id=>this.weaponTextures[id],
                        prepareAppearance:(kind,id)=>this.prepareAppearance(kind,id),
                        resolveSafeLocalPosition:preferred=>this.battle.resolveNonOverlappingHeroPosition(preferred),
                        relocateLocalHero:(x,y,snapCamera)=>{
                            this.battle.relocateHero({x,y});
                            const heroActor=this.actors.get(this.battle.hero.id);
                            if(heroActor){
                                heroActor.root.setPosition(x*P,y*P);
                                (heroActor.root as any).depth=y*P;
                                this.depthChanged=true;
                            }
                            if(snapCamera){
                                this.cameraPos=this.cameraTarget(this.battle.hero);
                                this.updateWorld(0,true);
                            }else{
                                this.sortDepthIfNeeded();
                            }
                            if(this.cloudSession instanceof OnlineSaveSession){
                                this.cloudSession.updateLocation(this.map.id!,this.battle.hero.x,this.battle.hero.y,false);
                            }
                        },
                        onSnapshotApplied:()=>{
                            if(this.cleanedUp||!this.isValid)return;
                            this.cameraPos=this.cameraTarget(this.battle.hero);
                            this.updateWorld(0,true);
                        },
                        onSelfNameColorChanged:color=>{
                            this.applyLocalPkNameColor(color);
                        },
                        onSelfPkPointsChanged:points=>{
                            this.applyLocalPkPoints(points);
                        },
                    });
                }else if(this.isServerField&&!this.fieldMultiplayer){
                    this.battle.setRemotePlayerBodiesProvider(()=>this.fieldMultiplayer?.getCollisionBodies()??[]);
                    this.fieldMultiplayer=new FieldMultiplayerController(session,{
                        mapId:this.map.id!,
                        isMultiplayer:this.isMultiplayerField,
                        objectsLayer:this.objects,
                        battle:this.battle,
                        sprites:this.sprites,
                        swordPalette:this.swordPaletteAsset,
                        paralysisAppearance:this.paralysisAppearance,
                        hdHealthFrames:getHdHealthFrames(),
                        defaultOutfitId:this.defaultOutfitId,
                        heroDisplayScale:()=>this.heroDisplayScale(),
                        getPkMode:()=>this.topHud?.pkMode??'peace',
                        getSkillToggles:()=>({...this.combatSettings.enabled}),
                        getLocalAppearance:()=>({
                            outfitId:this.outfitId||this.defaultOutfitId,
                            weaponId:this.weaponId||'',
                            level:this.battle.progression?.level||1,
                        }),
                        getLocalCombatStats:()=>this.buildLocalFieldCombatStats(),
                        hasOutfit:id=>this.outfits.some(o=>o.id===id),
                        hasWeapon:id=>this.weapons.some(w=>w.id===id),
                        getOutfitAssets:id=>({
                            skeleton:this.outfitSkeletons[id],
                            backFrame:this.outfitBackFrames[id],
                            backConfig:this.outfits.find(o=>o.id===id)?.backAccessory,
                        }),
                        getFallbackSkeleton:()=>this.skeletons.hero,
                        getWeaponTexture:id=>this.weaponTextures[id],
                        prepareAppearance:(kind,id)=>this.prepareAppearance(kind,id),
                        resolveSafeLocalPosition:preferred=>this.battle.resolveNonOverlappingHeroPosition(preferred),
                        relocateLocalHero:(x,y,snapCamera)=>{
                            this.battle.relocateHero({x,y});
                            const heroActor=this.actors.get(this.battle.hero.id);
                            if(heroActor){
                                heroActor.root.setPosition(x*P,y*P);
                                (heroActor.root as any).depth=y*P;
                                this.depthChanged=true;
                            }
                            if(snapCamera){
                                this.cameraPos=this.cameraTarget(this.battle.hero);
                                this.updateWorld(0,true);
                            }else{
                                this.sortDepthIfNeeded();
                            }
                            if(this.cloudSession instanceof OnlineSaveSession){
                                this.cloudSession.updateLocation(this.persistedMapLocationId(),this.battle.hero.x,this.battle.hero.y,false);
                            }
                        },
                        onLocalHeroHpSync:(hp,maxHp)=>{
                            if(this.cleanedUp||!this.battle?.hero)return;
                            this.battle.hero.maxHp=Math.max(1,maxHp);
                            this.battle.hero.hp=clamp(hp,0,this.battle.hero.maxHp);
                        },
                        onLocalHeroHit:(amount,critical)=>{
                            if(this.cleanedUp||!this.battle?.hero)return;
                            const hero=this.battle.hero,hv=this.actors.get(hero.id);
                            if(hv){
                                hv.hitAge=.12;
                                this.floatingDamage(hero,amount,critical);
                                this.hitFx(hero);
                            }
                            this.sound('hit');
                        },
                        onLocalHeroKilled:(killerName,killerKind,droppedItems,killerIsBoss)=>{
                            if(this.cleanedUp||!this.battle?.hero)return;
                            if(this.localDeathHandled){
                                if(droppedItems&&this.deathRecovery?.root.active){
                                    this.deathRecovery.updateReport(killerName,droppedItems,{killerKind,killerIsBoss});
                                }
                                return;
                            }
                            this.localDeathHandled=true;
                            const hero=this.battle.hero,hv=this.actors.get(hero.id);
                            hero.hp=0;
                            this.battle.result='defeat';
                            this.battle.interruptHeroForDefeat();
                            this.battle.setAutoBattle(false);
                            this.battle.releaseTargetLock();
                            this.battle.releaseRemoteTargetLock();
                            this.swordEffects.clear();
                            this.keys.clear();
                            this.resetPointer();
                            if(hv){
                                hv.deathAge=0;
                                hv.hitAge=0;
                                hv.root.active=true;
                                hv.root.getComponent(UIOpacity)!.opacity=255;
                                hv.skeleton.color=Color.WHITE;
                                this.play(hero,'die',false);
                                hv.health.active=false;
                                hv.label.node.active=false;
                            }
                            this.sound('hero-die');
                            if(killerKind==='player'&&killerName){
                                this.messages?.show(this,`被 ${killerName} 击败`,{icon:'warning'});
                            }
                            this.updateTargetRing();
                            this.showDeathRecovery(killerName,droppedItems,{killerKind,killerIsBoss});
                        },
                        onSelfNameColorChanged:color=>{
                            this.applyLocalPkNameColor(color);
                        },
                        onSelfPkPointsChanged:points=>{
                            this.applyLocalPkPoints(points);
                        },
                        onRemotePlayerKilledDrops:(x,y,killerIsLocal,droppedItems,killerUserId)=>{
                            if(this.cleanedUp||!this.isValid)return;
                            const grantedIds=droppedItems.filter(d=>d.grantedToKiller).map(d=>d.catalogId);
                            if(grantedIds.length<=0)return;
                            if(killerIsLocal){
                                this.equipmentDrops?.spawnRewards(grantedIds,{x:x*P,y:y*P});
                                this.battle?.refreshEconomy();
                                this.refreshTopHud();
                            }else if(killerUserId&&killerUserId>0){
                                this.equipmentDrops?.spawnRewards(grantedIds,{x:x*P,y:y*P},[],undefined,{
                                    visualOnly:true,
                                    collectTarget:()=>{
                                        const remote=this.fieldMultiplayer?.getRemoteView(killerUserId);
                                        return remote?{x:remote.renderX*P,y:remote.renderY*P}:null;
                                    },
                                });
                            }
                        },
                        onGroundDropsSpawn:drops=>{
                            if(this.cleanedUp||!this.isValid)return;
                            for(const drop of drops){
                                this.equipmentDrops?.spawnWorldDrop(drop.dropId,drop.catalogId,{x:drop.x*P,y:drop.y*P});
                            }
                        },
                        onGroundDropsRemove:(dropIds,pickedByUserId)=>{
                            if(this.cleanedUp||!this.isValid)return;
                            if(pickedByUserId&&pickedByUserId>0){
                                const isLocal=pickedByUserId===session.userId;
                                this.equipmentDrops?.collectWorldDrops(dropIds,isLocal?undefined:()=>{
                                    const remote=this.fieldMultiplayer?.getRemoteView(pickedByUserId);
                                    return remote?{x:remote.renderX*P,y:remote.renderY*P}:null;
                                });
                            }else{
                                this.equipmentDrops?.removeWorldDrops(dropIds);
                            }
                        },
                        onRemoteLootFx:(ownerUserId,x,y,items,recycled)=>{
                            if(this.cleanedUp||!this.isValid)return;
                            this.equipmentDrops?.spawnRewards(items,{x:x*P,y:y*P},recycled??[],undefined,{
                                visualOnly:true,
                                collectTarget:()=>{
                                    const remote=this.fieldMultiplayer?.getRemoteView(ownerUserId);
                                    return remote?{x:remote.renderX*P,y:remote.renderY*P}:null;
                                },
                            });
                        },
                        onGroundDropPickedUp:(catalogId,_name)=>{
                            if(this.cleanedUp||!this.isValid)return;
                            this.equipmentDrops?.feed.notifyRewards(
                                'pk-ground-pickup-'+Date.now()+'-'+catalogId,
                                [{kind:'equipment',itemId:catalogId,amount:1}]
                            );
                            this.battle?.refreshEconomy();
                            this.refreshTopHud();
                        },
                        onLocalHeroRevived:(x,y,hp,maxHp)=>{
                            if(this.cleanedUp||!this.battle?.hero)return;
                            this.localDeathHandled=false;
                            this.battle.applyServerRevive(x,y,hp,maxHp);
                            const heroActor=this.actors.get(this.battle.hero.id);
                            if(heroActor){
                                heroActor.root.setPosition(x*P,y*P);
                                (heroActor.root as any).depth=y*P;
                                this.depthChanged=true;
                            }
                            this.applyLocalPkNameColor(this.localPkNameColor);
                        },
                        onMonsterAttack:(unitId,_x,_y,_facing)=>{
                            const unit=this.battle.units[unitId];
                            if(!unit||unit.kind==='hero')return;
                            if(this.streamFieldActors)this.actorActionTime.set(unit,this.actorViewTime);
                            this.play(unit,'attack',false);
                        },
                        onMonsterHit:(unitId,amount,critical,attackerIsLocal)=>{
                            const target=this.battle.units[unitId],tv=this.actors.get(unitId);
                            if(!target||target.kind==='hero')return;
                            if(attackerIsLocal&&amount>0&&MONSTER_TEMPLATES[target.kind]?.category==='boss'){
                                this.lastHitBoss=target;
                            }
                            if(tv){
                                tv.hitAge=.12;
                                if(attackerIsLocal||this.isWorldPointInView(target.x,target.y,1.5)){
                                    this.floatingDamage(target,amount,critical);
                                    this.hitFx(target);
                                }
                                // The lethal hit can arrive before monster.death. Keep the final damage anchor above the name.
                                if(target.hp<=0){
                                    tv.health.active=false;
                                    tv.label.node.active=false;
                                }
                            }
                            if(attackerIsLocal)this.sound('hit');
                            else this.playSpatialSound('hit',target.x,target.y);
                        },
                        onMonsterDeath:(unitId,_spawnId,_kind,x,y,_respawnMs,ownerIsLocal,killId,serverReward)=>{
                            const unit=this.battle.units[unitId],v=this.actors.get(unitId);
                            if(!unit||unit.kind==='hero')return;
                            if(this.streamFieldActors)this.actorActionTime.set(unit,this.actorViewTime);
                            const reward:RewardReceipt|null|undefined=ownerIsLocal?serverReward:null;
                            if(reward&&this.economy){
                                const recycled=reward.autoRecycled;
                                this.equipmentDrops?.spawnRewards(reward.items,{x:x*P,y:y*P},recycled?.items,
                                    recycled?()=>this.messages?.showRecycleReward(this.equipmentDrops,recycled):undefined);
                                this.equipmentDrops?.feed.notifyRewards('economy-'+reward.eventId,[
                                    {kind:'gold',amount:reward.gold-(recycled?.gold??0)},
                                    {kind:'yuanbao',amount:reward.yuanbao-(recycled?.yuanbao??0)}
                                ].filter(r=>r.amount>0) as any);
                                this.battle.refreshEconomy();
                                this.refreshTopHud();
                            }
                            if(v){
                                v.deathAge=killId?0:10;
                                if(killId){
                                    this.play(unit,'die',false);
                                    this.playSpatialSound('wolf-die',x,y);
                                }else{
                                    v.root.getComponent(UIOpacity)!.opacity=0;
                                }
                                v.health.active=false;
                                v.label.node.active=false;
                            }
                            this.updateTargetRing();
                        },
                        onMonsterSpawn:snapshot=>{
                            const unit=this.battle.units[snapshot.id];
                            if(!unit||unit.kind==='hero')return;
                            this.equipmentDrops?.enemySpawned(snapshot.id);
                            const old=this.actors.get(snapshot.id);
                            if(old)this.removeActor(snapshot.id,old);
                            if(this.streamFieldActors)this.nextWindowScan=0;
                            else this.createActor(unit);
                        },
                        spawnRemotePlayerDamage:(worldX,worldY,overheadY,amount,critical)=>{
                            this.spawnFloatingNumberAt(worldX*P,worldY*P,overheadY,amount,critical,false);
                        },
                        spawnRemotePlayerHitSpark:(worldX,worldY)=>{
                            this.spawnHeroHitSparkAt(worldX,worldY);
                        },
                        playSound:(name,worldX,worldY)=>{
                            if(worldX!==undefined&&worldY!==undefined)this.playSpatialSound(name,worldX,worldY);
                            else this.sound(name);
                        },
                        showWarningToast:msg=>this.messages?.show(this,msg,{icon:'warning'}),
                        onRemotePlayerAttackedLocal:attacker=>{
                            this.attackerListModel.recordAttack(attacker);
                        },
                        onRemotePlayerStateChanged:(userId,patch)=>{
                            this.attackerListModel.syncPlayer(userId,patch);
                        },
                        onRemotePlayerLeft:userId=>{
                            this.attackerListModel.removePlayer(userId);
                        },
                        onSnapshotApplied:()=>{
                            if(this.cleanedUp||!this.isValid)return;
                            this.cameraPos=this.cameraTarget(this.battle.hero);
                            this.updateWorld(0,true);
                        },
                    });
                }
            };
            if(session instanceof OnlineSaveSession&&session.needsRoleName){
                awaitingInitialRoleName=true;
                (window as any).__roleNamePending=true;
                (window as any).__demoReady=false;
                this.pauseController.setModal('role-name',true);
                this.roleNameCleanup=await mountRoleNamePreview(this.hud,{
                    submit:name=>session.submitRoleName(name),
                    onError:msg=>this.messages?.show(this,msg,{icon:'warning'}),
                    onEditingChanged:editing=>{
                        this.roleNameEditing=editing;
                        if(editing){this.keys.clear();this.backpackKeyHeld=false;}
                    },
                    onCompleted:()=>{
                        this.roleNameCleanup=null;
                        this.roleNameEditing=false;
                        (window as any).__roleNamePending=false;
                        if(this.cleanedUp||!this.isValid)return;
                        this.pauseController.setModal('role-name',false);
                        mountOnlinePresence();
                        session.updateLocation(this.persistedMapLocationId(),this.battle.hero.x,this.battle.hero.y,false);
                        this.economyReady=true;
                        (window as any).__demoReady=true;
                        if(session.restoredMessage){
                            this.messages.show(this,session.restoredMessage);
                            session.restoredMessage='';
                        }
                        (document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus?.();
                    },
                });
            }else{
                (window as any).__roleNamePending=false;
                if(session.restoredMessage){this.messages.show(this,session.restoredMessage);session.restoredMessage='';}
                mountOnlinePresence();
                const initialPresence=this.fieldMultiplayer??this.townRemotePlayers;
                if(initialPresence){
                    this.loadingProgress(99,'正在同步地图状态…');
                    const received=await initialPresence.waitForInitialSnapshot(1500);
                    if(this.cleanedUp||!this.isValid)return;
                    if(!received&&this.fieldMultiplayer&&session instanceof OnlineSaveSession)session.fieldLink.showWaiting();
                    this.cameraPos=this.cameraTarget(this.battle.hero);
                    this.updateWorld(0,true);
                }
            }
        }
        this.bindInput();this.alignHud();this.hud.active=true;this.veil?.destroy();
        const previewMonster=allowLocalQa?query.get('previewMonster'):null;
        if(this.testing&&previewMonster)(window as any).__project?.monsterTest?.open(previewMonster);
        director.once(Director.EVENT_AFTER_DRAW,()=>{
            if(this.cleanedUp||this.switchingMap)return;
            if(incoming?.cost){
                try{
                    const cost=incoming.cost;
                    if(!this.economy)throw Error('Missing economy');
                    if(cost.gold||cost.yuanbao||this.economy.pendingDefeat)this.economy.spendTravel(cost);
                }catch(error){
                    this.hud.active=false;
                    window.gameLoading?.fail('H5-SAVE',error instanceof Error?error.message:'传送费用写入失败，请重试。');
                    return;
                }
                if(mapLocation)replacePageUrl(mapLocation,{});
            }
            if(awaitingInitialRoleName&&this.cloudSession instanceof OnlineSaveSession&&this.cloudSession.needsRoleName){
                this.loadingProgress(100,'请先为角色取名');
                window.gameLoading?.ready();
                return;
            }
            if(this.cloudSession instanceof OnlineSaveSession){
                this.cloudSession.updateLocation(this.persistedMapLocationId(),this.battle.hero.x,this.battle.hero.y,Boolean(incoming?.cost));
            }
            this.economyReady=true;
            if(this.testing&&query.get('warehouse')==='1')
                this.popups.open('warehouse',{origin:'scene'});
            else if(this.testing&&query.get('warehousePreview')==='1')
                this.popups.open('warehouse-preview',{origin:'scene'});
            this.loadingProgress(100,'地图已就绪');
            window.gameLoading?.ready();
            (window as any).__demoReady=true;
        });
        if(!this.cloudSession&&!incoming&&projectStorageMode()!=='localStorage'){
            this.messages.show(this,'当前环境无法永久存档，刷新或退出后进度可能丢失',{icon:'warning'});
        }
    }catch(e){
        if(e instanceof OnlineStartupBlockError){
            if(this.veil){
                this.message.string=e.message;
                tap(this.veil,()=>{
                    if(miniGame && e.kind!=='force_update')director.loadScene('Forest');
                    else applyUpdateOrReload();
                });
            }
            const failCode=e.kind==='force_update'?'H5-UPDATE':e.kind==='maintenance'?'H5-MAINT':e.kind==='network'?'H5-NET':'H5-ONLINE';
            window.gameLoading?.fail(failCode,e.message);
            return;
        }
        const saveFailure=e instanceof PlayerSaveError;
        if(this.veil){
            this.message.string=saveFailure?e.message:'资源加载失败，点击重试';
            tap(this.veil,()=>miniGame?applyUpdateOrReload():window.location.reload());
        }
        if(saveFailure)window.gameLoading?.fail('H5-SAVE',e.message);
        else window.gameLoading?.fail('H5-SCENE');
        console.error('Forest initialization failed',e);
    }

}

export function onDestroyRuntime(this: DemoGame){
    if(this.cleanedUp)return;
    this.releasePressure?.();this.releasePressure=null;
    this.flushSpawnClock();this.cleanedUp=true;this.economyReady=false;
    if(DemoGame.playerScene===this)DemoGame.playerScene=null;
    // Scene loading is asynchronous. Stop rendering the outgoing tree before its frames expire.
    if(this.canvas?.isValid)this.canvas.active=false;
    this.stopAllSounds();
    director.off(Director.EVENT_BEFORE_DRAW,this.alignHud,this);
    this.monsterDisposed=true;this.monsterRequest++;
    this.actorPool.drain(v=>this.disposeActor(v));
    for(const v of this.actors.values()){v.skeleton.clearTracks();v.skeleton.skeletonData=null;}
    this.pendingMapLeases.forEach(l=>l.release());this.pendingMapLeases=[];
    this.mapLeases.forEach(l=>l.release());this.mapLeases=[];

    this.battle?.setRemotePlayerBodiesProvider(null);
    this.townRemotePlayers?.destroy();this.townRemotePlayers=null;
    this.fieldMultiplayer?.destroy();this.fieldMultiplayer=null;
    this.levelRanking?.destroy();this.worldMap?.destroy();this.npcDialogue?.destroy();this.deathRecovery?.destroy();
    this.sharedMapScene?.destroy();this.sharedMapScene=null;
    this.economyCleanup?.();this.economy?.destroy();
    this.randomTeleport?.destroy();this.randomScroll?.destroy();this.autoBattleButton?.destroy();this.returnToTown?.destroy();
    this.mapSelection?.destroy();
    this.equipmentDrops?.destroy();
    this.cloudCleanup?.();this.soundSettings?.destroy();this.pkStatusPopup?.destroy();this.popups?.destroy();this.equipmentIcons.destroy();
    this.roleNameCleanup?.();this.roleNameCleanup=null;this.roleNameEditing=false;
    this.debugCleanup?.();
    this.equipmentStore?.destroy();this.inventory?.destroy();this.combatSettings?.destroy();this.pauseController?.destroy();
    this.bottomNavigation?.destroy();
    this.chatRejectCleanup?.();this.chatRejectCleanup=null;
    this.chatBubbleCleanup?.();this.chatBubbleCleanup=null;this.overheadChat.destroy();
    this.chatHud?.destroy();this.chatEditing=false;this.chatBlurGuardUntil=0;
    this.lifeOrb?.destroy();
    this.attackerListModel.clear();
    this.attackerListHud?.destroy();this.attackerListHud=null;
    this.minimap?.destroy();this.messages?.destroy();this.topHud?.destroy();
    this.progressionCleanup?.();this.progressionCleanup=null;
    this.swordEffects.destroy();
    this.paralysisAppearance.destroy();
    if(this.hitSparkFrames){for(const f of this.hitSparkFrames)f.destroy();this.hitSparkFrames=null;}
    this.damagePool.length=0;this.impactPool.length=0;this.floats.length=0;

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
