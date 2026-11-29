const fs=require('fs'),path=require('path');
const {root,art,C,specs,loadRig}=require('./monster-hurt-build.cjs');
const config={};new Function('exports',require('typescript').transpileModule(fs.readFileSync(path.join(root,'assets/scripts/MonsterConfig.ts'),'utf8'),{compilerOptions:{module:require('typescript').ModuleKind.CommonJS}}).outputText)(config);
const columns=[['idle','待机'],['move','移动'],['attack','攻击'],['hurt','受击'],['die','死亡'],['birth_summon','出生 / 召唤']];
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const bounds=[Infinity,Infinity,-Infinity,-Infinity];
const monsters=[...specs,{id:'wolf',label:'狼',dir:'mir-wolf',base:'MirWolf'},{id:'hookCat',label:'多钩猫',dir:'hook-cat',base:'HookCat'},{id:'orc',label:'半兽人',dir:'orc',base:'Orc'},{id:'scarecrow',label:'稻草人',dir:'scarecrow',base:'Scarecrow'},{id:'womaWarrior',label:'沃玛战士',dir:'woma-warrior',base:'WomaWarrior'},{id:'niumoKing',label:'牛魔王',dir:'niumo-king',base:'NiumoKing'},{id:'bloodZombie',label:'血僵尸',dir:'blood-zombie',base:'BloodZombie'},{id:'demonDragonBruiser',label:'魔龙力士',dir:'demon-dragon-bruiser',base:'DemonDragonBruiser'},{id:'hongmoPigGuard',label:'虹魔猪卫',dir:'hongmo-pig-guard',base:'HongmoPigGuard'},{id:'fireDragonGod',label:'火龙神',dir:'fire-dragon-god',base:'FireDragonGod'},{id:'zumaGuardian',label:'祖玛卫士',dir:'zuma-guardian',base:'ZumaGuardian'},{id:'zumaStatue',label:'祖玛雕像',dir:'zuma-statue',base:'ZumaStatue'},{id:'demonDragonBladesman',label:'魔龙刀兵',dir:'demon-dragon-bladesman',base:'DemonDragonBladesman'},{id:'womaLeader',label:'沃玛教主',dir:'woma-leader',base:'WomaLeader'},{id:'magicDragonLord',label:'魔龙教主',dir:'magic-dragon-lord',base:'MagicDragonLord'},{id:'zumaLeader',label:'祖玛教主',dir:'zuma-leader',base:'ZumaLeader'},{id:'redBoar',label:'红野猪',dir:'red-boar',base:'RedBoar'},{id:'blackBoar',label:'黑野猪',dir:'black-boar',base:'BlackBoar'},{id:'whiteBoar',label:'白野猪',dir:'white-boar',base:'WhiteBoar'},{id:'blackMaggot',label:'黑色恶蛆',dir:'black-maggot',base:'BlackMaggot'},{id:'centipede',label:'蜈蚣',dir:'centipede',base:'Centipede'},{id:'scorpionSnake',label:'蝎蛇',dir:'scorpion-snake',base:'ScorpionSnake'},{id:'sheep',label:'羊',dir:'sheep',base:'Sheep'},{id:'giantWorm',label:'巨型蠕虫',dir:'giant-worm',base:'GiantWorm'},{id:'flowerKissSpider',label:'花吻蜘蛛',dir:'flower-kiss-spider',base:'FlowerKissSpider'},{id:'evilCentipede',label:'邪恶钳虫',dir:'evil-centipede',base:'EvilCentipede'},{id:'steelFangSpider',label:'钢牙蜘蛛',dir:'steel-fang-spider',base:'SteelFangSpider'}].map(spec=>{
 const catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-catalog.json'),'utf8'));
 const selected=catalog.monsters.find(m=>m.id===spec.id);
 const base=selected?.skeleton?path.join(root,'assets/resources',selected.skeleton):path.join(root,`assets/resources/spine/${spec.dir}/${spec.base}`),d=loadRig(base+'Pixels'),geometry=[],keys=new Map();
 const activeColumns=["wolf", "hookCat", "orc", "scarecrow", "womaWarrior", "niumoKing", "bloodZombie", "demonDragonBruiser", "hongmoPigGuard"].includes(spec.id)?d.animations.map(a=>[a.name,({idle:'待机',walk:'行走',run:'奔跑',attack:'攻击',die:'死亡',loop:'循环动作',skill0:'特殊动作 1',skill1:'特殊动作 2',skill2:'特殊动作 3'}[a.name]||a.name)]):spec.id==='demonDragonBladesman'?[['idle','待机'],['walk','行走'],['run','奔跑'],['attack','攻击'],['skill0','技能动作'],['stun','眩晕'],['die','死亡']]:spec.id==='magicDragonLord'?[...columns.slice(0,5),['special','特殊攻击']]:columns;
 const clips=activeColumns.filter(([name])=>spec.id!=='sheep'||name!=='birth_summon').map(([name,label])=>{
  const source=name==='move'?config.MONSTER_MOVE[spec.id]:name;
  const animation=d.findAnimation(source);if(!animation)return {name,label,missing:true,note:'当前直接以待机姿态出现，无独立出生动作。'};
  const duration=animation.duration,count=Math.round(duration*60)+1;
  const frames=Array.from({length:count},(_,i)=>{
   const sk=C.sample(d,source,duration*i/(count-1));return sk.drawOrder.flatMap(slot=>{
    const a=slot.getAttachment();if(!a?.region)return [];
    const vertices=new Float32Array(a.worldVerticesLength||8);if(a.worldVerticesLength)a.computeWorldVertices(slot,0,vertices.length,vertices,0,2);else a.computeWorldVertices(slot.bone,vertices,0,2);
    const uv=b64(Float32Array.from(a.uvs)),indices=b64(Uint16Array.from(a.triangles||[0,1,2,2,3,0])),key=uv+indices;
    if(!keys.has(key)){keys.set(key,geometry.length);geometry.push({uv,indices});}
    const color=['r','g','b','a'].map(k=>slot.color[k]*a.color[k]*sk.color[k]);
    for(let j=0;j<vertices.length;j+=2){if(!Number.isFinite(vertices[j]+vertices[j+1]))throw Error('Invalid geometry');if(color[3]>.01){bounds[0]=Math.min(bounds[0],vertices[j]);bounds[1]=Math.min(bounds[1],vertices[j+1]);bounds[2]=Math.max(bounds[2],vertices[j]);bounds[3]=Math.max(bounds[3],vertices[j+1]);}}
    return [{geometry:keys.get(key),vertices:b64(vertices),color}];
   });
  });
  return {name,label,duration,frames,note:spec.id==='zumaLeader'&&name==='die'?'原稿没有独立死亡动作；沿用受击姿态，游戏中随后淡出。':name==='birth_summon'?'素材自带召唤动作，尚未接入游戏出生。':name==='die'?'播放结束后停留片刻，再循环展示。':''};
 });
 return {id:spec.id,label:spec.label,texture:'data:image/png;base64,'+fs.readFileSync(base+'.png').toString('base64'),geometry,clips};
});
const payload={bounds,monsters},html=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify(payload)).replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,`<nav aria-label="选择怪物">${monsters.map(m=>`<a href="#${m.id}">${m.label}</a>`).join('')}</nav>`);
const fire=monsters.find(m=>m.id==='fireDragonGod');
if(fire){
 fire.clips=fire.clips.filter(c=>!c.missing);
 const b=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-pixels.json'),'utf8')).monsters.fireDragonGod.previewBounds;
 const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[fire]})).replaceAll('Project · 怪物全部动作','Project · 火龙神动作').replace(":'deer';",":'fireDragonGod';").replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,'<nav aria-label="选择怪物"><a href="#fireDragonGod">火龙神</a></nav>');
 fs.writeFileSync(path.join(root,'build/web-desktop/fire-dragon-god-preview.html'),single);
}
fs.writeFileSync(path.join(art,'all-actions-preview.html'),html);fs.writeFileSync(path.join(root,'build/web-desktop/monster-actions-preview.html'),html);
// Keep the newly installed boss readable without the other creatures' larger bounds.
const zuma=monsters.find(m=>m.id==='zumaLeader');
if(zuma){
 const b=[Infinity,Infinity,-Infinity,-Infinity];
 for(const clip of zuma.clips)for(const frame of clip.frames||[])for(const mesh of frame){
  const raw=Buffer.from(mesh.vertices,'base64');for(let i=0;i<raw.length;i+=8){const x=raw.readFloatLE(i),y=raw.readFloatLE(i+4);b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}
 }
 const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[zuma]})).replaceAll('Project · 怪物全部动作','Project · 祖玛教主动作').replace(":'deer';",":'zumaLeader';").replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,'<nav aria-label="选择怪物"><a href="#zumaLeader">祖玛教主</a></nav>');
 fs.writeFileSync(path.join(root,'build/web-desktop/zuma-leader-preview.html'),single);
}
console.log('Built unified preview: five core actions per monster, one optional birth clip.');
const magic=monsters.find(m=>m.id==='magicDragonLord');
if(magic){
 const b=[Infinity,Infinity,-Infinity,-Infinity];
 for(const clip of magic.clips)for(const frame of clip.frames||[])for(const mesh of frame){
  const raw=Buffer.from(mesh.vertices,'base64');for(let i=0;i<raw.length;i+=8){const x=raw.readFloatLE(i),y=raw.readFloatLE(i+4);b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}
 }
 const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[magic]})).replaceAll('Project · 怪物全部动作','Project · 魔龙教主动作').replace(":'deer';",":'magicDragonLord';").replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,'<nav aria-label="选择怪物"><a href="#magicDragonLord">魔龙教主</a></nav>');
 fs.writeFileSync(path.join(root,'build/web-desktop/magic-dragon-lord-preview.html'),single);
}

