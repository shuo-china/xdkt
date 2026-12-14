import { DEBUG } from 'cc/env';
import { mountRoleNamePreview } from './RoleNamePreview';
import { Slot } from './core/Equipment';
import { MonsterTestViewer } from './MonsterTestViewer';
import { ACTIVE_SKILLS } from './core/SkillConfig';
import { arenaMap } from './core/ArenaMap';
import { PopupPresentation } from './PopupPresentation';
import { mapUrl } from './MapCatalog';
import { isLocalDevHost } from './OnlineConfig';
import { ACTIVE_IDS, CombatSettingsStore, EquipmentStore, PauseController, projectStorageMode, SKILL_NAMES, SkillId } from './core/ProjectUIState';

/** Developer tools share gameplay state and capture input while their panels are open. */
export async function installDebug(game:any,store:EquipmentStore,settings:CombatSettingsStore,pause:PauseController):Promise<()=>void>{
 // Strictly disable all debug hooks, DOM panels, and global window bridges on production hosts.
 if(!DEBUG && !isLocalDevHost()){
  return ()=>{};
 }
 // Even on local loopback, online server sessions must never mount live cheat controls or DOM debug panels.
 if(game?.cloudSession?.isOnlineMode){
  const readonlyBridge={
   game,equipment:store.equipment,store,settings,pause,
   sync:()=>{store.sync();settings.sync();},
   openDebug:()=>{},
   closeDebug:()=>{},
   setPopupVisible:()=>{},
   openPanel:(page:any,presentation?:PopupPresentation)=>presentation?game.openPopup(page,presentation):game.openNavigationPage(page)
  };
  (window as any).__project=readonlyBridge;
  return ()=>{
   if((window as any).__project===readonlyBridge)delete (window as any).__project;
  };
 }
 const root=document.createElement('div');root.id='project-debug';root.style.cssText='position:fixed;right:12px;top:96px;z-index:100;color:white;font:14px GameUI,sans-serif;text-align:right';document.body.append(root);
 for(const event of ['pointerdown','pointermove','pointerup','touchstart','touchmove','touchend','keydown','keyup'])root.addEventListener(event,e=>e.stopPropagation());
 const button=document.createElement('button');button.textContent='调试';button.setAttribute('aria-expanded','false');
 const lootShortcut=document.createElement('button');lootShortcut.textContent='掉落预览';lootShortcut.style.cssText='display:block;margin:6px 0 0 auto';
 const monsterShortcut=document.createElement('button');monsterShortcut.textContent='怪物测试';monsterShortcut.style.cssText='display:block;margin:6px 0 0 auto;background:#294333;color:#ffe4a6;border:1px solid #a9b67b;border-radius:6px';monsterShortcut.setAttribute('aria-haspopup','dialog');
 let resetDialog:HTMLDialogElement|undefined;
 if(DEBUG&&store.economy&&projectStorageMode()!=='memory'){
  const reset=document.createElement('button');reset.textContent='重置资源';reset.style.cssText='display:block;margin:6px 0 0 auto;padding:8px 12px;background:#493426;color:#ffe4a6;border:1px solid #a98a62;border-radius:6px';
  const dialog=resetDialog=document.createElement('dialog');dialog.setAttribute('aria-label','重置资源');
  const message=document.createElement('p');message.textContent='确定重置资源吗？人物回到 1 级，经验归零，会员等级保留。金币、钻石、背包道具和已学技能将清空，装备恢复为木剑、布衣及一级血石。';
  const cancel=document.createElement('button');cancel.textContent='取消';cancel.onclick=()=>dialog.close();
  const accept=document.createElement('button');accept.textContent='确定重置';accept.onclick=()=>{
   dialog.close();
   try{store.economy.resetResources(game.inventory.storageKey);window.location.reload();}
   catch(e){game.messages.show(root,'重置失败：'+(e instanceof Error?e.message:String(e)),{icon:'warning'});}
  };
  dialog.append(message,cancel,accept);root.append(reset,dialog);
  reset.onclick=()=>{if(!dialog.open){dialog.showModal();pause.setModal('resource-reset',true);}};
  dialog.onclose=()=>{pause.setModal('resource-reset',false);document.getElementById('GameCanvas')?.focus?.();};
 }
 if(new URLSearchParams(window.location.search).get('test')==='1')root.append(button,lootShortcut,monsterShortcut);
 let panels:ReturnType<typeof buildDebugPanels>|undefined;
 const controls={root,button,lootShortcut,monsterShortcut};
 const getPanels=()=>panels??(panels=buildDebugPanels(game,store,settings,pause,controls));
 button.onclick=()=>getPanels().toggle();
 lootShortcut.onclick=()=>getPanels().openLoot();
 monsterShortcut.onclick=()=>getPanels().getMonsterTest().open();
 const bridge={
  game,equipment:store.equipment,store,settings,pause,
  sync:()=>{store.sync();settings.sync();},
  get monsterTest(){return getPanels().getMonsterTest();},
  openDebug:()=>getPanels().openDebug(),
  closeDebug:()=>{if(resetDialog?.open)resetDialog.close();panels?.closeDebug();},
  setPopupVisible:(visible:boolean)=>{
   root.hidden=visible&&game.battle.result==='defeat';
   const hidden=visible&&!panels?.isOpen;
   button.style.visibility=lootShortcut.style.visibility=monsterShortcut.style.visibility=hidden?'hidden':'visible';
   root.style.pointerEvents=hidden?'none':'auto';
  },
  openPanel:(page:any,presentation?:PopupPresentation)=>presentation?game.openPopup(page,presentation):game.openNavigationPage(page)
 };
 (window as any).__project=bridge;
 if(!game.economy&&game.mapDefinition.mode!=='safe'&&game.map.id!=='attributeTrial')await getPanels().regenerate();
 const previewQuery = new URLSearchParams(window.location.search);
 let disposeRoleNamePreview: (() => void) | undefined;
 if(isLocalDevHost() && previewQuery.get('test')==='1' && previewQuery.get('preview')==='role-name'){
  disposeRoleNamePreview=await mountRoleNamePreview(game.hud);
  root.hidden=true;
 }
 return ()=>{
  disposeRoleNamePreview?.();
  panels?.destroy();root.remove();
  if((window as any).__project===bridge)delete (window as any).__project;
 };
}

