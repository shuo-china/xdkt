const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const O=path.resolve(__dirname,'..'),P=path.resolve(O,'../../..'),R=path.join(P,'assets/resources'),out=path.resolve(P,'../outputs',path.basename(O));
const ts=require(path.join(P,'node_modules/typescript'));
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const use=k=>require(path.join(P,'assets/scripts',k+'.ts')),read=k=>require(path.join(R,k+'.json'));
const {Battle}=use('core/Battle'),{reachableGround,canPlayerStandAt,segmentFitsGrid}=use('core/MapTerrain');
const {MONSTER_TEMPLATES}=use('core/MonsterTemplates'),{approvedDisplayMap}=use('core/MonsterRoster');
const {parseMapCatalog,loadConfiguredMap,resolveMap}=use('MapCatalog');
const {MAP_MONSTER_SPAWNS}=use('core/MapMonsterSpawns');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const json=(file,obj)=>fs.writeFileSync(file,JSON.stringify(obj,null,2)+'\n');
const old=require('../before/boss-home.json'),m=read('data/maps/boss-home-tomb');
const {monsterTemplateForMap}=use('core/MonsterTemplates'), {FIELD_BALANCE}=use('core/FieldBalance');
const {monsterFootprint,bossSpawnRadius}=use('core/MonsterConfig');
const {monsters}=read('data/monster-catalog');
const order=["evilCentipede","corpseKing","niumoKing","womaLeader","zumaLeader","huangquanLeader","magicDragonLord","fireDragonGod"];
const directions=['正北','东北','正东','东南','正南','西南','正西','西北'];
const slot=({x,y})=>Math.round(Math.atan2(x,y)*4/Math.PI+8)%8;

const definitions=read('data/map-catalog'),preview=read('data/preview-map-catalog');
const normal=parseMapCatalog(definitions),test=parseMapCatalog({...definitions,maps:[...definitions.maps,...preview.maps]},true);