// Approved seven-clip SRBB export, read directly from the installed runtime files.
const bladesman=monsters.find(m=>m.id==='demonDragonBladesman');
if(bladesman){
 const b=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-pixels.json'),'utf8')).monsters.demonDragonBladesman.previewBounds;
 const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[bladesman]})).replaceAll('Project · 怪物全部动作','Project · 魔龙刀兵动作').replace(":'deer';",":'demonDragonBladesman';").replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,'<nav aria-label="选择怪物"><a href="#demonDragonBladesman">魔龙刀兵</a></nav>');
 fs.writeFileSync(path.join(root,'build/web-desktop/demon-dragon-bladesman-preview.html'),single.replace('<p>待机 · 移动 · 攻击 · 受击 · 死亡</p>','<p>待机 · 行走 · 奔跑 · 攻击 · 技能动作 · 眩晕 · 死亡</p>').replace(/<footer>[\s\S]*?<\/footer>/,'<footer>使用 Project 已接入的最终资源。普通战斗使用行走、攻击和死亡；受击闪色。技能动作与眩晕保留供查看。</footer>'));
}

// Current chat-approved statue, sampled from installed resources.
const statue=monsters.find(m=>m.id==='zumaStatue');
if(statue){const b=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-pixels.json'),'utf8')).monsters.zumaStatue.previewBounds;const single=fs.readFileSync(path.join(__dirname,'monster-actions-preview.html'),'utf8').replace('__PAYLOAD__',JSON.stringify({bounds:b,monsters:[statue]})).replaceAll('Project · 怪物全部动作','Project · 祖玛雕像动作').replace(":'deer';",":'zumaStatue';").replace(/<nav aria-label="选择怪物">[\s\S]*?<\/nav>/,'<nav aria-label="选择怪物"><a href="#zumaStatue">祖玛雕像</a></nav>');fs.writeFileSync(path.join(root,'build/web-desktop/zuma-statue-preview.html'),single);}