function buildDebugPanels(game:any,store:EquipmentStore,settings:CombatSettingsStore,pause:PauseController,
 controls:{root:HTMLDivElement;button:HTMLButtonElement;lootShortcut:HTMLButtonElement;monsterShortcut:HTMLButtonElement}){
 const {root,button,lootShortcut,monsterShortcut}=controls;
 let open=false,busy=false;
 const {items}=store,{counts,enabled}=settings;
 const panel=document.createElement('div');panel.style.cssText='display:none;box-sizing:border-box;background:#20362ef5;padding:16px;width:min(360px,calc(100vw - 24px));max-height:calc(100dvh - 70px);overflow:auto;border-radius:12px;text-align:left';root.append(panel);
 const title=document.createElement('h3');title.textContent='战斗调试';panel.append(title);
 const status=document.createElement('p');status.setAttribute('aria-live','polite');panel.append(status);
 const error=document.createElement('p');error.style.color='#ffd5a4';panel.append(error);
 if(game.map.id!=='attributeTrial'){
  const link=document.createElement('a'),url=new URL(window.location.href);url.searchParams.set('map','attributeTrial');url.searchParams.delete('monster');
  link.textContent='进入属性试验场';link.href=url.toString();link.style.cssText='display:block;color:#ffe1a2;padding:8px 0';panel.append(link);
 }
 for(const map of game.mapCatalog.maps){
  if(map.id===game.map.id)continue;
  const link=document.createElement('a');link.textContent='进入'+map.name;link.href=mapUrl(game.mapCatalog,map.id,window.location.href);
  link.style.cssText='display:block;color:#ffe1a2;padding:8px 0';panel.append(link);
 }
 const row=(label:string,node:HTMLElement)=>{
  const line=document.createElement('label');line.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;margin:12px 0';
  node.setAttribute('aria-label',label);line.append(document.createTextNode(label),node);panel.append(line);
 };
 const equipmentSelects:{slot:Slot;select:HTMLSelectElement}[]=[],skillChecks:{id:SkillId;check:HTMLInputElement}[]=[],skillInputs:{id:any;key:any;scale:number;input:HTMLInputElement}[]=[];
 const recoveryStoneSelect=document.createElement('select');recoveryStoneSelect.style.cssText='max-width:65%;min-width:0';
 const refreshStatus=()=>{
  const battle=game.battle;
  status.textContent=`总攻击 ${battle.attackRange.join('–')} · 生命 ${battle.hero.hp}/${battle.hero.maxHp}`+(battle.result==='defeat'?' · 已倒下，请重置战斗':'');
 };
 const refresh=()=>{
  if(!open)return;
  refreshStatus();
  const owned=store.economy?store.ownedItems:null;
  equipmentSelects.forEach(({slot,select})=>{
   if(owned){select.replaceChildren();if(slot!=='weapon'&&slot!=='outfit')select.add(new Option('空',''));
    for(const item of owned.filter(i=>i.kind===slot.replace(/Left|Right/,'')))select.add(new Option(item.name+' · '+item.id,item.id));}
   select.value=store.get(slot)?.id||'';
  });
  recoveryStoneSelect.value=store.get('bloodstone')?.id||'';
  skillChecks.forEach(({id,check})=>check.checked=enabled[id]);
  skillInputs.forEach(({id,key,scale,input})=>{if(document.activeElement!==input)input.value=String(ACTIVE_SKILLS[id][key]/scale);});
 };
 const sync=()=>{store.sync();settings.sync();refresh();};
 for(const [slot,label] of [['weapon','武器'],['outfit','衣服'],['necklace','项链'],['braceletLeft','左手镯'],['braceletRight','右手镯'],['ringLeft','左戒指'],['ringRight','右戒指']] as [Slot,string][]){
  const select=document.createElement('select');select.style.cssText='max-width:65%;min-width:0';
  select.add(new Option('空',''));
  for(const item of items.filter(i=>i.kind===slot.replace(/Left|Right/,'')))select.add(new Option(`${item.name} (${item.attack?item.attack.join('–'):'攻击待确认'})`,item.id));
  select.value=store.get(slot)?.id||'';
  select.onchange=async()=>{try{await store.equip(slot,select.value||null);error.textContent='';}catch(e){error.textContent=String(e);refresh();}};
  equipmentSelects.push({slot,select});row(label,select);
 }
 for(const stone of store.recoveryStones)recoveryStoneSelect.add(new Option(`${stone.rank}阶 · ${stone.name}`,stone.id));
 recoveryStoneSelect.onchange=()=>{try{store.setRecoveryStone(recoveryStoneSelect.value);error.textContent='';}catch(e){error.textContent=String(e);refresh();}};
 row('回血石外观',recoveryStoneSelect);
 recoveryStoneSelect.disabled=!!store.economy;
 const monster=document.createElement('select');for(const value of game.monsters)monster.add(new Option(value.name,value.id));monster.value=game.monsterId;
 const regenerate=async()=>{
  if(game.mapDefinition.mode==='safe'){error.textContent=game.map.name+'为安全主城，请进入战斗地图调整怪物。';return;}
  if(busy)return;busy=true;error.textContent='';monster.disabled=true;
  try{if(game.mapDefinition.mode==='arena')game.baseMap=arenaMap(game.baseMap,counts);if(!await game.setMonster(monster.value))throw new Error('怪物资源加载失败，请重试');sync();}
  catch(e){error.textContent=String(e);}finally{busy=false;monster.disabled=false;}
 };
 monster.onchange=regenerate;row('怪物阵容',monster);
 monster.disabled=game.mapDefinition.mode==='safe'||game.map.id==='attributeTrial';
 const pendingCounts={...counts};
 for(const [kind,label] of [['deer','鹿数量']]){
  const input=document.createElement('input');input.type='number';input.min='0';input.max='20';input.step='1';input.value=String(counts[kind]);input.style.width='64px';
  input.disabled=game.mapDefinition.mode!=='arena';
  if(input.disabled)input.value=String((game.baseMap[kind+'Spawns']||[]).length);
  input.onchange=()=>{pendingCounts[kind]=Math.max(0,Math.min(20,Math.floor(Number(input.value)||0)));input.value=String(pendingCounts[kind]);};row(label,input);
 }
 const actions=(label:string,fn:()=>void)=>{const b=document.createElement('button');b.textContent=label;b.style.margin='4px';b.onclick=fn;panel.append(b);return b;};
 actions('应用数量并重开',()=>{Object.assign(counts,pendingCounts);void regenerate();}).disabled=game.mapDefinition.mode!=='arena';
 const note=document.createElement('p');note.textContent=game.mapDefinition.mode==='arena'?'混合阵容按鹿的数量生成；单一阵容使用相同数量。怪物死亡 5 秒后重生。':game.map.fieldSpawnGround?'普通怪和首领在地图可达区域随机出生。':game.mapDefinition.mode==='field'?'使用当前地图的试验阵容。':'安全地图不生成怪物。';panel.append(note);
 if(store.economy)note.textContent='正式混合阵容按经济表刷新并结算；切换单一怪物仅预览，不产出奖励。首领刷新时间跨地图、重开保留。';
 if(game.mapDefinition.mode==='field'){
  const roster=document.createElement('p');roster.textContent='地图阵容：'+game.monsters.filter(m=>m.spawnKey&&game.baseMap[m.spawnKey]?.length).map(m=>m.name+' × '+game.baseMap[m.spawnKey].length).join('、');panel.append(roster);
 }
 for(const id of ['gongsha','cisha',...ACTIVE_IDS] as SkillId[]){
  const name=SKILL_NAMES[id],check=document.createElement('input');check.type='checkbox';check.checked=enabled[id];check.onchange=()=>settings.setEnabled(id,check.checked);skillChecks.push({id,check});row(name,check);
  if(id==='gongsha'||id==='cisha')continue;
  for(const [key,label,scale,max] of [['cooldownMs','CD 秒',1000,300],['multiplier','攻击倍率',10000,100]] as const){
   const input=document.createElement('input');input.type='number';input.min='.1';input.max=String(max);input.step='.01';input.style.width='80px';input.value=String(ACTIVE_SKILLS[id][key]/scale);
   input.onchange=()=>{settings.setSkill(id,key,Number(input.value));input.value=String(ACTIVE_SKILLS[id][key]/scale);};skillInputs.push({id,key,scale,input});row(name+' '+label,input);
   if(store.economy)input.disabled=true;
  }
 }
 actions('恢复生命',()=>{if(game.battle.result==='defeat'){error.textContent='人物已倒下，请使用重置战斗。';return;}game.battle.hero.hp=game.battle.hero.maxHp;refresh();});
 actions('重置战斗',()=>{game.restart();error.textContent='';sync();});
 actions('重置技能冷却',()=>{game.battle.cooldowns={kaitian:0,zhuri:0,liehuo:0};refresh();});
 const lootTitle=document.createElement('h3');lootTitle.textContent='装备掉落预览';panel.append(lootTitle);
 const lootItem=document.createElement('select');lootItem.style.cssText='max-width:65%;min-width:0';
 for(const item of items)lootItem.add(new Option([item.name,item.tier].filter(Boolean).join(' · '),item.id));
 lootItem.value=items.find(i=>i.tier==='战神')?.id||items[0].id;row('掉落装备',lootItem);
 const lootMode=document.createElement('select');lootMode.add(new Option('持续展示','hold'));lootMode.add(new Option('自动拾取','auto'));row('掉落模式',lootMode);
 const lootBar=document.createElement('div');lootBar.id='project-loot-preview';
 lootBar.style.cssText='display:none;position:fixed;left:50%;transform:translateX(-50%);bottom:calc(min(100vw,56.25vh) * .16 + 12px);z-index:99;box-sizing:border-box;width:min(420px,calc(100vw - 24px));padding:8px;background:#20362ef5;border-radius:10px;color:white;text-align:center;font:14px GameUI,sans-serif';document.body.append(lootBar);
 for(const event of ['pointerdown','pointermove','pointerup','touchstart','touchmove','touchend','keydown','keyup'])lootBar.addEventListener(event,e=>e.stopPropagation());
 const lootLabel=document.createElement('div');lootBar.append(lootLabel);let lootOpen=false,feedOpen=false,originalOpen=false;
 const endLoot=()=>{game.equipmentDrops.closePreview();game.equipmentDrops.feed.closePreview();game.equipmentDrops.originalPreview?.close();game.equipmentDrops.feed.root.active=true;lootOpen=false;feedOpen=false;originalOpen=false;motionButton.style.display='none';lootBar.style.display='none';root.style.display='';pause.setModal('loot-preview',false);};
 const replayLoot=()=>{if(originalOpen){game.equipmentDrops.originalPreview?.replay();motionButton.textContent='定格查看';}else if(feedOpen){game.equipmentDrops.feed.replayPreview();motionButton.textContent='定格查看';}else game.equipmentDrops.preview(lootItem.value,lootMode.value==='hold');};
 const startLoot=()=>{
  pause.setModal('loot-preview',true);setOpen(false);lootOpen=true;feedOpen=false;replayButton.textContent='重播掉落';root.style.display='none';lootBar.style.display='block';
  const item=items.find(i=>i.id===lootItem.value);lootLabel.textContent=[item.name,item.tier,lootMode.value==='hold'?'持续展示':'自动拾取'].filter(Boolean).join(' · ');replayLoot();
 };
 actions('预览掉落',startLoot);
 actions('拾取提示预览',()=>{
  pause.setModal('loot-preview',true);setOpen(false);lootOpen=true;feedOpen=true;root.style.display='none';lootBar.style.display='block';
  replayButton.textContent='重播提示';motionButton.style.display='';motionButton.textContent='定格查看';lootLabel.textContent='拾取提示预览 · 经验、货币为示例数值';game.equipmentDrops.feed.preview(lootItem.value);
 });
 actions('原版拾取提示预览',async()=>{
  pause.setModal('loot-preview',true);setOpen(false);lootOpen=true;originalOpen=true;feedOpen=false;root.style.display='none';lootBar.style.display='block';
  replayButton.textContent='重播原版';motionButton.style.display='';motionButton.textContent='播放动画';
  lootLabel.textContent='Lets Go Legends 原版资源 · 示例数值';try{const preview=await game.equipmentDrops.prepareOriginal();if(originalOpen)preview.open();}
  catch{if(originalOpen)lootLabel.textContent='预览载入失败，请返回重试';}
 });
 const openLoot=()=>{
  lootItem.value=store.get('weapon')?.catalogId||store.get('weapon')?.id||lootItem.value;lootMode.value='hold';startLoot();
 };
 const replayButton=document.createElement('button');replayButton.textContent='重播掉落';replayButton.onclick=replayLoot;lootBar.append(replayButton);
 const motionButton=document.createElement('button');motionButton.textContent='播放动画';motionButton.style.display='none';
 motionButton.onclick=()=>{if(originalOpen){game.equipmentDrops.originalPreview?.toggle();motionButton.textContent=game.equipmentDrops.originalPreview?.playing?'定格查看':'播放动画';}
  else{game.equipmentDrops.feed.togglePreview();motionButton.textContent=game.equipmentDrops.feed.previewPaused?'播放动画':'定格查看';}};lootBar.append(motionButton);
 const returnButton=document.createElement('button');returnButton.textContent='选择装备';returnButton.onclick=()=>setOpen(true);lootBar.append(returnButton);
 const exitButton=document.createElement('button');exitButton.textContent='返回战斗';exitButton.onclick=endLoot;lootBar.append(exitButton);
 const setOpen=(value:boolean)=>{
  open=value;pause.setModal('debug',open);if(open){endLoot();game.popups?.close();}
  root.style.top=open?'12px':'96px';panel.style.display=open?'block':'none';lootShortcut.style.display=monsterShortcut.style.display=open?'none':'block';button.setAttribute('aria-expanded',String(open));error.textContent='';refresh();
  if(!open)(document.getElementById('GameCanvas') as HTMLCanvasElement)?.focus?.();
 };
 const escape=(event:KeyboardEvent)=>{if((open||lootOpen)&&event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();if(lootOpen)endLoot();else setOpen(false);}};
 document.addEventListener('keydown',escape,true);
 const subscriptions=[store.subscribe(refresh),settings.subscribe(refresh)];
 let monsterTest:MonsterTestViewer|undefined;
 const getMonsterTest=()=>monsterTest??(monsterTest=new MonsterTestViewer(game,pause,()=>{
  endLoot();if(open)setOpen(false);game.popups?.close();root.style.display='none';
 },()=>{root.style.display='';}));
 const timer=setInterval(()=>{if(open)refreshStatus();},250);
 return {
  get isOpen(){return open;},getMonsterTest,openLoot,regenerate,
  toggle:()=>setOpen(!open),
  openDebug:()=>{monsterTest?.close();setOpen(true);},
  closeDebug:()=>{monsterTest?.close();endLoot();if(open)setOpen(false);},
  destroy:()=>{
   monsterTest?.destroy();clearInterval(timer);subscriptions.forEach(fn=>fn());
   document.removeEventListener('keydown',escape,true);lootBar.remove();
   pause.setModal('loot-preview',false);pause.setModal('debug',false);
  }
 };
}