async function check(){
 const crypt=require('../before/boss-home-tomb.json');
 assert.equal(m.revision,path.basename(O));
 assert.deepEqual(m,{...crypt,revision:path.basename(O)});
 for (const name of ['MapMonsterSpawns','MonsterTemplates'])assert.equal(sha(path.join(O,'before',name+'.ts')),sha(path.join(P,'assets/scripts/core',name+'.ts')));
 assert.equal(sha(path.join(O,'before/boss-home-tomb.png')),sha(path.join(R,'art/combat-minimap/boss-home-tomb.png')));
 assert.deepEqual(require('../before/map-catalog.json'),definitions);
 assert.deepEqual(require('../before/monster-catalog.json'),read('data/monster-catalog'));
 assert.equal(sha(path.join(O,'before/FieldBalance.ts')),sha(path.join(P,'assets/scripts/core/FieldBalance.ts')));
 assert.deepEqual(old,read('data/maps/boss-home'));
 assert.equal(resolveMap(normal,m.id).id,normal.defaultId);
 assert(resolveMap(test,m.id).previewOnly&&!MAP_MONSTER_SPAWNS[m.id]);
 for(const t of [...crypt.scene.floorChunks,...Object.values(crypt.scene.assets)])assert.equal(sha(path.join(R,t.texture+'.png')),t.sha256);
 const data=read('data/original'),map=approvedDisplayMap((await loadConfiguredMap(test,m.id,read)).map);
 const battle=new Battle(data,map),h=battle.hero,bosses=battle.units.slice(1).sort((a,b)=>slot(a)-slot(b));
 const locations=bosses.map(u=>({x:u.x,y:u.y})),spawns=t=>Object.entries(t).filter(([k])=>k.endsWith('Spawns')).flatMap(([,v])=>v);
 assert.deepEqual(locations,spawns(crypt).filter(p=>Math.hypot(p.x,p.y)>35).sort((a,b)=>slot(a)-slot(b)));
 assert.deepEqual(bosses.map(u=>u.kind),order);
 assert.equal(spawns(m).length,8);
 assert.deepEqual(approvedDisplayMap({...m,id:'bossHome'}).huangquanLeaderSpawns,[]);
 assert.deepEqual(approvedDisplayMap({...m,id:'bossHome'}).fireDragonGodSpawns,[]);
 assert.equal(new Battle(data,approvedDisplayMap(old)).units.length,11);
 const roster=bosses.map((u,i)=>{
   const t=monsterTemplateForMap(map.id,u.kind);
   assert.equal(t.category,'boss');assert.equal(slot(u),i);
   const option=monsters.find(m=>m.id===u.kind);
   const anim=require(path.join(R,option.skeleton+'Pixels.json')).animations;
   for(const clip of ['attack','idle','die'])assert(clip in anim,u.kind+' '+clip);
   if(u.kind==='huangquanLeader'){
    assert.equal(MONSTER_TEMPLATES[u.kind].status,'disabled');assert.equal(t.status,'preview');assert(!FIELD_BALANCE[u.kind]);
   }else assert.deepEqual(t,monsterTemplateForMap(FIELD_BALANCE[u.kind].mapId,u.kind));
   for(const f of monsterFootprint(u.kind,u)) assert(canPlayerStandAt(map,f.x,f.y,f.radius));
   assert(canPlayerStandAt(map,u.x,u.y,bossSpawnRadius(u.kind,u.radius)),u.kind);
   if(i){
    const prev=bosses[i-1];assert(u.hp>prev.hp);
    for(const range of ['attackRange','defenseRange'])for(let n=0;n<2;n++)assert(u[range][n]>prev[range][n]);
    assert(u.skill.delayTime+u.skill.reloadTime<=prev.skill.delayTime+prev.skill.reloadTime);
    assert(u.regeneration.rateMilli>prev.regeneration.rateMilli)
   }
   return {number:i+1,direction:directions[i],kind:u.kind,name:t.name,x:u.x,y:u.y,hp:u.maxHp,attack:u.attackRange,defense:u.defenseRange,interval:u.skill.delayTime+u.skill.reloadTime,regen:u.regeneration.rateMilli/1000}
 });
 const ground=reachableGround(map,h.radius);
 for(const p of locations)assert(ground.contains(p,h.radius));
 const points=[...locations,locations[0],m.heroSpawn];
 const walk=new Battle(data,map);walk.units=walk.units.slice(0,1);
 let steps=0;
 for(const p of points){
   walk.navigateTo(p);assert(walk.navigationPath.length);
   for(let i=0;i<3200&&walk.navigationPath.length;i++){
    walk.step();steps++;assert(walk.canOccupy(walk.hero.x,walk.hero.y,walk.hero.radius))
   }
   assert(Math.hypot(walk.hero.x-p.x,walk.hero.y-p.y)<.75,JSON.stringify(p));

 }
 // Isolate each encounter, leaving boss combat stats and hit timing unmodified.
 const exchanges=order.map(kind=>{
   const sim=new Battle(data,map),u=sim.units.find(t=>t.kind===kind),hero=sim.hero;
   Object.assign(hero,{x:u.x+u.radius+hero.radius+.08,y:u.y,maxHp:100000,hp:100000});
   assert(sim.canOccupy(hero.x,hero.y,hero.radius));
   for(let i=0;i<110;i++)sim.step();
   assert(hero.hp<hero.maxHp && u.hp<u.maxHp,kind);
   return {kind,damageTaken:hero.maxHp-hero.hp,bossHpLost:u.maxHp-u.hp};
 });
 const due=new Battle(data,map);
 for(const u of due.units.slice(1)){u.hp=0;u.state='die';due.respawns.set(u.id,due.time)}
 due.step();
 for(const u of due.units.slice(1)){assert.equal(u.hp,u.maxHp);assert.deepEqual([u.x,u.y],[u.origin.x,u.origin.y]);}
 const held=due.units.find(u=>u.kind==='huangquanLeader');
 held.hp=0;held.state='die';due.respawns.set(held.id,due.time);
 Object.assign(due.hero,{x:held.x,y:held.y});due.step();
 assert.equal(held.hp,0);assert(held.spawnRetryAt>due.time);
 Object.assign(due.hero,m.heroSpawn);
 for(let t=0;t<200&&due.units[held.id].hp<=0;t++)due.step();
 assert.deepEqual([due.units[held.id].x,due.units[held.id].y],[held.origin.x,held.origin.y]);assert(due.units[held.id].hp>0);
 const info={revision:m.revision,roster,points:points.length,steps,connected:ground.count,occupiedRetry:true,respawned:8,exchanges,unchanged:['scene','collisionGrid','heroSpawn','forest','field balance','minimap texture']};
 json(path.join(out,'targets.json'),points);json(path.join(out,'navigation.json'),info);
 console.log('Clockwise roster',roster.map(v=>v.direction+v.name+' '+v.hp),steps,ground.count);
}
check().catch(e=>{console.error(e);process.exitCode=1});

